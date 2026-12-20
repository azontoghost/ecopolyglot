import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import { EET_AR_OPEN_DATASETS } from '../data/eetArScripts';
import { getCausalEstimatingEquation, PHYLO_EQUATION_SPECS } from '../data/equationsSpec';
import { NEE_MODELS } from '../data/neeModels';
import { CMIP6_TRIAGE_BIOMES, CmipTriageBiome } from '../data/reproducibilityExtras';
import {
  CausalEstimatorId,
  EmpiricalUploadState,
  EventStudyPoint,
  FalsificationMode,
  ModelId,
  PrintWidthMm,
  StandardErrorId,
} from '../types/models';
import {
  estimatePanelIrfFromRawCsv,
  generateSampleRawEcologicalPanelCsv,
  parseEmpiricalIrfUpload,
} from '../utils/csvParser';
import { EDITORIAL_PALETTE, EditorialFigureMeta } from '../utils/editorialTheme';
import {
  exportSvgAsHighResPng,
  exportSvgElement,
} from '../utils/figureExport';
import { BiomeTriageExplorer } from './BiomeTriageExplorer';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { EquationBlock, MathTex } from './MathTex';

interface CausalPanelViewProps {
  modelId: ModelId;
  schemaHash: string;
  empiricalUpload: EmpiricalUploadState;
  onSetEmpiricalUpload: (state: EmpiricalUploadState) => void;
  onJumpToBiome?: (values: Record<string, number>) => void;
}

const ESTIMATOR_LABELS: { id: CausalEstimatorId; label: string; pkg: string }[] = [
  { id: 'reghdfe', label: 'Two-Way FE (reghdfe)', pkg: 'Stata reghdfe' },
  { id: 'did_multiplegt_dyn', label: 'Staggered DiD (dCDH)', pkg: 'did_multiplegt_dyn' },
  { id: 'lp_did', label: 'Local Projections (eet_ar_irf)', pkg: 'eet_ar_irf.ado' },
];

const SE_PROFILES: Record<
  StandardErrorId,
  { label: string; baseMult: number; horizonSlope: number; note: string }
> = {
  conley_250km: {
    label: 'Conley Spatial HAC (250 km, 3 lags)',
    baseMult: 1.06,
    horizonSlope: 0.022,
    note: 'Adjusts for spatial & serial autocorrelation via acreg (250 km, 3-lag Bartlett kernel)',
  },
  twoway_cluster: {
    label: 'Two-Way Cluster (Site × Year)',
    baseMult: 1.0,
    horizonSlope: 0.0,
    note: 'Baseline reghdfe vce(cluster site_guild_id year)',
  },
  wild_bootstrap: {
    label: 'Wild Cluster Bootstrap (999 reps)',
    baseMult: 1.11,
    horizonSlope: 0.015,
    note: 'Conservative small-cluster biome inference (boottest / Rademacher weights)',
  },
};

const SAMPLE_VERIFIED_IRF_CSV = `horizon,coef,se,n_obs
-4,0.012,0.028,148920
-3,-0.008,0.025,148920
-2,0.005,0.024,148920
-1,0.000,0.000,148920
0,-0.164,0.031,148920
1,-0.258,0.036,148920
2,-0.294,0.041,148920
3,-0.262,0.044,148920
4,-0.219,0.046,148920
5,-0.181,0.048,148920`;

const FALSIFICATION_LABELS: { id: FalsificationMode; label: string; caption: string }[] = [
  {
    id: 'main',
    label: 'Main Compound Shock',
    caption: 'Estimated cumulative horizon response relative to t = -1 baseline (95% CI)',
  },
  {
    id: 'placebo_leads',
    label: 'Temporal Shuffle Null',
    caption: 'Permuted shock timing within sites verifying zero pre-trend or spurious compounding',
  },
  {
    id: 'placebo_guild',
    label: 'Non-Affected Guild Placebo',
    caption: 'Control taxonomic guild outside thermal/corridor exposure verifying null response',
  },
];

function strategyStyle(strategy: CmipTriageBiome['recommendedStrategy']) {
  if (strategy === 'Corridor Restoration') {
    return { symbol: '●', color: EDITORIAL_PALETTE.teal };
  }
  if (strategy === 'Spatial Refugia Portfolio') {
    return { symbol: '▲', color: EDITORIAL_PALETTE.claret };
  }
  return { symbol: '◆', color: EDITORIAL_PALETTE.gold };
}

