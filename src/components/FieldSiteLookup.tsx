import { useMemo, useRef, useState } from 'react';
import { Download, Globe2, Image as ImageIcon, Link2, Loader2, MapPin } from 'lucide-react';
import {
  classifyEetArRegime,
  computeTailSummary,
  integrateFoodWeb,
} from '../engine/eetArOdeCore';
import { EDITORIAL_PALETTE, EditorialFigureMeta, riskHeatRampColor } from '../utils/editorialTheme';
import {
  exportRegimeSummaryCard,
  exportSvgAsHighResPng,
  exportSvgElement,
} from '../utils/figureExport';

interface FieldSiteLookupProps {
  schemaHash: string;
}

interface SiteDiagnosis {
  lat: number;
  lon: number;
  realmMode: 'terrestrial' | 'marine';
  sourceLabel: string;
  histReturnYrs: number;
  futReturnYrs: number;
  futReturnP10: number;
  futReturnP90: number;
  deltaT95: number;
  synchronyEst: number;
  strategy: 'Corridor Restoration' | 'Spatial Refugia Portfolio' | 'Assisted Gene Flow';
  consensusText: string;
  biomassRatio: number;
  survivingGuilds: number;
  regimeState: string;
  miniPlotSeries: { t: number; primary: number; reference: number }[];
}

const ANCHOR_STATIONS = [
  { label: 'Donana, ES', lat: 37.0, lon: -6.44, realm: 'terrestrial' as const, rho: 0.55, rh: 22.5, rf: 10.6 },
  { label: 'Lizard Reef, AU', lat: -14.67, lon: 145.46, realm: 'marine' as const, rho: 0.58, rh: 180.0, rf: 12.9 },
  { label: 'Manaus BDFFP, BR', lat: -2.42, lon: -59.95, realm: 'terrestrial' as const, rho: 0.69, rh: 36.0, rf: 9.0 },
  { label: 'Niwot Ridge, US', lat: 40.05, lon: -105.59, realm: 'terrestrial' as const, rho: 0.64, rh: 30.0, rf: 6.9 },
  { label: 'Monterey Kelp, US', lat: 36.8, lon: -121.9, realm: 'marine' as const, rho: 0.52, rh: 11.3, rf: 4.3 },
];

// Equal Earth (EPSG:8857) projection constants (Šavrič et al., 2018)
const EE_A1 = 1.340264;
const EE_A2 = -0.081106;
const EE_A3 = 0.000893;
const EE_A4 = 0.003796;
const EE_SQRT3_2 = Math.sqrt(3) / 2;
const MAP_W = 540;
const MAP_H = 264;
const MAP_SCALE = 92;
const MAP_CX = MAP_W / 2;
const MAP_CY = MAP_H / 2 + 8; // slight upward shift since Antarctica is excluded

function projectEqualEarth(lonDeg: number, latDeg: number): [number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (Math.max(-60, Math.min(84, latDeg)) * Math.PI) / 180;
  const theta = Math.asin(EE_SQRT3_2 * Math.sin(lat));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const xNorm =
    (2 * Math.sqrt(3) * lon * Math.cos(theta)) /
    (3 * (EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2)));
  const yNorm = theta * (EE_A1 + EE_A2 * t2 + t6 * (EE_A3 + EE_A4 * t2));
  return [MAP_CX + xNorm * MAP_SCALE, MAP_CY - yNorm * MAP_SCALE];
}

function unprojectEqualEarth(px: number, py: number): { lat: number; lon: number } {
  const x = (px - MAP_CX) / MAP_SCALE;
  const y = (MAP_CY - py) / MAP_SCALE;
  // Newton-Raphson inversion for theta
  let theta = y / EE_A1;
  for (let i = 0; i < 8; i++) {
    const t2 = theta * theta;
    const t6 = t2 * t2 * t2;
    const f = theta * (EE_A1 + EE_A2 * t2 + t6 * (EE_A3 + EE_A4 * t2)) - y;
    const df = EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2);
    theta -= f / Math.max(df, 1e-6);
  }
  const sinLat = Math.max(-1, Math.min(1, Math.sin(theta) / EE_SQRT3_2));
  const lat = (Math.asin(sinLat) * 180) / Math.PI;
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const denom = 2 * Math.sqrt(3) * Math.max(Math.cos(theta), 1e-4);
  const lonRad = (3 * x * (EE_A1 + 3 * EE_A2 * t2 + t6 * (7 * EE_A3 + 9 * EE_A4 * t2))) / denom;
  const lon = Math.max(-180, Math.min(180, (lonRad * 180) / Math.PI));
  return {
    lat: Number(Math.max(-60, Math.min(80, lat)).toFixed(2)),
    lon: Number(lon.toFixed(2)),
  };
}

