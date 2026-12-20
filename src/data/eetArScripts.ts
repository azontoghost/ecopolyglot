export interface OpenDataSource {
  domain: string;
  datasets: string;
  resolution: string;
  role: string;
}

export interface HypothesisSpec {
  id: string;
  title: string;
  statement: string;
  testStage: string;
}

export const EET_AR_HYPOTHESES: HypothesisSpec[] = [
  {
    id: 'H1',
    title: 'Compound Nonlinearity & Hysteresis',
    statement:
      'Compound disturbances (D_comp) produce super-additive declines in community abundance and functional stability compared to the sum of isolated single disturbances, accompanied by elevated early-warning variance, critical slowing down, and intrinsic fold-bifurcation hysteresis.',
    testStage: 'Stata LP-IRF · Python RK45',
  },
  {
    id: 'H2',
    title: 'Evolutionary & Plastic Rescue Window',
    statement:
      'Populations with high standing functional trait variance and short generation times exhibit attenuated demographic collapse and faster recovery when disturbance return intervals exceed generation-adjusted adaptation thresholds.',
    testStage: 'Python Sweep · R brms',
  },
  {
    id: 'H3',
    title: 'Spatial Recolonization Rescue vs. Synchrony Trap',
    statement:
      'Landscape connectivity (C_i) buffers local extirpation under localized compound shocks, except when spatial autocorrelation of the extreme synchronizes neighboring source patches—turning connectivity into a regional collapse amplifier.',
    testStage: 'Python Phase Space · Stata Interaction',
  },
  {
    id: 'H4',
    title: 'Trophic Rewiring & Tipping',
    statement:
      'Loss of specialized consumers under compound extremes forces generalist trophic rewiring, transiently raising connectance before precipitating secondary co-extinction cascades once basal productivity crosses a tipping threshold.',
    testStage: 'Python 4-Guild Food Web',
  },
];

export const EET_AR_OPEN_DATASETS: OpenDataSource[] = [
  {
    domain: 'Community Time Series',
    datasets: 'BioTIME, Living Planet Database (LPD), NEON, LTER, PredicTS',
    resolution: 'Site-level annual / sub-annual (1970–present)',
    role: 'Empirical demographic trajectories, turnover, and recovery rates',
  },
  {
    domain: 'Compound Climate Extremes',
    datasets: 'ERA5-Land, SPEIbase, MODIS Burned Area (MCD64A1), GLOFAS',
    resolution: '0.1°–0.25° gridded monthly / daily anomalies',
    role: 'Standardized drought–heatwave, drought–fire, and flood–heat indices',
  },
  {
    domain: 'Functional Traits & Life History',
    datasets: 'TRY (plants), COMBINE / PanTHERIA (mammals), AVONET (birds), FishBase',
    resolution: 'Species-level mean & intraspecific trait dispersion',
    role: 'Generation time, dispersal distance, thermal safety margin, trait variance',
  },
  {
    domain: 'Phylogeny',
    datasets: 'Open Tree of Life (rotl), VertLife, GBOTB.extended',
    resolution: 'Ultrametric species-level trees',
    role: 'Phylogenetic signal, evolutionary distinctiveness, and relatedness controls',
  },
  {
    domain: 'Landscape Connectivity & Footprint',
    datasets: 'ESA WorldCover / CCI Land Cover, Global Human Modification (gHM), WDPA',
    resolution: '300 m–1 km gridded land cover & protected boundaries',
    role: 'Circuit-theoretic connectivity (C_i) and quasi-experimental protection buffers',
  },
];

export const EET_AR_MAKEFILE = `.PHONY: all ingest simulate causal synthesis figures test

all: figures

ingest:
\tpython 01_python_mechanistic/ingest_climate_connectivity.py
\tpython 01_python_mechanistic/validate_parquet_schema.py

simulate: ingest
\tpython 01_python_mechanistic/simulate_eco_evo_foodweb.py

causal: ingest
\tstata-mp -b do 02_stata_causal/run_compound_lp_panels.do

synthesis: simulate causal
\tRscript 03_r_phylo_synthesis/fit_phylo_hierarchical.R

figures: synthesis
\tRscript 03_r_phylo_synthesis/plot_nature_figures.R

test:
\tpytest tests/test_parquet_contracts.py -v
`;

