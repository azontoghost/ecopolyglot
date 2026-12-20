import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bookmark,
  Check,
  Compass,
  Download,
  FileText,
  GitCompare,
  GraduationCap,
  Grid,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  StepForward,
  Waves,
  X,
} from 'lucide-react';
import { NEE_MODELS } from '../data/neeModels';
import { computeAblationTrajectories, HysteresisPoint } from '../engine/eetArOdeCore';
import {
  computeModelLocalSensitivity,
  runStochasticEnsemble,
} from '../engine/stochasticAndSensitivity';
import {
  BefResult,
  EetArResult,
  ModelId,
  PhaseGridCell,
  SavedScenario,
  SensitivityBarItem,
  TelecouplingResult,
  WorkspaceTab,
} from '../types/models';
import { BefCanvas } from './simulator/BefCanvas';
import { EetArCanvas } from './simulator/EetArCanvas';
import { GuidedTourBar, REVIEWER_TOUR_STEPS } from './simulator/GuidedTourBar';
import { MethodsCaptionPanel } from './simulator/MethodsCaptionPanel';
import { ScenarioLibraryPanel } from './simulator/ScenarioLibraryPanel';
import { BaselineMetricRow, PinnedBaseline, SensitivityPanel } from './simulator/SensitivityPanel';
import { SweepStudioModal } from './simulator/SweepStudioModal';
import { TelecouplingCanvas } from './simulator/TelecouplingCanvas';
import { TippingEwsLab } from './simulator/TippingEwsLab';
import { WorkshopLabDrawer } from './simulator/WorkshopLabDrawer';

interface MechanisticSimulatorProps {
  modelId: ModelId;
  params: Record<string, number>;
  schemaHash: string;
  shareUrl: string;
  onChangeParam: (key: string, value: number) => void;
  onApplyPreset: (values: Record<string, number>) => void;
  onResetParams: () => void;
  onOpenShare: () => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  eetArResult: EetArResult;
  telecouplingResult: TelecouplingResult;
  befResult: BefResult;
}

type WorkspaceDrawerTab =
  | 'none'
  | 'tipping'
  | 'sensitivity'
  | 'equations'
  | 'scenarios'
  | 'methods'
  | 'workshop';

const SCENARIO_STORAGE_KEY = 'ecopolyglot-scenarios-v1';

