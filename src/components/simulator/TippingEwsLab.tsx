import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Share2 } from 'lucide-react';
import {
  classifyEetArRegime,
  computeTailSummary,
  integrateFoodWeb,
} from '../../engine/eetArOdeCore';

interface TippingEwsLabProps {
  evoSpeed: number;
  connIndex: number;
  shockSynchrony: number;
  rewiringStrength: number;
  onApplyReturnYrs: (val: number) => void;
  onOpenShare: () => void;
}

export function TippingEwsLab({
  evoSpeed,
  connIndex,
  shockSynchrony,
  rewiringStrength,
  onApplyReturnYrs,
  onOpenShare,
}: TippingEwsLabProps) {
  const [probeDt, setProbeDt] = useState<number>(8.0);

  const probeMetrics = useMemo(() => {
    const comp = integrateFoodWeb(
      evoSpeed,
      connIndex,
      shockSynchrony,
      probeDt,
      rewiringStrength,
      'compound',
      72
    );
    const ctrl = integrateFoodWeb(
      evoSpeed,
      connIndex,
      shockSynchrony,
      probeDt,
      rewiringStrength,
      'none',
      72
    );
    const summary = computeTailSummary(comp, ctrl);
    const { regimeState, regimeCode } = classifyEetArRegime(
      summary.survivingGuildsFrac,
      summary.tailRatio,
      summary.meanTraitShift
    );

    const totSeries = comp.biomassSeries.slice(12, 60).map((frame) =>
      frame.reduce((acc, p) => acc + p[0] + p[1] + p[2] + p[3], 0)
    );
    const n = totSeries.length;
    const mean = totSeries.reduce((a, b) => a + b, 0) / Math.max(n, 1);
    const variance =
      totSeries.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / Math.max(n - 1, 1);
    let num = 0;
    let den = 0;
    for (let i = 1; i < n; i++) {
      num += (totSeries[i] - mean) * (totSeries[i - 1] - mean);
      den += (totSeries[i - 1] - mean) * (totSeries[i - 1] - mean);
    }
    const ar1 = den > 1e-6 ? Number((num / den).toFixed(3)) : 0;

    return {
      biomassRatio: Number(summary.tailRatio.toFixed(3)),
      survivingGuilds: Math.round(summary.survivingGuildsFrac * 4),
      ar1,
      cvPct: Number(((Math.sqrt(Math.max(variance, 0)) / Math.max(mean, 0.1)) * 100).toFixed(1)),
      regimeState,
      isCritical: regimeCode === 'trophic_collapse' || ar1 > 0.72,
    };
  }, [evoSpeed, connIndex, shockSynchrony, rewiringStrength, probeDt]);

  return (
    <div className="bg-slate-50/90 border border-slate-200 rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-teal-800" />
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wide text-teal-800 font-semibold">
              Interactive Tipping &amp; Early-Warning Signal Lab
            </p>
            <p className="text-[11px] text-slate-600">
              Sweep compound return interval across the fold cliff without losing your active workbench parameters.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onApplyReturnYrs(probeDt)}
            className="px-2.5 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded cursor-pointer"
          >
            Sync Δt = {probeDt.toFixed(1)} yr to Simulator
          </button>
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-teal-800 hover:bg-teal-900 text-white rounded cursor-pointer"
          >
            <Share2 className="w-3 h-3" />
            Share Card / URL
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-5 space-y-1 flex flex-col justify-center">
          <div className="flex justify-between text-xs font-medium text-slate-800">
            <span>Stress Return Compression (Δt)</span>
            <span className="font-mono">{probeDt.toFixed(1)} yr</span>
          </div>
          <input
            type="range"
            min={2.8}
            max={22}
            step={0.2}
            value={probeDt}
            onChange={(e) => setProbeDt(parseFloat(e.target.value))}
            aria-label="Interactive tipping return interval probe"
            className="w-full accent-teal-800 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-500">
            <span>2.8 yr (Frequent Collapse)</span>
            <span>5.0 yr Fold Cliff</span>
            <span>22.0 yr (Buffered)</span>
          </div>
        </div>

        <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center items-stretch">
          <div className="bg-white border border-slate-200 rounded p-2">
            <p className="text-[10px] text-slate-500">Rolling AR(1)</p>
            <p
              className={`text-sm font-mono font-bold ${
                probeMetrics.ar1 >= 0.7 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {probeMetrics.ar1.toFixed(3)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded p-2">
            <p className="text-[10px] text-slate-500">Fluctuation CV</p>
            <p className="text-sm font-mono font-bold text-slate-900">{probeMetrics.cvPct}%</p>
          </div>
          <div className="bg-white border border-slate-200 rounded p-2">
            <p className="text-[10px] text-slate-500">Biomass Ratio</p>
            <p
              className={`text-sm font-mono font-bold ${
                probeMetrics.biomassRatio < 0.48 ? 'text-rose-700' : 'text-teal-800'
              }`}
            >
              {probeMetrics.biomassRatio.toFixed(3)}
            </p>
          </div>
          <div
            className={`border rounded p-2 flex flex-col justify-center ${
              probeMetrics.isCritical
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-teal-50 border-teal-200 text-teal-900'
            }`}
          >
            <p className="text-[10px] font-semibold flex items-center justify-center gap-1">
              {probeMetrics.isCritical && <AlertTriangle className="w-3 h-3" />}
              Live Verdict
            </p>
            <p className="text-[11px] font-bold truncate">{probeMetrics.regimeState}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