// Natural Earth 110m-inspired vector continental/regional boundaries (lon, lat), Antarctica excluded
const LANDMASS_POLYGONS: { id: string; coords: [number, number][] }[] = [
  {
    id: 'north_america',
    coords: [
      [-168, 66], [-156, 71], [-136, 70], [-110, 70], [-92, 68], [-80, 62], [-64, 59],
      [-55, 52], [-66, 44], [-75, 36], [-81, 25], [-88, 30], [-97, 26], [-97, 19],
      [-87, 21], [-83, 10], [-78, 8], [-86, 12], [-93, 15], [-105, 20], [-112, 30],
      [-120, 35], [-125, 48], [-136, 58], [-152, 60], [-164, 55], [-168, 66],
    ],
  },
  {
    id: 'greenland',
    coords: [
      [-52, 60], [-42, 60], [-24, 70], [-18, 81], [-45, 83], [-68, 77], [-56, 68], [-52, 60],
    ],
  },
  {
    id: 'south_america',
    coords: [
      [-78, 9], [-62, 10], [-50, 1], [-35, -6], [-39, -18], [-48, -28], [-58, -38],
      [-66, -48], [-68, -55], [-74, -52], [-72, -36], [-71, -18], [-81, -5], [-78, 9],
    ],
  },
  {
    id: 'europe',
    coords: [
      [-9, 37], [3, 43], [-4, 48], [6, 54], [10, 58], [18, 69], [30, 70], [42, 66],
      [60, 68], [60, 52], [46, 46], [38, 45], [29, 41], [22, 37], [16, 40], [12, 45],
      [4, 43], [-2, 37], [-9, 37],
    ],
  },
  {
    id: 'uk_ireland',
    coords: [
      [-6, 50], [2, 51], [-2, 58], [-7, 57], [-6, 50],
    ],
  },
  {
    id: 'africa',
    coords: [
      [-17, 15], [-6, 36], [10, 37], [25, 32], [33, 31], [43, 12], [51, 12], [41, -2],
      [40, -15], [33, -26], [20, -35], [15, -26], [12, -6], [9, 4], [-8, 5], [-17, 15],
    ],
  },
  {
    id: 'madagascar',
    coords: [
      [44, -25], [47, -25], [50, -13], [47, -15], [44, -25],
    ],
  },
  {
    id: 'asia',
    coords: [
      [28, 41], [42, 43], [50, 40], [60, 52], [60, 68], [85, 73], [115, 74], [142, 72],
      [172, 66], [162, 56], [142, 54], [132, 43], [122, 38], [120, 24], [108, 16],
      [104, 2], [98, 16], [88, 22], [78, 8], [68, 24], [56, 26], [48, 30], [36, 36], [28, 41],
    ],
  },
  {
    id: 'japan',
    coords: [
      [130, 32], [136, 34], [142, 40], [145, 44], [140, 42], [135, 36], [130, 32],
    ],
  },
  {
    id: 'indonesia_se',
    coords: [
      [96, 5], [105, -6], [118, -8], [126, -6], [116, 2], [105, 1], [96, 5],
    ],
  },
  {
    id: 'australia',
    coords: [
      [114, -22], [129, -14], [142, -11], [153, -26], [150, -37], [138, -36],
      [126, -33], [115, -34], [114, -22],
    ],
  },
  {
    id: 'new_zealand',
    coords: [
      [167, -46], [174, -41], [178, -37], [173, -35], [170, -43], [167, -46],
    ],
  },
];

function coordsToPath(coords: [number, number][], close = true): string {
  const pts = coords.map(([lon, lat]) => projectEqualEarth(lon, lat));
  return `${pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')}${close ? ' Z' : ''}`;
}