function loadSavedScenarios(): SavedScenario[] {
  try {
    const raw = window.localStorage.getItem(SCENARIO_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function regimeGlyph(state: string): { symbol: string; toneClass: string } {
  const low = state.toLowerCase();
  if (low.includes('collapse') || low.includes('cascade') || low.includes('inversion')) {
    return { symbol: '▲', toneClass: 'text-[var(--accent-red-ink)]' };
  }
  if (low.includes('hysteresis') || low.includes('lag') || low.includes('displaced')) {
    return { symbol: '◆', toneClass: 'text-amber-700 dark:text-amber-400' };
  }
  return { symbol: '●', toneClass: 'text-emerald-700 dark:text-emerald-400' };
}

const MODEL_EQUATIONS: Record<
  ModelId,
  {
    heading: string;
    solverTag: string;
    eq1Title: string;
    eq1Formula: string;
    eq2Title: string;
    eq2Formula: string;
    symbols: { symbol: string; paramKey: string; label: string }[];
  }
> = {
  'eet-ar': {
    heading: 'Coupled Eco-Evolutionary Meta-Food-Web Equations (Hover or click a symbol to highlight its slider)',
    solverTag: '9 patches × 4 guilds · RK4 / SciPy RK45',
    eq1Title: 'Biomass Dynamics (Allee Fold + Trophic Rewiring + Dispersal)',
    eq1Formula:
      'dB_ik/dt = B_ik [ r_k(z̄_ik, E_i) − α_k B_ik + Σ F_gain(ω_rew) − M_shock − A_k(B_ik) ] + Σ m C_ip (B_pk − B_ik)',
    eq2Title: 'Quantitative Genetic Trait Evolution + Gene Flow',
    eq2Formula:
      'dz̄_ik/dt = (h²σ²_z) · ∂W_ik/∂z̄_ik + Σ 0.25·m·C_ip·(B_pk / B_ik)·(z̄_pk − z̄_ik)',
    symbols: [
      { symbol: 'h²σ²_z', paramKey: 'evoSpeed', label: 'Evolutionary speed' },
      { symbol: 'C_ip', paramKey: 'connIndex', label: 'Landscape connectivity' },
      { symbol: 'ρ_sync', paramKey: 'shockSynchrony', label: 'Spatial shock synchrony' },
      { symbol: 'Δt_dist', paramKey: 'distReturnYrs', label: 'Return interval' },
      { symbol: 'ω_rew', paramKey: 'rewiringStrength', label: 'Trophic rewiring' },
    ],
  },
  telecoupling: {
    heading: 'Telecoupled Supply-Chain & Flyway Network ODEs (Hover or click a symbol to highlight its slider)',
    solverTag: '11-node coupled network · RK4 · Baselga β-diversity',
    eq1Title: 'Node Ecological Integrity & Cross-Scale Spillover Flux',
    eq1Formula:
      'dI_i/dt = r_i I_i(1 − I_i) − D_local(λ_loc) − Σ_j θ_trade · W_ji · S_j(t) · (1 − γ_gov) · Φ_disp(ε_elas)',
    eq2Title: 'Baselga Species Turnover vs. Nestedness Partitioning',
    eq2Formula:
      'β_sim(t) = min(b, c) / (a + min(b, c))  ·  β_nes(t) = β_sor(t) − β_sim(t)',
    symbols: [
      { symbol: 'ε_d', paramKey: 'demandElasticity', label: 'Demand elasticity' },
      { symbol: 'κ_corr', paramKey: 'corridorConnectivity', label: 'Corridor connectivity' },
      { symbol: 'γ_gov', paramKey: 'governanceBuffer', label: 'Governance buffer' },
      { symbol: 'φ_mig', paramKey: 'migratorySensitivity', label: 'Migratory sensitivity' },
      { symbol: 'δ_disp', paramKey: 'displacementShare', label: 'Displacement share' },
    ],
  },
  'non-eq-bef': {
    heading: 'Non-Equilibrium Thermal-Niche BEF Community ODEs (Hover or click a symbol to highlight its slider)',
    solverTag: 'Multi-species Lotka–Volterra · RK4 · Richness S = 2–24',
    eq1Title: 'Thermal-Niche Biomass & Incumbent Priority Competition',
    eq1Formula:
      'dB_i/dt = B_i [ r_i exp(−(T(t) − T_opt,i)² / 2σ_T²) − Σ_j α_ij(φ_prio) B_j ] + m_imm · B_pool,i',
    eq2Title: 'Transient BEF Slope & Thermal Climate Debt',
    eq2Formula:
      'b_BEF(t) = d log(P(S, t)) / d log(S)  ·  ΔT_debt(t) = T(t) − Σ_i w_i(t) T_opt,i',
    symbols: [
      { symbol: 'v_clim', paramKey: 'climateVelocity', label: 'Climate velocity' },
      { symbol: 'ΔT_mis', paramKey: 'thermalMismatch', label: 'Thermal mismatch' },
      { symbol: 'φ_prio', paramKey: 'priorityStrength', label: 'Priority effect strength' },
      { symbol: 'S_pool', paramKey: 'speciesRichness', label: 'Regional species pool' },
      { symbol: 'ΔT_ext', paramKey: 'extremeAnomaly', label: 'Extreme thermal anomaly' },
    ],
  },
};

export function MechanisticSimulator({
  modelId,
  params,
  schemaHash,
  shareUrl,
  onChangeParam,
  onApplyPreset,
  onResetParams,
  onOpenShare,
  onNavigateTab,
  eetArResult,
  telecouplingResult,
  befResult,
}: MechanisticSimulatorProps) {
  const spec = NEE_MODELS[modelId];
  const maxStep = modelId === 'eet-ar' ? eetArResult.steps.length - 1 : 60;

  const [currentStep, setCurrentStep] = useState<number>(maxStep);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [eetLayer, setEetLayer] = useState<'phase' | 'patches' | 'hysteresis'>('phase');

  // Unified tabbed workspace drawer + Stochastic MC + Saved Scenarios
  const [drawerTab, setDrawerTab] = useState<WorkspaceDrawerTab>('none');
  const [stochasticEnabled, setStochasticEnabled] = useState<boolean>(false);
  const [noiseSigma, setNoiseSigma] = useState<number>(0.18);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(() => loadSavedScenarios());

  const [pinnedBaseline, setPinnedBaseline] = useState<PinnedBaseline | null>(null);
  const [showSweepStudio, setShowSweepStudio] = useState<boolean>(false);
  const [tourStepIdx, setTourStepIdx] = useState<number | null>(null);
  const [highlightedParam, setHighlightedParam] = useState<string | null>(null);
  const [editingParam, setEditingParam] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');

  const [showNoEvo, setShowNoEvo] = useState<boolean>(false);
  const [showStaticWeb, setShowStaticWeb] = useState<boolean>(false);
  const [showShuffledNull, setShowShuffledNull] = useState<boolean>(false);

  // Off-thread Web Worker state (EET-AR phase diagrams & hysteresis)
  const [workerPhaseLow, setWorkerPhaseLow] = useState<PhaseGridCell[] | null>(null);
  const [workerPhaseHigh, setWorkerPhaseHigh] = useState<PhaseGridCell[] | null>(null);
  const [workerHysteresis, setWorkerHysteresis] = useState<HysteresisPoint[] | null>(null);
  const [workerSensitivity, setWorkerSensitivity] = useState<SensitivityBarItem[] | null>(null);
  const [workerMeta, setWorkerMeta] = useState<{ exact: boolean; ms: number; busy: boolean }>({
    exact: false,
    ms: 0,
    busy: false,
  });

  const workerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef<number>(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch {
      // ignore storage quota errors
    }
  }, [savedScenarios]);

  useEffect(() => {
    setCurrentStep(maxStep);
    setIsPlaying(false);
    setPinnedBaseline(null);
    if (modelId !== 'eet-ar' && drawerTab === 'tipping') {
      setDrawerTab('sensitivity');
    }
  }, [modelId, maxStep, drawerTab]);

  useEffect(() => {
    if (modelId !== 'eet-ar') return;
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../workers/phaseGridWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;
      worker.onmessage = (ev: MessageEvent) => {
        const data = ev.data;
        if (data?.type !== 'phase_and_hysteresis') return;
        if (data.requestId !== workerReqIdRef.current) return;
        setWorkerPhaseLow(data.phaseLowSync);
        setWorkerPhaseHigh(data.phaseHighSync);
        setWorkerHysteresis(data.hysteresis);
        setWorkerSensitivity(data.sensitivity);
        setWorkerMeta({ exact: true, ms: data.elapsedMs, busy: false });
      };
    } catch {
      workerRef.current = null;
    }
    return () => {
      if (worker) worker.terminate();
      workerRef.current = null;
    };
  }, [modelId]);

  useEffect(() => {
    if (modelId !== 'eet-ar') return;
    const reqId = ++workerReqIdRef.current;
    const timer = window.setTimeout(() => {
      if (workerRef.current) {
        setWorkerMeta((prev) => ({ ...prev, busy: true }));
        workerRef.current.postMessage({
          type: 'phase_and_hysteresis',
          requestId: reqId,
          evoSpeed: params.evoSpeed ?? 0.22,
          connIndex: params.connIndex ?? 0.55,
          shockSynchrony: params.shockSynchrony ?? 0.25,
          distReturnYrs: params.distReturnYrs ?? 11,
          rewiringStrength: params.rewiringStrength ?? 0.45,
        });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    modelId,
    params.evoSpeed,
    params.connIndex,
    params.shockSynchrony,
    params.distReturnYrs,
    params.rewiringStrength,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setCurrentStep((prev) => (prev >= maxStep ? 0 : prev));
        setIsPlaying((prev) => !prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentStep((prev) => Math.min(maxStep, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentStep((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'r' || e.key === 'R') {
        onResetParams();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [maxStep, onResetParams]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return maxStep;
        }
        return prev + 1;
      });
    }, 90);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStep]);

  const ablations = useMemo(() => {
    if (modelId !== 'eet-ar' || (!showNoEvo && !showStaticWeb && !showShuffledNull)) return null;
    return computeAblationTrajectories(params, 72);
  }, [modelId, params, showNoEvo, showStaticWeb, showShuffledNull]);

  // Stochastic Monte Carlo ensemble (computed on demand when toggled on)
  const stochasticSummary = useMemo(() => {
    if (!stochasticEnabled) return null;
    return runStochasticEnsemble(modelId, params, noiseSigma, 16);
  }, [stochasticEnabled, modelId, params, noiseSigma]);

  // Model-wide ±15% sensitivity (Web Worker for EET-AR, instant deterministic sweep for Telecoupling & Non-Eq BEF)
  const activeSensitivity = useMemo(() => {
    if (modelId === 'eet-ar') {
      return workerSensitivity ?? (drawerTab === 'sensitivity' ? computeModelLocalSensitivity('eet-ar', params) : null);
    }
    if (drawerTab !== 'sensitivity') return null;
    return computeModelLocalSensitivity(modelId, params);
  }, [modelId, workerSensitivity, drawerTab, params]);

  const activePhaseLow = workerPhaseLow ?? eetArResult.phaseLowSync;
  const activePhaseHigh = workerPhaseHigh ?? eetArResult.phaseHighSync;

  // Model-agnostic active summary & comparator metrics
  const activeModelSummary = useMemo(() => {
    if (modelId === 'eet-ar') {
      const metrics: BaselineMetricRow[] = [
        {
          key: 'biomassRatio',
          label: 'Biomass Ratio',
          value: eetArResult.finalBiomassRatio,
          formatted: eetArResult.finalBiomassRatio.toFixed(3),
          higherIsBetter: true,
        },
        {
          key: 'guilds',
          label: 'Surviving Guilds',
          value: Math.round(eetArResult.survivingGuildsFrac * 4),
          formatted: `${Math.round(eetArResult.survivingGuildsFrac * 4)}/4`,
          higherIsBetter: true,
        },
        {
          key: 'traitShift',
          label: 'Mean Trait Shift',
          value: eetArResult.meanTraitShift,
          formatted: `${eetArResult.meanTraitShift.toFixed(3)} SD`,
          higherIsBetter: true,
        },
        {
          key: 'ar1',
          label: 'EWS Lag-1 AR(1)',
          value: eetArResult.ewsLag1Autocorr,
          formatted: eetArResult.ewsLag1Autocorr.toFixed(3),
          higherIsBetter: false,
        },
      ];
      return {
        regimeState: eetArResult.regimeState,
        primaryMetricLabel: 'Biomass Ratio',
        primaryMetricValue: eetArResult.finalBiomassRatio,
        primaryMetricFormatted: eetArResult.finalBiomassRatio.toFixed(2),
        secondaryMetricLabel: 'EWS AR(1)',
        secondaryMetricFormatted: eetArResult.ewsLag1Autocorr.toFixed(2),
        metrics,
        series: eetArResult.steps.map((s) => s.meanBiomass),
      };
    }

    if (modelId === 'telecoupling') {
      const last = telecouplingResult.steps[telecouplingResult.steps.length - 1];
      const metrics: BaselineMetricRow[] = [
        {
          key: 'spilloverShare',
          label: 'Remote Spillover Share',
          value: telecouplingResult.spilloverSharePct,
          formatted: `${telecouplingResult.spilloverSharePct.toFixed(1)}%`,
          higherIsBetter: false,
        },
        {
          key: 'integrity',
          label: 'Origin Integrity',
          value: last.totalIntegrity,
          formatted: `${last.totalIntegrity.toFixed(1)}%`,
          higherIsBetter: true,
        },
        {
          key: 'turnover',
          label: 'Peak Turnover β_sim',
          value: telecouplingResult.peakTurnover,
          formatted: telecouplingResult.peakTurnover.toFixed(3),
          higherIsBetter: false,
        },
        {
          key: 'elasticity',
          label: 'Spillover Elasticity',
          value: telecouplingResult.meanElasticity,
          formatted: telecouplingResult.meanElasticity.toFixed(3),
          higherIsBetter: false,
        },
      ];
      return {
        regimeState: telecouplingResult.regimeState,
        primaryMetricLabel: 'Remote Spillover Share (%)',
        primaryMetricValue: telecouplingResult.spilloverSharePct,
        primaryMetricFormatted: `${telecouplingResult.spilloverSharePct.toFixed(1)}%`,
        secondaryMetricLabel: 'Peak β_sim',
        secondaryMetricFormatted: telecouplingResult.peakTurnover.toFixed(3),
        metrics,
        series: telecouplingResult.steps.map((s) => s.telecoupledSpillover),
      };
    }

    const metrics: BaselineMetricRow[] = [
      {
        key: 'minSlope',
        label: 'Min Transient BEF Slope',
        value: befResult.slopeInversionDepth,
        formatted: befResult.slopeInversionDepth.toFixed(3),
        higherIsBetter: true,
      },
      {
        key: 'climateDebt',
        label: 'Peak Climate Debt',
        value: befResult.peakClimateDebt,
        formatted: `${befResult.peakClimateDebt.toFixed(2)} °C`,
        higherIsBetter: false,
      },
      {
        key: 'recoveryLag',
        label: 'Recovery Hysteresis Lag',
        value: befResult.recoveryLagYears,
        formatted: `${befResult.recoveryLagYears} yr`,
        higherIsBetter: false,
      },
      {
        key: 'finalProd',
        label: 'Final Productivity',
        value: befResult.finalProductivity,
        formatted: `${befResult.finalProductivity.toFixed(0)} gC`,
        higherIsBetter: true,
      },
    ];
    return {
      regimeState: befResult.regimeState,
      primaryMetricLabel: 'Min BEF Slope',
      primaryMetricValue: befResult.slopeInversionDepth,
      primaryMetricFormatted: befResult.slopeInversionDepth.toFixed(3),
      secondaryMetricLabel: 'Climate Debt',
      secondaryMetricFormatted: `${befResult.peakClimateDebt.toFixed(2)} °C`,
      metrics,
      series: befResult.steps.map((s) => s.productivity),
    };
  }, [modelId, eetArResult, telecouplingResult, befResult]);

  const handleSelectTourStep = (idx: number) => {
    setTourStepIdx(idx);
    const step = REVIEWER_TOUR_STEPS[idx];
    if (!step) return;
    if (step.params) {
      onApplyPreset(step.params);
    }
    if (step.targetLayer) {
      setEetLayer(step.targetLayer);
    }
    if (step.targetTab !== 'simulator') {
      onNavigateTab(step.targetTab);
    }
  };

  const handleTogglePinBaseline = () => {
    if (pinnedBaseline && pinnedBaseline.modelId === modelId) {
      setPinnedBaseline(null);
      return;
    }
    setPinnedBaseline({
      modelId,
      label: `A (${activeModelSummary.regimeState})`,
      biomassRatio: eetArResult.finalBiomassRatio,
      ar1: eetArResult.ewsLag1Autocorr,
      traitShift: eetArResult.meanTraitShift,
      survivingGuildsFrac: eetArResult.survivingGuildsFrac,
      series: activeModelSummary.series,
      metrics: activeModelSummary.metrics,
    });
  };

  const handleSaveScenario = (name: string, note: string) => {
    const scenario: SavedScenario = {
      id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      note,
      modelId,
      params: { ...params },
      savedAt: new Date().toISOString(),
      regimeState: activeModelSummary.regimeState,
      primaryMetricLabel: activeModelSummary.primaryMetricLabel,
      primaryMetricValue: activeModelSummary.primaryMetricValue,
      primaryMetricFormatted: activeModelSummary.primaryMetricFormatted,
      secondaryMetricLabel: activeModelSummary.secondaryMetricLabel,
      secondaryMetricFormatted: activeModelSummary.secondaryMetricFormatted,
    };
    setSavedScenarios((prev) => [scenario, ...prev]);
  };

  const handleLoadScenario = (scenario: SavedScenario) => {
    onApplyPreset(scenario.params);
  };

  const handleDeleteScenario = (id: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
  };

  const handleImportScenarios = (imported: SavedScenario[]) => {
    setSavedScenarios((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const fresh = imported.filter((i) => !existingIds.has(i.id));
      return [...fresh, ...prev];
    });
  };

  const handleExportCsv = () => {
    if (modelId === 'eet-ar') {
      const header =
        't_yr,compound_biomass,single_biomass,control_biomass,biomass_ratio,p1,p2,spec,gen,mean_trait,optimum_trait,ar1,ews_variance\n';
      const rows = eetArResult.steps
        .map(
          (s) =>
            `${s.t},${s.meanBiomass},${s.singleBiomass},${s.controlBiomass},${s.biomassRatio},${s.guildTotals.join(',')},${s.meanTrait},${s.optimumTrait},${s.ar1},${s.ewsVariance}`
        )
        .join('\n');
      downloadCsv('eet_ar_mechanistic_trajectories.csv', header + rows);
    } else if (modelId === 'telecoupling') {
      const header = 't_yr,direct_impact_pct,telecoupled_spillover_pct,total_integrity,beta_turnover,beta_nestedness\n';
      const rows = telecouplingResult.steps
        .map((s) => `${s.t},${s.directImpact},${s.telecoupledSpillover},${s.totalIntegrity},${s.betaTurnover},${s.betaNestedness}`)
        .join('\n');
      downloadCsv('telecoupling_spillover_trajectories.csv', header + rows);
    } else {
      const header = 't_yr,climate_anomaly_c,realized_prod,equilibrium_prod,bef_slope,climate_debt_c\n';
      const rows = befResult.steps
        .map((s) => `${s.t},${s.climateAnomaly},${s.productivity},${s.equilibriumProductivity},${s.befSlope},${s.climateDebt}`)
        .join('\n');
      downloadCsv('non_eq_bef_trajectories.csv', header + rows);
    }
  };

  const kpiItems = useMemo<
    { label: string; value: string; detail: string; isRegime?: boolean; unit?: string; delta?: string }[]
  >(() => {
    const activeBase = pinnedBaseline && pinnedBaseline.modelId === modelId ? pinnedBaseline : null;

    if (modelId === 'eet-ar') {
      const st = eetArResult.steps[Math.min(currentStep, eetArResult.steps.length - 1)];
      const deltaRatio = activeBase ? eetArResult.finalBiomassRatio - activeBase.biomassRatio : null;
      const deltaAr1 = activeBase ? st.ar1 - activeBase.ar1 : null;
      const deltaTrait = activeBase ? eetArResult.meanTraitShift - activeBase.traitShift : null;

      return [
        {
          label: 'Classified Regime',
          value: eetArResult.regimeState,
          detail: stochasticSummary
            ? `MC ${stochasticSummary.collapseLabel}: ${stochasticSummary.collapseProbPct}% (n=${stochasticSummary.nRuns})`
            : `${Math.round(eetArResult.survivingGuildsFrac * 4)} / 4 guilds surviving`,
          isRegime: true,
        },
        {
          label: 'Compound / Control Ratio',
          value: eetArResult.finalBiomassRatio.toFixed(2),
          delta: deltaRatio !== null ? `${deltaRatio >= 0 ? '+' : ''}${deltaRatio.toFixed(2)} vs A` : undefined,
          detail: `Single-shock @ t=${st.t}yr: ${(st.singleBiomass / Math.max(st.controlBiomass, 1)).toFixed(2)}`,
        },
        {
          label: 'EWS Lag-1 Autocorrelation',
          value: st.ar1.toFixed(2),
          delta: deltaAr1 !== null ? `${deltaAr1 >= 0 ? '+' : ''}${deltaAr1.toFixed(2)} vs A` : undefined,
          detail: `Detrended σ² = ${st.ewsVariance.toFixed(1)}`,
        },
        {
          label: 'Adaptive Trait Shift',
          value: eetArResult.meanTraitShift.toFixed(2),
          unit: 'SD',
          delta: deltaTrait !== null ? `${deltaTrait >= 0 ? '+' : ''}${deltaTrait.toFixed(2)} vs A` : undefined,
          detail: `Trait lag @ t=${st.t}yr: ${st.traitLag.toFixed(2)}`,
        },
      ];
    }

    if (modelId === 'telecoupling') {
      const st = telecouplingResult.steps[Math.min(currentStep, telecouplingResult.steps.length - 1)];
      const baseSpill = activeBase?.metrics.find((m) => m.key === 'spilloverShare')?.value;
      const deltaSpill = baseSpill !== undefined ? telecouplingResult.spilloverSharePct - baseSpill : null;
      return [
        {
          label: 'Network Regime',
          value: telecouplingResult.regimeState,
          detail: stochasticSummary
            ? `MC ${stochasticSummary.collapseLabel}: ${stochasticSummary.collapseProbPct}% (n=${stochasticSummary.nRuns})`
            : `${telecouplingResult.edges.length} coupled supply/flyway links`,
          isRegime: true,
        },
        {
          label: 'Remote Spillover Share',
          value: `${telecouplingResult.spilloverSharePct}%`,
          delta: deltaSpill !== null ? `${deltaSpill >= 0 ? '+' : ''}${deltaSpill.toFixed(1)}% vs A` : undefined,
          detail: `Direct ${st.directImpact.toFixed(1)}% vs Remote ${st.telecoupledSpillover.toFixed(1)}%`,
        },
        {
          label: 'Peak Species Turnover',
          value: telecouplingResult.peakTurnover.toFixed(3),
          unit: 'β_sim',
          detail: `Nestedness β_nes = ${st.betaNestedness.toFixed(3)}`,
        },
        {
          label: 'Mean Spillover Elasticity',
          value: telecouplingResult.meanElasticity.toFixed(3),
          detail: `Origin integrity = ${st.totalIntegrity.toFixed(1)}/100`,
        },
      ];
    }

    const st = befResult.steps[Math.min(currentStep, befResult.steps.length - 1)];
    const baseSlope = activeBase?.metrics.find((m) => m.key === 'minSlope')?.value;
    const deltaSlope = baseSlope !== undefined ? befResult.slopeInversionDepth - baseSlope : null;
    return [
      {
        label: 'BEF Stability Regime',
        value: befResult.regimeState,
        detail: stochasticSummary
          ? `MC ${stochasticSummary.collapseLabel}: ${stochasticSummary.collapseProbPct}% (n=${stochasticSummary.nRuns})`
          : `Peak thermal mismatch: ${st.mismatchDeg.toFixed(2)} °C`,
        isRegime: true,
      },
      {
        label: 'Min Transient BEF Slope',
        value: befResult.slopeInversionDepth.toFixed(3),
        delta: deltaSlope !== null ? `${deltaSlope >= 0 ? '+' : ''}${deltaSlope.toFixed(3)} vs A` : undefined,
        detail: `Slope @ t=${st.t}yr: ${st.befSlope.toFixed(3)}`,
      },
      {
        label: 'Peak Climate Debt',
        value: befResult.peakClimateDebt.toFixed(2),
        unit: '°C',
        detail: `Current anomaly: +${st.climateAnomaly.toFixed(2)} °C`,
      },
      {
        label: 'Hysteresis Recovery Lag',
        value: `${befResult.recoveryLagYears}`,
        unit: 'yr',
        detail: `Final productivity: ${befResult.finalProductivity.toFixed(0)} g C m⁻² yr⁻¹`,
      },
    ];
  }, [modelId, eetArResult, telecouplingResult, befResult, currentStep, pinnedBaseline, stochasticSummary]);

  const commitDirectEdit = (pKey: string, min: number, max: number) => {
    const num = parseFloat(editDraft);
    if (!Number.isNaN(num)) {
      onChangeParam(pKey, Math.max(min, Math.min(max, num)));
    }
    setEditingParam(null);
  };

  const drawerTabs: {
    id: Exclude<WorkspaceDrawerTab, 'none'>;
    label: string;
    icon: typeof Activity;
    badge?: string;
    hidden?: boolean;
  }[] = [
    {
      id: 'tipping',
      label: 'Tipping & EWS',
      icon: Waves,
      hidden: modelId !== 'eet-ar',
    },
    {
      id: 'sensitivity',
      label: 'Sensitivity & Baseline',
      icon: Activity,
    },
    {
      id: 'equations',
      label: 'Equations',
      icon: BookOpen,
    },
    {
      id: 'scenarios',
      label: 'Scenario Library',
      icon: Bookmark,
      badge: String(savedScenarios.filter((s) => s.modelId === modelId).length),
    },
    {
      id: 'methods',
      label: 'Methods & Captions',
      icon: FileText,
    },
    {
      id: 'workshop',
      label: 'Workshop Lab',
      icon: GraduationCap,
    },
  ];

  const visibleDrawerTabs = drawerTabs.filter((t) => !t.hidden);
  const eqSpec = MODEL_EQUATIONS[modelId];

  const toggleWorkspaceDrawer = () => {
    if (drawerTab !== 'none') {
      setDrawerTab('none');
    } else {
      setDrawerTab(modelId === 'eet-ar' ? 'tipping' : 'sensitivity');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-5 space-y-5">
      {/* Guided Tour Overlay */}
      <GuidedTourBar
        activeStepIdx={tourStepIdx}
        onSelectStep={handleSelectTourStep}
        onClose={() => setTourStepIdx(null)}
      />

      {/* Compact Workspace Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md px-4 py-2.5 text-xs no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectTourStep(tourStepIdx === null ? 0 : (tourStepIdx + 1) % REVIEWER_TOUR_STEPS.length)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              tourStepIdx !== null
                ? 'bg-[var(--accent-red)] text-white border-[var(--accent-red)]'
                : 'bg-[var(--accent-red-soft)] text-[var(--accent-red-ink)] border-[var(--accent-red-border)] hover:bg-[var(--accent-red)] hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            90s Guided Tour
          </button>

          <button
            type="button"
            onClick={toggleWorkspaceDrawer}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              drawerTab !== 'none'
                ? 'bg-[var(--accent-red)] text-white border-[var(--accent-red)]'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Analysis &amp; Publication Drawer
            {savedScenarios.filter((s) => s.modelId === modelId).length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-mono rounded bg-black/15">
                {savedScenarios.filter((s) => s.modelId === modelId).length}
              </span>
            )}
          </button>

          {/* Stochastic Monte Carlo Toggle + Sigma selector */}
          <div className="inline-flex items-center rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] overflow-hidden">
            <button
              type="button"
              onClick={() => setStochasticEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                stochasticEnabled
                  ? 'bg-[var(--accent-red)] text-white'
                  : 'text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)]'
              }`}
              title="Toggle seeded 16-run stochastic Monte Carlo 10th–90th percentile uncertainty bands"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Monte Carlo {stochasticEnabled ? 'On' : 'Off'}
            </button>
            {stochasticEnabled && (
              <div className="flex items-center gap-1 px-2 border-l border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60">
                <span className="text-[11px] font-mono text-[var(--ink-muted)]">σ</span>
                {[0.1, 0.18, 0.28].map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    onClick={() => setNoiseSigma(sig)}
                    className={`px-1.5 py-0.5 text-[11px] font-mono rounded cursor-pointer transition-colors ${
                      noiseSigma === sig
                        ? 'bg-[var(--accent-red)] text-white font-semibold'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {sig.toFixed(2)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleTogglePinBaseline}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              pinnedBaseline && pinnedBaseline.modelId === modelId
                ? 'bg-[var(--accent-red)] text-white border-[var(--accent-red)]'
                : 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            {pinnedBaseline && pinnedBaseline.modelId === modelId ? 'Clear Baseline (A)' : 'Pin Baseline (A)'}
          </button>

          <button
            type="button"
            onClick={() => setShowSweepStudio(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Grid className="w-3.5 h-3.5" />
            Sweep Studio
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-[var(--accent-red-ink)] bg-[var(--bg-surface-elevated)] border border-[var(--accent-red-border)] hover:bg-[var(--accent-red-soft)] rounded transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share, Cite &amp; QR
        </button>
      </div>

      {/* Consolidated Tabbed Workspace Drawer */}
      {drawerTab !== 'none' && (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md overflow-hidden no-print">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Simulator analysis labs">
              {visibleDrawerTabs.map((tab) => {
                const Icon = tab.icon;
                const active = drawerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setDrawerTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-red)] text-white'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface-elevated)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                    {tab.badge && Number(tab.badge) > 0 && (
                      <span
                        className={`ml-0.5 px-1.5 py-0.2 text-[10px] font-mono rounded ${
                          active ? 'bg-white/20 text-white' : 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)]'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setDrawerTab('none')}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)] rounded cursor-pointer"
              aria-label="Close analysis drawer"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>

          <div className="p-4">
            {drawerTab === 'tipping' && modelId === 'eet-ar' && (
              <TippingEwsLab
                evoSpeed={params.evoSpeed ?? 0.22}
                connIndex={params.connIndex ?? 0.55}
                shockSynchrony={params.shockSynchrony ?? 0.25}
                rewiringStrength={params.rewiringStrength ?? 0.45}
                onApplyReturnYrs={(v) => onChangeParam('distReturnYrs', v)}
                onOpenShare={onOpenShare}
              />
            )}

            {drawerTab === 'sensitivity' && (
              <SensitivityPanel
                modelId={modelId}
                sensitivity={activeSensitivity}
                primaryMetricName={activeModelSummary.primaryMetricLabel}
                primaryMetricFormatted={activeModelSummary.primaryMetricFormatted}
                activeMetrics={activeModelSummary.metrics}
                pinnedBaseline={pinnedBaseline}
              />
            )}

            {drawerTab === 'equations' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{eqSpec.heading}</h3>
                  <span className="text-xs font-mono text-[var(--ink-muted)]">{eqSpec.solverTag}</span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded p-3.5 overflow-x-auto">
                  <div>
                    <p className="text-[11px] font-sans text-[var(--ink-muted)] mb-1">{eqSpec.eq1Title}</p>
                    <p>{eqSpec.eq1Formula}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-sans text-[var(--ink-muted)] mb-1">{eqSpec.eq2Title}</p>
                    <p>{eqSpec.eq2Formula}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[var(--ink-muted)] mr-1">Highlight parameter slider:</span>
                  {eqSpec.symbols.map((sym) => (
                    <button
                      key={sym.paramKey}
                      type="button"
                      onMouseEnter={() => setHighlightedParam(sym.paramKey)}
                      onMouseLeave={() => setHighlightedParam(null)}
                      onClick={() => setHighlightedParam((prev) => (prev === sym.paramKey ? null : sym.paramKey))}
                      className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors cursor-pointer ${
                        highlightedParam === sym.paramKey
                          ? 'bg-[var(--accent-red)] text-white border-[var(--accent-red)]'
                          : 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--accent-red)]'
                      }`}
                    >
                      {sym.symbol} <span className="font-sans text-[11px] opacity-80">· {sym.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {drawerTab === 'scenarios' && (
              <ScenarioLibraryPanel
                modelId={modelId}
                params={params}
                regimeState={activeModelSummary.regimeState}
                primaryMetricLabel={activeModelSummary.primaryMetricLabel}
                primaryMetricValue={activeModelSummary.primaryMetricValue}
                primaryMetricFormatted={activeModelSummary.primaryMetricFormatted}
                secondaryMetricLabel={activeModelSummary.secondaryMetricLabel}
                secondaryMetricFormatted={activeModelSummary.secondaryMetricFormatted}
                scenarios={savedScenarios}
                onSaveScenario={handleSaveScenario}
                onLoadScenario={handleLoadScenario}
                onDeleteScenario={handleDeleteScenario}
                onImportScenarios={handleImportScenarios}
              />
            )}

            {drawerTab === 'methods' && (
              <MethodsCaptionPanel
                modelId={modelId}
                params={params}
                schemaHash={schemaHash}
                eetArResult={eetArResult}
                telecouplingResult={telecouplingResult}
                befResult={befResult}
                stochasticSummary={stochasticSummary}
              />
            )}

            {drawerTab === 'workshop' && (
              <WorkshopLabDrawer
                modelId={modelId}
                params={params}
                eetArResult={eetArResult}
                telecouplingResult={telecouplingResult}
                befResult={befResult}
                shareUrl={shareUrl}
              />
            )}
          </div>
        </div>
      )}

      {/* 4-column quantitative KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-md overflow-hidden">
        {kpiItems.map((item) => {
          const glyph = item.isRegime ? regimeGlyph(item.value) : null;
          return (
            <div key={item.label} className="bg-[var(--bg-surface)] p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-[var(--ink-muted)]">{item.label}</p>
                {item.delta && (
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-[var(--accent-red-ink)]">
                    {item.delta}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                {glyph ? (
                  <span className={`text-lg font-semibold ${glyph.toneClass}`}>
                    <span aria-hidden="true" className="mr-1.5 text-sm">
                      {glyph.symbol}
                    </span>
                    {item.value}
                  </span>
                ) : (
                  <>
                    <span className="text-2xl font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                      {item.value}
                    </span>
                    {item.unit && <span className="text-xs font-mono text-[var(--ink-muted)]">{item.unit}</span>}
                  </>
                )}
              </div>
              <p className="text-xs font-mono tabular-nums text-[var(--ink-secondary)] mt-1 truncate">{item.detail}</p>
            </div>
          );
        })}
      </div>

      {/* Split Console: Parameters + Main Stage (Proportional Widths, Equal Height) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <aside className="lg:col-span-4 xl:col-span-3 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md flex flex-col h-full no-print">
          <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">Mechanistic Parameters</h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">Click values for exact numeric entry</p>
            </div>
            <button
              type="button"
              onClick={onResetParams}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)] rounded transition-colors cursor-pointer"
              title="Reset parameters to defaults (Shortcut: R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          <div className="p-4 border-b border-[var(--border-subtle)]">
            <p className="text-xs font-medium text-[var(--ink-muted)] mb-2">
              Theory &amp; Biome Calibration Presets
            </p>
            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-0.5">
              {spec.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.values)}
                  className="text-left px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent-red)] hover:bg-[var(--accent-red-soft)] transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">{preset.name}</p>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5 leading-snug">{preset.summary}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 space-y-5 flex-1">
            {spec.parameters.map((p) => {
              const val = params[p.key] ?? p.defaultValue;
              const isHighlighted = highlightedParam === p.key;
              const isEditing = editingParam === p.key;

              return (
                <div
                  key={p.key}
                  className={`rounded transition-colors ${
                    isHighlighted ? 'bg-[var(--accent-red-soft)] ring-1 ring-[var(--accent-red)] p-2 -mx-2' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <label htmlFor={`param-${p.key}`} className="text-xs font-medium text-[var(--ink-primary)]">
                      {p.label}{' '}
                      <span className="font-mono text-[var(--ink-muted)]">({p.symbol})</span>
                    </label>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitDirectEdit(p.key, p.min, p.max);
                        }}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          type="number"
                          autoFocus
                          step={p.step}
                          min={p.min}
                          max={p.max}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onBlur={() => commitDirectEdit(p.key, p.min, p.max)}
                          className="w-16 px-1.5 py-0.5 text-xs font-mono text-right border border-[var(--accent-red)] rounded bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)]"
                        />
                        <button type="submit" aria-label="Apply value" className="text-[var(--accent-red-ink)] cursor-pointer">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingParam(p.key);
                          setEditDraft(String(val));
                        }}
                        title="Click to enter exact numeric value"
                        className="text-xs font-mono font-semibold tabular-nums text-[var(--accent-red-ink)] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {p.step >= 1 ? val.toFixed(0) : val.toFixed(2)}{' '}
                        <span className="font-normal text-[var(--ink-muted)]">{p.unit}</span>
                      </button>
                    )}
                  </div>
                  <input
                    id={`param-${p.key}`}
                    type="range"
                    className="sci-slider"
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    value={val}
                    onChange={(e) => onChangeParam(p.key, parseFloat(e.target.value))}
                  />
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-[var(--ink-muted)] mt-1">
                    <span>{p.min}</span>
                    <span>{p.max}</span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-1 leading-snug">{p.description}</p>
                </div>
              );
            })}
          </div>

          <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
              <span>Year step</span>
              <span className="font-semibold text-[var(--ink-primary)]">
                t = {currentStep} / {maxStep} yr
              </span>
            </div>
            <input
              type="range"
              aria-label="Simulation time scrubber"
              className="sci-slider"
              min={0}
              max={maxStep}
              step={1}
              value={currentStep}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentStep(parseInt(e.target.value, 10));
              }}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (currentStep >= maxStep) setCurrentStep(0);
                  setIsPlaying((prev) => !prev);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentStep((prev) => (prev >= maxStep ? 0 : prev + 1));
                }}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded transition-colors cursor-pointer"
                title="Advance 1 year (Shortcut: ArrowRight)"
              >
                <StepForward className="w-3.5 h-3.5" />
                Step
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded transition-colors cursor-pointer"
                title="Download simulation CSV"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
            </div>
          </div>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9 space-y-6 flex flex-col h-full">
          {modelId === 'eet-ar' && (
            <EetArCanvas
              params={params}
              eetArResult={eetArResult}
              currentStep={currentStep}
              eetLayer={eetLayer}
              onChangeLayer={setEetLayer}
              phaseLowSync={activePhaseLow}
              phaseHighSync={activePhaseHigh}
              hysteresisPoints={workerHysteresis}
              workerMeta={workerMeta}
              pinnedBaseline={pinnedBaseline}
              ablations={ablations}
              showNoEvo={showNoEvo}
              onToggleNoEvo={setShowNoEvo}
              showStaticWeb={showStaticWeb}
              onToggleStaticWeb={setShowStaticWeb}
              showShuffledNull={showShuffledNull}
              onToggleShuffledNull={setShowShuffledNull}
              stochasticSummary={stochasticSummary}
            />
          )}

          {modelId === 'telecoupling' && (
            <TelecouplingCanvas
              result={telecouplingResult}
              currentStep={currentStep}
              stochasticSummary={stochasticSummary}
            />
          )}

          {modelId === 'non-eq-bef' && (
            <BefCanvas
              result={befResult}
              priorityStrength={params.priorityStrength ?? 0.68}
              currentStep={currentStep}
              stochasticSummary={stochasticSummary}
            />
          )}
        </div>
      </div>

      <SweepStudioModal
        isOpen={showSweepStudio}
        onClose={() => setShowSweepStudio(false)}
        modelId={modelId}
        baseParams={params}
        schemaHash={schemaHash}
      />
    </div>
  );
}
