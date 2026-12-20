import { PARAM_TEX_SYMBOLS } from '../../data/equationsSpec';
import { ModelId, SensitivityBarItem } from '../../types/models';
import { EDITORIAL_PALETTE } from '../../utils/editorialTheme';
import { EditorialFigureFrame } from '../EditorialFigureFrame';
import { MathTex } from '../MathTex';

export interface BaselineMetricRow {
  key: string;
  label: string;
  value: number;
  formatted: string;
  unit?: string;
  higherIsBetter?: boolean;
}

export interface PinnedBaseline {
  modelId: ModelId;
  label: string;
  biomassRatio: number;
  ar1: number;
  traitShift: number;
  survivingGuildsFrac: number;
  series: number[];
  metrics: BaselineMetricRow[];
}

interface SensitivityPanelProps {
  modelId: ModelId;
  sensitivity: SensitivityBarItem[] | null;
  primaryMetricName: string;
  primaryMetricFormatted: string;
  activeMetrics: BaselineMetricRow[];
  pinnedBaseline: PinnedBaseline | null;
}

export function SensitivityPanel({
  modelId,
  sensitivity,
  primaryMetricName,
  primaryMetricFormatted,
  activeMetrics,
  pinnedBaseline,
}: SensitivityPanelProps) {
  const maxSwing = sensitivity ? Math.max(...sensitivity.map((s) => s.swing), 0.05) : 0.2;
  const matchingBaseline = pinnedBaseline && pinnedBaseline.modelId === modelId ? pinnedBaseline : null;

  return (
    <EditorialFigureFrame
      kicker="ECOPOLYGLOT  ·  FINITE-DIFFERENCE ELASTICITY AUDIT"
      title="Local Sensitivity (±15% Tornado Elasticity) & Scenario Comparator"
      subtitle={`Identifies which mechanistic parameter dominates ${primaryMetricName.toLowerCase()} around the active operating point.`}
      source="Source: Deterministic ±15% one-at-a-time RK4 finite-difference perturbation sweeps."
      methodNote={`Active ${primaryMetricName} = ${primaryMetricFormatted}`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Panel A: Tornado Sensitivity Chart */}
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-between">
          <div>
            <p className="font-display font-semibold text-sm text-[#0f172a] mb-3">
              A. Parameter Elasticity Ranking ({primaryMetricName})
            </p>
            {!sensitivity ? (
              <p className="text-xs text-[#64748b] py-4">
                Calculating exact ±15% finite-difference elasticities...
              </p>
            ) : (
              <div className="space-y-3">
                {sensitivity.map((item) => {
                  const barPct = Math.min(100, (item.swing / maxSwing) * 100);
                  const stabilizing = item.highRatio >= item.lowRatio;
                  return (
                    <div key={item.key} className="space-y-1">
                      <div className="flex items-baseline justify-between text-xs gap-2">
                        <span className="font-medium text-[#0f172a]">
                          {item.label}{' '}
                          <span className="text-[#64748b]">
                            (
                            {PARAM_TEX_SYMBOLS[item.key] ? (
                              <MathTex tex={PARAM_TEX_SYMBOLS[item.key]} className="text-[11px]" />
                            ) : (
                              <span className="font-mono">{item.symbol}</span>
                            )}
                            )
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[#475569] shrink-0">
                          [{item.lowRatio.toFixed(2)} → {item.highRatio.toFixed(2)}] · Δ={item.swing.toFixed(3)}
                        </span>
                      </div>
                      <div className="h-2.5 bg-[#f9f8f4] border border-[#e2e8f0] rounded-xs overflow-hidden flex items-center">
                        <div
                          style={{
                            width: `${Math.max(4, barPct)}%`,
                            backgroundColor: stabilizing ? EDITORIAL_PALETTE.teal : EDITORIAL_PALETTE.claret,
                          }}
                          className="h-full rounded-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#e2e8f0] text-[11px] text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: EDITORIAL_PALETTE.teal }}
              />
              Stabilizing (+15% improves stability)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: EDITORIAL_PALETTE.claret }}
              />
              Destabilizing (+15% increases stress/risk)
            </span>
          </div>
        </div>

        {/* Panel B: Side-by-side Pinned Baseline vs. Active Scenario Comparator */}
        <div className="lg:col-span-5 border border-[#d6d3cb] rounded p-4 bg-[#f9f8f4] flex flex-col justify-between h-full">
          <div>
            <p className="font-display font-semibold text-sm text-[#0f172a] mb-2">
              B. Side-by-Side Intervention Comparator
            </p>
            {!matchingBaseline ? (
              <p className="text-xs text-[#475569] leading-relaxed">
                Click <span className="font-semibold text-[#0f172a]">Pin Baseline (A)</span> in the toolbar above
                to lock the active reference state and compare exact paired deltas across any intervention or
                parameter perturbation.
              </p>
            ) : (
              <>
                <p className="text-[11px] font-mono text-[#64748b] mb-2.5">
                  Pinned: {matchingBaseline.label}
                </p>
                <table className="w-full text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-[#94a3b8] text-[#475569] font-sans">
                      <th className="py-1.5 text-left font-semibold">Metric</th>
                      <th className="py-1.5 text-right font-semibold">Baseline A</th>
                      <th className="py-1.5 text-right font-semibold">Active B</th>
                      <th className="py-1.5 text-right font-semibold">Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#d6d3cb]/70 text-[#0f172a]">
                    {activeMetrics.map((m) => {
                      const base = matchingBaseline.metrics.find((bm) => bm.key === m.key);
                      const delta = base ? m.value - base.value : 0;
                      const isGood =
                        m.higherIsBetter === undefined
                          ? true
                          : m.higherIsBetter
                            ? delta >= 0
                            : delta <= 0;
                      return (
                        <tr key={m.key}>
                          <td className="py-1.5 font-sans text-[#475569]">{m.label}</td>
                          <td className="py-1.5 text-right">{base ? base.formatted : '—'}</td>
                          <td className="py-1.5 text-right font-semibold">{m.formatted}</td>
                          <td
                            className="py-1.5 text-right font-semibold"
                            style={{
                              color:
                                Math.abs(delta) < 1e-4
                                  ? '#64748b'
                                  : isGood
                                    ? EDITORIAL_PALETTE.teal
                                    : EDITORIAL_PALETTE.claret,
                            }}
                          >
                            {delta >= 0 ? '+' : ''}
                            {delta.toFixed(Math.abs(delta) >= 10 ? 1 : 3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>
      </div>
    </EditorialFigureFrame>
  );
}
