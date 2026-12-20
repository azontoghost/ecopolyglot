import { SensitivityBarItem } from '../../types/models';

export interface PinnedBaseline {
  label: string;
  biomassRatio: number;
  ar1: number;
  traitShift: number;
  survivingGuildsFrac: number;
  series: number[];
}

interface SensitivityPanelProps {
  sensitivity: SensitivityBarItem[] | null;
  currentRatio: number;
  currentAr1: number;
  currentTraitShift: number;
  currentSurvivingFrac: number;
  pinnedBaseline: PinnedBaseline | null;
}

export function SensitivityPanel({
  sensitivity,
  currentRatio,
  currentAr1,
  currentTraitShift,
  currentSurvivingFrac,
  pinnedBaseline,
}: SensitivityPanelProps) {
  const maxSwing = sensitivity ? Math.max(...sensitivity.map((s) => s.swing), 0.05) : 0.2;

  return (
    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Local Sensitivity (±15% Tornado Elasticity) &amp; Scenario Comparator
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Identifies which mechanistic parameter dominates collapse vs. rescue at the current operating point
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500">
          Active biomass ratio = {currentRatio.toFixed(3)}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Tornado Sensitivity Chart */}
        <div className="lg:col-span-7 space-y-2.5 flex flex-col justify-between">
          {!sensitivity ? (
            <p className="text-xs text-slate-500 py-4">
              Calculating exact ±15% finite-difference elasticities in background worker...
            </p>
          ) : (
            sensitivity.map((item) => {
              const barPct = Math.min(100, (item.swing / maxSwing) * 100);
              const positive = item.highRatio >= item.lowRatio;
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {item.label} <span className="font-mono text-slate-400">({item.symbol})</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      [{item.lowRatio.toFixed(2)} → {item.highRatio.toFixed(2)}] · Δ={item.swing.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-xs overflow-hidden flex items-center">
                    <div
                      style={{ width: `${Math.max(4, barPct)}%` }}
                      className={`h-full rounded-xs ${positive ? 'bg-teal-700' : 'bg-rose-700'}`}
                    />
                  </div>
                </div>
              );
            })
          )}
          <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" /> Stabilizing (+15% raises ratio)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-700" /> Destabilizing (+15% lowers ratio)
            </span>
          </div>
        </div>

        {/* Side-by-side Pinned Baseline vs. Active Scenario Comparator */}
        <div className="lg:col-span-5 border border-slate-200 rounded p-4 bg-slate-50/70 flex flex-col justify-between h-full">
          <p className="text-xs font-semibold text-slate-900 mb-2">
            Side-by-Side Intervention Comparator
          </p>
          {!pinnedBaseline ? (
            <p className="text-xs text-slate-600 leading-relaxed">
              Click <span className="font-medium text-slate-900">Pin Baseline (A)</span> in the toolbar above to lock a reference regime (e.g., Corridor Restoration vs. Spatial Refugia Portfolio) and inspect exact paired deltas.
            </p>
          ) : (
            <table className="w-full text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-sans">
                  <th className="py-1.5 text-left font-medium">Metric</th>
                  <th className="py-1.5 text-right font-medium">Baseline A</th>
                  <th className="py-1.5 text-right font-medium">Active B</th>
                  <th className="py-1.5 text-right font-medium">Δ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 text-slate-800">
                <tr>
                  <td className="py-1.5 font-sans text-slate-700">Biomass Ratio</td>
                  <td className="py-1.5 text-right">{pinnedBaseline.biomassRatio.toFixed(3)}</td>
                  <td className="py-1.5 text-right font-semibold">{currentRatio.toFixed(3)}</td>
                  <td
                    className={`py-1.5 text-right font-semibold ${
                      currentRatio - pinnedBaseline.biomassRatio >= 0 ? 'text-teal-800' : 'text-rose-700'
                    }`}
                  >
                    {currentRatio - pinnedBaseline.biomassRatio >= 0 ? '+' : ''}
                    {(currentRatio - pinnedBaseline.biomassRatio).toFixed(3)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans text-slate-700">Surviving Guilds</td>
                  <td className="py-1.5 text-right">{Math.round(pinnedBaseline.survivingGuildsFrac * 4)}/4</td>
                  <td className="py-1.5 text-right font-semibold">{Math.round(currentSurvivingFrac * 4)}/4</td>
                  <td className="py-1.5 text-right">
                    {Math.round((currentSurvivingFrac - pinnedBaseline.survivingGuildsFrac) * 4) >= 0 ? '+' : ''}
                    {Math.round((currentSurvivingFrac - pinnedBaseline.survivingGuildsFrac) * 4)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans text-slate-700">Mean Trait Shift</td>
                  <td className="py-1.5 text-right">{pinnedBaseline.traitShift.toFixed(3)}</td>
                  <td className="py-1.5 text-right font-semibold">{currentTraitShift.toFixed(3)}</td>
                  <td className="py-1.5 text-right">
                    {currentTraitShift - pinnedBaseline.traitShift >= 0 ? '+' : ''}
                    {(currentTraitShift - pinnedBaseline.traitShift).toFixed(3)}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 font-sans text-slate-700">EWS Lag-1 AR(1)</td>
                  <td className="py-1.5 text-right">{pinnedBaseline.ar1.toFixed(3)}</td>
                  <td className="py-1.5 text-right font-semibold">{currentAr1.toFixed(3)}</td>
                  <td className="py-1.5 text-right">
                    {currentAr1 - pinnedBaseline.ar1 >= 0 ? '+' : ''}
                    {(currentAr1 - pinnedBaseline.ar1).toFixed(3)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