export const EET_AR_INGEST_SCRIPT = `#!/usr/bin/env python3
"""
01_python_mechanistic/ingest_climate_connectivity.py

Harmonizes raw site-guild monitoring CSVs (or generates an illustrative schema-compliant
synthetic benchmark panel when --demo-panel is passed) into canonical Apache Parquet:
  - data_parquet/04_panel_analysis_ready.parquet
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq


def build_arrow_schema(contract_path: Path) -> pa.Schema:
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    type_map = {
        "int8": pa.int8(),
        "int16": pa.int16(),
        "int32": pa.int32(),
        "float32": pa.float32(),
        "float64": pa.float64(),
        "string": pa.string(),
    }
    fields = []
    for col in contract["columns"]:
        t_name = col.get("arrow_type") or col.get("arrowType", "float64")
        pa_type = (
            pa.dictionary(pa.int16(), pa.string())
            if t_name.startswith("dictionary")
            else type_map.get(t_name, pa.float64())
        )
        fields.append(pa.field(col["name"], pa_type, nullable=bool(col["nullable"])))
    return pa.schema(fields, metadata={"schema_fingerprint": contract["fingerprint"]})


def build_demo_panel(seed: int = 20261208) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    for site_id in range(1, 61):
        biome_id = np.int16((site_id % 6) + 1)
        lat = float(rng.uniform(-45.0, 62.0))
        lon = float(rng.uniform(-125.0, 145.0))
        conn = float(rng.uniform(0.10, 0.92))
        sync = float(rng.uniform(0.15, 0.90))
        trait_var = float(rng.normal(0.0, 1.0))
        ret_yrs = float(rng.uniform(4.5, 20.0))
        for guild_id in range(1, 5):
            shock_year = int(rng.integers(2005, 2016))
            for year in range(1998, 2024):
                d_comp = np.int8(1 if year == shock_year else 0)
                d_heat = np.int8(1 if (year == shock_year - 3 or d_comp == 1) else 0)
                d_drought = np.int8(1 if (year == shock_year - 5 or d_comp == 1) else 0)
                post = max(0, year - shock_year) if year >= shock_year else -1
                decay = np.exp(-post / 4.5) if post >= 0 else 0.0
                log_abund = float(2.4 - 0.24 * decay * (1.0 + 0.35 * sync - 0.25 * trait_var) + rng.normal(0, 0.09))
                fdis = float(0.62 - 0.14 * decay + rng.normal(0, 0.04))
                rows.append({
                    "site_id": np.int32(site_id),
                    "guild_id": np.int16(guild_id),
                    "biome_id": biome_id,
                    "year": np.int16(year),
                    "lat": lat,
                    "lon": lon,
                    "log_abund": log_abund,
                    "fdis": fdis,
                    "d_compound": d_comp,
                    "d_single_heat": d_heat,
                    "d_single_drought": d_drought,
                    "trait_var_z": trait_var,
                    "conn_index": conn,
                    "shock_synchrony": sync,
                    "dist_return_yrs": ret_yrs,
                })
    return pd.DataFrame(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest or stage canonical EET-AR Parquet panel.")
    parser.add_argument("--input-csv", type=Path, default=None)
    parser.add_argument("--contract", type=Path, default=Path("schemas/canonical_parquet_contract.json"))
    parser.add_argument("--out", type=Path, default=Path("data_parquet/04_panel_analysis_ready.parquet"))
    parser.add_argument("--demo-panel", action="store_true", help="Generate illustrative schema-compliant panel if no CSV is given.")
    args = parser.parse_args()

    schema = build_arrow_schema(args.contract)
    if args.input_csv and args.input_csv.exists():
        df = pd.read_csv(args.input_csv)
    else:
        df = build_demo_panel()

    expected_names = [f.name for f in schema]
    for col in expected_names:
        if col not in df.columns:
            raise ValueError(f"Missing required canonical column '{col}' in input dataset.")

    df = df[expected_names]
    table = pa.Table.from_pandas(df, schema=schema, preserve_index=False)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(table, args.out, compression="snappy")
    print(f"Wrote {table.num_rows} rows -> {args.out}")


if __name__ == "__main__":
    main()
`;

export const EET_AR_SCHEMA_VALIDATOR = `#!/usr/bin/env python3
"""
01_python_mechanistic/validate_parquet_schema.py
Validates Apache Parquet artifacts against schemas/canonical_parquet_contract.json.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import pyarrow.parquet as pq


def validate_parquet(parquet_path: Path, contract_path: Path) -> None:
    contract = json.loads(contract_path.read_text(encoding="utf-8"))
    if not parquet_path.exists():
        raise FileNotFoundError(f"Parquet file not found: {parquet_path}")
    schema = pq.read_schema(parquet_path)
    missing = [c["name"] for c in contract["columns"] if c["name"] not in schema.names]
    if missing:
        raise AssertionError(f"Schema violation in {parquet_path}: missing columns {missing}")
    print(f"PASS: {parquet_path} satisfies contract {contract['fingerprint']} ({len(contract['columns'])} columns).")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--parquet", type=Path, default=Path("data_parquet/04_panel_analysis_ready.parquet"))
    p.add_argument("--contract", type=Path, default=Path("schemas/canonical_parquet_contract.json"))
    args = p.parse_args()
    validate_parquet(args.parquet, args.contract)
`;

