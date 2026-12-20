import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Play, X } from 'lucide-react';
import { NEE_MODELS } from '../../data/neeModels';
import { runMultiModelSweep } from '../../engine/stochasticAndSensitivity';
import { ModelId } from '../../types/models';

interface UnifiedSweepRow {
  xVal: number;
  yVal: number;
  primaryMetric: number;
  secondaryMetric: string;
  tertiaryMetric: number;
  regime: string;
}

interface SweepStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  modelId: ModelId;
  baseParams: Record<string, number>;
  schemaHash: string;
}

function linspace(min: number, max: number, n: number): number[] {
  if (n <= 1) return [min];
  return Array.from({ length: n }, (_, i) => min + ((max - min) * i) / (n - 1));
}

export function SweepStudioModal({
  isOpen,
  onClose,
  modelId,
  baseParams,
  schemaHash,
}: SweepStudioModalProps) {
  const spec = NEE_MODELS[modelId];
  const paramOpts = useMemo(
    () =>
      spec.parameters.map((p) => ({
        key: p.key,
        label: `${p.label} (${p.symbol})`,
        min: p.min,
        max: p.max,
      })),
    [spec.parameters]
  );

  const [xParam, setXParam] = useState<string>(paramOpts[1]?.key ?? paramOpts[0].key);
  const [yParam, setYParam] = useState<string>(paramOpts[0].key);
  const [gridRes, setGridRes] = useState<number>(6);
  const [running, setRunning] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [rows, setRows] = useState<UnifiedSweepRow[]>([]);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    setXParam(paramOpts[1]?.key ?? paramOpts[0].key);
    setYParam(paramOpts[0].key);
    setRows([]);
    setElapsedMs(null);
  }, [modelId, paramOpts]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  if (!isOpen) return null;

  const xSpec = paramOpts.find((p) => p.key === xParam) ?? paramOpts[0];
  const ySpec = paramOpts.find((p) => p.key === yParam) ?? paramOpts[1] ?? paramOpts[0];

  const colLabels =
    modelId === 'eet-ar'
      ? {
          primary: 'Biomass Ratio',
          secondary: 'Guilds',
          tertiary: 'Trait Shift',
          csvCols: 'biomass_ratio,surviving_guilds,mean_trait_shift,regime',
          unitDesc: 'coupled 9-patch ODE integrations',
        }
      : modelId === 'telecoupling'
        ? {
            primary: 'Spillover (%)',
            secondary: 'Integrity',
            tertiary: 'Peak β_sim',
            csvCols: 'spillover_share_pct,origin_integrity,peak_turnover_bsim,regime',
            unitDesc: '11-node telecoupling ODE runs',
          }
        : {
            primary: 'Min BEF Slope',
            secondary: 'Climate Debt',
            tertiary: 'Final Prod (gC)',
            csvCols: 'min_bef_slope,peak_climate_debt,final_productivity,regime',
            unitDesc: 'non-equilibrium BEF ODE runs',
          };

  const handleRunSweep = () => {
    setRunning(true);
    workerRef.current?.terminate();

    const xValues = linspace(xSpec.min, xSpec.max, gridRes);
    const yValues = linspace(ySpec.min, ySpec.max, gridRes);

    if (modelId === 'eet-ar') {
      const worker = new Worker(new URL('../../workers/phaseGridWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      worker.onmessage = (ev: MessageEvent) => {
        if (ev.data?.type === 'custom_sweep') {
          const rawRows = (ev.data.rows ?? []) as {
            xVal: number;
            yVal: number;
            biomassRatio: number;
            survivingGuildsFrac: number;
            meanTraitShift: number;
            regime: string;
          }[];
          setRows(
            rawRows.map((r) => ({
              xVal: r.xVal,
              yVal: r.yVal,
              primaryMetric: r.biomassRatio,
              secondaryMetric: `${Math.round(r.survivingGuildsFrac * 4)}/4`,
              tertiaryMetric: r.meanTraitShift,
              regime: r.regime,
            }))
          );
          setElapsedMs(ev.data.elapsedMs ?? 0);
          setRunning(false);
          worker.terminate();
          workerRef.current = null;
        }
      };

      worker.postMessage({
        type: 'custom_sweep',
        requestId: Date.now(),
        xParam,
        yParam,
        xValues,
        yValues,
        baseParams,
      });
      return;
    }

    // Telecoupling & Non-Eq BEF synchronous micro-batch (yields first so UI shows running state)
    window.setTimeout(() => {
      const t0 = performance.now();
      const computed = runMultiModelSweep(modelId, xParam, yParam, xValues, yValues, baseParams);
      setRows(computed);
      setElapsedMs(Math.round(performance.now() - t0));
      setRunning(false);
    }, 15);
  };

  const handleDownloadCsv = () => {
    if (rows.length === 0) return;
    const header = `${xParam},${yParam},${colLabels.csvCols}\n`;
    const body = rows
      .map(
        (r) =>
          `${r.xVal},${r.yVal},${r.primaryMetric},"${r.secondaryMetric}",${r.tertiaryMetric},"${r.regime}"`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_${modelId}_sweep_${xParam}_x_${yParam}_${schemaHash}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadManifest = () => {
    const manifest = JSON.stringify(
      {
        model_id: modelId,
        schema_hash: schemaHash,
        x_axis: { key: xParam, min: xSpec.min, max: xSpec.max, steps: gridRes },
        y_axis: { key: yParam, min: ySpec.min, max: ySpec.max, steps: gridRes },
        fixed_parameters: baseParams,
        runtime_ms: elapsedMs,
        total_simulations: rows.length,
        results: rows,
      },
      null,
      2
    );
    const blob = new Blob([manifest], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_${modelId}_sweep_manifest_${schemaHash}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sweep-studio-title"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden text-[var(--ink-primary)]">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <p className="text-xs font-mono text-[var(--accent-red-ink)]">
              BATCH RK4 SWEEP ENGINE · {spec.shortTitle.toUpperCase()} · {schemaHash}
            </p>
            <h2 id="sweep-studio-title" className="font-display text-lg font-semibold text-[var(--ink-primary)]">
              Multi-Model 2D Parameter Sweep Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sweep studio"
            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded p-4">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">X-Axis Parameter</label>
              <select
                value={xParam}
                onChange={(e) => setXParam(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                {paramOpts.map((p) => (
                  <option key={p.key} value={p.key} disabled={p.key === yParam}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">Y-Axis Parameter</label>
              <select
                value={yParam}
                onChange={(e) => setYParam(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                {paramOpts.map((p) => (
                  <option key={p.key} value={p.key} disabled={p.key === xParam}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">Grid Resolution</label>
              <select
                value={gridRes}
                onChange={(e) => setGridRes(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                <option value={5}>5 × 5 (25 ODE runs)</option>
                <option value={6}>6 × 6 (36 ODE runs)</option>
                <option value={8}>8 × 8 (64 ODE runs)</option>
              </select>
            </div>
            <button
              type="button"
              disabled={running}
              onClick={handleRunSweep}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] disabled:opacity-50 rounded cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running RK4 Sweep...' : 'Run Batch Sweep'}
            </button>
          </div>

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[var(--ink-secondary)]">
                  Completed {rows.length} {colLabels.unitDesc} in {elapsedMs} ms
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Sweep CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadManifest}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON Manifest
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto border border-[var(--border-subtle)] rounded">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead className="sticky top-0 bg-[var(--bg-surface-elevated)] border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
                    <tr>
                      <th className="py-2 px-3 font-medium">{xParam}</th>
                      <th className="py-2 px-3 font-medium">{yParam}</th>
                      <th className="py-2 px-3 font-medium text-right">{colLabels.primary}</th>
                      <th className="py-2 px-3 font-medium text-right">{colLabels.secondary}</th>
                      <th className="py-2 px-3 font-medium text-right">{colLabels.tertiary}</th>
                      <th className="py-2 px-3 font-medium">Regime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--ink-primary)]">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-[var(--bg-surface-muted)]/60">
                        <td className="py-1.5 px-3">{r.xVal}</td>
                        <td className="py-1.5 px-3">{r.yVal}</td>
                        <td className="py-1.5 px-3 text-right font-semibold">{r.primaryMetric.toFixed(3)}</td>
                        <td className="py-1.5 px-3 text-right">{r.secondaryMetric}</td>
                        <td className="py-1.5 px-3 text-right">{r.tertiaryMetric.toFixed(3)}</td>
                        <td className="py-1.5 px-3">{r.regime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
