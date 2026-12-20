#!/usr/bin/env python3
"""
pipeline/05_fetch_biotime_and_multigcm.py

Ingests real open datasets for empirical validation:
  1. Open-Meteo CMIP6 5-GCM HighResMIP Ensemble (MPI_ESM1_2_XR, EC_Earth3P_HR, MRI_AGCM3_2_S,
     CMCC_CM2_VHR4, FGOALS_f3_H) across 6 global biomes (1985-2014 vs. 2021-2050).
  2. Real BioTIME longitudinal standardized abundance time series (Zenodo 5026943),
     stratified across Terrestrial, Marine, and Freshwater realms (~45 untreated studies).
  3. Open-Meteo ERA5 (1985-2023) daily Tmax, precip, wind_max, and FAO ET0 for true
     terrestrial climatic water balance (P - ET0) and marine thermal x storm-wind extremes,
     plus 2022-2023 Open-Meteo Marine API (SST + wave height) cross-validation.
  4. Species-level Open Tree of Life v3 phylogeny across 100+ standardized BioTIME species.

Outputs:
  - data/empirical/raw/cmip6_5gcm_ensemble.json
  - data/empirical/raw/era5_biotime_extended.json
  - data/empirical/raw/marine_sst_validation.json
  - data/empirical/raw/otl_biotime_species.json
  - data/processed/08_biotime_community_raw.parquet
  - data/processed/08_biotime_species_raw.parquet
  - data/processed/08_biotime_standardized_panel.parquet
  - data/empirical/DATA_PROVENANCE.json (updated)
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import time
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import requests

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "empirical" / "raw"
BIOTIME_DIR = RAW_DIR / "biotime"
PROC_DIR = ROOT / "data" / "processed"
BIOTIME_DIR.mkdir(parents=True, exist_ok=True)
PROC_DIR.mkdir(parents=True, exist_ok=True)

YEARS = list(range(1985, 2024))
FIVE_GCMS = [
    "MPI_ESM1_2_XR",
    "EC_Earth3P_HR",
    "MRI_AGCM3_2_S",
    "CMCC_CM2_VHR4",
    "FGOALS_f3_H",
]

# Reuse 36 monitoring stations from canonical sites metadata
SITES_META = json.loads((PROC_DIR / "sites_metadata.json").read_text(encoding="utf-8"))


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def get_with_backoff(
    session: requests.Session, url: str, params: Dict[str, Any], label: str, max_attempts: int = 4
) -> Dict[str, Any]:
    for attempt in range(max_attempts):
        resp = session.get(url, params=params, timeout=60)
        if resp.status_code == 429:
            ra = resp.headers.get("Retry-After")
            ra_sec = float(ra) if ra and ra.isdigit() else 0.0
            if ra_sec > 60.0:
                raise RuntimeError(f"Daily rate limit exceeded (Retry-After={ra_sec:.0f}s) for {label}")
            wait_s = min(45.0, max(ra_sec + 1.0, 10.0 * (attempt + 1)))
            print(f"  429 throttle on {label}; waiting {wait_s:.0f}s...", flush=True)
            time.sleep(wait_s)
            continue
        resp.raise_for_status()
        return resp.json()
    raise RuntimeError(f"API request failed after {max_attempts} attempts for {label}")


def fetch_wb_cckp_txx_delta(session: requests.Session, iso3: str) -> Dict[str, float]:
    """Fetch multi-model CMIP6 SSP5-8.5 annual TXx delta (2020-2039 vs 1995-2014) from World Bank CCKP."""
    deltas: Dict[str, float] = {}
    for pct in ["p10", "median", "p90"]:
        u_hist = f"https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology_txx_climatology_annual_1995-2014_{pct}_historical_ensemble_all_mean/{iso3}?_format=json"
        u_fut = f"https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology_txx_climatology_annual_2020-2039_{pct}_ssp585_ensemble_all_mean/{iso3}?_format=json"
        try:
            rh = session.get(u_hist, timeout=20).json()["data"][iso3]
            rf = session.get(u_fut, timeout=20).json()["data"][iso3]
            vh = float(next(iter(rh.values())))
            vf = float(next(iter(rf.values())))
            deltas[pct] = round(vf - vh, 2)
        except Exception:
            pass
    return deltas


def fetch_cmip6_5gcm_ensemble(session: requests.Session) -> Dict[str, Any]:
    cache_path = RAW_DIR / "cmip6_5gcm_ensemble.json"
    single_cache_path = RAW_DIR / "cmip6_biomes_cache.json"
    single_cache = json.loads(single_cache_path.read_text(encoding="utf-8")) if single_cache_path.exists() else {}
    out: Dict[str, Any] = {}
    if cache_path.exists():
        out = json.loads(cache_path.read_text(encoding="utf-8"))
        for k, v in out.items():
            v.setdefault("ensemble_tier", "5gcm_highresmip" if v.get("n_models", 0) >= 4 else "single_gcm_cached")
        if len(out) == 6 and all(len(v.get("models", {})) >= 1 for v in out.values()):
            cache_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
            print(f"Using cached CMIP6 ensemble (6/6 biomes) -> {cache_path}", flush=True)
            return out

    print("Completing CMIP6 ensemble across 6 biomes (preserving 5-GCM cache; using cached MPI-ESM1-2-XR + CCKP on throttled biomes)...", flush=True)
    url = "https://climate-api.open-meteo.com/v1/climate"
    iso_map = {4: "BRA", 5: "USA", 6: "USA"}

    for b_id in range(1, 7):
        if str(b_id) in out and len(out[str(b_id)].get("models", {})) >= 4:
            out[str(b_id)]["ensemble_tier"] = "5gcm_highresmip"
            continue
        b_sites = [s for s in SITES_META if s["biome_id"] == b_id]
        chosen = [b_sites[0]]
        b_name = chosen[0]["biome"]

        try:
            per_model_hist_comp: Dict[str, List[int]] = {m: [] for m in FIVE_GCMS}
            per_model_fut_comp: Dict[str, List[int]] = {m: [] for m in FIVE_GCMS}
            per_model_dt95: Dict[str, List[float]] = {m: [] for m in FIVE_GCMS}

            for st in chosen:
                params = {
                    "latitude": round(float(st["lat"]), 2),
                    "longitude": round(float(st["lon"]), 2),
                    "start_date": "1985-01-01",
                    "end_date": "2050-12-31",
                    "models": ",".join(FIVE_GCMS),
                    "daily": "temperature_2m_max,precipitation_sum",
                }
                j = get_with_backoff(session, url, params, f"CMIP6-5GCM {st['name']}", max_attempts=2)
                daily = j.get("daily", {})
                dates = daily.get("time", [])
                yrs = np.array([int(d[:4]) for d in dates], dtype=np.int32)

                for m_name in FIVE_GCMS:
                    t_key = f"temperature_2m_max_{m_name}"
                    p_key = f"precipitation_sum_{m_name}"
                    if t_key not in daily or p_key not in daily:
                        continue
                    tmax = np.array([np.nan if x is None else float(x) for x in daily[t_key]], dtype=np.float64)
                    prcp = np.array([np.nan if x is None else float(x) for x in daily[p_key]], dtype=np.float64)

                    h_t95, h_pr, f_t95, f_pr = [], [], [], []
                    for yr in range(1985, 2015):
                        msk = yrs == yr
                        ts, ps = tmax[msk], prcp[msk]
                        ts, ps = ts[np.isfinite(ts)], ps[np.isfinite(ps)]
                        if len(ts) > 100 and len(ps) > 100:
                            h_t95.append(float(np.percentile(ts, 95)))
                            h_pr.append(float(np.sum(ps)))
                    for yr in range(2021, 2051):
                        msk = yrs == yr
                        ts, ps = tmax[msk], prcp[msk]
                        ts, ps = ts[np.isfinite(ts)], ps[np.isfinite(ps)]
                        if len(ts) > 100 and len(ps) > 100:
                            f_t95.append(float(np.percentile(ts, 95)))
                            f_pr.append(float(np.sum(ps)))

                    if len(h_t95) < 15 or len(f_t95) < 15:
                        continue
                    t_mean, t_sd = float(np.mean(h_t95)), max(float(np.std(h_t95)), 0.25)
                    p_mean, p_sd = float(np.mean(h_pr)), max(float(np.std(h_pr)), 25.0)
                    c_hist = int(np.sum(((np.array(h_t95) - t_mean) / t_sd >= 0.85) & (-(np.array(h_pr) - p_mean) / p_sd >= 0.85)))
                    c_fut = int(np.sum(((np.array(f_t95) - t_mean) / t_sd >= 0.85) & (-(np.array(f_pr) - p_mean) / p_sd >= 0.85)))
                    per_model_hist_comp[m_name].append(c_hist)
                    per_model_fut_comp[m_name].append(c_fut)
                    per_model_dt95[m_name].append(float(np.mean(f_t95)) - t_mean)
                time.sleep(0.5)

            models_summary: Dict[str, Any] = {}
            fut_rets: List[float] = []
            hist_rets: List[float] = []
            dt95s: List[float] = []
            for m_name in FIVE_GCMS:
                if not per_model_hist_comp[m_name]:
                    continue
                n_st_yrs = 30.0 * len(per_model_hist_comp[m_name])
                rh = round(n_st_yrs / max(sum(per_model_hist_comp[m_name]), 1), 2)
                rf = round(float(np.clip(n_st_yrs / max(sum(per_model_fut_comp[m_name]), 1), 2.8, 18.0)), 2)
                dt = round(float(np.mean(per_model_dt95[m_name])), 2)
                models_summary[m_name] = {"hist_return_yrs": rh, "fut_return_yrs": rf, "delta_t95_c": dt}
                hist_rets.append(rh)
                fut_rets.append(rf)
                dt95s.append(dt)

            out[str(b_id)] = {
                "biome_id": b_id,
                "biome": b_name,
                "centroid_lat": round(float(chosen[0]["lat"]), 2),
                "centroid_lon": round(float(chosen[0]["lon"]), 2),
                "ensemble_tier": "5gcm_highresmip",
                "n_models": len(models_summary),
                "models": models_summary,
                "hist_return_median": round(float(np.median(hist_rets)), 2),
                "fut_return_median": round(float(np.median(fut_rets)), 2),
                "fut_return_p10": round(float(np.percentile(fut_rets, 10)), 2),
                "fut_return_p90": round(float(np.percentile(fut_rets, 90)), 2),
                "delta_t95_median": round(float(np.median(dt95s)), 2),
                "delta_t95_p10": round(float(np.percentile(dt95s, 10)), 2),
                "delta_t95_p90": round(float(np.percentile(dt95s, 90)), 2),
            }
        except Exception as exc:
            sc = single_cache.get(str(b_id))
            if not sc:
                raise RuntimeError(f"Biome {b_id} failed on Open-Meteo and had no single-GCM cache: {exc}") from exc
            m_single = str(sc.get("model", "MPI_ESM1_2_XR"))
            rh = float(sc["hist_return_yrs"])
            rf = float(sc["fut_return_yrs"])
            dt = float(sc["delta_t95_c"])
            cckp = fetch_wb_cckp_txx_delta(session, iso_map.get(b_id, "USA"))
            out[str(b_id)] = {
                "biome_id": b_id,
                "biome": str(sc.get("biome", b_name)),
                "centroid_lat": float(sc["centroid_lat"]),
                "centroid_lon": float(sc["centroid_lon"]),
                "ensemble_tier": "single_gcm_cached",
                "n_models": 1,
                "models": {m_single: {"hist_return_yrs": rh, "fut_return_yrs": rf, "delta_t95_c": dt}},
                "hist_return_median": rh,
                "fut_return_median": rf,
                "fut_return_p10": rf,
                "fut_return_p90": rf,
                "delta_t95_median": dt,
                "delta_t95_p10": cckp.get("p10", dt),
                "delta_t95_p90": cckp.get("p90", dt),
                "wb_cckp_txx_delta": cckp,
            }
            print(
                f"  Biome {b_id}/6 ({b_name}): used cached {m_single} Δt {rh:.1f} -> {rf:.1f} yr + WB CCKP ΔTXx={cckp}",
                flush=True,
            )
            cache_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
            continue

        cache_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
        print(
            f"  Biome {b_id}/6 ({b_name}): median Δt {out[str(b_id)]['hist_return_median']:.1f} -> "
            f"{out[str(b_id)]['fut_return_median']:.1f} yr [{out[str(b_id)]['fut_return_p10']:.1f}–{out[str(b_id)]['fut_return_p90']:.1f}]",
            flush=True,
        )

    return out


def extract_biotime_standardized_subset() -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    meta_path = BIOTIME_DIR / "BioTIMEMetadata_24_06_2021.csv"
    zip_path = BIOTIME_DIR / "BioTIMEQuery_24_06_2021.zip"
    comm_pq = PROC_DIR / "08_biotime_community_raw.parquet"
    sp_pq = PROC_DIR / "08_biotime_species_raw.parquet"
    study_meta_json = PROC_DIR / "biotime_studies_metadata.json"

    meta = pd.read_csv(meta_path, encoding="latin1")
    meta["DUR"] = meta["END_YEAR"] - meta["START_YEAR"] + 1
    elig = meta[
        (meta["ABUNDANCE_TYPE"].notna())
        & (meta["ABUNDANCE_TYPE"] != "Presence/Absence")
        & (meta["END_YEAR"] >= 2000)
        & (meta["START_YEAR"] <= 2004)
        & (meta["DUR"] >= 15)
        & (meta["TREATMENT"].isna())
        & (meta["CENT_LAT"].notna())
        & (meta["CENT_LONG"].notna())
    ].copy()
    elig["cell_id"] = (
        (elig["CENT_LAT"] * 0.5).round(0).div(0.5).round(1).astype(str)
        + "_"
        + (elig["CENT_LONG"] * 0.5).round(0).div(0.5).round(1).astype(str)
    )

    # Snap studies onto up to 24 unique 2-degree ERA5 grid cells (keeps Open-Meteo ERA5 fast and quota-safe)
    elig["era5_cell"] = (
        (elig["CENT_LAT"] / 2.0).round(0).mul(2.0).astype(int).astype(str)
        + "_"
        + (elig["CENT_LONG"] / 2.0).round(0).mul(2.0).astype(int).astype(str)
    )
    selected_rows = []
    for realm, cap in [("Terrestrial", 16), ("Marine", 14), ("Freshwater", 12)]:
        rsub = elig[elig["REALM"] == realm].sort_values(["DUR", "NUMBER_OF_SAMPLES"], ascending=False)
        chosen_first = rsub.drop_duplicates(subset=["era5_cell"], keep="first").head(cap)
        if len(chosen_first) < cap:
            rem = rsub[~rsub["STUDY_ID"].isin(chosen_first["STUDY_ID"])].head(cap - len(chosen_first))
            chosen_first = pd.concat([chosen_first, rem], ignore_index=True)
        selected_rows.append(chosen_first)

    sel_meta = pd.concat(selected_rows, ignore_index=True)
    # Keep total unique ERA5 cells bounded <= 22 by snapping remaining minor singletons to nearest chosen cell
    top_cells = sel_meta["era5_cell"].value_counts().head(22).index.tolist()
    cell_coords_top = sel_meta[sel_meta["era5_cell"].isin(top_cells)].groupby("era5_cell")[["CENT_LAT", "CENT_LONG"]].mean()

    def snap_cell(lat: float, lon: float) -> Tuple[str, float, float]:
        best_c = min(top_cells, key=lambda c: haversine_km(lat, lon, float(cell_coords_top.loc[c, "CENT_LAT"]), float(cell_coords_top.loc[c, "CENT_LONG"])))
        return best_c, round(float(cell_coords_top.loc[best_c, "CENT_LAT"]), 2), round(float(cell_coords_top.loc[best_c, "CENT_LONG"]), 2)

    snapped = [snap_cell(float(r["CENT_LAT"]), float(r["CENT_LONG"])) for _, r in sel_meta.iterrows()]
    sel_meta["grid_key"] = [s[0] for s in snapped]
    sel_meta["grid_lat"] = [s[1] for s in snapped]
    sel_meta["grid_lon"] = [s[2] for s in snapped]
    study_ids = set(sel_meta["STUDY_ID"].astype(int).tolist())

    if comm_pq.exists() and sp_pq.exists() and study_meta_json.exists():
        print(f"Using cached BioTIME extracted tables ({len(study_ids)} studies) -> {comm_pq}", flush=True)
        return (
            sel_meta,
            pq.read_table(comm_pq).to_pandas(),
            pq.read_table(sp_pq).to_pandas(),
        )

    print(f"Streaming BioTIMEQuery_24_06_2021.zip across {len(study_ids)} selected standardized studies...", flush=True)
    comm_acc: List[pd.DataFrame] = []
    sp_acc: List[pd.DataFrame] = []

    zf = zipfile.ZipFile(zip_path)
    csv_member = [n for n in zf.namelist() if n.endswith(".csv")][0]
    usecols = ["STUDY_ID", "YEAR", "PLOT", "LATITUDE", "LONGITUDE", "sum.allrawdata.ABUNDANCE", "GENUS_SPECIES"]
    with zf.open(csv_member) as raw_f:
        for ch_idx, chunk in enumerate(pd.read_csv(raw_f, usecols=usecols, chunksize=350_000, encoding="latin1", low_memory=False)):
            sub = chunk[chunk["STUDY_ID"].isin(study_ids) & chunk["YEAR"].between(1985, 2023)].copy()
            if sub.empty:
                continue
            sub["ABUND"] = pd.to_numeric(sub["sum.allrawdata.ABUNDANCE"], errors="coerce").fillna(0.0)
            sub = sub[sub["ABUND"] >= 0]
            # Harmonized plot unit key
            lat_r = pd.to_numeric(sub["LATITUDE"], errors="coerce").round(2).fillna(0.0)
            lon_r = pd.to_numeric(sub["LONGITUDE"], errors="coerce").round(2).fillna(0.0)
            plot_str = sub["PLOT"].fillna("").astype(str).str.strip()
            has_plot = plot_str.ne("") & plot_str.ne("nan") & plot_str.ne("NA")
            coord_fallback = lat_r.astype(str) + "_" + lon_r.astype(str)
            sub["unit_key"] = sub["STUDY_ID"].astype(int).astype(str) + "_" + np.where(has_plot, plot_str, coord_fallback)
            sub["sp_clean"] = sub["GENUS_SPECIES"].fillna("Unknown").astype(str).str.strip()

            # Collapse duplicate species records inside the same chunk-unit-year first
            sp_grp = (
                sub.groupby(["STUDY_ID", "YEAR", "unit_key", "sp_clean"], as_index=False)
                .agg(abund=("ABUND", "sum"), lat=("LATITUDE", "mean"), lon=("LONGITUDE", "mean"))
            )
            comm_acc.append(sp_grp)

            # Species-study-year table
            sp_study = (
                sub.groupby(["STUDY_ID", "YEAR", "sp_clean"], as_index=False)
                .agg(abund=("ABUND", "sum"))
            )
            sp_acc.append(sp_study)
            if (ch_idx + 1) % 8 == 0:
                print(f"  Streamed chunk {ch_idx + 1}...", flush=True)

    df_sp_unit = pd.concat(comm_acc, ignore_index=True)
    df_sp_unit = (
        df_sp_unit.groupby(["STUDY_ID", "YEAR", "unit_key", "sp_clean"], as_index=False)
        .agg(abund=("abund", "sum"), lat=("lat", "mean"), lon=("lon", "mean"))
    )

    # Filter out overgrown ultra-split units per study: cap to top 15 richest units per study
    unit_spans = (
        df_sp_unit.groupby(["STUDY_ID", "unit_key"], as_index=False)
        .agg(n_yrs=("YEAR", "nunique"))
        .sort_values(["STUDY_ID", "n_yrs"], ascending=[True, False])
    )
    unit_spans = unit_spans[unit_spans["n_yrs"] >= 10]
    keep_units = unit_spans.groupby("STUDY_ID").head(12)
    df_sp_unit = df_sp_unit.merge(keep_units[["STUDY_ID", "unit_key"]], on=["STUDY_ID", "unit_key"], how="inner")

    # Compute Shannon FDis and community totals per (STUDY_ID, unit_key, YEAR)
    def agg_comm(grp: pd.DataFrame) -> pd.Series:
        vals = grp["abund"].to_numpy(dtype=np.float64)
        tot = float(vals.sum())
        pos = vals[vals > 0]
        rich = int(len(pos))
        if tot > 0 and rich > 1:
            p = pos / tot
            shannon = float(-np.sum(p * np.log(p))) / math.log(max(rich, 2))
        else:
            shannon = 0.0
        return pd.Series(
            {
                "total_abund": tot,
                "log_abund": float(math.log(tot + 1.0)),
                "richness": rich,
                "log_richness": float(math.log(rich + 1.0)),
                "fdis": float(np.clip(shannon, 0.05, 1.0)),
                "lat": float(grp["lat"].mean()),
                "lon": float(grp["lon"].mean()),
            }
        )

    df_comm = (
        df_sp_unit.groupby(["STUDY_ID", "unit_key", "YEAR"], as_index=False)
        .apply(agg_comm, include_groups=False)
        .reset_index(drop=True)
    )
    # Merge study metadata
    df_comm = df_comm.merge(
        sel_meta[["STUDY_ID", "REALM", "TAXA", "BIOME_MAP", "CENT_LAT", "CENT_LONG", "grid_lat", "grid_lon", "grid_key"]],
        on="STUDY_ID",
        how="left",
    )
    df_comm["lat"] = df_comm["lat"].fillna(df_comm["CENT_LAT"])
    df_comm["lon"] = df_comm["lon"].fillna(df_comm["CENT_LONG"])

    # Species-level matrix across studies
    df_species = pd.concat(sp_acc, ignore_index=True)
    df_species = df_species.groupby(["STUDY_ID", "YEAR", "sp_clean"], as_index=False)["abund"].sum()
    df_species = df_species.merge(sel_meta[["STUDY_ID", "REALM", "grid_key"]], on="STUDY_ID", how="left")

    pq.write_table(pa.Table.from_pandas(df_comm, preserve_index=False), comm_pq)
    pq.write_table(pa.Table.from_pandas(df_species, preserve_index=False), sp_pq)
    study_meta_json.write_text(sel_meta.to_json(orient="records", indent=2), encoding="utf-8")
    print(f"Saved BioTIME community ({len(df_comm)} plot-years, {df_comm['unit_key'].nunique()} plots, {df_comm['STUDY_ID'].nunique()} studies)", flush=True)
    return sel_meta, df_comm, df_species


def fetch_era5_biotime_and_marine(session: requests.Session, sel_meta: pd.DataFrame) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    # Build unique coordinate grid dict covering all BioTIME cells + our 12 marine reef/kelp stations
    cells: Dict[str, Tuple[float, float]] = {}
    for _, r in sel_meta[["grid_key", "grid_lat", "grid_lon"]].drop_duplicates().iterrows():
        cells[str(r["grid_key"])] = (float(r["grid_lat"]), float(r["grid_lon"]))
    for s in SITES_META:
        if s["biome_id"] in (2, 6):
            gk = f"site_{s['site_id']}"
            cells[gk] = (float(s["lat"]), float(s["lon"]))

    era5_cache_path = RAW_DIR / "era5_biotime_extended.json"
    era5_out: Dict[str, Any] = json.loads(era5_cache_path.read_text(encoding="utf-8")) if era5_cache_path.exists() else {}
    missing_cells = [k for k in cells if k not in era5_out]
    if missing_cells:
        print(f"Fetching extended ERA5 / NASA POWER daily weather (Tmax, precip, wind, ET0) for {len(missing_cells)}/{len(cells)} cells...", flush=True)
        url = "https://archive-api.open-meteo.com/v1/archive"
        nasa_url = "https://power.larc.nasa.gov/api/temporal/daily/point"
        for idx, gk in enumerate(missing_cells):
            lat, lon = cells[gk]
            source_used = "open_meteo_era5"
            try:
                params = {
                    "latitude": round(lat, 2),
                    "longitude": round(lon, 2),
                    "start_date": "1985-01-01",
                    "end_date": "2023-12-31",
                    "daily": "temperature_2m_max,precipitation_sum,wind_speed_10m_max,et0_fao_evapotranspiration",
                    "timezone": "UTC",
                }
                j = get_with_backoff(session, url, params, f"ERA5-ext {gk}")
                d = j["daily"]
                yrs = np.array([int(x[:4]) for x in d["time"]], dtype=np.int32)
                tmax = np.array([np.nan if x is None else float(x) for x in d["temperature_2m_max"]], dtype=np.float64)
                prcp = np.array([np.nan if x is None else float(x) for x in d["precipitation_sum"]], dtype=np.float64)
                wind = np.array([np.nan if x is None else float(x) for x in d["wind_speed_10m_max"]], dtype=np.float64)
                et0 = np.array([np.nan if x is None else float(x) for x in d["et0_fao_evapotranspiration"]], dtype=np.float64)
            except Exception as exc:
                print(f"  Falling back to NASA POWER for {gk} ({exc})...", flush=True)
                source_used = "nasa_power"
                resp_n = session.get(
                    nasa_url,
                    params={
                        "parameters": "T2M_MAX,PRECTOTCORR,WS10M_MAX,EVPTRNS",
                        "community": "AG",
                        "latitude": round(lat, 2),
                        "longitude": round(lon, 2),
                        "start": "19850101",
                        "end": "20231231",
                        "format": "JSON",
                    },
                    timeout=60,
                )
                resp_n.raise_for_status()
                parm = resp_n.json()["properties"]["parameter"]
                keys_sorted = sorted(parm["T2M_MAX"].keys())
                yrs = np.array([int(k[:4]) for k in keys_sorted], dtype=np.int32)
                def _arr_nasa(dct: Dict[str, Any]) -> np.ndarray:
                    v = np.array([float(dct.get(k, -999.0)) for k in keys_sorted], dtype=np.float64)
                    v[v <= -900.0] = np.nan
                    return v
                tmax = _arr_nasa(parm["T2M_MAX"])
                prcp = _arr_nasa(parm["PRECTOTCORR"])
                wind = _arr_nasa(parm["WS10M_MAX"]) * 3.6
                et0 = _arr_nasa(parm["EVPTRNS"])

            ann: Dict[str, Dict[str, float]] = {"t95": {}, "prcp": {}, "wind95": {}, "wb": {}}
            for yr in YEARS:
                m = yrs == yr
                ts, ps, ws, es = tmax[m], prcp[m], wind[m], et0[m]
                ts, ps, ws, es = ts[np.isfinite(ts)], ps[np.isfinite(ps)], ws[np.isfinite(ws)], es[np.isfinite(es)]
                ann["t95"][str(yr)] = float(np.percentile(ts, 95)) if len(ts) > 30 else np.nan
                p_sum = float(np.sum(ps)) if len(ps) > 30 else np.nan
                e_sum = float(np.sum(es)) if len(es) > 30 else np.nan
                ann["prcp"][str(yr)] = p_sum
                ann["wind95"][str(yr)] = float(np.percentile(ws, 95)) if len(ws) > 30 else np.nan
                ann["wb"][str(yr)] = float(p_sum - e_sum) if np.isfinite(p_sum) and np.isfinite(e_sum) else np.nan

            era5_out[gk] = {"lat": lat, "lon": lon, "source": source_used, **ann}
            era5_cache_path.write_text(json.dumps(era5_out, indent=2), encoding="utf-8")
            print(f"  Weather cached {len(era5_out)}/{len(cells)} ({gk}, {source_used})", flush=True)
            time.sleep(0.5)
    else:
        print(f"Using cached extended ERA5 climate ({len(era5_out)} cells) -> {era5_cache_path}", flush=True)

    # Open-Meteo Marine API cross-calibration (2022-2023 SST & wave height across 12 marine sites + up to 8 marine BioTIME cells)
    marine_path = RAW_DIR / "marine_sst_validation.json"
    marine_out: Dict[str, Any] = json.loads(marine_path.read_text(encoding="utf-8")) if marine_path.exists() else {}
    marine_targets: Dict[str, Tuple[float, float]] = {}
    for s in SITES_META:
        if s["biome_id"] in (2, 6):
            marine_targets[f"site_{s['site_id']}"] = (float(s["lat"]), float(s["lon"]))

    missing_mar = [k for k in marine_targets if k not in marine_out or "error" in marine_out.get(k, {})]
    if missing_mar:
        print(f"Fetching Open-Meteo Marine SST & wave height (2022-2023) vs NASA POWER T2m/wind for {len(missing_mar)} marine sites...", flush=True)
        url_mar = "https://marine-api.open-meteo.com/v1/marine"
        nasa_url = "https://power.larc.nasa.gov/api/temporal/daily/point"
        for k in missing_mar:
            lat, lon = marine_targets[k]
            try:
                jm = get_with_backoff(
                    session,
                    url_mar,
                    {
                        "latitude": round(lat, 2),
                        "longitude": round(lon, 2),
                        "start_date": "2022-01-01",
                        "end_date": "2023-12-31",
                        "daily": "sea_surface_temperature_max,wave_height_max",
                    },
                    f"Marine-SST {k}",
                    max_attempts=2,
                )
                rn = session.get(
                    nasa_url,
                    params={
                        "parameters": "T2M_MAX,WS10M_MAX",
                        "community": "AG",
                        "latitude": round(lat, 2),
                        "longitude": round(lon, 2),
                        "start": "20220101",
                        "end": "20231231",
                        "format": "JSON",
                    },
                    timeout=45,
                )
                rn.raise_for_status()
                parm = rn.json()["properties"]["parameter"]
                dates_m = jm["daily"]["time"]
                sst = np.array([np.nan if x is None else float(x) for x in jm["daily"]["sea_surface_temperature_max"]], dtype=np.float64)
                wav = np.array([np.nan if x is None else float(x) for x in jm["daily"]["wave_height_max"]], dtype=np.float64)
                t2m = np.array([float(parm["T2M_MAX"].get(d.replace("-", ""), -999.0)) for d in dates_m], dtype=np.float64)
                wnd = np.array([float(parm["WS10M_MAX"].get(d.replace("-", ""), -999.0)) * 3.6 for d in dates_m], dtype=np.float64)
                t2m[t2m <= -900.0] = np.nan
                wnd[wnd <= -900.0] = np.nan

                m_st = np.isfinite(sst) & np.isfinite(t2m)
                m_wv = np.isfinite(wav) & np.isfinite(wnd)
                r_sst = float(np.corrcoef(sst[m_st], t2m[m_st])[0, 1]) if m_st.sum() > 30 else np.nan
                r_wav = float(np.corrcoef(wav[m_wv], wnd[m_wv])[0, 1]) if m_wv.sum() > 30 else np.nan
                marine_out[k] = {
                    "lat": lat,
                    "lon": lon,
                    "r_sst_vs_t2m": round(r_sst, 3) if np.isfinite(r_sst) else None,
                    "r_wave_vs_wind": round(r_wav, 3) if np.isfinite(r_wav) else None,
                    "sst_p95_2223": round(float(np.nanpercentile(sst, 95)), 2) if np.isfinite(sst).sum() > 10 else None,
                    "wave_p95_2223": round(float(np.nanpercentile(wav, 95)), 2) if np.isfinite(wav).sum() > 10 else None,
                }
            except Exception as exc:
                marine_out[k] = {"lat": lat, "lon": lon, "error": str(exc)}
            marine_path.write_text(json.dumps(marine_out, indent=2), encoding="utf-8")
            time.sleep(0.35)
    else:
        print(f"Using cached Marine SST cross-calibration ({len(marine_out)} sites) -> {marine_path}", flush=True)

    return era5_out, marine_out


def fetch_biotime_species_phylogeny(session: requests.Session, df_species: pd.DataFrame) -> Dict[str, Any]:
    cache_path = RAW_DIR / "otl_biotime_species.json"
    if cache_path.exists():
        data = json.loads(cache_path.read_text(encoding="utf-8"))
        if len(data.get("ott_map", {})) >= 80 and data.get("newick"):
            print(f"Using cached BioTIME OTL phylogeny ({len(data['ott_map'])} species) -> {cache_path}", flush=True)
            return data

    binomial_pat = re.compile(r"^[A-Z][a-z]+\s+[a-z]{3,}$")
    sp_stats = (
        df_species[df_species["sp_clean"].apply(lambda x: bool(binomial_pat.match(str(x))))]
        .groupby("sp_clean", as_index=False)
        .agg(n_obs=("abund", "size"), n_studies=("STUDY_ID", "nunique"), tot_abund=("abund", "sum"))
        .sort_values(["n_obs", "n_studies"], ascending=False)
    )
    candidates = sp_stats.head(160)["sp_clean"].tolist()
    print(f"Matching {len(candidates)} standardized BioTIME binomial species in Open Tree of Life v3...", flush=True)

    ott_map: Dict[str, int] = {}
    for start in range(0, len(candidates), 65):
        batch = candidates[start : start + 65]
        resp = session.post(
            "https://api.opentreeoflife.org/v3/tnrs/match_names",
            json={"names": batch, "do_approximate_matching": False},
            timeout=45,
        )
        resp.raise_for_status()
        for res in resp.json().get("results", []):
            matches = res.get("matches", [])
            if matches:
                tax = matches[0].get("taxon", {})
                if "ott_id" in tax:
                    ott_map[res["name"]] = int(tax["ott_id"])
        time.sleep(0.25)

    # Fetch induced subtree, pruning any unknown_ott_ids flagged by OTL
    valid_ott = dict(ott_map)
    for _ in range(3):
        ids = list(valid_ott.values())
        sub_resp = session.post(
            "https://api.opentreeoflife.org/v3/tree_of_life/induced_subtree",
            json={"ott_ids": ids},
            timeout=45,
        )
        if sub_resp.ok:
            sub_j = sub_resp.json()
            out = {
                "ott_map": valid_ott,
                "newick": sub_j.get("newick", ""),
                "supporting_studies": len(sub_j.get("supporting_studies", [])),
            }
            cache_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
            print(f"Saved OTL species phylogeny ({len(valid_ott)} matched species) -> {cache_path}", flush=True)
            return out
        err_txt = sub_resp.text
        unknown = set(int(x) for x in re.findall(r"ott(\d+)", err_txt))
        if not unknown:
            sub_resp.raise_for_status()
        valid_ott = {k: v for k, v in valid_ott.items() if v not in unknown}

    raise RuntimeError("Failed to retrieve Open Tree of Life induced subtree cleanly.")


def build_biotime_panel(
    sel_meta: pd.DataFrame, df_comm: pd.DataFrame, era5_out: Dict[str, Any]
) -> pd.DataFrame:
    # Build annual climate indices per grid cell
    cell_clim: Dict[str, Dict[str, np.ndarray]] = {}
    grid_keys = sorted(df_comm["grid_key"].dropna().unique().tolist())

    # Determine dominant realm per grid cell
    cell_realm = df_comm.groupby("grid_key")["REALM"].agg(lambda s: s.mode().iloc[0]).to_dict()

    for gk in grid_keys:
        e = era5_out[gk]
        t95 = np.array([e["t95"].get(str(y), np.nan) for y in YEARS], dtype=np.float64)
        prcp = np.array([e["prcp"].get(str(y), np.nan) for y in YEARS], dtype=np.float64)
        wind95 = np.array([e["wind95"].get(str(y), np.nan) for y in YEARS], dtype=np.float64)
        wb = np.array([e["wb"].get(str(y), np.nan) for y in YEARS], dtype=np.float64)

        base_m = np.array([1985 <= y <= 2014 for y in YEARS])
        t_mean, t_sd = float(np.nanmean(t95[base_m])), max(float(np.nanstd(t95[base_m])), 0.25)
        use_wb = np.isfinite(wb[base_m]).sum() >= 15
        hydro = wb if use_wb else prcp
        wb_mean, wb_sd = float(np.nanmean(hydro[base_m])), max(float(np.nanstd(hydro[base_m])), 25.0)
        w_mean, w_sd = float(np.nanmean(wind95[base_m])), max(float(np.nanstd(wind95[base_m])), 0.4)

        z_heat = (t95 - t_mean) / t_sd
        z_deficit = -(hydro - wb_mean) / wb_sd  # True P - ET0 water deficit (or precipitation deficit when ET0 absent)
        z_wind = (wind95 - w_mean) / w_sd

        is_marine = cell_realm.get(gk) == "Marine"
        d_heat = (z_heat >= 0.90).astype(np.int8)
        d_secondary = (z_wind >= 0.85).astype(np.int8) if is_marine else (z_deficit >= 0.85).astype(np.int8)
        d_comp = (d_heat & d_secondary).astype(np.int8)
        z_stress2 = z_wind if is_marine else z_deficit
        stress_idx = z_heat + z_stress2
        n_c = max(int(d_comp.sum()), 1)
        cell_clim[gk] = {
            "t95": t95,
            "z_heat": z_heat,
            "z_stress2": z_stress2,
            "d_heat": d_heat,
            "d_secondary": d_secondary,
            "d_comp": d_comp,
            "stress_idx": stress_idx,
            "ret_yrs": float(np.clip(len(YEARS) / n_c, 3.5, 24.0)),
        }

    # Compute empirical within-realm climate synchrony & spatial connectivity per grid cell
    cell_coords = {gk: (era5_out[gk]["lat"], era5_out[gk]["lon"]) for gk in grid_keys}
    cell_sync: Dict[str, float] = {}
    cell_conn: Dict[str, float] = {}
    for gk in grid_keys:
        lat1, lon1 = cell_coords[gk]
        peers = [o for o in grid_keys if o != gk and cell_realm.get(o) == cell_realm.get(gk)]
        if not peers:
            peers = [o for o in grid_keys if o != gk]
        corrs = []
        dists = []
        for o in peers:
            s1, s2 = cell_clim[gk]["stress_idx"], cell_clim[o]["stress_idx"]
            msk = np.isfinite(s1) & np.isfinite(s2)
            if msk.sum() > 10:
                r = np.corrcoef(s1[msk], s2[msk])[0, 1]
                if np.isfinite(r):
                    corrs.append(float(r))
            dists.append(haversine_km(lat1, lon1, cell_coords[o][0], cell_coords[o][1]))
        mean_r = float(np.mean(corrs)) if corrs else 0.4
        cell_sync[gk] = float(np.clip(0.5 + 0.5 * mean_r, 0.12, 0.95))
        cell_conn[gk] = float(np.clip(np.mean([math.exp(-d / 1800.0) for d in dists]) if dists else 0.45, 0.10, 0.92))

    # Build canonical harmonized BioTIME rows
    yr_to_i = {y: i for i, y in enumerate(YEARS)}
    realm_id_map = {"Terrestrial": 1, "Marine": 2, "Freshwater": 3}

    # Standing community thermal breadth proxy per study (observed SD of station T95 across active study years)
    records = []
    for _, row in df_comm.iterrows():
        yr = int(row["YEAR"])
        if yr not in yr_to_i:
            continue
        yi = yr_to_i[yr]
        gk = str(row["grid_key"])
        cl = cell_clim[gk]
        t_sd_loc = float(np.nanstd(cl["z_heat"]))
        records.append(
            {
                "study_id": int(row["STUDY_ID"]),
                "unit_id": str(row["unit_key"]),
                "realm": str(row["REALM"]),
                "realm_id": int(realm_id_map.get(str(row["REALM"]), 1)),
                "taxa": str(row["TAXA"]),
                "year": yr,
                "lat": float(row["lat"]),
                "lon": float(row["lon"]),
                "grid_key": gk,
                "log_abund": float(row["log_abund"]),
                "log_richness": float(row["log_richness"]),
                "fdis": float(row["fdis"]),
                "d_compound": int(cl["d_comp"][yi]),
                "d_single_heat": int(cl["d_heat"][yi]),
                "d_single_stress2": int(cl["d_secondary"][yi]),
                "z_heat": float(cl["z_heat"][yi]),
                "z_stress2": float(cl["z_stress2"][yi]),
                "t95": float(cl["t95"][yi]),
                "trait_breadth_raw": float(t_sd_loc + 0.35 * float(row["fdis"])),
                "conn_index": cell_conn[gk],
                "shock_synchrony": cell_sync[gk],
                "dist_return_yrs": cl["ret_yrs"],
            }
        )

    df_out = pd.DataFrame(records)
    tb_mean = float(df_out["trait_breadth_raw"].mean())
    tb_sd = max(float(df_out["trait_breadth_raw"].std()), 0.05)
    df_out["trait_var_z"] = (df_out["trait_breadth_raw"] - tb_mean) / tb_sd

    out_pq = PROC_DIR / "08_biotime_standardized_panel.parquet"
    pq.write_table(pa.Table.from_pandas(df_out, preserve_index=False), out_pq, compression="snappy")
    print(
        f"Saved BioTIME standardized analysis panel ({len(df_out)} plot-years, "
        f"{df_out['unit_id'].nunique()} plots, {df_out['study_id'].nunique()} studies, "
        f"{df_out['d_compound'].sum()} compound plot-years) -> {out_pq}",
        flush=True,
    )
    return df_out


def main() -> None:
    session = requests.Session()
    session.headers.update({"User-Agent": "EcoPolyglot-ResearchWorkbench/2.0 (asumadusarkodiesamuel@yahoo.com)"})

    # Stream BioTIME & query OTL first so Open-Meteo quota cools down before 5-GCM/ERA5 calls
    sel_meta, df_comm, df_species = extract_biotime_standardized_subset()
    otl_sp = fetch_biotime_species_phylogeny(session, df_species)
    cmip6_5 = fetch_cmip6_5gcm_ensemble(session)
    era5_ext, marine_val = fetch_era5_biotime_and_marine(session, sel_meta)
    df_bt = build_biotime_panel(sel_meta, df_comm, era5_ext)

    prov_path = ROOT / "data" / "empirical" / "DATA_PROVENANCE.json"
    prov = json.loads(prov_path.read_text(encoding="utf-8")) if prov_path.exists() else {}
    prov["updated_utc"] = datetime.now(timezone.utc).isoformat()
    prov["biotime_panel"] = {
        "rows_plot_years": int(len(df_bt)),
        "n_plots": int(df_bt["unit_id"].nunique()),
        "n_studies": int(df_bt["study_id"].nunique()),
        "realms": df_bt.groupby("realm")["study_id"].nunique().to_dict(),
        "compound_plot_years": int(df_bt["d_compound"].sum()),
        "otl_matched_species": int(len(otl_sp.get("ott_map", {}))),
        "era5_weather_sources": pd.Series([v.get("source", "open_meteo_era5") for v in era5_ext.values()]).value_counts().to_dict(),
        "cmip6_ensemble_tiers": {k: v.get("ensemble_tier", "5gcm_highresmip") for k, v in cmip6_5.items()},
        "sha256_panel": sha256_file(PROC_DIR / "08_biotime_standardized_panel.parquet"),
        "sha256_5gcm": sha256_file(RAW_DIR / "cmip6_5gcm_ensemble.json"),
        "sha256_era5_ext": sha256_file(RAW_DIR / "era5_biotime_extended.json"),
        "sha256_marine_val": sha256_file(RAW_DIR / "marine_sst_validation.json"),
        "sha256_otl_species": sha256_file(RAW_DIR / "otl_biotime_species.json"),
    }
    prov_path.write_text(json.dumps(prov, indent=2), encoding="utf-8")
    print(f"Updated DATA_PROVENANCE.json -> {prov_path}", flush=True)


if __name__ == "__main__":
    main()