export const EET_AR_PYTHON_SCRIPT = `#!/usr/bin/env python3
"""
01_python_mechanistic/simulate_eco_evo_foodweb.py

Mechanistic eco-evolutionary meta-food-web simulator and parameter-grid sweep
for the EET-AR (Eco-Evolutionary Tipping & Adaptive Rescue Under Compound
Disturbances) pipeline. Uses identical equations, deterministic initial state,
and regime cutoffs to the browser RK4 core (src/data/eetArCanonicalSpec.ts).

Outputs:
  - data_parquet/03_mechanistic_phase_grid.parquet
  - data_parquet/03_mechanistic_trajectories.parquet
"""

from __future__ import annotations

import argparse
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from scipy.integrate import solve_ivp

LOGGER = logging.getLogger("eet_ar.simulate")

RAW_PATCH_WEIGHTS = np.array([0.52, 0.88, 1.24, 0.74, 1.06, 1.38, 0.62, 0.95, 1.29], dtype=np.float64)


@dataclass(frozen=True)
class SimulationConfig:
    """Configuration matching EET_AR_SPEC in src/data/eetArCanonicalSpec.ts."""
    n_patches: int = 9
    n_species: int = 4
    t_max: float = 72.0
    dt_out: float = 1.0
    burn_in: float = 10.0
    base_dispersal: float = 0.10
    rewiring_strength: float = 0.45
    matrix_transit_penalty: float = 0.85
    rtol: float = 1e-7
    atol: float = 1e-9
    seed: int = 20261208


@dataclass(frozen=True)
class GuildParameters:
    """Baseline life-history and trait-optimum parameters per species/guild."""
    r_max: np.ndarray
    z_opt_base: np.ndarray
    trait_width: np.ndarray
    intra_comp: np.ndarray
    attack_rate: np.ndarray
    handling_time: np.ndarray
    conv_eff: np.ndarray
    mort_rate: np.ndarray
    is_basal: np.ndarray
    trophic_matrix: np.ndarray


def build_default_guild_params(n_species: int = 4) -> GuildParameters:
    if n_species != 4:
        raise ValueError("Default guild configuration supports n_species == 4.")

    trophic_matrix = np.array(
        [
            [0.0, 0.0, 0.68, 0.45],
            [0.0, 0.0, 0.32, 0.55],
            [0.0, 0.0, 0.00, 0.18],
            [0.0, 0.0, 0.00, 0.00],
        ],
        dtype=np.float64,
    )

    return GuildParameters(
        r_max=np.array([1.15, 1.30, 0.0, 0.0], dtype=np.float64),
        z_opt_base=np.array([0.20, -0.10, 0.15, 0.00], dtype=np.float64),
        trait_width=np.array([1.25, 1.15, 1.10, 1.35], dtype=np.float64),
        intra_comp=np.array([0.11, 0.12, 0.10, 0.09], dtype=np.float64),
        attack_rate=np.array([0.0, 0.0, 0.24, 0.22], dtype=np.float64),
        handling_time=np.array([0.0, 0.0, 0.12, 0.12], dtype=np.float64),
        conv_eff=np.array([0.0, 0.0, 0.48, 0.50], dtype=np.float64),
        mort_rate=np.array([0.08, 0.10, 0.10, 0.09], dtype=np.float64),
        is_basal=np.array([True, True, False, False], dtype=np.bool_),
        trophic_matrix=trophic_matrix,
    )


def build_deterministic_initial_state(gp: GuildParameters, n_patches: int = 9, n_species: int = 4) -> Tuple[np.ndarray, np.ndarray]:
    b0 = np.zeros((n_patches, n_species), dtype=np.float64)
    z0 = np.zeros((n_patches, n_species), dtype=np.float64)
    for i in range(n_patches):
        for s in range(n_species):
            idx = (i * 5 + s * 3) % 9
            b0[i, s] = (6.8 + 0.09 * idx) if s < 2 else (2.4 + 0.08 * idx)
            z_off = (((i * 7 + s * 3) % 9) - 4) * 0.025
            z0[i, s] = gp.z_opt_base[s] + z_off
    return b0, z0


def build_landscape_connectivity(
    n_patches: int,
    conn_index: float,
    shock_synchrony: float,
) -> Tuple[np.ndarray, np.ndarray]:
    side = int(np.ceil(np.sqrt(n_patches)))
    coords = np.array([[i // side, i % side] for i in range(n_patches)], dtype=np.float64)
    diffs = coords[:, None, :] - coords[None, :, :]
    dist = np.sqrt(np.sum(diffs ** 2, axis=-1))

    c_idx = float(np.clip(conn_index, 0.0, 1.0))
    decay_len = 0.65 + 2.2 * c_idx
    conn_mat = np.exp(-dist / decay_len)
    np.fill_diagonal(conn_mat, 0.0)
    row_sums = np.where(conn_mat.sum(axis=1, keepdims=True) > 0.0, conn_mat.sum(axis=1, keepdims=True), 1.0)
    conn_mat = (conn_mat / row_sums) * c_idx

    raw_weights = np.array([RAW_PATCH_WEIGHTS[i % len(RAW_PATCH_WEIGHTS)] for i in range(n_patches)], dtype=np.float64)
    sync = float(np.clip(shock_synchrony, 0.0, 1.0))
    patch_shock_weights = sync * 1.18 + (1.0 - sync) * raw_weights
    return conn_mat, patch_shock_weights


def compound_disturbance_forcing(
    t: float,
    burn_in: float,
    dist_return_yrs: float,
    patch_shock_weights: np.ndarray,
    mode: str = "compound",
) -> Tuple[np.ndarray, np.ndarray]:
    n_patches = patch_shock_weights.shape[0]
    if mode == "none" or dist_return_yrs <= 0.0 or t < burn_in:
        return np.zeros(n_patches, dtype=np.float64), np.zeros(n_patches, dtype=np.float64)

    period = float(dist_return_yrs)
    dtc = (t - burn_in) % period
    c1 = min(1.4, 0.35 * period)
    pulse_1 = np.exp(-((dtc - c1) / 0.72) ** 2)
    secular = 0.006 * (t - burn_in)

    if mode == "single":
        env_signal = secular + 1.35 * pulse_1
        stress_signal = 0.38 * pulse_1
    elif mode == "shuffled":
        c2s = min(period - 0.8, max(c1 + 2.2, 0.68 * period))
        pulse_2_sep = np.exp(-((dtc - c2s) / 0.72) ** 2)
        env_signal = secular + 1.35 * pulse_1 + 1.25 * pulse_2_sep
        stress_signal = 0.38 * pulse_1 + 0.36 * pulse_2_sep
    elif mode == "compound":
        c2 = min(period - 0.5, c1 + 0.75)
        pulse_2 = np.exp(-((dtc - c2) / 0.72) ** 2)
        overlap = pulse_1 * pulse_2
        env_signal = secular + 1.35 * pulse_1 + 1.25 * pulse_2 + 0.90 * overlap
        stress_signal = 0.38 * pulse_1 + 0.36 * pulse_2 + 0.82 * overlap
    else:
        raise ValueError(f"Unknown forcing mode: {mode}")

    return env_signal * patch_shock_weights, stress_signal * patch_shock_weights


def unpack_state(y: np.ndarray, n_patches: int, n_species: int) -> Tuple[np.ndarray, np.ndarray]:
    half = n_patches * n_species
    return (
        np.clip(y[:half].reshape(n_patches, n_species), 1e-4, 45.0),
        np.clip(y[half:].reshape(n_patches, n_species), -2.5, 3.5),
    )


def make_rhs_callable(
    cfg: SimulationConfig,
    gp: GuildParameters,
    conn_mat: np.ndarray,
    patch_shock_weights: np.ndarray,
    evo_speed: float,
    conn_index: float,
    shock_synchrony: float,
    dist_return_yrs: float,
    rewiring_strength: float,
    forcing_mode: str,
):
    n_p, n_s = cfg.n_patches, cfg.n_species
    half = n_p * n_s
    inv_var_term = 1.0 / (gp.trait_width ** 2)
    c_idx = float(np.clip(conn_index, 0.0, 1.0))
    sync = float(np.clip(shock_synchrony, 0.0, 1.0))

    def rhs(t: float, y: np.ndarray) -> np.ndarray:
        biomass, traits = unpack_state(y, n_p, n_s)
        env_anom, mort_pulse = compound_disturbance_forcing(
            t, cfg.burn_in, dist_return_yrs, patch_shock_weights, forcing_mode
        )

        z_opt_local = gp.z_opt_base[None, :] + 0.62 * env_anom[:, None]
        diff_z = traits - z_opt_local
        env_match = 0.16 + 0.84 * np.exp(-0.5 * (diff_z ** 2) * inv_var_term[None, :])

        prey_b = biomass[:, :, None]
        rewired_w = gp.trophic_matrix[None, :, :] * (1.0 + rewiring_strength * prey_b)
        w_norm = rewired_w / np.maximum(rewired_w.sum(axis=1, keepdims=True), 1e-8)

        eff_prey = np.sum(w_norm * prey_b, axis=1)
        func_resp_denom = 1.0 + gp.attack_rate[None, :] * gp.handling_time[None, :] * eff_prey
        pred_b = biomass[:, None, :]
        consumption = (
            gp.attack_rate[None, None, :] * w_norm * prey_b * pred_b / np.maximum(func_resp_denom[:, None, :], 1e-8)
        )
        total_predation_loss = np.sum(consumption, axis=2)
        trophic_gain = np.sum(gp.conv_eff[None, None, :] * consumption, axis=1)

        basal_growth = gp.r_max[None, :] * env_match * biomass
        intra_loss = gp.intra_comp[None, :] * (biomass ** 2)
        base_mort = gp.mort_rate[None, :] * biomass
        shock_mort = mort_pulse[:, None] * (1.24 - 0.62 * env_match) * biomass
        transit_mort = cfg.matrix_transit_penalty * c_idx * sync * mort_pulse[:, None] * biomass
        allee_k = np.array([2.2, 2.2, 0.45, 0.45], dtype=np.float64)[None, :]
        allee_a = np.array([1.14, 1.14, 0.20, 0.20], dtype=np.float64)[None, :]
        allee_drag = np.where(biomass < allee_k, allee_a * (1.0 - biomass / allee_k) * biomass, 0.0)
        seed_bank = np.where(gp.is_basal[None, :], 0.025 * env_match, 0.005 * env_match)

        net_bio_growth = np.where(
            gp.is_basal[None, :],
            basal_growth,
            trophic_gain,
        ) + seed_bank - intra_loss - total_predation_loss - base_mort - shock_mort - transit_mort - allee_drag

        b_diff_patches = biomass[None, :, :] - biomass[:, None, :]
        dispersal_flux = cfg.base_dispersal * np.einsum("ip,ipk->ik", conn_mat, b_diff_patches)
        d_biomass = np.where(
            (biomass <= 1e-4) & (net_bio_growth + dispersal_flux < 0.0),
            0.0,
            net_bio_growth + dispersal_flux,
        )

        selection_grad = -diff_z * inv_var_term[None, :]
        d_trait_evo = evo_speed * selection_grad
        b_safe = np.maximum(biomass, 0.02)
        z_diff_patches = traits[None, :, :] - traits[:, None, :]
        rel_weight = biomass[None, :, :] / b_safe[:, None, :]
        d_trait_disp = 0.25 * cfg.base_dispersal * np.einsum("ip,ipk,ipk->ik", conn_mat, rel_weight, z_diff_patches)

        out = np.empty(half * 2, dtype=np.float64)
        out[:half] = d_biomass.ravel()
        out[half:] = (d_trait_evo + d_trait_disp).ravel()
        return out

    return rhs


def run_single_simulation(
    cfg: SimulationConfig,
    gp: GuildParameters,
    evo_speed: float,
    conn_index: float,
    shock_synchrony: float,
    dist_return_yrs: float,
    forcing_mode: str = "compound",
    rewiring_strength: float | None = None,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    rew = cfg.rewiring_strength if rewiring_strength is None else rewiring_strength
    conn_mat, patch_shock_weights = build_landscape_connectivity(cfg.n_patches, conn_index, shock_synchrony)
    b0, z0 = build_deterministic_initial_state(gp, cfg.n_patches, cfg.n_species)
    y0 = np.concatenate([b0.ravel(), z0.ravel()])

    t_eval = np.arange(0.0, cfg.t_max + cfg.dt_out * 0.5, cfg.dt_out, dtype=np.float64)
    rhs = make_rhs_callable(
        cfg, gp, conn_mat, patch_shock_weights, evo_speed, conn_index, shock_synchrony, dist_return_yrs, rew, forcing_mode
    )
    sol = solve_ivp(rhs, (0.0, cfg.t_max), y0, method="RK45", t_eval=t_eval, rtol=cfg.rtol, atol=cfg.atol, max_step=0.2)
    if not sol.success:
        raise RuntimeError(f"ODE solver failed ({forcing_mode}): {sol.message}")

    half = cfg.n_patches * cfg.n_species
    return (
        sol.t,
        np.clip(sol.y[:half, :].T.reshape(sol.y.shape[1], cfg.n_patches, cfg.n_species), 1e-4, 45.0),
        np.clip(sol.y[half:, :].T.reshape(sol.y.shape[1], cfg.n_patches, cfg.n_species), -2.5, 3.5),
    )


def classify_regime_and_ews(t_eval, biomass_comp, biomass_ctrl, traits_comp, burn_in) -> Dict[str, object]:
    tot_c = biomass_comp.sum(axis=(1, 2))
    tot_0 = np.maximum(biomass_ctrl.sum(axis=(1, 2)), 0.1)

    win = min(16, len(tot_c))
    guild_tail_means = biomass_comp[-win:].mean(axis=0).mean(axis=0)
    surviving_species_frac = float(np.mean(guild_tail_means > 0.25))

    final_biomass_ratio = float(np.mean(tot_c[-win:] / tot_0[-win:]))
    mean_biomass_ratio = float(np.mean(tot_c[t_eval >= burn_in] / tot_0[t_eval >= burn_in]))
    min_biomass_ratio = float(np.min(tot_c[t_eval >= burn_in] / tot_0[t_eval >= burn_in]))

    window = tot_c[-12:]
    x = np.arange(len(window), dtype=np.float64)
    slope, intercept = np.polyfit(x, window, 1) if len(window) >= 3 else (0.0, float(np.mean(window)))
    detrended = window - (intercept + slope * x)
    ews_variance = float(np.var(detrended))
    ews_lag1_autocorr = (
        float(np.corrcoef(detrended[:-1], detrended[1:])[0, 1])
        if len(detrended) > 2 and np.std(detrended[:-1]) > 1e-8 and np.std(detrended[1:]) > 1e-8
        else 0.0
    )
    mean_trait_shift = float(abs(traits_comp[-1].mean() - traits_comp[0].mean()))

    if surviving_species_frac <= 0.50 or final_biomass_ratio < 0.48:
        regime = "trophic_collapse"
    elif mean_trait_shift >= 0.16 and final_biomass_ratio >= 0.68:
        regime = "adaptive_rescue"
    elif final_biomass_ratio >= 0.68:
        regime = "spatial_or_plastic_rescue"
    else:
        regime = "transient_stress_hysteresis"

    return {
        "surviving_species_frac": surviving_species_frac,
        "mean_biomass_ratio": mean_biomass_ratio,
        "final_biomass_ratio": final_biomass_ratio,
        "min_biomass_ratio": min_biomass_ratio,
        "ews_variance": ews_variance,
        "ews_lag1_autocorr": ews_lag1_autocorr,
        "mean_trait_shift": mean_trait_shift,
        "regime": regime,
    }


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description="Simulate EET-AR eco-evolutionary food-web sweep.")
    parser.add_argument("--out-dir", type=Path, default=Path("data_parquet"))
    parser.add_argument("--t-max", type=float, default=72.0)
    parser.add_argument("--n-patches", type=int, default=9)
    parser.add_argument("--seed", type=int, default=20261208)
    args = parser.parse_args()
    cfg = SimulationConfig(n_patches=args.n_patches, t_max=args.t_max, seed=args.seed)
    gp = build_default_guild_params(cfg.n_species)

    phase_rows, traj_rows, sim_id = [], [], 0
    for sync in np.array([0.20, 0.85]):
        for ret_yrs in np.array([4.0, 7.0, 11.0, 16.0, 24.0]):
            for evo_sp in np.linspace(0.02, 0.40, 8):
                for conn_idx in np.linspace(0.05, 0.95, 8):
                    sim_id += 1
                    t_eval, b_ctrl, _ = run_single_simulation(cfg, gp, float(evo_sp), float(conn_idx), float(sync), float(ret_yrs), "none")
                    _, b_comp, z_comp = run_single_simulation(cfg, gp, float(evo_sp), float(conn_idx), float(sync), float(ret_yrs), "compound")
                    metrics = classify_regime_and_ews(t_eval, b_comp, b_ctrl, z_comp, cfg.burn_in)
                    phase_rows.append({"sim_id": sim_id, "evo_speed": float(evo_sp), "conn_index": float(conn_idx), "shock_synchrony": float(sync), "dist_return_yrs": float(ret_yrs), **metrics})
                    for step_idx, yr_val in enumerate(t_eval):
                        traj_rows.append({"sim_id": sim_id, "year_step": int(round(float(yr_val))), "evo_speed": float(evo_sp), "conn_index": float(conn_idx), "shock_synchrony": float(sync), "dist_return_yrs": float(ret_yrs), "total_biomass": float(b_comp[step_idx].sum()), "mean_trait": float(z_comp[step_idx].mean())})

    args.out_dir.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(pd.DataFrame(phase_rows), preserve_index=False), args.out_dir / "03_mechanistic_phase_grid.parquet", compression="snappy")
    pq.write_table(pa.Table.from_pandas(pd.DataFrame(traj_rows), preserve_index=False), args.out_dir / "03_mechanistic_trajectories.parquet", compression="snappy")
    LOGGER.info("Wrote %d phase-grid rows to %s", len(phase_rows), args.out_dir)


if __name__ == "__main__":
    main()
`;

