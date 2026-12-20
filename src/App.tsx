import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ConceptSelector } from './components/ConceptSelector';
import { MechanisticSimulator } from './components/MechanisticSimulator';
import { TopBar } from './components/TopBar';

const CausalPanelView = lazy(() =>
  import('./components/CausalPanelView').then((m) => ({ default: m.CausalPanelView }))
);
const ExportBundleModal = lazy(() =>
  import('./components/ExportBundleModal').then((m) => ({ default: m.ExportBundleModal }))
);
const ParquetSchemaView = lazy(() =>
  import('./components/ParquetSchemaView').then((m) => ({ default: m.ParquetSchemaView }))
);
const PipelineExportView = lazy(() =>
  import('./components/PipelineExportView').then((m) => ({ default: m.PipelineExportView }))
);
import { computeSchemaFingerprint, generatePolyglotBundle, NEE_MODELS } from './data/neeModels';
import {
  runEetArSimulation,
  runNonEqBefSimulation,
  runTelecouplingSimulation,
} from './engine/simulations';
import { EmpiricalUploadState, ModelId, ParquetColumn, WorkspaceTab } from './types/models';
import {
  buildScenarioShareUrl,
  exportNatureSourceDataZip,
  exportRepoZipBundle,
  parseUrlScenarioState,
} from './utils/figureExport';

function buildInitialParams(
  urlParams: Record<string, number>,
  urlModel?: ModelId
): Record<ModelId, Record<string, number>> {
  const result = {} as Record<ModelId, Record<string, number>>;
  (Object.keys(NEE_MODELS) as ModelId[]).forEach((id) => {
    result[id] = {};
    NEE_MODELS[id].parameters.forEach((p) => {
      const override = urlModel === id || (!urlModel && id === 'eet-ar') ? urlParams[p.key] : undefined;
      result[id][p.key] =
        override !== undefined && !Number.isNaN(override)
          ? Math.max(p.min, Math.min(p.max, override))
          : p.defaultValue;
    });
  });
  return result;
}

function buildDefaultSchemas(): Record<ModelId, ParquetColumn[]> {
  return {
    'eet-ar': [...NEE_MODELS['eet-ar'].parquetSchema],
    telecoupling: [...NEE_MODELS.telecoupling.parquetSchema],
    'non-eq-bef': [...NEE_MODELS['non-eq-bef'].parquetSchema],
  };
}

