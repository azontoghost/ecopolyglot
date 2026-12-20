import { useEffect, useRef, useState } from 'react';
import { Download, Play, X } from 'lucide-react';

type SweepParamKey =
  | 'evoSpeed'
  | 'connIndex'
  | 'shockSynchrony'
  | 'distReturnYrs'
  | 'rewiringStrength';

const PARAM_OPTS: { key: SweepParamKey; label: string; min: number; max: number }[] = [
  { key: 'evoSpeed', label: 'Evolutionary Speed (h²σ²_z)', min: 0.02, max: 0.4 },
  { key: 'connIndex', label: 'Landscape Connectivity (C_i)', min: 0.05, max: 0.95 },
  { key: 'shockSynchrony', label: 'Spatial Shock Synchrony (ρ)', min: 0.1, max: 0.95 },
  { key: 'distReturnYrs', label: 'Disturbance Return Interval (Δt)', min: 4, max: 24 },
  { key: 'rewiringStrength', label: 'Trophic Rewiring (ω_rew)', min: 0.0, max: 0.9 },
];

interface SweepRow {
  xVal: number;
  yVal: number;
  biomassRatio: number;
  survivingGuildsFrac: number;
  meanTraitShift: number;
  regime: string;
}

interface SweepStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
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
  baseParams,
  schemaHash,
}: SweepStudioModalProps) {
  const [xParam, setXParam] = useState<SweepParamKey>('connIndex');
  const [yParam, setYParam] = useState<SweepParamKey>('evoSpeed');
  const [gridRes, setGridRes] = useState<number>(6);
  const [running, setRunning] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [rows, setRows] = useState<SweepRow[]>([]);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  if (!isOpen) return null;

  const xSpec = PARAM_OPTS.find((p) => p.key === xParam)!;
  const ySpec = PARAM_OPTS.find((p) => p.key === yParam)!;

  const handleRunSweep = () => {
    setRunning(true);
    workerRef.current?.terminate();
    const worker = new Worker(new URL('../../workers/phaseGridWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    const xValues = linspace(xSpec.min, xSpec.max, gridRes);
    const yValues = linspace(ySpec.min, ySpec.max, gridRes);

    worker.onmessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'custom_sweep') {
        setRows(ev.data.rows ?? []);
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
  };

  const handleDownloadCsv = () => {
    if (rows.length === 0) return;
    const header = `${xParam},${yParam},biomass_ratio,surviving_guilds_frac,mean_trait_shift,regime\n`;
    const body = rows
      .map(
        (r) =>
          `${r.xVal},${r.yVal},${r.biomassRatio},${r.survivingGuildsFrac},${r.meanTraitShift},${r.regime}`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_sweep_${xParam}_x_${yParam}_${schemaHash}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadManifest = () => {
    const manifest = JSON.stringify(
      {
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
    a.download = `ecopolyglot_sweep_manifest_${schemaHash}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sweep-studio-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-mono text-slate-500">BATCH RK4 WORKER RUNNER · {schemaHash}</p>
            <h2 id="sweep-studio-title" className="font-display text-lg font-semibold text-slate-900">
              Parameter Sweep Studio
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sweep studio"
            className="p-1.5 text-slate-400 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end bg-slate-50 border border-slate-200 rounded p-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">X-Axis Parameter</label>
              <select
                value={xParam}
                onChange={(e) => setXParam(e.target.value as SweepParamKey)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
              >
                {PARAM_OPTS.map((p) => (
                  <option key={p.key} value={p.key} disabled={p.key === yParam}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Y-Axis Parameter</label>
              <select
                value={yParam}
                onChange={(e) => setYParam(e.target.value as SweepParamKey)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
              >
                {PARAM_OPTS.map((p) => (
                  <option key={p.key} value={p.key} disabled={p.key === xParam}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Grid Resolution</label>
              <select
                value={gridRes}
                onChange={(e) => setGridRes(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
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
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 disabled:opacity-50 rounded cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running RK4 Sweep...' : 'Run Batch Sweep'}
            </button>
          </div>

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-600">
                  Completed {rows.length} coupled 9-patch ODE integrations in {elapsedMs} ms
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Sweep CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadManifest}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON Manifest
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 font-medium">{xParam}</th>
                      <th className="py-2 px-3 font-medium">{yParam}</th>
                      <th className="py-2 px-3 font-medium text-right">Biomass Ratio</th>
                      <th className="py-2 px-3 font-medium text-right">Guilds</th>
                      <th className="py-2 px-3 font-medium text-right">Trait Shift</th>
                      <th className="py-2 px-3 font-medium">Regime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3">{r.xVal}</td>
                        <td className="py-1.5 px-3">{r.yVal}</td>
                        <td className="py-1.5 px-3 text-right font-semibold">{r.biomassRatio.toFixed(3)}</td>
                        <td className="py-1.5 px-3 text-right">{Math.round(r.survivingGuildsFrac * 4)}/4</td>
                        <td className="py-1.5 px-3 text-right">{r.meanTraitShift.toFixed(3)}</td>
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