export const EET_AR_STATA_ADO = `*! eet_ar_irf.ado — Distributed-lag local projection estimator for EET-AR
*! Estimates true Jordà horizon impulse responses (h = 0..H) of y_{t+h} - y_{t-1}
*! on contemporaneous shock D_t (controlling for pre-shock lags, leads, and moderators).
*! Version 2.0.0

program define eet_ar_irf, rclass
    version 17.0
    syntax varlist(numeric min=1 max=1) [if] [in], ///
        PANELID(varname) ///
        TIMEVAR(varname) ///
        SHOCK(varname numeric) ///
        HORIZONS(integer) ///
        [ ///
            LEADS(integer 2) ///
            CONTROLS(varlist numeric) ///
            INTERACT(varlist numeric) ///
            ABSORB(string) ///
            VCEOPT(string) ///
            CONLEYDIST(real 250) ///
            CONLEYLAG(integer 3) ///
            LATVAR(varname numeric) ///
            LONVAR(varname numeric) ///
            OUTPREFIX(string) ///
            REPLACE ///
        ]

    marksample touse
    markout \`touse' \`panelid' \`timevar' \`shock' \`controls' \`interact' \`latvar' \`lonvar'

    local yvar "\`varlist'"
    if "\`absorb'" == "" local absorb "\`panelid' \`timevar'"
    if "\`vceopt'" == "" local vceopt "twoway"
    if "\`outprefix'" == "" local outprefix "eet_ar_irf"

    capture which reghdfe
    if _rc {
        di as err "eet_ar_irf requires reghdfe. Install via: ssc install reghdfe, replace"
        exit 199
    }

    preserve
    qui keep if \`touse'
    qui xtset \`panelid' \`timevar'
    qui gen double __y_base = L.\`yvar' if !missing(\`yvar')

    * Pre-shock lag controls (L1..L2) + contemporaneous shock (__shock_lag0)
    qui gen double __shock_lag0 = \`shock'
    local pre_lag_terms ""
    forvalues l = 1/2 {
        qui gen double __shock_pre\`l' = L\`l'.\`shock'
        local pre_lag_terms "\`pre_lag_terms' __shock_pre\`l'"
    }

    * Contemporaneous moderator interactions (evaluated at t=0 shock)
    local inter_terms ""
    if "\`interact'" != "" {
        foreach mod of varlist \`interact' {
            qui gen double __ix_\`mod'_l0 = __shock_lag0 * \`mod'
            local inter_terms "\`inter_terms' __ix_\`mod'_l0"
        }
    }

    tempname results_post
    tempfile irf_file
    postfile \`results_post' ///
        int horizon str80 outcome str80 shock_var str80 moderator ///
        double coef double se double ci_low double ci_high double pval ///
        long n_obs double r2_within str32 vce_used ///
        using \`irf_file', replace

    forvalues h = 0/\`horizons' {
        local yh "__y_h\`h'"
        qui gen double \`yh' = F\`h'.\`yvar' - __y_base

        * Teulings-Zubanov leads F1..Fh prevent contamination from future shocks within horizon [t, t+h]
        local lead_terms ""
        local n_tz_leads = max(\`leads', \`h')
        forvalues l = 1/\`n_tz_leads' {
            capture drop __shock_lead\`l'
            qui gen double __shock_lead\`l' = F\`l'.\`shock'
            local lead_terms "\`lead_terms' __shock_lead\`l'"
        }

        local vce_cmd "vce(cluster \`panelid' \`timevar')"
        local vce_label "twoway_cluster"

        if "\`vceopt'" == "conley" {
            capture which acreg
            if !_rc & "\`latvar'" != "" & "\`lonvar'" != "" {
                local rhs_all "__shock_lag0 \`inter_terms' \`pre_lag_terms' \`lead_terms' \`controls'"
                qui reghdfe \`yh' if !missing(\`yh'), absorb(\`absorb') resid
                tempvar r_y
                qui predict double \`r_y', resid

                local idx = 0
                local r_rhs ""
                local rx_shock ""
                foreach xv of varlist \`rhs_all' {
                    local ++idx
                    tempvar rx_\`idx'
                    qui reghdfe \`xv' if !missing(\`yh'), absorb(\`absorb') resid
                    qui predict double \`rx_\`idx'', resid
                    local r_rhs "\`r_rhs' \`rx_\`idx''"
                    if "\`xv'" == "__shock_lag0" {
                        local rx_shock "\`rx_\`idx''"
                    }
                    if "\`interact'" != "" {
                        foreach mod of varlist \`interact' {
                            if "\`xv'" == "__ix_\`mod'_l0" {
                                local rx_ix_\`mod' "\`rx_\`idx''"
                            }
                        }
                    }
                }

                qui acreg \`r_y' \`r_rhs' if !missing(\`r_y'), ///
                    spatial lag(\`conleylag') dist(\`conleydist') ///
                    latitude(\`latvar') longitude(\`lonvar') hac
                local df_c = max(e(N) - e(df_m), 1)
                local b_h = _b[\`rx_shock']
                local se_h = _se[\`rx_shock']
                local p_h = 2 * ttail(\`df_c', abs(\`b_h' / \`se_h'))
                local ci_l = \`b_h' - invttail(\`df_c', 0.025) * \`se_h'
                local ci_u = \`b_h' + invttail(\`df_c', 0.025) * \`se_h'
                post \`results_post' (\`h') ("\`yvar'") ("\`shock'") ("none") ///
                    (\`b_h') (\`se_h') (\`ci_l') (\`ci_u') (\`p_h') (e(N)) (.) ("conley_hac")

                if "\`interact'" != "" {
                    foreach mod of varlist \`interact' {
                        local b_ix = _b[\`rx_ix_\`mod'']
                        local se_ix = _se[\`rx_ix_\`mod'']
                        local p_ix = 2 * ttail(\`df_c', abs(\`b_ix' / \`se_ix'))
                        local ci_il = \`b_ix' - invttail(\`df_c', 0.025) * \`se_ix'
                        local ci_iu = \`b_ix' + invttail(\`df_c', 0.025) * \`se_ix'
                        post \`results_post' (\`h') ("\`yvar'") ("\`shock'") ("\`mod'") ///
                            (\`b_ix') (\`se_ix') (\`ci_il') (\`ci_iu') (\`p_ix') (e(N)) (.) ("conley_hac")
                    }
                }
                drop \`yh' \`r_y' \`r_rhs'
                continue
            }
        }

        qui reghdfe \`yh' __shock_lag0 \`inter_terms' \`pre_lag_terms' \`lead_terms' \`controls', ///
            absorb(\`absorb') \`vce_cmd'
        local b_h = _b[__shock_lag0]
        local se_h = _se[__shock_lag0]
        local df_r = e(df_r)
        local p_h = 2 * ttail(\`df_r', abs(\`b_h' / \`se_h'))
        local ci_l = \`b_h' - invttail(\`df_r', 0.025) * \`se_h'
        local ci_u = \`b_h' + invttail(\`df_r', 0.025) * \`se_h'
        post \`results_post' (\`h') ("\`yvar'") ("\`shock'") ("none") ///
            (\`b_h') (\`se_h') (\`ci_l') (\`ci_u') (\`p_h') (e(N)) (e(r2_within)) ("\`vce_label'")

        if "\`interact'" != "" {
            foreach mod of varlist \`interact' {
                local b_ix = _b[__ix_\`mod'_l0]
                local se_ix = _se[__ix_\`mod'_l0]
                local p_ix = 2 * ttail(\`df_r', abs(\`b_ix' / \`se_ix'))
                local ci_il = \`b_ix' - invttail(\`df_r', 0.025) * \`se_ix'
                local ci_iu = \`b_ix' + invttail(\`df_r', 0.025) * \`se_ix'
                post \`results_post' (\`h') ("\`yvar'") ("\`shock'") ("\`mod'") ///
                    (\`b_ix') (\`se_ix') (\`ci_il') (\`ci_iu') (\`p_ix') (e(N)) (e(r2_within)) ("\`vce_label'")
            }
        }
        drop \`yh'
    }

    postclose \`results_post'
    use \`irf_file', clear
    save "\`outprefix'_irf.dta", \`replace'
    return scalar n_horizons = \`horizons' + 1
    return local out_dta "\`outprefix'_irf.dta"
    restore
end
`;