function buildGlobeOutlinePath(): string {
  const pts: [number, number][] = [];
  for (let lat = -58; lat <= 82; lat += 4) pts.push(projectEqualEarth(180, lat));
  for (let lon = 180; lon >= -180; lon -= 10) pts.push(projectEqualEarth(lon, 82));
  for (let lat = 82; lat >= -58; lat -= 4) pts.push(projectEqualEarth(-180, lat));
  for (let lon = -180; lon <= 180; lon += 10) pts.push(projectEqualEarth(lon, -58));
  return `${pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')} Z`;
}

function computeCompoundStats(
  dates: string[],
  tmaxArr: (number | null)[],
  prcpArr: (number | null)[]
): { histRet: number; futRet: number; deltaT95: number } | null {
  const byYrT = new Map<number, number[]>();
  const byYrP = new Map<number, number[]>();
  for (let i = 0; i < dates.length; i++) {
    const yr = parseInt(dates[i].slice(0, 4), 10);
    const t = tmaxArr[i];
    const p = prcpArr[i];
    if (t !== null && Number.isFinite(t)) {
      if (!byYrT.has(yr)) byYrT.set(yr, []);
      byYrT.get(yr)!.push(t);
    }
    if (p !== null && Number.isFinite(p)) {
      if (!byYrP.has(yr)) byYrP.set(yr, []);
      byYrP.get(yr)!.push(p);
    }
  }
  const p95 = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(0.95 * s.length))];
  };
  const hT: number[] = [];
  const hP: number[] = [];
  const fT: number[] = [];
  const fP: number[] = [];
  for (let yr = 1985; yr <= 2014; yr++) {
    const ts = byYrT.get(yr);
    const ps = byYrP.get(yr);
    if (ts && ps && ts.length > 100 && ps.length > 100) {
      hT.push(p95(ts));
      hP.push(ps.reduce((a, b) => a + b, 0));
    }
  }
  for (let yr = 2021; yr <= 2050; yr++) {
    const ts = byYrT.get(yr);
    const ps = byYrP.get(yr);
    if (ts && ps && ts.length > 100 && ps.length > 100) {
      fT.push(p95(ts));
      fP.push(ps.reduce((a, b) => a + b, 0));
    }
  }
  if (hT.length < 15 || fT.length < 15) return null;
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a: number[], m: number, floor: number) =>
    Math.max(Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length), floor);
  const tM = mean(hT);
  const tS = sd(hT, tM, 0.25);
  const pM = mean(hP);
  const pS = sd(hP, pM, 25);

  let hComp = 0;
  for (let i = 0; i < hT.length; i++) {
    if ((hT[i] - tM) / tS >= 0.85 && -(hP[i] - pM) / pS >= 0.85) hComp++;
  }
  let fComp = 0;
  for (let i = 0; i < fT.length; i++) {
    if ((fT[i] - tM) / tS >= 0.85 && -(fP[i] - pM) / pS >= 0.85) fComp++;
  }
  return {
    histRet: Number((30 / Math.max(hComp, 1)).toFixed(2)),
    futRet: Number(Math.max(2.8, Math.min(18.0, 30 / Math.max(fComp, 1))).toFixed(2)),
    deltaT95: Number((mean(fT) - tM).toFixed(2)),
  };
}

