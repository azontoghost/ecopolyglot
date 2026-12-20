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
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--accent-red-ink)] shrink-0" />
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wide text-[var(--accent-red-ink)] font-semibold">
              Interactive Tipping &amp; Early-Warning Signal Lab
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              Sweep compound return interval across the fold cliff without losing your active workbench parameters.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onApplyReturnYrs(probeDt)}
            className="px-2.5 py-1.5 text-[11px] font-medium bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] text-[var(--ink-primary)] rounded cursor-pointer whitespace-nowrap transition-colors"
          >
            Sync Δt = {probeDt.toFixed(1)} yr to Simulator
          </button>
          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] text-white rounded cursor-pointer whitespace-nowrap transition-colors"
          >
            <Share2 className="w-3 h-3" />
            Share Card / URL
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-5 space-y-1.5 flex flex-col justify-center">
          <div className="flex justify-between text-xs font-medium text-[var(--ink-primary)]">
            <span>Stress Return Compression (Δt)</span>
            <span className="font-mono tabular-nums text-[var(--accent-red-ink)] font-semibold">
              {probeDt.toFixed(1)} yr
            </span>
          </div>
          <input
            type="range"
            min={2.8}
            max={22}
            step={0.2}
            value={probeDt}
            onChange={(e) => setProbeDt(parseFloat(e.target.value))}
            aria-label="Interactive tipping return interval probe"
            className="sci-slider"
          />
          <div className="flex justify-between text-[10px] font-mono text-[var(--ink-muted)]">
            <span>2.8 yr (Frequent Collapse)</span>
            <span>5.0 yr Fold Cliff</span>
            <span>22.0 yr (Buffered)</span>
          </div>
        </div>

        <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center items-stretch">
          <div className="bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded p-2">
            <p className="text-[10px] text-[var(--ink-muted)]">Rolling AR(1)</p>
            <p
              className={`text-sm font-mono font-bold tabular-nums ${
                probeMetrics.ar1 >= 0.7 ? 'text-[var(--accent-red-ink)]' : 'text-[var(--ink-primary)]'
              }`}
            >
              {probeMetrics.ar1.toFixed(3)}
            </p>
          </div>
          <div className="bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded p-2">
            <p className="text-[10px] text-[var(--ink-muted)]">Fluctuation CV</p>
            <p className="text-sm font-mono font-bold tabular-nums text-[var(--ink-primary)]">
              {probeMetrics.cvPct}%
            </p>
          </div>
          <div className="bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded p-2">
            <p className="text-[10px] text-[var(--ink-muted)]">Biomass Ratio</p>
            <p
              className={`text-sm font-mono font-bold tabular-nums ${
                probeMetrics.biomassRatio < 0.48
                  ? 'text-[var(--accent-red-ink)]'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {probeMetrics.biomassRatio.toFixed(3)}
            </p>
          </div>
          <div
            className={`border rounded p-2 flex flex-col justify-center ${
              probeMetrics.isCritical
                ? 'bg-[var(--accent-red-soft)] border-[var(--accent-red-border)] text-[var(--accent-red-ink)]'
                : 'bg-[var(--bg-surface-elevated)] border-emerald-600/40 text-emerald-700 dark:text-emerald-400'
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