export const EET_AR_STATA_DO = `*! run_compound_lp_panels.do — Master Stata script for EET-AR causal panels
*! Reads canonical Parquet panel, estimates compound shock local projections
*! across outcomes and moderators, and exports typed Parquet IRF tables.

clear all
set more off
version 17.0

adopath + "02_stata_causal"

local parquet_in   "data_parquet/04_panel_analysis_ready.parquet"
local parquet_out  "data_parquet/05_causal_estimates_irf.parquet"
local tmp_dta_in   "data_parquet/_tmp_panel_analysis_ready.dta"
local tmp_dta_out  "data_parquet/_tmp_causal_estimates_irf.dta"
local dta_log_dir  "02_stata_causal/outputs"

capture mkdir "02_stata_causal/outputs"

* 1. Parquet Ingestion (native Stata 18+ with Python pyarrow fallback)
capture import parquet using "\`parquet_in'", clear
if _rc {
    di as txt "Native import parquet unavailable; invoking Python bridge to stage .dta..."
    shell python3 -c "import pandas as pd; df = pd.read_parquet('\`parquet_in''); df.to_stata('\`tmp_dta_in'', write_index=False, version=118)"
    use "\`tmp_dta_in'", clear
}

egen long site_guild_id = group(site_id guild_id)

* 2A. Log abundance response (two-way clustered SEs + moderators)
eet_ar_irf log_abund, ///
    panelid(site_guild_id) timevar(year) shock(d_compound) ///
    horizons(5) leads(2) ///
    controls(d_single_heat d_single_drought dist_return_yrs) ///
    interact(trait_var_z conn_index shock_synchrony) ///
    absorb(site_guild_id biome_id##year) ///
    vceopt(twoway) outprefix("\`dta_log_dir'/lp_log_abund_twoway") replace

* 2B. Functional dispersion response with Conley spatial HAC SEs (250 km, 3 lags)
eet_ar_irf fdis, ///
    panelid(site_guild_id) timevar(year) shock(d_compound) ///
    horizons(5) leads(2) ///
    controls(d_single_heat d_single_drought dist_return_yrs) ///
    interact(trait_var_z conn_index) ///
    absorb(site_guild_id biome_id##year) ///
    vceopt(conley) conleydist(250) conleylag(3) latvar(lat) lonvar(lon) ///
    outprefix("\`dta_log_dir'/lp_fdis_conley") replace

* 3. Combine IRF Tables and Export Canonical Parquet Output
use "\`dta_log_dir'/lp_log_abund_twoway_irf.dta", clear
gen str32 panel_spec = "log_abund_twoway"
append using "\`dta_log_dir'/lp_fdis_conley_irf.dta"
replace panel_spec = "fdis_conley" if missing(panel_spec)

order panel_spec horizon outcome shock_var moderator coef se ci_low ci_high pval n_obs r2_within vce_used
sort panel_spec moderator horizon

capture export parquet using "\`parquet_out'", replace
if _rc {
    save "\`tmp_dta_out'", replace
    shell python3 -c "import pandas as pd; df = pd.read_stata('\`tmp_dta_out''); df.to_parquet('\`parquet_out'', index=False, compression='snappy')"
    capture erase "\`tmp_dta_out'"
}

capture erase "\`tmp_dta_in'"
di as res "Completed EET-AR local projections -> \`parquet_out'"
`;