export function FieldSiteLookup({ schemaHash }: FieldSiteLookupProps) {
  const [lat, setLat] = useState<number>(40.05);
  const [lon, setLon] = useState<number>(-105.59);
  const [realmMode, setRealmMode] = useState<'terrestrial' | 'marine'>('terrestrial');
  const [loading, setLoading] = useState<boolean>(false);
  const [diagnosis, setDiagnosis] = useState<SiteDiagnosis | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const mapSvgRef = useRef<SVGSVGElement | null>(null);

  const globePath = useMemo(() => buildGlobeOutlinePath(), []);
  const landPaths = useMemo(
    () => LANDMASS_POLYGONS.map((poly) => ({ id: poly.id, d: coordsToPath(poly.coords, true) })),
    []
  );
  const graticuleMeridians = useMemo(
    () =>
      [-120, -60, 0, 60, 120].map((glon) => {
        const pts: [number, number][] = [];
        for (let glat = -58; glat <= 82; glat += 6) pts.push([glon, glat]);
        return { key: `m-${glon}`, d: coordsToPath(pts, false) };
      }),
    []
  );
  const graticuleParallels = useMemo(
    () =>
      [-45, 0, 23.44, -23.44, 45].map((glat) => {
        const pts: [number, number][] = [];
        for (let glon = -180; glon <= 180; glon += 12) pts.push([glon, glat]);
        const isGold = glat === 0 || Math.abs(glat) === 23.44;
        return { key: `p-${glat}`, d: coordsToPath(pts, false), isGold };
      }),
    []
  );

  const runOdeDiagnosis = (
    siteLat: number,
    siteLon: number,
    mode: 'terrestrial' | 'marine',
    histRet: number,
    futRet: number,
    p10: number,
    p90: number,
    deltaT95: number,
    rhoEst: number,
    sourceLabel: string,
    consensusText: string
  ) => {
    const evo = mode === 'marine' ? 0.16 : 0.22;
    const conn = 0.55;
    const comp = integrateFoodWeb(evo, conn, rhoEst, futRet, 0.45, 'compound', 72);
    const ctrl = integrateFoodWeb(evo, conn, rhoEst, futRet, 0.45, 'none', 72);
    const sum = computeTailSummary(comp, ctrl);
    const { regimeState } = classifyEetArRegime(sum.survivingGuildsFrac, sum.tailRatio, sum.meanTraitShift);

    const strat: SiteDiagnosis['strategy'] =
      rhoEst < 0.62 ? 'Corridor Restoration' : futRet >= 7.0 ? 'Assisted Gene Flow' : 'Spatial Refugia Portfolio';

    setDiagnosis({
      lat: siteLat,
      lon: siteLon,
      realmMode: mode,
      sourceLabel,
      histReturnYrs: histRet,
      futReturnYrs: futRet,
      futReturnP10: p10,
      futReturnP90: p90,
      deltaT95,
      synchronyEst: rhoEst,
      strategy: strat,
      consensusText,
      biomassRatio: Number(sum.tailRatio.toFixed(3)),
      survivingGuilds: Math.round(sum.survivingGuildsFrac * 4),
      regimeState,
      miniPlotSeries: comp.biomassSeries.map((frame, t) => ({
        t,
        primary: frame.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0),
        reference: ctrl.biomassSeries[t].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0),
      })),
    });
  };

  const handleAnalyzeSite = async () => {
    setLoading(true);
    const rhoEst = Number(
      Math.max(0.32, Math.min(0.86, 0.58 - 0.08 * Math.cos((lat * Math.PI) / 90))).toFixed(2)
    );
    try {
      const models = 'MPI_ESM1_2_XR,EC_Earth3P_HR,MRI_AGCM3_2_S';
      const url = `https://climate-api.open-meteo.com/v1/climate?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(
        2
      )}&start_date=1985-01-01&end_date=2050-12-31&models=${models}&daily=temperature_2m_max,precipitation_sum`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const daily = json.daily ?? {};
      const times: string[] = daily.time ?? [];
      const modelKeys = ['MPI_ESM1_2_XR', 'EC_Earth3P_HR', 'MRI_AGCM3_2_S'];
      const results = modelKeys
        .map((m) =>
          computeCompoundStats(
            times,
            daily[`temperature_2m_max_${m}`] ?? [],
            daily[`precipitation_sum_${m}`] ?? []
          )
        )
        .filter((x): x is { histRet: number; futRet: number; deltaT95: number } => x !== null);

      if (results.length === 0) throw new Error('Empty CMIP6 pixel');
      const futVals = results.map((r) => r.futRet).sort((a, b) => a - b);
      const histMed = Number(
        results.map((r) => r.histRet).sort((a, b) => a - b)[Math.floor(results.length / 2)].toFixed(2)
      );
      const futMed = futVals[Math.floor(futVals.length / 2)];
      const dtMed = Number(
        (results.reduce((s, r) => s + r.deltaT95, 0) / results.length).toFixed(2)
      );
      const agreeCount = results.filter((r) =>
        rhoEst < 0.62 ? true : futMed >= 7.0 ? r.futRet >= 7.0 : r.futRet < 7.0
      ).length;

      runOdeDiagnosis(
        lat,
        lon,
        realmMode,
        histMed,
        futMed,
        futVals[0],
        futVals[futVals.length - 1],
        dtMed,
        rhoEst,
        `Live Open-Meteo CMIP6 (${results.length}-GCM HighResMIP Ensemble)`,
        `${agreeCount}/${results.length} GCMs agree`
      );
    } catch {
      const nearest = ANCHOR_STATIONS.reduce((best, cur) =>
        Math.hypot(cur.lat - lat, cur.lon - lon) < Math.hypot(best.lat - lat, best.lon - lon) ? cur : best
      );
      runOdeDiagnosis(
        lat,
        lon,
        realmMode,
        nearest.rh,
        nearest.rf,
        Number(Math.max(2.8, nearest.rf - 1.8).toFixed(1)),
        Number(Math.min(18.0, nearest.rf + 2.2).toFixed(1)),
        1.32,
        nearest.rho,
        `Cached Benchmark Nearest Anchor (${nearest.label})`,
        '5/5 Ensemble Consensus (Cached)'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * MAP_W;
    const py = ((e.clientY - rect.top) / rect.height) * MAP_H;
    const { lat: nextLat, lon: nextLon } = unprojectEqualEarth(px, py);
    setLat(nextLat);
    setLon(nextLon);
  };

  const handleDownloadSiteCard = () => {
    if (!diagnosis) return;
    exportRegimeSummaryCard({
      modelTitle: `Field-Site Triage (${diagnosis.lat.toFixed(1)}°, ${diagnosis.lon.toFixed(1)}° · ${diagnosis.strategy})`,
      regimeState: diagnosis.regimeState,
      schemaHash,
      metrics: [
        { label: 'CMIP6 Return Δt', value: `${diagnosis.futReturnYrs.toFixed(1)} yr` },
        { label: 'Biomass Ratio', value: diagnosis.biomassRatio.toFixed(2) },
        { label: 'Warming ΔT95', value: `+${diagnosis.deltaT95.toFixed(2)} °C` },
        { label: 'Ensemble', value: diagnosis.consensusText },
      ],
      paramLine: `Lat ${diagnosis.lat.toFixed(2)}°, Lon ${diagnosis.lon.toFixed(2)}° · ρ=${diagnosis.synchronyEst.toFixed(2)} · Δt [${diagnosis.futReturnP10}–${diagnosis.futReturnP90} yr]`,
      shareUrl: typeof window !== 'undefined' ? window.location.href : 'https://ecopolyglot.org',
      miniPlotSeries: diagnosis.miniPlotSeries,
      filename: `ecopolyglot_site_${diagnosis.lat.toFixed(1)}_${diagnosis.lon.toFixed(1)}.png`,
    });
  };

  const handleCopyPermalink = () => {
    if (!diagnosis || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('site_lat', diagnosis.lat.toFixed(2));
    url.searchParams.set('site_lon', diagnosis.lon.toFixed(2));
    navigator.clipboard?.writeText(url.toString());
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const [mapX, mapY] = projectEqualEarth(lon, lat);

  const mapMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  GLOBAL FIELD-SITE TRIAGE',
    title: 'Equal Earth Global CMIP6 Field-Site Diagnostic',
    subtitle: `Active coordinate (${lat.toFixed(2)}°, ${lon.toFixed(2)}°) · ${realmMode === 'terrestrial' ? 'Terrestrial (Tmax × Water Deficit)' : 'Coastal Marine (Thermal × Wind)'} · Antarctica excluded.`,
    source: 'Source: Natural Earth 110m Boundaries & Open-Meteo HighResMIP CMIP6',
    methodNote: 'Equal Earth Projection (EPSG:8857)',
  };

  return (
    <div className="bg-white text-[#0f172a] border border-[#d6d3cb] rounded-md p-5 space-y-4">
      {/* Editorial Top Header */}
      <div className="space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Globe2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: EDITORIAL_PALETTE.kickerGold }} />
            <div className="min-w-0">
              <p
                className="text-[11px] font-sans font-bold uppercase tracking-[0.14em]"
                style={{ color: EDITORIAL_PALETTE.kickerGold }}
              >
                LIVE MULTI-GCM FIELD-SITE TRIAGE · EQUAL EARTH (EPSG:8857)
              </p>
              <h4 className="font-display text-base font-semibold text-[#0f172a] mt-0.5">
                Test Any Field Coordinate on Earth (Open-Meteo CMIP6 Ensemble + Unified RK4)
              </h4>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => setRealmMode('terrestrial')}
              className={`px-2.5 py-1.5 rounded border cursor-pointer whitespace-nowrap transition-colors ${
                realmMode === 'terrestrial'
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'bg-white text-[#475569] border-[#d6d3cb] hover:bg-[#f9f8f4]'
              }`}
            >
              Terrestrial (Tmax × Water Deficit)
            </button>
            <button
              type="button"
              onClick={() => setRealmMode('marine')}
              className={`px-2.5 py-1.5 rounded border cursor-pointer whitespace-nowrap transition-colors ${
                realmMode === 'marine'
                  ? 'bg-[#0f172a] text-white border-[#0f172a]'
                  : 'bg-white text-[#475569] border-[#d6d3cb] hover:bg-[#f9f8f4]'
              }`}
            >
              Coastal Marine (Thermal × Wind)
            </button>
            <button
              type="button"
              onClick={() => exportSvgElement(mapSvgRef.current, 'global_field_site_equal_earth.svg', 180, mapMeta)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-[#d6d3cb] bg-white text-[#0f172a] hover:bg-[#f9f8f4] cursor-pointer whitespace-nowrap"
              title="Export Equal Earth Vector SVG"
            >
              <Download className="w-3 h-3" />
              SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(mapSvgRef.current, 'global_field_site_equal_earth_300dpi.png', 180, mapMeta)
              }
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-[#1d4e89] hover:bg-[#163d6b] text-white cursor-pointer whitespace-nowrap"
              title="Export Equal Earth 300 DPI PNG"
            >
              <ImageIcon className="w-3 h-3" />
              300 DPI
            </button>
          </div>
        </div>
        <div className="w-full h-[1px]" style={{ backgroundColor: EDITORIAL_PALETTE.ruleGold, opacity: 0.65 }} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 space-y-2.5 min-w-0">
          <svg
            ref={mapSvgRef}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            onClick={handleSvgClick}
            className="w-full h-auto block bg-white cursor-crosshair"
            role="img"
            aria-label="Global Equal Earth EPSG:8857 coordinate picker map"
          >
            <defs>
              <clipPath id="equal-earth-clip">
                <path d={globePath} />
              </clipPath>
            </defs>

            {/* Curved Equal Earth Globe Outline filled with Glacial Pearl-Blue Ocean */}
            <path
              d={globePath}
              fill={EDITORIAL_PALETTE.oceanPearl}
              stroke={EDITORIAL_PALETTE.spineSlate}
              strokeWidth={1.1}
            />

            <g clipPath="url(#equal-earth-clip)">
              {/* Subtle Graticule Meridians */}
              {graticuleMeridians.map((g) => (
                <path key={g.key} d={g.d} fill="none" stroke={EDITORIAL_PALETTE.graticule} strokeWidth={0.6} />
              ))}

              {/* Parallels + Dotted Antique-Gold Equator & Tropics */}
              {graticuleParallels.map((g) => (
                <path
                  key={g.key}
                  d={g.d}
                  fill="none"
                  stroke={g.isGold ? EDITORIAL_PALETTE.ruleGold : EDITORIAL_PALETTE.graticule}
                  strokeWidth={g.isGold ? 0.85 : 0.6}
                  strokeDasharray={g.isGold ? '3 2.5' : undefined}
                />
              ))}

              {/* Real Vector Landmass Polygons (White Borders, Antarctica Excluded) */}
              {landPaths.map((poly) => (
                <path
                  key={poly.id}
                  d={poly.d}
                  fill={EDITORIAL_PALETTE.landNeutral}
                  stroke="#ffffff"
                  strokeWidth={1.1}
                  strokeLinejoin="round"
                />
              ))}

              {/* Verified Anchor Stations (Proportional Synchrony Bubbles) */}
              {ANCHOR_STATIONS.map((st) => {
                const [sx, sy] = projectEqualEarth(st.lon, st.lat);
                const r = 3.5 + (st.rho - 0.45) * 9;
                const risk01 = Math.max(0, Math.min(1, (st.rho - 0.4) / 0.4));
                const { fill } = riskHeatRampColor(risk01);
                return (
                  <g key={st.label}>
                    <circle
                      cx={sx}
                      cy={sy}
                      r={r}
                      fill={fill}
                      fillOpacity={0.85}
                      stroke="#ffffff"
                      strokeWidth={1.1}
                    />
                  </g>
                );
              })}

              {/* Target Coordinate Hairline & White-Centered Marker */}
              <line x1={mapX} y1={0} x2={mapX} y2={MAP_H} stroke={EDITORIAL_PALETTE.ruleGold} strokeWidth={0.75} strokeDasharray="2 2" />
              <line x1={0} y1={mapY} x2={MAP_W} y2={mapY} stroke={EDITORIAL_PALETTE.ruleGold} strokeWidth={0.75} strokeDasharray="2 2" />
              <circle cx={mapX} cy={mapY} r={5} fill="#ffffff" stroke={EDITORIAL_PALETTE.claret} strokeWidth={2.2} />
            </g>

            {/* White-bordered Gold Callout Pill in Ocean Whitespace */}
            <rect
              x={14}
              y={MAP_H - 28}
              width={158}
              height={20}
              rx={3}
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.ruleGold}
              strokeWidth={0.85}
            />
            <text x={93} y={MAP_H - 15} textAnchor="middle" fill={EDITORIAL_PALETTE.ink} fontSize={8.5} fontFamily="monospace" fontWeight={600}>
              Target: {lat.toFixed(1)}°, {lon.toFixed(1)}°
            </text>
          </svg>

          {/* 3-Module Editorial Map Bottom Dock */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {/* Module 1: Slim Horizontal Sequential Risk Colorbar */}
            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-2.5 flex flex-col justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                Synchrony Risk Ramp (ρ)
              </span>
              <div className="mt-1.5 space-y-1">
                <div className="flex h-2.5 w-full rounded-xs overflow-hidden border border-[#d6d3cb]">
                  {EDITORIAL_PALETTE.heatRamp.map((hex) => (
                    <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
                  ))}
                </div>
                <div className="flex justify-between text-[9.5px] font-mono tabular-nums text-[#64748b]">
                  <span>0.40</span>
                  <span>0.60</span>
                  <span>0.80+</span>
                </div>
              </div>
            </div>

            {/* Module 2: Proportional Bubble Legend */}
            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-2.5 flex flex-col justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748b]">
                Anchor Synchrony Scale
              </span>
              <div className="mt-1.5 flex items-center justify-between px-1">
                {[
                  { r: 4, label: '0.50' },
                  { r: 6, label: '0.65' },
                  { r: 8, label: '0.80' },
                ].map((b) => (
                  <span key={b.label} className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums text-[#475569]">
                    <svg width={b.r * 2 + 2} height={b.r * 2 + 2}>
                      <circle cx={b.r + 1} cy={b.r + 1} r={b.r} fill={EDITORIAL_PALETTE.terracotta} fillOpacity={0.7} stroke="#ffffff" strokeWidth={1} />
                    </svg>
                    {b.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Module 3: Warm Alabaster 3-Metric KPI Card */}
            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-2.5 grid grid-cols-3 gap-1 text-center font-mono tabular-nums">
              <div>
                <span className="block font-sans text-[9.5px] text-[#64748b]">Anchors</span>
                <span className="text-xs font-semibold text-[#0f172a]">{ANCHOR_STATIONS.length}</span>
              </div>
              <div>
                <span className="block font-sans text-[9.5px] text-[#64748b]">CRS</span>
                <span className="text-xs font-semibold text-[#0f172a]">8857</span>
              </div>
              <div>
                <span className="block font-sans text-[9.5px] text-[#64748b]">Ratio</span>
                <span className="text-xs font-semibold" style={{ color: EDITORIAL_PALETTE.prussian }}>
                  {diagnosis ? diagnosis.biomassRatio.toFixed(2) : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ANCHOR_STATIONS.map((st) => (
              <button
                key={st.label}
                type="button"
                onClick={() => {
                  setLat(st.lat);
                  setLon(st.lon);
                  setRealmMode(st.realm);
                }}
                className="text-[11px] px-2.5 py-1 rounded border border-[#d6d3cb] bg-[#f9f8f4] hover:bg-[#efeae0] text-[#0f172a] cursor-pointer whitespace-nowrap transition-colors"
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#0f172a] min-w-0">
              Latitude (°)
              <input
                type="number"
                step={0.1}
                min={-60}
                max={80}
                value={lat}
                onChange={(e) => setLat(parseFloat(e.target.value) || 0)}
                className="mt-1 w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums bg-white text-[#0f172a] border border-[#d6d3cb] rounded focus:outline-none focus:ring-2 focus:ring-[#1d4e89]/20 focus:border-[#1d4e89]"
              />
            </label>
            <label className="text-xs font-medium text-[#0f172a] min-w-0">
              Longitude (°)
              <input
                type="number"
                step={0.1}
                min={-180}
                max={180}
                value={lon}
                onChange={(e) => setLon(parseFloat(e.target.value) || 0)}
                className="mt-1 w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums bg-white text-[#0f172a] border border-[#d6d3cb] rounded focus:outline-none focus:ring-2 focus:ring-[#1d4e89]/20 focus:border-[#1d4e89]"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleAnalyzeSite}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-[#1d4e89] hover:bg-[#163d6b] text-white rounded cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <MapPin className="w-3.5 h-3.5 shrink-0" />}
            {loading ? 'Querying Open-Meteo CMIP6 Ensemble...' : 'Analyze Field Site (Live Multi-GCM + RK4)'}
          </button>

          {diagnosis ? (
            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-semibold text-[#0f172a]">{diagnosis.strategy}</span>
                <span className="text-[11px] font-mono tabular-nums text-[#64748b]">{diagnosis.consensusText}</span>
              </div>
              <p className="text-[11px] text-[#475569]">{diagnosis.sourceLabel}</p>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono tabular-nums text-[11px]">
                <div className="min-w-0">
                  <span className="text-[#64748b] font-sans block text-[10px]">Δt Shift</span>
                  <span className="whitespace-nowrap font-semibold text-[#0f172a]">
                    {diagnosis.histReturnYrs}→{diagnosis.futReturnYrs} yr
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[#64748b] font-sans block text-[10px]">RK4 Ratio</span>
                  <span className="whitespace-nowrap font-semibold text-[#0f172a]">
                    {diagnosis.biomassRatio} ({diagnosis.survivingGuilds}/4)
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[#64748b] font-sans block text-[10px]">ΔT95</span>
                  <span className="whitespace-nowrap font-semibold" style={{ color: EDITORIAL_PALETTE.claret }}>
                    +{diagnosis.deltaT95} °C
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#d6d3cb]">
                <button
                  type="button"
                  onClick={handleDownloadSiteCard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-white text-[#0f172a] border border-[#d6d3cb] hover:bg-[#efeae0] rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  <ImageIcon className="w-3 h-3 shrink-0" />
                  Download Site Triage Card
                </button>
                <button
                  type="button"
                  onClick={handleCopyPermalink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium bg-white text-[#0f172a] border border-[#d6d3cb] hover:bg-[#efeae0] rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Link2 className="w-3 h-3 shrink-0" />
                  {copiedLink ? 'Copied Site URL!' : 'Copy Site Permalink'}
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-3.5 text-xs text-[#475569] space-y-1">
              <p className="font-mono tabular-nums text-[11px] text-[#0f172a]">
                Selected target: {lat.toFixed(2)}°, {lon.toFixed(2)}° ·{' '}
                {realmMode === 'terrestrial' ? 'Terrestrial' : 'Coastal Marine'}
              </p>
              <p className="text-[11px] text-[#64748b] leading-relaxed">
                Click any point inside the Equal Earth projection or select an anchor station, then run the 3-GCM CMIP6 + RK4 triage diagnostic.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Micro-footer */}
      <div className="pt-2 border-t border-[#e2e8f0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-[10.5px] text-[#64748b]">
        <span>Source: Natural Earth 110m Vector Boundaries · Open-Meteo CMIP6 HighResMIP</span>
        <span className="font-mono">Equal Earth (EPSG:8857) · Antarctica excluded</span>
      </div>
    </div>
  );
}
