import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  Compass,
  Download,
  GitCompare,
  GraduationCap,
  Grid,
  Pause,
  Play,
  RotateCcw,
  Share2,
  StepForward,
} from 'lucide-react';
import { NEE_MODELS } from '../data/neeModels';
import { computeAblationTrajectories, HysteresisPoint } from '../engine/eetArOdeCore';
import {
  BefResult,
  EetArResult,
  ModelId,
  PhaseGridCell,
  SensitivityBarItem,
  TelecouplingResult,
  WorkspaceTab,
} from '../types/models';
import { BefCanvas } from './simulator/BefCanvas';
import { EetArCanvas } from './simulator/EetArCanvas';
import { GuidedTourBar, REVIEWER_TOUR_STEPS } from './simulator/GuidedTourBar';
import { PinnedBaseline, SensitivityPanel } from './simulator/SensitivityPanel';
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
    return { symbol: '▲', toneClass: 'text-rose-700' };
  }
  if (low.includes('hysteresis') || low.includes('lag') || low.includes('displaced')) {
    return { symbol: '◆', toneClass: 'text-amber-700' };
  }
  return { symbol: '●', toneClass: 'text-teal-700' };
}

const EQUATION_SYMBOLS: { symbol: string; paramKey: string; label: string }[] = [
  { symbol: 'h²σ²_z', paramKey: 'evoSpeed', label: 'Evolutionary speed' },
  { symbol: 'C_ip', paramKey: 'connIndex', label: 'Landscape connectivity' },
  { symbol: 'ρ_sync', paramKey: 'shockSynchrony', label: 'Spatial shock synchrony' },
  { symbol: 'Δt_dist', paramKey: 'distReturnYrs', label: 'Return interval' },
  { symbol: 'ω_rew', paramKey: 'rewiringStrength', label: 'Trophic rewiring' },
];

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

  // Power-user tools
  const [pinnedBaseline, setPinnedBaseline] = useState<PinnedBaseline | null>(null);
  const [showEquations, setShowEquations] = useState<boolean>(false);
  const [showChallenges, setShowChallenges] = useState<boolean>(false);
  const [showSensitivity, setShowSensitivity] = useState<boolean>(false);
  const [showSweepStudio, setShowSweepStudio] = useState<boolean>(false);
  const [tourStepIdx, setTourStepIdx] = useState<number | null>(null);
  const [highlightedParam, setHighlightedParam] = useState<string | null>(null);
  const [editingParam, setEditingParam] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');

  const [showNoEvo, setShowNoEvo] = useState<boolean>(false);
  const [showStaticWeb, setShowStaticWeb] = useState<boolean>(false);
  const [showShuffledNull, setShowShuffledNull] = useState<boolean>(false);

  // Off-thread Web Worker state (no main-thread synchronous hysteresis fallback)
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
    setCurrentStep(maxStep);
    setIsPlaying(false);
    setPinnedBaseline(null);
  }, [modelId, maxStep]);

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

  const activePhaseLow = workerPhaseLow ?? eetArResult.phaseLowSync;
  const activePhaseHigh = workerPhaseHigh ?? eetArResult.phaseHighSync;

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
    if (pinnedBaseline) {
      setPinnedBaseline(null);
      return;
    }
    setPinnedBaseline({
      label: `A (${eetArResult.regimeState})`,
      biomassRatio: eetArResult.finalBiomassRatio,
      ar1: eetArResult.ewsLag1Autocorr,
      traitShift: eetArResult.meanTraitShift,
      survivingGuildsFrac: eetArResult.survivingGuildsFrac,
      series: eetArResult.steps.map((s) => s.meanBiomass),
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
    if (modelId === 'eet-ar') {
      const st = eetArResult.steps[Math.min(currentStep, eetArResult.steps.length - 1)];
      const deltaRatio = pinnedBaseline ? eetArResult.finalBiomassRatio - pinnedBaseline.biomassRatio : null;
      const deltaAr1 = pinnedBaseline ? st.ar1 - pinnedBaseline.ar1 : null;
      const deltaTrait = pinnedBaseline ? eetArResult.meanTraitShift - pinnedBaseline.traitShift : null;

      return [
        {
          label: 'Classified Regime',
          value: eetArResult.regimeState,
          detail: `${Math.round(eetArResult.survivingGuildsFrac * 4)} / 4 guilds surviving`,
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
      return [
        {
          label: 'Network Regime',
          value: telecouplingResult.regimeState,
          detail: `${telecouplingResult.edges.length} coupled supply/flyway links`,
          isRegime: true,
        },
        {
          label: 'Remote Spillover Share',
          value: `${telecouplingResult.spilloverSharePct}%`,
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
    return [
      {
        label: 'BEF Stability Regime',
        value: befResult.regimeState,
        detail: `Peak thermal mismatch: ${st.mismatchDeg.toFixed(2)} °C`,
        isRegime: true,
      },
      {
        label: 'Min Transient BEF Slope',
        value: befResult.slopeInversionDepth.toFixed(3),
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
  }, [modelId, eetArResult, telecouplingResult, befResult, currentStep, pinnedBaseline]);

  const commitDirectEdit = (pKey: string, min: number, max: number) => {
    const num = parseFloat(editDraft);
    if (!Number.isNaN(num)) {
      onChangeParam(pKey, Math.max(min, Math.min(max, num)));
    }
    setEditingParam(null);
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
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-md px-4 py-2.5 text-xs no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSelectTourStep(tourStepIdx === null ? 0 : (tourStepIdx + 1) % REVIEWER_TOUR_STEPS.length)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              tourStepIdx !== null
                ? 'bg-teal-800 text-white border-teal-800'
                : 'bg-teal-50/70 text-teal-900 border-teal-300 hover:bg-teal-100'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            90s Guided Tour
          </button>

          {modelId === 'eet-ar' && (
            <>
              <button
                type="button"
                onClick={handleTogglePinBaseline}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  pinnedBaseline
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                {pinnedBaseline ? 'Clear Baseline (A)' : 'Pin Baseline (A)'}
              </button>
              <button
                type="button"
                onClick={() => setShowSensitivity((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  showSensitivity
                    ? 'bg-teal-50 text-teal-900 border-teal-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Sensitivity
              </button>
              <button
                type="button"
                onClick={() => setShowSweepStudio(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border bg-white text-slate-700 border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Grid className="w-3.5 h-3.5" />
                Sweep Studio
              </button>
              <button
                type="button"
                onClick={() => setShowEquations((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  showEquations
                    ? 'bg-teal-50 text-teal-900 border-teal-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Equations
              </button>
              <button
                type="button"
                onClick={() => setShowChallenges((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  showChallenges
                    ? 'bg-teal-50 text-teal-900 border-teal-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Rescue Lab
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-medium text-teal-800 bg-white border border-teal-700/40 hover:bg-teal-50 rounded transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share Scenario, QR &amp; Card
        </button>
      </div>

      {/* Collapsible Interactive Equation-to-Slider Drawer */}
      {showEquations && modelId === 'eet-ar' && (
        <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Coupled Eco-Evolutionary Meta-Food-Web Equations (Hover or click a symbol to highlight its slider)
            </h3>
            <span className="text-xs font-mono text-slate-500">9 patches × 4 guilds · RK4 / SciPy RK45</span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded p-3.5 overflow-x-auto">
            <div>
              <p className="text-[11px] font-sans text-slate-500 mb-1">Biomass Dynamics (Allee Fold + Trophic Rewiring + Dispersal)</p>
              <p>
                dB_ik/dt = B_ik [ r_k(z̄_ik, E_i) − α_k B_ik + Σ F_gain(ω_rew) − M_shock − A_k(B_ik) ] + Σ m C_ip (B_pk − B_ik)
              </p>
            </div>
            <div>
              <p className="text-[11px] font-sans text-slate-500 mb-1">Quantitative Genetic Trait Evolution + Gene Flow</p>
              <p>
                dz̄_ik/dt = (h²σ²_z) · ∂W_ik/∂z̄_ik + Σ 0.25·m·C_ip·(B_pk / B_ik)·(z̄_pk − z̄_ik)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-slate-500 mr-1">Inspect parameter:</span>
            {EQUATION_SYMBOLS.map((sym) => (
              <button
                key={sym.paramKey}
                type="button"
                onMouseEnter={() => setHighlightedParam(sym.paramKey)}
                onMouseLeave={() => setHighlightedParam(null)}
                onClick={() => setHighlightedParam((prev) => (prev === sym.paramKey ? null : sym.paramKey))}
                className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors cursor-pointer ${
                  highlightedParam === sym.paramKey
                    ? 'bg-teal-800 text-white border-teal-800'
                    : 'bg-white text-slate-700 border-slate-300 hover:border-teal-600'
                }`}
              >
                {sym.symbol} <span className="font-sans text-[11px] opacity-80">· {sym.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Sensitivity & Intervention Comparator */}
      {showSensitivity && modelId === 'eet-ar' && (
        <SensitivityPanel
          sensitivity={workerSensitivity}
          currentRatio={eetArResult.finalBiomassRatio}
          currentAr1={eetArResult.ewsLag1Autocorr}
          currentTraitShift={eetArResult.meanTraitShift}
          currentSurvivingFrac={eetArResult.survivingGuildsFrac}
          pinnedBaseline={pinnedBaseline}
        />
      )}

      {/* Collapsible Seminar Workshop Rescue Lab */}
      {showChallenges && modelId === 'eet-ar' && (
        <WorkshopLabDrawer params={params} eetArResult={eetArResult} shareUrl={shareUrl} />
      )}

      {/* Interactive Tipping & Early-Warning Signal Lab */}
      {modelId === 'eet-ar' && (
        <TippingEwsLab
          evoSpeed={params.evoSpeed ?? 0.22}
          connIndex={params.connIndex ?? 0.55}
          shockSynchrony={params.shockSynchrony ?? 0.25}
          rewiringStrength={params.rewiringStrength ?? 0.45}
          onApplyReturnYrs={(v) => onChangeParam('distReturnYrs', v)}
          onOpenShare={onOpenShare}
        />
      )}

      {/* 4-column quantitative KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-md overflow-hidden">
        {kpiItems.map((item) => {
          const glyph = item.isRegime ? regimeGlyph(item.value) : null;
          return (
            <div key={item.label} className="bg-white p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                {item.delta && (
                  <span className="text-[11px] font-mono font-semibold tabular-nums text-sky-800">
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
                    <span className="text-2xl font-mono font-semibold tabular-nums text-slate-900">
                      {item.value}
                    </span>
                    {item.unit && <span className="text-xs font-mono text-slate-400">{item.unit}</span>}
                  </>
                )}
              </div>
              <p className="text-xs font-mono tabular-nums text-slate-500 mt-1 truncate">{item.detail}</p>
            </div>
          );
        })}
      </div>

      {/* Split Console: Parameters + Main Stage (Proportional Widths, Equal Height) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-md flex flex-col h-full no-print">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Mechanistic Parameters</h2>
              <p className="text-xs text-slate-500 mt-0.5">Click values for exact numeric entry</p>
            </div>
            <button
              type="button"
              onClick={onResetParams}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
              title="Reset parameters to defaults (Shortcut: R)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          <div className="p-4 border-b border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-2">
              Theory &amp; Biome Calibration Presets
            </p>
            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-0.5">
              {spec.presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.values)}
                  className="text-left px-3 py-2 rounded border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-slate-900">{preset.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{preset.summary}</p>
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
                    isHighlighted ? 'bg-teal-50/70 ring-1 ring-teal-600 p-2 -mx-2' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2 mb-1.5">
                    <label htmlFor={`param-${p.key}`} className="text-xs font-medium text-slate-800">
                      {p.label}{' '}
                      <span className="font-mono text-slate-400">({p.symbol})</span>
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
                          className="w-16 px-1.5 py-0.5 text-xs font-mono text-right border border-teal-700 rounded bg-white"
                        />
                        <button type="submit" aria-label="Apply value" className="text-teal-800 cursor-pointer">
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
                        className="text-xs font-mono font-semibold tabular-nums text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {p.step >= 1 ? val.toFixed(0) : val.toFixed(2)}{' '}
                        <span className="font-normal text-slate-400">{p.unit}</span>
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
                  <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                    <span>{p.min}</span>
                    <span>{p.max}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-snug">{p.description}</p>
                </div>
              );
            })}
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-600">
              <span>Year step</span>
              <span className="font-semibold text-slate-900">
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
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded transition-colors cursor-pointer whitespace-nowrap"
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
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors cursor-pointer"
                title="Advance 1 year (Shortcut: ArrowRight)"
              >
                <StepForward className="w-3.5 h-3.5" />
                Step
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors cursor-pointer"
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
            />
          )}

          {modelId === 'telecoupling' && (
            <TelecouplingCanvas result={telecouplingResult} currentStep={currentStep} />
          )}

          {modelId === 'non-eq-bef' && (
            <BefCanvas
              result={befResult}
              priorityStrength={params.priorityStrength ?? 0.68}
              currentStep={currentStep}
            />
          )}
        </div>
      </div>

      <SweepStudioModal
        isOpen={showSweepStudio}
        onClose={() => setShowSweepStudio(false)}
        baseParams={params}
        schemaHash={schemaHash}
      />
    </div>
  );
}