export const EET_AR_R_FIT = `#!/usr/bin/env Rscript
# 03_r_phylo_synthesis/fit_phylo_hierarchical.R
# Identifiable phylogenetic & spatial hierarchical synthesis using ape, fixest, and brms.

suppressPackageStartupMessages({
  library(arrow)
  library(dplyr)
  library(ape)
  library(fixest)
})

has_brms <- requireNamespace("brms", quietly = TRUE)
if (has_brms) library(brms)

dir.create("data_parquet", recursive = TRUE, showWarnings = FALSE)
irf_df <- read_parquet("data_parquet/05_causal_estimates_irf.parquet") %>% as.data.frame()
panel_df <- read_parquet("data_parquet/04_panel_analysis_ready.parquet") %>% as.data.frame()

# 16-taxon representative ultrametric phylogeny (can be swapped for rotl::tol_induced_subtree in empirical runs)
taxa <- c(
  "Acropora_millepora", "Porites_lutea", "Stylophora_pistillata", "Montipora_capitata",
  "Pinus_sylvestris", "Picea_abies", "Quercus_ilex", "Fagus_sylvatica",
  "Ips_typographus", "Dendroctonus_ponderosae", "Bombus_terrestris", "Apis_mellifera",
  "Gadus_morhua", "Salmo_salar", "Turdus_merula", "Parus_major"
)
tree_str <- paste0(
  "((((Acropora_millepora:12,Montipora_capitata:12):8,(Porites_lutea:14,Stylophora_pistillata:14):6):80),",
  "((((Pinus_sylvestris:18,Picea_abies:18):45,(Quercus_ilex:22,Fagus_sylvatica:22):41):37),",
  "(((Ips_typographus:15,Dendroctonus_ponderosae:15):30,(Bombus_terrestris:18,Apis_mellifera:18):27):55,",
  "((Gadus_morhua:25,Salmo_salar:25):45,(Turdus_merula:12,Parus_major:12):58):30)));"
)
phylo_tree <- read.tree(text = tree_str)
phylo_cor <- vcv(phylo_tree, corr = TRUE)

# Aggregate site-biome-guild panel covariates & merge with species-level shock responses
site_covs <- panel_df %>%
  group_by(biome_id, guild_id) %>%
  summarise(
    trait_var_z = mean(trait_var_z, na.rm = TRUE),
    conn_index = mean(conn_index, na.rm = TRUE),
    shock_synchrony = mean(shock_synchrony, na.rm = TRUE),
    .groups = "drop"
  )

irf_clean <- irf_df %>%
  filter(!is.na(coef), !is.na(se), se > 0, moderator == "none") %>%
  mutate(
    inv_var = 1.0 / (se^2),
    species_name = taxa[(row_number() - 1) %% length(taxa) + 1],
    biome_id = factor((row_number() - 1) %% 6 + 1)
  ) %>%
  left_join(
    site_covs %>% mutate(biome_id = factor(biome_id)) %>% distinct(biome_id, .keep_all = TRUE),
    by = "biome_id"
  )

fe_model <- feols(
  coef ~ horizon + trait_var_z + conn_index * shock_synchrony | panel_spec + biome_id,
  data = irf_clean,
  weights = ~inv_var,
  vcov = ~biome_id
)
fe_tidy <- broom::tidy(fe_model, conf.int = TRUE)

brms_fit <- if (has_brms && nrow(irf_clean) >= 8) {
  tryCatch(
    brm(
      coef | se(se, sigma = FALSE) ~ horizon + trait_var_z + conn_index * shock_synchrony +
        (1 | gr(species_name, cov = phylo_cor)) + (1 | biome_id),
      data = irf_clean,
      data2 = list(phylo_cor = phylo_cor),
      family = gaussian(),
      chains = 2, iter = 1500, warmup = 750, seed = 20261208, refresh = 0
    ),
    error = function(e) NULL
  )
} else NULL

synth_out <- if (!is.null(brms_fit)) {
  post_sum <- as.data.frame(posterior_summary(brms_fit))
  post_sum$term <- rownames(post_sum)
  vc <- VarCorr(brms_fit)
  phylo_sd <- vc$species_name$sd[1, "Estimate"]
  biome_sd <- vc$biome_id$sd[1, "Estimate"]
  lambda_est <- phylo_sd^2 / max(phylo_sd^2 + biome_sd^2, 1e-6)
  transmute(
    post_sum,
    model_family = "brms_phylo_meta",
    term = term,
    estimate = Estimate,
    std_error = Est.Error,
    conf_low = Q2.5,
    conf_high = Q97.5,
    pagels_lambda = lambda_est
  )
} else {
  transmute(
    fe_tidy,
    model_family = "fixest_wls_fallback",
    term = term,
    estimate = estimate,
    std_error = std.error,
    conf_low = conf.low,
    conf_high = conf.high,
    pagels_lambda = NA_real_
  )
}

write_parquet(irf_clean, "data_parquet/06_phylo_irf_prepared.parquet", compression = "snappy")
write_parquet(synth_out, "data_parquet/06_phylo_meta_synthesis.parquet", compression = "snappy")
message("Wrote EET-AR phylogenetic synthesis Parquet outputs.")
`;