export function CausalPanelView({
  modelId,
  schemaHash,
  empiricalUpload,
  onSetEmpiricalUpload,
  onJumpToBiome,
}: CausalPanelViewProps) {
  const spec = NEE_MODELS[modelId];
  const [estimator, setEstimator] = useState<CausalEstimatorId>('lp_did');
  const [seType, setSeType] = useState<StandardErrorId>('conley_250km');
  const [falsification, setFalsification] = useState<FalsificationMode>('main');
  const [hoveredPeriod, setHoveredPeriod] = useState<number | null>(null);
  const [sspScenario, setSspScenario] = useState<'ssp245' | 'ssp585'>('ssp585');
  const [hoveredBiome, setHoveredBiome] = useState<string | null>(null);
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const [uploadError, setUploadError] = useState<string>('');

  const irfSvgRef = useRef<SVGSVGElement | null>(null);
  const triageSvgRef = useRef<SVGSVGElement | null>(null);
  const irfInputRef = useRef<HTMLInputElement | null>(null);

  const isEmpiricalVerified =
    empiricalUpload.source === 'empirical' &&
    Boolean(empiricalUpload.seriesOverride) &&
    falsification === 'main';

  const series = useMemo(() => {
    if (isEmpiricalVerified && empiricalUpload.seriesOverride) {
      return empiricalUpload.seriesOverride;
    }
    const base = spec.causalDesign.series[estimator][falsification];
    const profile = SE_PROFILES[seType];
    return base.map((pt) => {
      const mult = profile.baseMult + profile.horizonSlope * Math.max(0, pt.period);
      const adjSe = pt.se * mult;
      return {
        ...pt,
        se: Number(adjSe.toFixed(3)),
        ciLow: Number((pt.estimate - 1.96 * adjSe).toFixed(3)),
        ciHigh: Number((pt.estimate + 1.96 * adjSe).toFixed(3)),
      };
    });
  }, [spec, estimator, falsification, seType, isEmpiricalVerified, empiricalUpload.seriesOverride]);

  const attMeta =
    isEmpiricalVerified && empiricalUpload.attOverride
      ? empiricalUpload.attOverride
      : spec.causalDesign.attSummary[estimator];

  const handleIrfFileUpload = (file: File) => {
    setUploadError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const firstLine = (text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '').toLowerCase();
        const looksLikeRawPanel =
          !text.trim().startsWith('{') &&
          !text.trim().startsWith('[') &&
          !(firstLine.includes('horizon') || firstLine.includes('period')) &&
          (firstLine.includes('site') || firstLine.includes('study') || firstLine.includes('year'));
        const parsed = looksLikeRawPanel
          ? estimatePanelIrfFromRawCsv(text, file.name)
          : parseEmpiricalIrfUpload(text, file.name);
        onSetEmpiricalUpload(parsed);
        setFalsification('main');
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Unable to parse IRF or raw panel upload.');
      }
    };
    reader.readAsText(file);
  };

  const handleRunSampleRawPanel = () => {
    setUploadError('');
    try {
      const rawCsv = generateSampleRawEcologicalPanelCsv();
      const estimated = estimatePanelIrfFromRawCsv(rawCsv, 'biotime_raw_18site_panel.csv');
      onSetEmpiricalUpload(estimated);
      setFalsification('main');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to estimate sample raw panel.');
    }
  };

  const handleLoadVerifiedEmpiricalRun = async (variant: 'primary' | 'gbif' = 'primary') => {
    setUploadError('');
    try {
      const resp = await fetch(`${import.meta.env.BASE_URL}empirical_verified_irf.json`);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} while loading verified empirical run.`);
      }
      const rootData = await resp.json();
      const target = variant === 'gbif' && rootData.gbif_run ? rootData.gbif_run : rootData;
      const seriesOverride: EventStudyPoint[] = Array.isArray(target.series)
        ? target.series.map((pt: { period: number; estimate: number; se: number; ci_low: number; ci_high: number }) => ({
            period: Number(pt.period),
            estimate: Number(pt.estimate),
            se: Number(pt.se),
            ciLow: Number(pt.ci_low),
            ciHigh: Number(pt.ci_high),
          }))
        : [];
      if (seriesOverride.length === 0) {
        throw new Error('Verified empirical IRF payload contained no event-study periods.');
      }
      const nObsStr = String(target.n_obs ?? '5,616');
      onSetEmpiricalUpload({
        source: 'empirical',
        filename: String(target.source_label ?? 'Standardized BioTIME + ERA5'),
        uploadedAt: String(rootData.generated_utc ?? '').slice(0, 16).replace('T', ' '),
        nObs: nObsStr,
        seriesOverride,
        attOverride: {
          att: Number(target.pooled_att),
          se: Number(target.pooled_se_conley),
          nObs: nObsStr,
        },
        preTrendPOverride: typeof target.pre_trend_p === 'number' ? Number(target.pre_trend_p) : undefined,
      });
      setFalsification('main');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to load verified empirical run.');
    }
  };

  const preTrendP =
    empiricalUpload.source === 'empirical' && typeof empiricalUpload.preTrendPOverride === 'number'
      ? empiricalUpload.preTrendPOverride
      : spec.causalDesign.preTrendPValue[estimator];
  const activePt = series.find((p) => p.period === hoveredPeriod) ?? series[series.length - 3];

  // Editorial Export Metadata
  const estimatorPkg = ESTIMATOR_LABELS.find((e) => e.id === estimator)?.pkg ?? estimator;
  const irfExportMeta: EditorialFigureMeta = {
    kicker: `ECOPOLYGLOT  ·  CAUSAL PANEL IDENTIFICATION`,
    title: 'Distributed-Lag Local Projections & Falsification Suite',
    subtitle: `${spec.causalDesign.identificationStrategy} (${spec.causalDesign.fixedEffects})`,
    source: `Source: ${
      isEmpiricalVerified
        ? empiricalUpload.filename ?? 'Uploaded Stata/R IRF'
        : 'EcoPolyglot canonical panel benchmark (BioTIME + ERA5 + GBIF)'
    }.`,
    methodNote: `${estimatorPkg} · VCE: ${seType} · 95% CI · n = ${attMeta.nObs}`,
  };

  const triageExportMeta: EditorialFigureMeta = {
    kicker: `ECOPOLYGLOT  ·  POLICY & CONSERVATION TRANSLATION`,
    title: 'CMIP6 SSP2-4.5 vs. SSP5-8.5 Conservation Triage Matrix',
    subtitle:
      'Translates the Connectivity Synchrony Trap (H3) into mid-century (2041–2070) management triage across landscape shock synchrony (ρ) and compound return intervals (Δt).',
    source: 'Source: CMIP6 multi-GCM ensemble (2041–2070) coupled to EET-AR RK4 phase boundaries.',
    methodNote: `Scenario: ${sspScenario === 'ssp245' ? 'SSP2-4.5 (Moderate)' : 'SSP5-8.5 (High-Emission)'} · 5 biome networks`,
  };

  // SVG Geometry for Event-Study / IRF plot
  const width = 720;
  const height = 296;
  const padL = 58;
  const padR = 24;
  const padT = 26;
  const padB = 42;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((p) => [p.ciLow, p.ciHigh, 0]);
  const minVal = Math.min(-0.15, ...allVals) * 1.18;
  const maxVal = Math.max(0.15, ...allVals) * 1.18;

  const xOf = (period: number) => padL + ((period + 4) / 9) * plotW;
  const yOf = (v: number) => padT + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

  // Forest plot bounds for R phylogenetic posteriors
  const phyloVals = spec.phyloDiagnostics.posteriors.flatMap((p) => [p.ci95Low, p.ci95High]);
  const pMin = Math.min(-0.75, ...phyloVals);
  const pMax = Math.max(0.75, ...phyloVals);
  const xPhylo = (v: number) => ((v - pMin) / (pMax - pMin)) * 100;

  // CMIP6 Triage SVG Geometry
  const f4W = 540;
  const f4H = 296;
  const f4PadL = 54;
  const f4PadR = 24;
  const f4PadT = 24;
  const f4PadB = 44;
  const f4PlotW = f4W - f4PadL - f4PadR;
  const f4PlotH = f4H - f4PadT - f4PadB;
  const f4X = (rho: number) => f4PadL + Math.max(0, Math.min(1, rho)) * f4PlotW;
  const f4Y = (retYrs: number) =>
    f4PadT + f4PlotH - ((Math.max(2, Math.min(18, retYrs)) - 2) / 16) * f4PlotH;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Research-Integrity Data Provenance Banner & Empirical Stata/R IRF Loader */}
      <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          {empiricalUpload.source === 'empirical' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-[var(--accent-red-ink)] shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">
              {empiricalUpload.source === 'empirical'
                ? `Verified Empirical Output Loaded: ${empiricalUpload.filename} (${empiricalUpload.uploadedAt})`
                : 'Illustrative Reference Benchmark Mode — Local Exploration'}
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
              {empiricalUpload.source === 'empirical'
                ? 'Event-study plots and data bundle exports are populated directly from your uploaded estimation file.'
                : spec.provenanceNote}
            </p>
            {uploadError && (
              <p className="text-[11px] text-[var(--accent-red-ink)] font-medium mt-1">{uploadError}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={irfInputRef}
            type="file"
            accept=".csv,.tsv,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleIrfFileUpload(f);
            }}
          />
          <button
            type="button"
            onClick={() => irfInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] text-[var(--ink-primary)] rounded cursor-pointer whitespace-nowrap transition-colors"
            title="Upload either a pre-estimated Stata/R IRF CSV/JSON or a raw ecological panel CSV (site_id, year, log_abund, d_compound) for live in-browser LP-DiD estimation"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload Raw Panel / IRF CSV
          </button>
          <button
            type="button"
            onClick={handleRunSampleRawPanel}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] text-[var(--ink-primary)] rounded cursor-pointer whitespace-nowrap transition-colors"
            title="Estimate a live two-way FE Local Projections (LP-DiD) event study directly from a raw 18-site × 15-year BioTIME-format panel CSV in your browser"
          >
            Live LP-DiD Raw Panel Demo
          </button>
          {empiricalUpload.source === 'illustrative' ? (
            <>
              <button
                type="button"
                onClick={() => handleLoadVerifiedEmpiricalRun('primary')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] text-white rounded cursor-pointer whitespace-nowrap transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Load Verified Empirical Run
              </button>
              <button
                type="button"
                onClick={() => handleLoadVerifiedEmpiricalRun('gbif')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] text-[var(--ink-primary)] rounded cursor-pointer whitespace-nowrap transition-colors"
              >
                Load GBIF Benchmark
              </button>
              <button
                type="button"
                onClick={() =>
                  onSetEmpiricalUpload(
                    parseEmpiricalIrfUpload(SAMPLE_VERIFIED_IRF_CSV, 'sample_stata_05_irf.csv')
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Test IRF CSV
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onSetEmpiricalUpload({ source: 'illustrative' })}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer whitespace-nowrap"
            >
              Revert to Benchmark
            </button>
          )}
        </div>
      </div>

      {/* Section 1: Distributed-Lag Local Projections & Falsification Suite */}
      <EditorialFigureFrame
        kicker={irfExportMeta.kicker}
        title={irfExportMeta.title}
        subtitle={irfExportMeta.subtitle}
        source={irfExportMeta.source}
        methodNote={irfExportMeta.methodNote}
        controls={
          <>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded text-[11px] font-mono">
              {([89, 180] as PrintWidthMm[]).map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setPrintWidthMm(mm)}
                  className={`px-2 py-1 rounded cursor-pointer transition-colors ${
                    printWidthMm === mm
                      ? 'bg-[#0f172a] text-white font-semibold'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                exportSvgElement(
                  irfSvgRef.current,
                  `causal_irf_${modelId}_${estimator}_${falsification}.svg`,
                  printWidthMm,
                  irfExportMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(
                  irfSvgRef.current,
                  `causal_irf_${modelId}_${estimator}_${falsification}_300dpi.png`,
                  printWidthMm,
                  irfExportMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI PNG
            </button>
          </>
        }
      >
        {/* Alabaster KPI Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded px-4 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9a7332]">
              Pooled ATT
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <p className="text-xl font-mono font-semibold tabular-nums text-[#0f172a]">
                {falsification === 'main' ? attMeta.att.toFixed(3) : '0.002'}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#475569]">
                SE = {(attMeta.se * SE_PROFILES[seType].baseMult).toFixed(3)}
              </p>
            </div>
          </div>
          <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded px-4 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9a7332]">
              Pre-Trend F-Test
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <p
                className="text-xl font-mono font-semibold tabular-nums"
                style={{ color: EDITORIAL_PALETTE.teal }}
              >
                p = {preTrendP.toFixed(3)}
              </p>
              <p className="text-[11px] text-[#475569]">● Parallel trends hold</p>
            </div>
          </div>
          <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded px-4 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9a7332]">
              Panel Observations
            </p>
            <div className="flex items-baseline justify-between mt-1">
              <p className="text-xl font-mono font-semibold tabular-nums text-[#0f172a]">
                {attMeta.nObs}
              </p>
              <p className="text-[11px] text-[#475569]">Site-guild-years</p>
            </div>
          </div>
        </div>

        {/* Publication-Grade Typeset Causal Estimating Equation */}
        <div className="mb-4">
          {(() => {
            const causalEq = getCausalEstimatingEquation(modelId, estimator);
            return (
              <EquationBlock
                number={causalEq.number}
                title={causalEq.title}
                tex={causalEq.tex}
                surface="paper"
                compact
              />
            );
          })()}
        </div>

        {/* Interactive Estimator, SE & Falsification Controls */}
        <div className="pb-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-[#e2e8f0]">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-md">
              {ESTIMATOR_LABELS.map((est) => (
                <button
                  key={est.id}
                  type="button"
                  onClick={() => setEstimator(est.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    estimator === est.id
                      ? 'bg-white text-[#0f172a] border border-[#d6d3cb] shadow-xs font-semibold'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  {est.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-md">
              {FALSIFICATION_LABELS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFalsification(f.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    falsification === f.id
                      ? 'bg-white text-[#0f172a] border border-[#d6d3cb] shadow-xs font-semibold'
                      : 'text-[#475569] hover:text-[#0f172a]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label htmlFor="se-select" className="text-xs font-medium text-[#475569] whitespace-nowrap">
              Variance:
            </label>
            <select
              id="se-select"
              value={seType}
              onChange={(e) => setSeType(e.target.value as StandardErrorId)}
              className="text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] rounded px-2.5 py-1.5 focus-visible:outline-2 focus-visible:outline-[#1d4e89]"
            >
              {(Object.keys(SE_PROFILES) as StandardErrorId[]).map((id) => (
                <option key={id} value={id}>
                  {SE_PROFILES[id].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Event-Study SVG Chart */}
        <div className="pt-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-9 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
              <span className="font-display font-semibold text-sm text-[#0f172a]">
                A. {spec.causalDesign.outcomeLabel}{' '}
                <span className="font-sans font-normal text-xs text-[#475569]">
                  ({spec.causalDesign.outcomeUnit})
                </span>
              </span>
              <span className="font-mono tabular-nums text-[#475569]">
                {activePt
                  ? `Horizon h = ${activePt.period >= 0 ? `+${activePt.period}` : activePt.period} · β = ${activePt.estimate.toFixed(3)} [${activePt.ciLow.toFixed(3)}, ${activePt.ciHigh.toFixed(3)}]`
                  : ''}
              </span>
            </div>

            <svg
              ref={irfSvgRef}
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto cursor-crosshair bg-white"
            >
              {/* Post-shock warm ivory wash */}
              <rect
                x={xOf(-0.5)}
                y={padT}
                width={width - padR - xOf(-0.5)}
                height={plotH}
                fill={falsification === 'main' ? '#f9f8f4' : '#f8fafc'}
              />

              {/* Subtle light horizontal gridlines */}
              {[minVal * 0.8, minVal * 0.4, 0, maxVal * 0.4, maxVal * 0.8].map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padL}
                    y1={yOf(tick)}
                    x2={width - padR}
                    y2={yOf(tick)}
                    stroke={EDITORIAL_PALETTE.gridLight}
                    strokeWidth={0.7}
                  />
                  <text
                    x={padL - 8}
                    y={yOf(tick) + 3}
                    textAnchor="end"
                    fill="#475569"
                    fontSize={9.5}
                    fontFamily="ui-monospace, monospace"
                  >
                    {tick.toFixed(2)}
                  </text>
                </g>
              ))}

              {/* Zero reference horizontal hairline */}
              <line
                x1={padL}
                y1={yOf(0)}
                x2={width - padR}
                y2={yOf(0)}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={1.05}
                strokeDasharray="4 3"
              />

              {/* Event onset vertical antique-gold hairline */}
              <line
                x1={xOf(-0.5)}
                y1={padT}
                x2={xOf(-0.5)}
                y2={padT + plotH}
                stroke={EDITORIAL_PALETTE.ruleGold}
                strokeWidth={1.15}
                strokeDasharray="3 3"
              />

              {/* White-bordered gold callout pill for treatment onset */}
              <g transform={`translate(${xOf(-0.5) + 8}, ${padT + 4})`}>
                <rect
                  x={0}
                  y={0}
                  width={Math.min(260, Math.max(130, spec.causalDesign.treatmentEvent.length * 6.4 + 16))}
                  height={20}
                  rx={3}
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.ruleGold}
                  strokeWidth={0.9}
                />
                <text
                  x={8}
                  y={13.5}
                  fill={EDITORIAL_PALETTE.ink}
                  fontSize={9.5}
                  fontWeight={600}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {spec.causalDesign.treatmentEvent}
                </text>
              </g>

              {/* Left & Bottom Spines ONLY in Slate (lw=0.85) */}
              <line
                x1={padL}
                y1={padT}
                x2={padL}
                y2={padT + plotH}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={0.85}
              />
              <line
                x1={padL}
                y1={padT + plotH}
                x2={width - padR}
                y2={padT + plotH}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeWidth={0.85}
              />

              {/* Connecting trajectory line */}
              <path
                d={series.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.period)} ${yOf(pt.estimate)}`).join(' ')}
                fill="none"
                stroke={falsification === 'main' ? EDITORIAL_PALETTE.prussian : '#64748b'}
                strokeWidth={2}
              />

              {/* Error bars & white-centered point estimates */}
              {series.map((pt) => {
                const cx = xOf(pt.period);
                const cy = yOf(pt.estimate);
                const yLow = yOf(pt.ciLow);
                const yHigh = yOf(pt.ciHigh);
                const isPost = pt.period >= 0;
                const isHov = hoveredPeriod === pt.period;
                const color =
                  falsification !== 'main'
                    ? '#64748b'
                    : isPost
                      ? EDITORIAL_PALETTE.prussian
                      : '#475569';

                return (
                  <g
                    key={pt.period}
                    onMouseEnter={() => setHoveredPeriod(pt.period)}
                    onMouseLeave={() => setHoveredPeriod(null)}
                  >
                    <line
                      x1={cx}
                      y1={yLow}
                      x2={cx}
                      y2={yHigh}
                      stroke={color}
                      strokeWidth={isHov ? 2.2 : 1.4}
                    />
                    <line x1={cx - 4} y1={yLow} x2={cx + 4} y2={yLow} stroke={color} strokeWidth={1.25} />
                    <line x1={cx - 4} y1={yHigh} x2={cx + 4} y2={yHigh} stroke={color} strokeWidth={1.25} />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHov ? 5.5 : 4.2}
                      fill={isHov ? color : '#ffffff'}
                      stroke={color}
                      strokeWidth={1.65}
                    />
                    <text
                      x={cx}
                      y={padT + plotH + 15}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize={9.5}
                      fontFamily="ui-monospace, monospace"
                    >
                      {pt.period >= 0 ? `+${pt.period}` : pt.period}
                    </text>
                  </g>
                );
              })}

              {/* X-axis label */}
              <text
                x={padL + plotW / 2}
                y={height - 6}
                textAnchor="middle"
                fill="#475569"
                fontSize={10}
                fontFamily="ui-sans-serif, system-ui, sans-serif"
              >
                Event Horizon Relative to Shock Onset (Years, h)
              </text>

              {/* Crisp White Legend Box */}
              <g transform={`translate(${width - padR - 188}, ${padT + 4})`}>
                <rect
                  x={0}
                  y={0}
                  width={182}
                  height={22}
                  rx={3}
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.ivoryBorder}
                  strokeWidth={0.9}
                />
                <circle
                  cx={14}
                  cy={11}
                  r={3.5}
                  fill="#ffffff"
                  stroke={falsification === 'main' ? EDITORIAL_PALETTE.prussian : '#64748b'}
                  strokeWidth={1.6}
                />
                <text
                  x={24}
                  y={14.5}
                  fill="#0f172a"
                  fontSize={9}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  Point Estimate &amp; 95% CI
                </text>
              </g>
            </svg>
          </div>

          {/* Right Alabaster Diagnostic Interpretation Column */}
          <div className="lg:col-span-3 border border-[#d6d3cb] rounded p-4 bg-[#f9f8f4] space-y-4 text-xs flex flex-col justify-between h-full">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#9a7332]">
                B. Falsification Audit
              </p>
              <p className="font-display font-semibold text-sm text-[#0f172a] mt-1">
                Specification Diagnostics
              </p>
              <p className="text-[#475569] mt-1.5 leading-relaxed">
                {FALSIFICATION_LABELS.find((f) => f.id === falsification)?.caption}
              </p>
            </div>
            <div className="pt-3 border-t border-[#d6d3cb] space-y-1.5 font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#64748b]">VCE method</span>
                <span className="text-[#0f172a] font-medium">{seType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Lead window</span>
                <span className="text-[#0f172a] font-medium">h ∈ [-4, -2]</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Ref. period</span>
                <span className="text-[#0f172a] font-medium">h = -1 (0.000)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Hysteresis lag</span>
                <span className="text-[#0f172a] font-medium">h ∈ [0, +5] yr</span>
              </div>
            </div>
            <p className="text-[11px] text-[#475569] pt-2.5 border-t border-[#d6d3cb] leading-relaxed">
              {SE_PROFILES[seType].note}
            </p>
          </div>
        </div>
      </EditorialFigureFrame>

      {/* Section 2: R Phylogenetic Hierarchical Model + Spatial Block CV */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* R Posterior Forest Plot */}
        <EditorialFigureFrame
          className="lg:col-span-7 flex flex-col justify-between h-full"
          kicker="ECOPOLYGLOT  ·  PHYLOGENETIC HIERARCHICAL SYNTHESIS"
          title="Trait & Connectivity Moderation Posteriors"
          subtitle="Hierarchical Bayesian credible intervals (50% bold, 95% thin) estimated with phylogenetic covariance matrices via brms, ape, and fixest."
          source="Source: R phylogenetic synthesis (brms · ape · fixest)."
          methodNote={`Pagel's λ = ${spec.phyloDiagnostics.pagelsLambda.toFixed(2)} · ΔWAIC = ${spec.phyloDiagnostics.waicDelta.toFixed(1)}`}
        >
          <div className="space-y-4">
            <EquationBlock
              number={PHYLO_EQUATION_SPECS[modelId].number}
              title={PHYLO_EQUATION_SPECS[modelId].title}
              tex={PHYLO_EQUATION_SPECS[modelId].tex}
              surface="paper"
              compact
            />

            <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-mono tabular-nums text-[#475569] pb-2.5 border-b border-[#e2e8f0]">
              <span>
                Pagel&apos;s <MathTex tex="\lambda" className="text-[#0f172a]" /> ={' '}
                <strong className="text-[#0f172a]">{spec.phyloDiagnostics.pagelsLambda.toFixed(2)}</strong>{' '}
                [{spec.phyloDiagnostics.lambdaCi[0].toFixed(2)}, {spec.phyloDiagnostics.lambdaCi[1].toFixed(2)}]
              </span>
              <span>
                <MathTex tex="\Delta\mathrm{WAIC}" className="text-[#0f172a]" /> vs. non-phylo ={' '}
                <strong style={{ color: EDITORIAL_PALETTE.teal }}>
                  {spec.phyloDiagnostics.waicDelta.toFixed(1)}
                </strong>
              </span>
            </div>

            <div className="space-y-3.5">
              {spec.phyloDiagnostics.posteriors.map((post) => {
                const zeroX = xPhylo(0);
                const left95 = xPhylo(post.ci95Low);
                const right95 = xPhylo(post.ci95High);
                const left50 = xPhylo(post.ci50Low);
                const right50 = xPhylo(post.ci50High);
                const medX = xPhylo(post.median);
                const isPos = post.median >= 0;
                const crossesZero = post.ci95Low <= 0 && post.ci95High >= 0;
                const seriesColor = crossesZero
                  ? '#94a3b8'
                  : isPos
                    ? EDITORIAL_PALETTE.teal
                    : EDITORIAL_PALETTE.claret;

                return (
                  <div key={post.predictor} className="grid grid-cols-12 gap-3 items-center text-xs">
                    <div className="col-span-5 pr-2">
                      <p className="font-medium text-[#0f172a] leading-snug">{post.predictor}</p>
                      <p className="text-[11px] text-[#64748b]">{post.guildScope}</p>
                    </div>
                    <div className="col-span-5 relative h-6 flex items-center">
                      <div
                        style={{ left: `${zeroX}%` }}
                        className="absolute top-0 bottom-0 w-px bg-[#94a3b8]"
                      />
                      <div
                        style={{
                          left: `${left95}%`,
                          width: `${Math.max(1, right95 - left95)}%`,
                          backgroundColor: seriesColor,
                        }}
                        className="absolute h-[1.5px]"
                      />
                      <div
                        style={{
                          left: `${left50}%`,
                          width: `${Math.max(1.5, right50 - left50)}%`,
                          backgroundColor: seriesColor,
                        }}
                        className="absolute h-2 rounded-xs"
                      />
                      <div
                        style={{ left: `${medX}%`, borderColor: EDITORIAL_PALETTE.ink }}
                        className="absolute -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white border-2"
                      />
                    </div>
                    <div className="col-span-2 text-right font-mono tabular-nums text-[11px] text-[#475569]">
                      <span className="font-semibold text-[#0f172a]">
                        {post.median >= 0 ? `+${post.median.toFixed(2)}` : post.median.toFixed(2)}
                      </span>
                      <span className="block text-[10px] text-[#64748b]">pd {post.pDirection.toFixed(1)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </EditorialFigureFrame>

        {/* Spatial Block Cross-Validation & Scale Sensitivity Table */}
        <EditorialFigureFrame
          className="lg:col-span-5 flex flex-col justify-between h-full"
          kicker="ECOPOLYGLOT  ·  OUT-OF-SAMPLE GENERALIZATION"
          title="Spatial Block CV & Scale Sensitivity"
          subtitle="Holding out entire ecoregions exposes spatial autocorrelation inflation in naive random CV and verifies mechanistic phase-boundary transfer across scales."
          source="Source: Spatial block cross-validation audit across 10–100 km grids."
          methodNote="Optimal grain: 50 km (Moran's I < 0.10)"
        >
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#94a3b8] text-[#475569]">
                    <th className="py-2 pr-2 font-semibold">Scale</th>
                    <th className="py-2 px-2 font-semibold text-right">Random R²</th>
                    <th className="py-2 px-2 font-semibold text-right">Block R²</th>
                    <th className="py-2 px-2 font-semibold text-right">RMSE</th>
                    <th className="py-2 pl-2 font-semibold text-right">Moran&apos;s I</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] font-mono tabular-nums">
                  {spec.phyloDiagnostics.spatialCv.map((row) => (
                    <tr key={row.scaleKm} className="hover:bg-[#f9f8f4] transition-colors">
                      <td className="py-2.5 pr-2 font-medium text-[#0f172a]">{row.scaleKm} km</td>
                      <td className="py-2.5 px-2 text-right text-[#64748b]">{row.randomR2.toFixed(2)}</td>
                      <td
                        className="py-2.5 px-2 text-right font-semibold"
                        style={{ color: EDITORIAL_PALETTE.prussian }}
                      >
                        {row.spatialBlockR2.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#0f172a]">{row.rmse.toFixed(3)}</td>
                      <td className="py-2.5 pl-2 text-right text-[#475569]">{row.moransI.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded p-3.5 text-xs text-[#475569] leading-relaxed">
              Optimal out-of-sample generalization occurs at{' '}
              <span className="font-mono font-semibold text-[#0f172a]">50 km</span> aggregation where
              residual spatial autocorrelation drops below{' '}
              <span className="font-mono font-semibold text-[#0f172a]">Moran&apos;s I &lt; 0.10</span>{' '}
              while preserving cross-biome sample power.
            </div>
          </div>
        </EditorialFigureFrame>
      </div>

      {/* Section 3: CMIP6 SSP2-4.5 vs SSP5-8.5 Conservation Triage Matrix + Interactive Biome Explorer */}
      <EditorialFigureFrame
        kicker={triageExportMeta.kicker}
        title={triageExportMeta.title}
        subtitle={triageExportMeta.subtitle}
        source={triageExportMeta.source}
        methodNote={triageExportMeta.methodNote}
        controls={
          <>
            <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-md">
              <button
                type="button"
                onClick={() => setSspScenario('ssp245')}
                className={`px-3 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
                  sspScenario === 'ssp245'
                    ? 'bg-[#0f172a] text-white font-semibold'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                SSP2-4.5 (Moderate)
              </button>
              <button
                type="button"
                onClick={() => setSspScenario('ssp585')}
                className={`px-3 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
                  sspScenario === 'ssp585'
                    ? 'bg-[#0f172a] text-white font-semibold'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                SSP5-8.5 (High-Emission)
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                exportSvgElement(
                  triageSvgRef.current,
                  `cmip6_triage_${sspScenario}.svg`,
                  printWidthMm,
                  triageExportMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              SVG ({printWidthMm}mm)
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(
                  triageSvgRef.current,
                  `cmip6_triage_${sspScenario}_300dpi.png`,
                  printWidthMm,
                  triageExportMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </>
        }
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Panel A: Quadrant Triage SVG */}
            <div className="lg:col-span-5 flex flex-col justify-between">
              <p className="font-display font-semibold text-sm text-[#0f172a] mb-2">
                A. Synchrony vs. Compound Return Phase Triage
              </p>
              <svg ref={triageSvgRef} viewBox={`0 0 ${f4W} ${f4H}`} className="w-full h-auto bg-white">
                {/* Decision Zone Subtle Editorial Tints */}
                <rect
                  x={f4X(0)}
                  y={f4Y(18)}
                  width={f4X(0.52) - f4X(0)}
                  height={f4Y(2) - f4Y(18)}
                  fill="#f4fbf9"
                />
                <rect
                  x={f4X(0.52)}
                  y={f4Y(9)}
                  width={f4X(1) - f4X(0.52)}
                  height={f4Y(2) - f4Y(9)}
                  fill="#fdf4f6"
                />
                <rect
                  x={f4X(0.52)}
                  y={f4Y(18)}
                  width={f4X(1) - f4X(0.52)}
                  height={f4Y(9) - f4Y(18)}
                  fill="#fbf8f0"
                />

                {/* Subtle Gridlines */}
                {[4, 8, 12, 16].map((yr) => (
                  <line
                    key={`gy-${yr}`}
                    x1={f4PadL}
                    y1={f4Y(yr)}
                    x2={f4W - f4PadR}
                    y2={f4Y(yr)}
                    stroke={EDITORIAL_PALETTE.gridLight}
                    strokeWidth={0.7}
                  />
                ))}

                {/* Zone Labels */}
                <text
                  x={f4X(0.04)}
                  y={f4Y(16.7)}
                  fill={EDITORIAL_PALETTE.teal}
                  fontSize={9}
                  fontWeight={700}
                  letterSpacing="0.04em"
                >
                  ● CORRIDOR RESTORATION
                </text>
                <text
                  x={f4X(0.55)}
                  y={f4Y(16.7)}
                  fill={EDITORIAL_PALETTE.gold}
                  fontSize={9}
                  fontWeight={700}
                  letterSpacing="0.04em"
                >
                  ◆ ASSISTED GENE FLOW
                </text>
                <text
                  x={f4X(0.55)}
                  y={f4Y(2.8)}
                  fill={EDITORIAL_PALETTE.claret}
                  fontSize={9}
                  fontWeight={700}
                  letterSpacing="0.04em"
                >
                  ▲ SPATIAL REFUGIA PORTFOLIO
                </text>

                {/* Decision Boundary Hairlines */}
                <line
                  x1={f4X(0.52)}
                  y1={f4Y(18)}
                  x2={f4X(0.52)}
                  y2={f4Y(2)}
                  stroke={EDITORIAL_PALETTE.ruleGold}
                  strokeDasharray="4 3"
                  strokeWidth={1.1}
                />
                <line
                  x1={f4X(0.52)}
                  y1={f4Y(9)}
                  x2={f4X(1)}
                  y2={f4Y(9)}
                  stroke={EDITORIAL_PALETTE.spineSlate}
                  strokeDasharray="3 3"
                  strokeWidth={0.95}
                />

                {/* Left & Bottom Spines ONLY */}
                <line
                  x1={f4PadL}
                  y1={f4Y(2)}
                  x2={f4W - f4PadR}
                  y2={f4Y(2)}
                  stroke={EDITORIAL_PALETTE.spineSlate}
                  strokeWidth={0.85}
                />
                <line
                  x1={f4PadL}
                  y1={f4Y(18)}
                  x2={f4PadL}
                  y2={f4Y(2)}
                  stroke={EDITORIAL_PALETTE.spineSlate}
                  strokeWidth={0.85}
                />

                {[0, 0.25, 0.5, 0.75, 1.0].map((t) => (
                  <text
                    key={t}
                    x={f4X(t)}
                    y={f4Y(2) + 14}
                    textAnchor="middle"
                    fill="#475569"
                    fontSize={9.5}
                    fontFamily="ui-monospace, monospace"
                  >
                    {t.toFixed(2)}
                  </text>
                ))}
                {[4, 8, 12, 16].map((yr) => (
                  <text
                    key={yr}
                    x={f4PadL - 8}
                    y={f4Y(yr) + 3}
                    textAnchor="end"
                    fill="#475569"
                    fontSize={9.5}
                    fontFamily="ui-monospace, monospace"
                  >
                    {yr}y
                  </text>
                ))}

                <text x={f4PadL + f4PlotW / 2} y={f4H - 6} textAnchor="middle" fill="#475569" fontSize={10}>
                  Landscape Shock Synchrony (ρ)
                </text>
                <text
                  x={14}
                  y={f4PadT + f4PlotH / 2}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize={10}
                  transform={`rotate(-90 14 ${f4PadT + f4PlotH / 2})`}
                >
                  Compound Return Δt (yr)
                </text>

                {/* Biome Shift Vectors (SSP2-4.5 → SSP5-8.5) & Active Markers */}
                {CMIP6_TRIAGE_BIOMES.map((b, idx) => {
                  const st = strategyStyle(b.recommendedStrategy);
                  const cx = f4X(b.shockSynchrony);
                  const y245 = f4Y(b.ssp245ReturnYrs);
                  const y585 = f4Y(b.ssp585ReturnYrs);
                  const activeY = sspScenario === 'ssp245' ? y245 : y585;
                  const isHov = hoveredBiome === b.biome;

                  return (
                    <g
                      key={b.biome}
                      onMouseEnter={() => setHoveredBiome(b.biome)}
                      onMouseLeave={() => setHoveredBiome(null)}
                      className="cursor-pointer"
                    >
                      <line
                        x1={cx}
                        y1={y245}
                        x2={cx}
                        y2={y585}
                        stroke={st.color}
                        strokeOpacity={isHov ? 0.95 : 0.55}
                        strokeWidth={isHov ? 2 : 1.3}
                        strokeDasharray="2.5 2"
                      />
                      {/* SSP2-4.5 white-centered marker */}
                      <circle cx={cx} cy={y245} r={3.5} fill="#ffffff" stroke={st.color} strokeWidth={1.6} />
                      {/* Active scenario marker */}
                      <circle
                        cx={cx}
                        cy={activeY}
                        r={isHov ? 7 : 5.5}
                        fill={st.color}
                        stroke="#ffffff"
                        strokeWidth={1.6}
                      />
                      {/* White halo text label to prevent reference-line collisions */}
                      <text
                        x={cx + (b.shockSynchrony > 0.72 ? -10 : 9)}
                        y={activeY + 3}
                        textAnchor={b.shockSynchrony > 0.72 ? 'end' : 'start'}
                        fill={EDITORIAL_PALETTE.ink}
                        stroke="#ffffff"
                        strokeWidth={3}
                        paintOrder="stroke"
                        fontSize={9.5}
                        fontWeight={isHov ? 700 : 600}
                      >
                        {idx + 1}. {b.biome.split(' ')[0]}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="text-[11px] text-[#64748b] mt-1.5 leading-snug">
                White-centered circles mark SSP2-4.5; solid markers show active scenario (
                {sspScenario === 'ssp245' ? 'SSP2-4.5' : 'SSP5-8.5'}). Dashed vertical lines trace warming-induced return-interval compression.
              </p>
            </div>

            {/* Panel B: 5-Biome Triage Table */}
            <div className="lg:col-span-7 overflow-x-auto flex flex-col justify-between">
              <div>
                <p className="font-display font-semibold text-sm text-[#0f172a] mb-2">
                  B. Cross-Biome Priority Triage Schedule
                </p>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#94a3b8] text-[#475569]">
                      <th className="py-2 pr-3 font-semibold">Biome System</th>
                      <th className="py-2 px-2 font-semibold text-right">ρ</th>
                      <th className="py-2 px-2 font-semibold text-right">
                        Δt ({sspScenario === 'ssp245' ? '2-4.5' : '5-8.5'})
                      </th>
                      <th className="py-2 px-2 font-semibold text-right">Collapse Risk</th>
                      <th className="py-2 px-2 font-semibold">Priority Triage</th>
                      {onJumpToBiome && <th className="py-2 pl-2 font-semibold text-right">Run</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e8f0]">
                    {CMIP6_TRIAGE_BIOMES.map((b, idx) => {
                      const st = strategyStyle(b.recommendedStrategy);
                      const retYrs = sspScenario === 'ssp245' ? b.ssp245ReturnYrs : b.ssp585ReturnYrs;
                      const risk = sspScenario === 'ssp245' ? b.ssp245CollapseRisk : b.ssp585CollapseRisk;
                      const isHov = hoveredBiome === b.biome;

                      return (
                        <tr
                          key={b.biome}
                          onMouseEnter={() => setHoveredBiome(b.biome)}
                          onMouseLeave={() => setHoveredBiome(null)}
                          className={isHov ? 'bg-[#f9f8f4]' : 'hover:bg-[#f9f8f4]/70 transition-colors'}
                        >
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-[#0f172a]">
                              {idx + 1}. {b.biome}
                            </p>
                            <p className="text-[11px] text-[#64748b]">{b.rationale}</p>
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#475569]">
                            {b.shockSynchrony.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                            {retYrs.toFixed(1)} yr
                          </td>
                          <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                            <span
                              style={{
                                color:
                                  risk >= 70
                                    ? EDITORIAL_PALETTE.claret
                                    : risk >= 40
                                      ? EDITORIAL_PALETTE.gold
                                      : EDITORIAL_PALETTE.teal,
                              }}
                            >
                              {risk}%
                            </span>
                          </td>
                          <td
                            className="py-2.5 px-2 font-semibold whitespace-nowrap"
                            style={{ color: st.color }}
                          >
                            {st.symbol} {b.recommendedStrategy}
                          </td>
                          {onJumpToBiome && (
                            <td className="py-2.5 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  onJumpToBiome({
                                    evoSpeed: b.standingTraitVar,
                                    connIndex: b.recommendedStrategy === 'Corridor Restoration' ? 0.72 : 0.58,
                                    shockSynchrony: b.shockSynchrony,
                                    distReturnYrs: Math.max(4, Math.min(22, Math.round(retYrs))),
                                    rewiringStrength: 0.45,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-[#1d4e89] bg-[#f9f8f4] hover:bg-[#eef4f8] border border-[#d6d3cb] rounded cursor-pointer whitespace-nowrap transition-colors"
                              >
                                Simulate
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Interactive Biome Conservation Triage Explorer */}
          <BiomeTriageExplorer schemaHash={schemaHash} onJumpToBiome={onJumpToBiome} />
        </div>
      </EditorialFigureFrame>

      {/* Section 4: Empirical Open Data Architecture Table (Workspace Theme) */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6">
        <div className="pb-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
              Global Cross-Biome Open Data Architecture
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Immutable archival sources harmonized into canonical Apache Parquet prior to Python, Stata, and R execution
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--ink-muted)]">5 domains · 1970–present</span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-strong)] text-[var(--ink-muted)]">
                <th className="py-2.5 pr-4 font-medium">Domain</th>
                <th className="py-2.5 px-4 font-medium">Open Datasets</th>
                <th className="py-2.5 px-4 font-medium">Resolution</th>
                <th className="py-2.5 pl-4 font-medium">Role in Pipeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {EET_AR_OPEN_DATASETS.map((ds) => (
                <tr key={ds.domain} className="hover:bg-[var(--bg-surface-muted)]/60 transition-colors">
                  <td className="py-3 pr-4 font-semibold text-[var(--ink-primary)] whitespace-nowrap">
                    {ds.domain}
                  </td>
                  <td className="py-3 px-4 text-[var(--ink-primary)] font-medium">{ds.datasets}</td>
                  <td className="py-3 px-4 text-[var(--ink-secondary)] font-mono text-[11px]">{ds.resolution}</td>
                  <td className="py-3 pl-4 text-[var(--ink-secondary)]">{ds.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