export default function App() {
  const initialUrlState = useMemo(() => parseUrlScenarioState(), []);

  const [activeModel, setActiveModel] = useState<ModelId>(initialUrlState.model ?? 'eet-ar');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialUrlState.tab ?? 'simulator');
  const [isEmbedMode, setIsEmbedMode] = useState<boolean>(initialUrlState.embed);
  const [allParams, setAllParams] = useState<Record<ModelId, Record<string, number>>>(() =>
    buildInitialParams(initialUrlState.params, initialUrlState.model)
  );
  const [allSchemas, setAllSchemas] = useState<Record<ModelId, ParquetColumn[]>>(buildDefaultSchemas);
  const [schemaLocked, setSchemaLocked] = useState<boolean>(true);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportMode, setExportMode] = useState<'bundle' | 'share'>('bundle');
  const [empiricalUpload, setEmpiricalUpload] = useState<EmpiricalUploadState>({
    source: 'illustrative',
  });

  const rootRef = useRef<HTMLDivElement | null>(null);

  const currentModelSpec = NEE_MODELS[activeModel];
  const currentParams = allParams[activeModel];
  const currentSchema = allSchemas[activeModel];

  const schemaHash = useMemo(() => computeSchemaFingerprint(currentSchema), [currentSchema]);

  const shareUrl = useMemo(
    () => buildScenarioShareUrl(activeModel, activeTab, currentParams, false),
    [activeModel, activeTab, currentParams]
  );

  const embedUrl = useMemo(
    () => buildScenarioShareUrl(activeModel, activeTab, currentParams, true),
    [activeModel, activeTab, currentParams]
  );

  useEffect(() => {
    try {
      const targetUrl = isEmbedMode ? embedUrl : shareUrl;
      if (targetUrl && targetUrl !== window.location.href) {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {
      // Ignore history restriction inside strict sandboxed frames
    }
  }, [shareUrl, embedUrl, isEmbedMode]);

  // Emit parent iframe auto-height messages when embedded (?embed=true)
  useEffect(() => {
    if (!isEmbedMode || !rootRef.current || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = Math.ceil(entry.contentRect.height);
        try {
          window.parent?.postMessage({ type: 'ecopolyglot:resize', height }, '*');
        } catch {
          // Ignore cross-origin frame restrictions
        }
      }
    });
    obs.observe(rootRef.current);
    return () => obs.disconnect();
  }, [isEmbedMode]);

  // Independent per-model parameter slices prevent unrelated model recomputation
  const eetArParams = allParams['eet-ar'];
  const telecouplingParams = allParams.telecoupling;
  const befParams = allParams['non-eq-bef'];

  const eetArResult = useMemo(() => runEetArSimulation(eetArParams), [eetArParams]);
  const telecouplingResult = useMemo(
    () => runTelecouplingSimulation(telecouplingParams),
    [telecouplingParams]
  );
  const befResult = useMemo(() => runNonEqBefSimulation(befParams), [befParams]);

  const pipelineBundle = useMemo(
    () => generatePolyglotBundle(currentModelSpec, currentParams, currentSchema, schemaHash),
    [currentModelSpec, currentParams, currentSchema, schemaHash]
  );

  const shareSummary = useMemo(() => {
    const paramLine = currentModelSpec.parameters
      .map(
        (p) =>
          `${p.symbol} = ${(currentParams[p.key] ?? p.defaultValue).toFixed(
            p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0
          )}${p.unit ? ` ${p.unit}` : ''}`
      )
      .join('  ·  ');

    if (activeModel === 'eet-ar') {
      return {
        regimeState: eetArResult.regimeState,
        paramLine,
        metrics: [
          { label: 'Biomass Ratio', value: eetArResult.finalBiomassRatio.toFixed(2) },
          { label: 'Surviving Guilds', value: `${Math.round(eetArResult.survivingGuildsFrac * 4)} / 4` },
          { label: 'Mean Trait Shift', value: `${eetArResult.meanTraitShift.toFixed(2)} σ` },
          { label: 'Early-Warning AR(1)', value: eetArResult.ewsLag1Autocorr.toFixed(2) },
        ],
        miniPlotSeries: eetArResult.steps.map((s) => ({
          t: s.t,
          primary: s.meanBiomass,
          reference: s.controlBiomass,
        })),
      };
    }
    if (activeModel === 'telecoupling') {
      const last = telecouplingResult.steps[telecouplingResult.steps.length - 1];
      return {
        regimeState: telecouplingResult.regimeState,
        paramLine,
        metrics: [
          { label: 'Spillover Share', value: `${telecouplingResult.spilloverSharePct.toFixed(1)}%` },
          { label: 'Total Integrity', value: `${last.totalIntegrity.toFixed(1)}%` },
          { label: 'Peak β-Turnover', value: telecouplingResult.peakTurnover.toFixed(2) },
          { label: 'Mean Elasticity', value: telecouplingResult.meanElasticity.toFixed(2) },
        ],
        miniPlotSeries: telecouplingResult.steps.map((s) => ({
          t: s.t,
          primary: s.telecoupledSpillover,
          reference: s.directImpact,
        })),
      };
    }
    const last = befResult.steps[befResult.steps.length - 1];
    return {
      regimeState: befResult.regimeState,
      paramLine,
      metrics: [
        { label: 'BEF Slope (z)', value: last.befSlope.toFixed(2) },
        { label: 'Peak Climate Debt', value: `${befResult.peakClimateDebt.toFixed(2)} °C` },
        { label: 'Final Productivity', value: befResult.finalProductivity.toFixed(1) },
        { label: 'Recovery Lag', value: `${befResult.recoveryLagYears} yr` },
      ],
      miniPlotSeries: befResult.steps.map((s) => ({
        t: s.t,
        primary: s.productivity,
        reference: s.equilibriumProductivity,
      })),
    };
  }, [activeModel, currentModelSpec, currentParams, eetArResult, telecouplingResult, befResult]);

  const handleChangeParam = (key: string, value: number) => {
    setAllParams((prev) => ({
      ...prev,
      [activeModel]: {
        ...prev[activeModel],
        [key]: value,
      },
    }));
  };

  const handleApplyPreset = (values: Record<string, number>) => {
    setAllParams((prev) => ({
      ...prev,
      [activeModel]: {
        ...prev[activeModel],
        ...values,
      },
    }));
  };

  const handleJumpToBiome = (values: Record<string, number>) => {
    setActiveModel('eet-ar');
    setAllParams((prev) => ({
      ...prev,
      'eet-ar': {
        ...prev['eet-ar'],
        ...values,
      },
    }));
    setActiveTab('simulator');
  };

  const handleResetParams = () => {
    const defaults: Record<string, number> = {};
    currentModelSpec.parameters.forEach((p) => {
      defaults[p.key] = p.defaultValue;
    });
    setAllParams((prev) => ({ ...prev, [activeModel]: defaults }));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'r' || e.key === 'R') {
        handleResetParams();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleAddColumn = (col: ParquetColumn) => {
    setAllSchemas((prev) => ({
      ...prev,
      [activeModel]: [...prev[activeModel], col],
    }));
  };

  const handleRemoveColumn = (name: string) => {
    setAllSchemas((prev) => ({
      ...prev,
      [activeModel]: prev[activeModel].filter((c) => c.name !== name),
    }));
  };

  const handleDownloadBootstrap = () => {
    const rootDir = `${activeModel.replace(/-/g, '_')}_pipeline`;
    const fileSections = pipelineBundle.files
      .map((f) => {
        const dir = f.path.includes('/') ? f.path.split('/').slice(0, -1).join('/') : '';
        const mkdirLine = dir ? `mkdir -p "${rootDir}/${dir}"\n` : '';
        return `${mkdirLine}cat <<'EOF_ECOPOLYGLOT' > "${rootDir}/${f.path}"\n${f.content}\nEOF_ECOPOLYGLOT\n`;
      })
      .join('\n');

    const script = `#!/usr/bin/env bash
# Deterministic Polyglot Pipeline Bootstrap — ${currentModelSpec.fullTitle}
# Canonical Parquet Schema Lock: ${schemaHash}
set -euo pipefail

mkdir -p "${rootDir}/data_raw" "${rootDir}/data_parquet" "${rootDir}/figures" "${rootDir}/results/tables"

${fileSections}
echo "Initialized ${rootDir}/ (${pipelineBundle.files.length} files, schema ${schemaHash})."
echo "Run: cd ${rootDir} && make all"
`;

    const blob = new Blob([script], { type: 'text/x-shellscript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bootstrap_${rootDir}.sh`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadRepoZip = () => {
    exportRepoZipBundle(activeModel, schemaHash, pipelineBundle.files);
  };

  const handleDownloadSourceDataZip = () => {
    const fig1Csv =
      activeModel === 'eet-ar'
        ? 't_yr,compound_biomass,single_biomass,control_biomass,biomass_ratio,mean_trait,optimum_trait,ar1\n' +
          eetArResult.steps
            .map(
              (s) =>
                `${s.t},${s.meanBiomass},${s.singleBiomass},${s.controlBiomass},${s.biomassRatio},${s.meanTrait},${s.optimumTrait},${s.ar1}`
            )
            .join('\n')
        : activeModel === 'telecoupling'
          ? 't_yr,direct_impact_pct,telecoupled_spillover_pct,total_integrity,beta_turnover,beta_nestedness\n' +
            telecouplingResult.steps
              .map(
                (s) =>
                  `${s.t},${s.directImpact},${s.telecoupledSpillover},${s.totalIntegrity},${s.betaTurnover},${s.betaNestedness}`
              )
              .join('\n')
          : 't_yr,climate_anomaly_c,realized_prod,equilibrium_prod,bef_slope,climate_debt_c\n' +
            befResult.steps
              .map(
                (s) =>
                  `${s.t},${s.climateAnomaly},${s.productivity},${s.equilibriumProductivity},${s.befSlope},${s.climateDebt}`
              )
              .join('\n');

    const causalSeries =
      empiricalUpload.source === 'empirical' && empiricalUpload.seriesOverride
        ? empiricalUpload.seriesOverride
        : currentModelSpec.causalDesign.series.lp_did.main;

    exportNatureSourceDataZip({
      modelSpec: currentModelSpec,
      schemaHash,
      fig1Csv,
      causalSeries,
      estimator: 'lp_did',
      isEmpiricalVerified: empiricalUpload.source === 'empirical',
      empiricalSourceLabel: empiricalUpload.filename,
    });
  };

  const handleDownloadSchemaJson = () => {
    const blob = new Blob([pipelineBundle.schemaJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `canonical_parquet_${activeModel}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div ref={rootRef} className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {isEmbedMode ? (
        <div className="bg-white border-b border-slate-200 px-6 py-2.5 flex items-center justify-between gap-4 text-xs no-print">
          <span className="font-medium text-slate-800 truncate">
            <strong className="font-display text-sm text-slate-900 mr-2">EcoPolyglot</strong>
            Companion Figure · {currentModelSpec.shortTitle} ·{' '}
            <span className="font-mono text-slate-500">{schemaHash}</span>
          </span>
          <button
            type="button"
            onClick={() => setIsEmbedMode(false)}
            className="text-teal-800 hover:text-teal-950 font-medium whitespace-nowrap cursor-pointer"
          >
            Open Full Workbench
          </button>
        </div>
      ) : (
        <>
          <TopBar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenExport={() => {
              setExportMode('bundle');
              setExportOpen(true);
            }}
          />

          <ConceptSelector
            activeModel={activeModel}
            onSelectModel={setActiveModel}
            schemaHash={schemaHash}
          />
        </>
      )}

      <main className="flex-1 pb-12">
        {activeTab === 'simulator' && (
          <MechanisticSimulator
            modelId={activeModel}
            params={currentParams}
            schemaHash={schemaHash}
            shareUrl={shareUrl}
            onChangeParam={handleChangeParam}
            onApplyPreset={handleApplyPreset}
            onResetParams={handleResetParams}
            onOpenShare={() => {
              setExportMode('share');
              setExportOpen(true);
            }}
            onNavigateTab={setActiveTab}
            eetArResult={eetArResult}
            telecouplingResult={telecouplingResult}
            befResult={befResult}
          />
        )}

        {activeTab === 'causal' && (
          <Suspense fallback={<div className="max-w-[1440px] mx-auto p-6 text-xs text-slate-500">Loading causal inference module...</div>}>
            <CausalPanelView
              modelId={activeModel}
              schemaHash={schemaHash}
              empiricalUpload={empiricalUpload}
              onSetEmpiricalUpload={setEmpiricalUpload}
              onJumpToBiome={handleJumpToBiome}
            />
          </Suspense>
        )}

        {activeTab === 'schema' && (
          <Suspense fallback={<div className="max-w-[1440px] mx-auto p-6 text-xs text-slate-500">Loading Parquet contract validator...</div>}>
            <ParquetSchemaView
              modelId={activeModel}
              columns={currentSchema}
              schemaLocked={schemaLocked}
              schemaHash={schemaHash}
              onToggleLock={() => setSchemaLocked((prev) => !prev)}
              onAddColumn={handleAddColumn}
              onRemoveColumn={handleRemoveColumn}
              eetArResult={eetArResult}
            />
          </Suspense>
        )}

        {activeTab === 'pipeline' && (
          <Suspense fallback={<div className="max-w-[1440px] mx-auto p-6 text-xs text-slate-500">Loading polyglot exporter...</div>}>
            <PipelineExportView
              modelId={activeModel}
              bundle={pipelineBundle}
              schemaHash={schemaHash}
              onDownloadBootstrap={handleDownloadBootstrap}
              onDownloadRepoZip={handleDownloadRepoZip}
              onDownloadSourceDataZip={handleDownloadSourceDataZip}
            />
          </Suspense>
        )}
      </main>

      {!isEmbedMode && (
        <footer className="bg-white border-t border-slate-200 no-print">
          <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <p>
              EcoPolyglot · Deterministic Python–Stata–R Apache Parquet Research Workbench · Samuel Asumadu Sarkodie (ORCID 0000-0001-5035-5983)
            </p>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => setActiveTab('simulator')}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Simulator
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('causal')}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Causal Panel
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('schema')}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Parquet Schema
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pipeline')}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Pipeline Export
              </button>
            </div>
          </div>
        </footer>
      )}

      {exportOpen && (
        <Suspense fallback={null}>
          <ExportBundleModal
            isOpen={exportOpen}
            initialMode={exportMode}
            onClose={() => setExportOpen(false)}
            modelId={activeModel}
            modelSpec={currentModelSpec}
            schemaHash={schemaHash}
            bundle={pipelineBundle}
            shareUrl={shareUrl}
            embedUrl={embedUrl}
            regimeState={shareSummary.regimeState}
            cardMetrics={shareSummary.metrics}
            miniPlotSeries={shareSummary.miniPlotSeries}
            paramLine={shareSummary.paramLine}
            onDownloadBootstrap={handleDownloadBootstrap}
            onDownloadRepoZip={handleDownloadRepoZip}
            onDownloadSourceDataZip={handleDownloadSourceDataZip}
            onDownloadSchemaJson={handleDownloadSchemaJson}
          />
        </Suspense>
      )}
    </div>
  );
}