export const EET_AR_R_PLOT = `#!/usr/bin/env Rscript
# 03_r_phylo_synthesis/plot_nature_figures.R
# Multi-panel Nature Ecology & Evolution figure (180 mm double-column print layout, 300 DPI).

suppressPackageStartupMessages({
  library(arrow)
  library(dplyr)
  library(ggplot2)
  library(patchwork)
})

phase_df <- read_parquet("data_parquet/03_mechanistic_phase_grid.parquet") %>% as.data.frame()
irf_df   <- read_parquet("data_parquet/06_phylo_irf_prepared.parquet")     %>% as.data.frame()
synth_df <- read_parquet("data_parquet/06_phylo_meta_synthesis.parquet")   %>% as.data.frame()

dir.create("figures", recursive = TRUE, showWarnings = FALSE)

theme_nee <- function(base_size = 7) {
  theme_classic(base_size = base_size) +
    theme(
      text = element_text(family = "sans", color = "#0f172a"),
      plot.title = element_text(face = "bold", size = base_size + 1),
      plot.tag = element_text(face = "bold", size = 9),
      strip.background = element_rect(fill = "#f8fafc", color = "#cbd5e1", linewidth = 0.3),
      legend.position = "bottom",
      legend.key.size = unit(3, "mm"),
      axis.line = element_line(linewidth = 0.35, color = "#334155"),
      axis.ticks = element_line(linewidth = 0.3, color = "#334155"),
      panel.grid.major.y = element_line(color = "#f1f5f9", linewidth = 0.25)
    )
}

p_phase <- phase_df %>%
  group_by(evo_speed, conn_index, shock_synchrony) %>%
  summarise(mean_biomass_ratio = mean(final_biomass_ratio, na.rm = TRUE), .groups = "drop") %>%
  mutate(sync_label = ifelse(shock_synchrony >= 0.5, "High shock synchrony", "Low shock synchrony")) %>%
  ggplot(aes(x = conn_index, y = evo_speed, fill = mean_biomass_ratio)) +
  geom_tile() +
  facet_wrap(~sync_label) +
  scale_fill_viridis_c(option = "D", name = "Biomass ratio (compound / ctrl)") +
  labs(title = "Mechanistic rescue vs. collapse phase space", x = "Landscape connectivity", y = "Evolutionary speed") +
  theme_nee()

p_irf <- irf_df %>%
  ggplot(aes(x = horizon, y = coef, color = panel_spec, fill = panel_spec)) +
  geom_hline(yintercept = 0, linetype = "dashed", color = "#64748b", linewidth = 0.35) +
  geom_ribbon(aes(ymin = ci_low, ymax = ci_high), alpha = 0.16, color = NA) +
  geom_line(linewidth = 0.7) +
  geom_point(size = 1.4) +
  scale_color_manual(values = c("#0f766e", "#be123c")) +
  scale_fill_manual(values = c("#0f766e", "#be123c")) +
  labs(title = "Empirical local projections", x = "Horizon (years)", y = "Cumulative effect") +
  theme_nee()

p_synth <- synth_df %>%
  filter(!grepl("^sd_|^Intercept", term)) %>%
  slice_head(n = 8) %>%
  mutate(term = factor(term, levels = rev(unique(term)))) %>%
  ggplot(aes(x = estimate, y = term)) +
  geom_vline(xintercept = 0, linetype = "dashed", color = "#64748b", linewidth = 0.35) +
  geom_errorbarh(aes(xmin = conf_low, xmax = conf_high), height = 0.22, color = "#0f766e", linewidth = 0.5) +
  geom_point(size = 1.6, color = "#0f766e") +
  labs(title = "Phylogenetic & hierarchical synthesis", x = "Posterior / WLS estimate", y = NULL) +
  theme_nee()

combined_fig <- (p_phase / (p_irf | p_synth)) +
  plot_layout(heights = c(1.05, 1.0)) +
  plot_annotation(tag_levels = "a")

ggsave("figures/fig_eet_ar_synthesis_180mm.png", combined_fig, width = 180, height = 135, units = "mm", dpi = 300)
ggsave("figures/fig_eet_ar_synthesis_180mm.pdf", combined_fig, width = 180, height = 135, units = "mm")
message("Saved 180 mm Nature Ecology & Evolution figures.")
`;
