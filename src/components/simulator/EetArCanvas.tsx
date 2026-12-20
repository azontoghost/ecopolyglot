import { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { EET_AR_HYPOTHESES } from '../../data/eetArScripts';
import { HysteresisPoint } from '../../engine/eetArOdeCore';
import {
  computeEetArEmpiricalOverlays,
  EmpiricalBenchmarkOverlay,
} from '../../engine/simulations';
import { EetArCell, EetArResult, PhaseGridCell, PrintWidthMm } from '../../types/models';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';
import { PinnedBaseline } from './SensitivityPanel';

interface EetArCanvasProps {
  params: Record<string, number>;
  eetArResult: EetArResult;
  currentStep: number;
  eetLayer: 'phase' | 'patches' | 'hysteresis';
  onChangeLayer: (layer: 'phase' | 'patches' | 'hysteresis') => void;
  phaseLowSync: PhaseGridCell[];
  phaseHighSync: PhaseGridCell[];
  hysteresisPoints: HysteresisPoint[] | null;
  workerMeta: { exact: boolean; ms: number; busy: boolean };
  pinnedBaseline: PinnedBaseline | null;
  ablations: { noEvolution: number[]; staticWeb: number[]; shuffledNull: number[] } | null;
  showNoEvo: boolean;
  onToggleNoEvo: (v: boolean) => void;
  showStaticWeb: boolean;
  onToggleStaticWeb: (v: boolean) => void;
  showShuffledNull: boolean;
  onToggleShuffledNull: (v: boolean) => void;
}

function ratioToColor(ratio: number): string {
  if (ratio >= 0.78) return '#0f766e';
  if (ratio >= 0.65) return '#0d9488';
  if (ratio >= 0.52) return '#d97706';
  if (ratio >= 0.38) return '#c2410c';
  return '#be123c';
}

export function EetArCanvas({
  params,
  eetArResult,
  currentStep,
  eetLayer,
  onChangeLayer,
  phaseLowSync,
  phaseHighSync,
  hysteresisPoints,
  workerMeta,
  pinnedBaseline,
  ablations,
  showNoEvo,
  onToggleNoEvo,
  showStaticWeb,
  onToggleStaticWeb,
  showShuffledNull,
  onToggleShuffledNull,
}: EetArCanvasProps) {
  const [eetChartMode, setEetChartMode] = useState<'comparison' | 'guilds'>('comparison');
  const [hoveredPatch, setHoveredPatch] = useState<EetArCell | null>(null);
  const [hoveredPhase, setHoveredPhase] = useState<{ sync: string; cell: PhaseGridCell } | null>(null);
  const [hoverStepIdx, setHoverStepIdx] = useState<number | null>(null);
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const [activeOverlayId, setActiveOverlayId] = useState<EmpiricalBenchmarkOverlay['id'] | 'none'>('none');

  const fig1BSvgRef = useRef<SVGSVGElement | null>(null);
  const figHystSvgRef = useRef<SVGSVGElement | null>(null);

  const overlays = useMemo(() => computeEetArEmpiricalOverlays(), []);
  const selectedOverlay = overlays.find((o) => o.id === activeOverlayId) ?? null;

  const currentPatches = useMemo(
    () => eetArResult.gridAtStep(currentStep),
    [eetArResult, currentStep]
  );

  const evoValsDesc = [0.4, 0.35, 0.295, 0.24, 0.185, 0.13, 0.075, 0.02];
  const connValsAsc = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.82, 0.95];

  return (
    <div className="space-y-6">
      {/* Panel a: Phase Space, 9-Patch Network & Intrinsic Hysteresis Fold */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              <span className="font-bold mr-1.5">a</span>
              Phase Space, Connectivity Network &amp; Intrinsic Hysteresis Continuation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Return interval Δt = {(params.distReturnYrs ?? 11).toFixed(0)} yr ·{' '}
              {workerMeta.busy
                ? 'Computing 128 exact RK4 ODE sweeps & intrinsic continuation in Web Worker...'
                : workerMeta.exact
                  ? `Exact 8×8×2 RK4 ODE Worker (${workerMeta.ms} ms)`
                  : 'Initializing exact RK4 Web Worker...'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0">
            <button
              type="button"
              onClick={() => onChangeLayer('phase')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                eetLayer === 'phase' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Synchrony Phase Space
            </button>
            <button
              type="button"
              onClick={() => onChangeLayer('patches')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                eetLayer === 'patches' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              9-Patch Network
            </button>
            <button
              type="button"
              onClick={() => onChangeLayer('hysteresis')}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                eetLayer === 'hysteresis' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hysteresis Fold
            </button>
          </div>
        </div>

        {eetLayer === 'phase' && (
          <div className="pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                {
                  title: 'Low Shock Synchrony (ρ = 0.20)',
                  subtitle: 'Refugia enable connectivity-driven spatial rescue',
                  cells: phaseLowSync,
                  isActiveFacet: (params.shockSynchrony ?? 0.25) < 0.55,
                },
                {
                  title: 'High Shock Synchrony (ρ = 0.85)',
                  subtitle: 'Connectivity Synchrony Trap (H3) amplifies regional collapse',
                  cells: phaseHighSync,
                  isActiveFacet: (params.shockSynchrony ?? 0.25) >= 0.55,
                },
              ].map((facet) => {
                const curConn = params.connIndex ?? 0.55;
                const curEvo = params.evoSpeed ?? 0.22;
                const markerX = ((curConn - 0.05) / 0.9) * 100;
                const markerY = (1 - (curEvo - 0.02) / 0.38) * 100;

                // Compute tipping boundary edge segments (where ratio crosses 0.48 collapse or 0.68 rescue)
                const getCell = (rIdx: number, cIdx: number) =>
                  facet.cells.find(
                    (c) =>
                      Math.abs(c.evoSpeed - evoValsDesc[rIdx]) < 0.015 &&
                      Math.abs(c.connIndex - connValsAsc[cIdx]) < 0.015
                  );

                return (
                  <div key={facet.title}>
                    <div className="flex items-baseline justify-between mb-1.5">
                      <p className="text-xs font-semibold text-slate-800">{facet.title}</p>
                      {facet.isActiveFacet && (
                        <span className="text-[11px] font-mono text-teal-800 font-medium">
                          Active regime slice
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mb-3">{facet.subtitle}</p>
                    <div className="flex items-stretch gap-2">
                      <div className="flex flex-col justify-between text-[10px] font-mono tabular-nums text-slate-400 py-1 pr-1">
                        {evoValsDesc.map((v) => (
                          <span key={v}>{v.toFixed(2)}</span>
                        ))}
                      </div>
                      <div className="relative flex-1 aspect-[4/3] border border-slate-200 cursor-crosshair overflow-hidden">
                        <div className="grid grid-cols-8 grid-rows-8 w-full h-full gap-px bg-white">
                          {evoValsDesc.map((evo) =>
                            connValsAsc.map((conn) => {
                              const cell = facet.cells.find(
                                (c) => Math.abs(c.evoSpeed - evo) < 0.015 && Math.abs(c.connIndex - conn) < 0.015
                              );
                              if (!cell) return <div key={`${evo}-${conn}`} className="bg-slate-100" />;
                              return (
                                <div
                                  key={`${evo}-${conn}`}
                                  onMouseEnter={() => setHoveredPhase({ sync: facet.title, cell })}
                                  onMouseLeave={() => setHoveredPhase(null)}
                                  style={{ backgroundColor: ratioToColor(cell.biomassRatio) }}
                                  className="flex items-center justify-center text-[9px] font-mono tabular-nums text-white/95 font-medium transition-opacity hover:opacity-85"
                                >
                                  {cell.biomassRatio.toFixed(2)}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Tipping boundary contour lines (0.48 collapse & 0.68 rescue thresholds) */}
                        <svg
                          viewBox="0 0 80 80"
                          preserveAspectRatio="none"
                          className="pointer-events-none absolute inset-0 w-full h-full"
                        >
                          {evoValsDesc.map((_, r) =>
                            connValsAsc.map((__, c) => {
                              const cur = getCell(r, c);
                              if (!cur) return null;
                              const right = c < 7 ? getCell(r, c + 1) : null;
                              const down = r < 7 ? getCell(r + 1, c) : null;
                              const segs: React.ReactNode[] = [];
                              if (
                                right &&
                                ((cur.biomassRatio < 0.48 && right.biomassRatio >= 0.48) ||
                                  (cur.biomassRatio >= 0.48 && right.biomassRatio < 0.48))
                              ) {
                                segs.push(
                                  <line
                                    key={`cr-${r}-${c}`}
                                    x1={(c + 1) * 10}
                                    y1={r * 10}
                                    x2={(c + 1) * 10}
                                    y2={(r + 1) * 10}
                                    stroke="#ffffff"
                                    strokeWidth={0.9}
                                    strokeDasharray="1.8 1.2"
                                  />
                                );
                              }
                              if (
                                down &&
                                ((cur.biomassRatio < 0.48 && down.biomassRatio >= 0.48) ||
                                  (cur.biomassRatio >= 0.48 && down.biomassRatio < 0.48))
                              ) {
                                segs.push(
                                  <line
                                    key={`cd-${r}-${c}`}
                                    x1={c * 10}
                                    y1={(r + 1) * 10}
                                    x2={(c + 1) * 10}
                                    y2={(r + 1) * 10}
                                    stroke="#ffffff"
                                    strokeWidth={0.9}
                                    strokeDasharray="1.8 1.2"
                                  />
                                );
                              }
                              return segs;
                            })
                          )}
                        </svg>

                        {facet.isActiveFacet && (
                          <div
                            aria-hidden="true"
                            style={{
                              left: `${Math.max(4, Math.min(96, markerX))}%`,
                              top: `${Math.max(4, Math.min(96, markerY))}%`,
                            }}
                            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 border-2 border-white rounded-full shadow-sm ring-1 ring-slate-900"
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400 pl-8 pt-1.5">
                      <span>C_i = 0.05</span>
                      <span>Landscape Connectivity</span>
                      <span>0.95</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-4 text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#0f766e]" /> Rescue (≥ 0.78)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#d97706]" /> Hysteresis (0.52–0.65)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#be123c]" /> Collapse (&lt; 0.38)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 border-t border-dashed border-slate-700 inline-block" /> 0.48 Tipping Contour
                </span>
              </div>
              <div className="font-mono text-xs tabular-nums text-slate-700">
                {hoveredPhase
                  ? `${hoveredPhase.sync} · C_i=${hoveredPhase.cell.connIndex.toFixed(2)}, h²σ²=${hoveredPhase.cell.evoSpeed.toFixed(2)} → Ratio ${hoveredPhase.cell.biomassRatio.toFixed(3)} (${hoveredPhase.cell.regime})`
                  : 'Hover any tile to inspect exact RK4 ODE biomass ratio and regime classification'}
              </div>
            </div>
          </div>
        )}

        {eetLayer === 'patches' && (
          <div className="pt-4 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            <div className="md:col-span-7 relative flex flex-col justify-between">
              <svg
                viewBox="0 0 360 300"
                className="w-full h-auto border border-slate-200 rounded bg-slate-50/40 cursor-crosshair"
              >
                {currentPatches.map((pA, i) =>
                  currentPatches.slice(i + 1).map((pB) => {
                    const dist = Math.hypot(pA.row - pB.row, pA.col - pB.col);
                    if (dist > 1.5) return null;
                    const x1 = 68 + pA.col * 112;
                    const y1 = 56 + pA.row * 94;
                    const x2 = 68 + pB.col * 112;
                    const y2 = 56 + pB.row * 94;
                    const conn = params.connIndex ?? 0.55;
                    const sync = params.shockSynchrony ?? 0.25;
                    const isTrap = sync >= 0.6 && conn >= 0.55;
                    return (
                      <line
                        key={`${pA.id}-${pB.id}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={isTrap ? '#be123c' : '#0f766e'}
                        strokeOpacity={0.2 + conn * 0.65}
                        strokeWidth={1 + conn * 4.5}
                        strokeDasharray={dist > 1.1 ? '4 4' : undefined}
                      />
                    );
                  })
                )}

                {currentPatches.map((patch) => {
                  const cx = 68 + patch.col * 112;
                  const cy = 56 + patch.row * 94;
                  const rel = Math.min(1, patch.biomass / 18);
                  const isActive = (hoveredPatch?.id ?? 'P05') === patch.id;
                  return (
                    <g
                      key={patch.id}
                      onMouseEnter={() => setHoveredPatch(patch)}
                      onClick={() => setHoveredPatch(patch)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={cx - 40}
                        y={cy - 30}
                        width={80}
                        height={60}
                        rx={5}
                        fill={ratioToColor(rel)}
                        stroke={isActive ? '#0f172a' : '#ffffff'}
                        strokeWidth={isActive ? 2.5 : 1.5}
                      />
                      <text x={cx - 32} y={cy - 14} className="fill-white/90 text-[10px] font-mono font-semibold">
                        {patch.id}
                      </text>
                      <text x={cx + 32} y={cy - 14} textAnchor="end" className="fill-white/80 text-[9px] font-mono">
                        AR1={patch.ar1.toFixed(2)}
                      </text>
                      <text x={cx} y={cy + 6} textAnchor="middle" className="fill-white text-[14px] font-mono font-semibold">
                        {patch.biomass.toFixed(1)}
                      </text>
                      <text x={cx} y={cy + 21} textAnchor="middle" className="fill-white/90 text-[9px] font-mono">
                        z̄={patch.meanTrait.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="text-[11px] text-slate-500 mt-2">
                Edge thickness scales with C_i = {(params.connIndex ?? 0.55).toFixed(2)}; AR1 shows true rolling detrended lag-1 autocorrelation per patch
              </p>
            </div>

            <div className="md:col-span-5 border border-slate-200 rounded p-4 bg-slate-50/60 space-y-3 flex flex-col justify-between h-full">
              <p className="text-xs font-semibold text-slate-900">
                Patch Inspector · {(hoveredPatch ?? currentPatches[4])?.id ?? 'P05'} (t = {currentStep} yr)
              </p>
              {(hoveredPatch ?? currentPatches[4]) && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Biomass</span>
                      <span className="text-slate-900 font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).biomass.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Shock Wt</span>
                      <span className="text-slate-900 font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).shockWeight.toFixed(2)}×
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block font-sans text-[11px]">Patch AR(1)</span>
                      <span className="text-slate-900 font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).ar1.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <p className="text-[11px] font-medium text-slate-600">4-Guild Food-Web Biomass Breakdown</p>
                    {[
                      { name: 'P1 · Stress-tolerant producer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[0], color: '#0f766e' },
                      { name: 'P2 · Fast-growing producer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[1], color: '#0369a1' },
                      { name: 'Spec · Specialist consumer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[2], color: '#b45309' },
                      { name: 'Gen · Generalist predator', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[3], color: '#be123c' },
                    ].map((g) => (
                      <div key={g.name} className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-700">{g.name}</span>
                          <span className="font-mono tabular-nums text-slate-900">{g.val.toFixed(2)}</span>
                        </div>
                        <div className="h-1.5 bg-slate-200 rounded-xs overflow-hidden">
                          <div
                            style={{
                              width: `${Math.min(100, (g.val / 10) * 100)}%`,
                              backgroundColor: g.color,
                            }}
                            className="h-full"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {eetLayer === 'hysteresis' && (
          <div className="pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-slate-900 font-medium">
                  <span className="w-4 h-0.5 bg-teal-700 inline-block" /> Forward Stress (Δt: 22 → 2.8 yr)
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-800 font-medium">
                  <span className="w-4 h-0.5 bg-rose-700 inline-block" /> Intrinsic Backward Recovery (Δt: 2.8 → 22 yr)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportSvgElement(figHystSvgRef.current, 'fig1a_hysteresis_loop.svg', printWidthMm)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  SVG ({printWidthMm}mm)
                </button>
                <button
                  type="button"
                  onClick={() => exportSvgAsHighResPng(figHystSvgRef.current, 'fig1a_hysteresis_300dpi.png', printWidthMm)}
                  className="text-xs font-medium text-teal-800 hover:text-teal-900 underline cursor-pointer"
                >
                  300-DPI PNG
                </button>
              </div>
            </div>
            {!hysteresisPoints ? (
              <div className="h-56 flex items-center justify-center border border-slate-200 rounded bg-slate-50 text-xs text-slate-500">
                Computing intrinsic forward/backward continuation sweep in Web Worker...
              </div>
            ) : (
              <HysteresisLoopChart
                svgRef={figHystSvgRef}
                points={hysteresisPoints}
                currentReturnYrs={params.distReturnYrs ?? 11}
              />
            )}
          </div>
        )}
      </div>

      {/* Panels b, c, d: Synchronized Multi-Channel Trajectories, Trait Lag & Early-Warning Signals */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              <span className="font-bold mr-1.5">b–d</span>
              Coupled Eco-Evolutionary Trajectories, Trait Lag &amp; Critical Slowing Down
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Synchronized crosshair brushing across biomass (b), trait mismatch lag (c), and detrended EWS AR(1) (d)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setEetChartMode('comparison')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  eetChartMode === 'comparison' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Compound vs. Single
              </button>
              <button
                type="button"
                onClick={() => setEetChartMode('guilds')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  eetChartMode === 'guilds' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                4-Guild Food Web
              </button>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded text-[11px] font-mono">
              {([89, 180] as PrintWidthMm[]).map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setPrintWidthMm(mm)}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    printWidthMm === mm ? 'bg-white text-slate-900 shadow-xs font-semibold' : 'text-slate-600'
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => exportSvgElement(fig1BSvgRef.current, 'fig1_eet_ar_trajectories.svg', printWidthMm)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
              title="Export Nature-ready Vector SVG"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() => exportSvgAsHighResPng(fig1BSvgRef.current, 'fig1_eet_ar_300dpi.png', printWidthMm)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
              title="Export 300-DPI PNG"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </div>
        </div>

        {/* Ablation / Null-Model Checkboxes + Empirical Case-Study Overlays */}
        {eetChartMode === 'comparison' && (
          <div className="pt-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-medium text-slate-500">Ablation nulls:</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNoEvo}
                  onChange={(e) => onToggleNoEvo(e.target.checked)}
                  className="accent-rose-700"
                />
                No-Evolution (h²σ²_z = 0)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStaticWeb}
                  onChange={(e) => onToggleStaticWeb(e.target.checked)}
                  className="accent-amber-700"
                />
                Static Food Web (ω_rew = 0)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showShuffledNull}
                  onChange={(e) => onToggleShuffledNull(e.target.checked)}
                  className="accent-indigo-700"
                />
                Temporal Shuffle Null
              </label>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-500 whitespace-nowrap">Empirical case overlay:</span>
              <select
                value={activeOverlayId}
                onChange={(e) => setActiveOverlayId(e.target.value as EmpiricalBenchmarkOverlay['id'] | 'none')}
                className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
              >
                <option value="none">None (Theory only)</option>
                {overlays.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <SynchronizedEetCharts
          svgRef={fig1BSvgRef}
          steps={eetArResult.steps}
          mode={eetChartMode}
          currentStep={currentStep}
          hoverStepIdx={hoverStepIdx}
          onHoverStep={setHoverStepIdx}
          pinnedBaseline={pinnedBaseline}
          ablations={ablations}
          showNoEvo={showNoEvo}
          showStaticWeb={showStaticWeb}
          showShuffledNull={showShuffledNull}
          empiricalOverlay={selectedOverlay}
        />
      </div>

      {/* Falsifiable Hypotheses Reference Strip */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <div className="flex items-baseline justify-between pb-3 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Core Falsifiable Hypotheses (EET-AR Manuscript)</h3>
          <span className="text-xs text-slate-500">H1–H4 Cross-Scale Mapping</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
          {EET_AR_HYPOTHESES.map((h) => (
            <div key={h.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  {h.id}. {h.title}
                </p>
                <span className="text-[11px] font-mono text-teal-800 whitespace-nowrap">{h.testStage}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{h.statement}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HysteresisLoopChart({
  svgRef,
  points,
  currentReturnYrs,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  points: HysteresisPoint[];
  currentReturnYrs: number;
}) {
  const width = 760;
  const height = 250;
  const padL = 52;
  const padR = 24;
  const padT = 18;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const forward = points.filter((p) => p.direction === 'forward');
  const backward = points.filter((p) => p.direction === 'backward');

  const xOf = (ret: number) => padL + ((22 - ret) / 19.2) * plotW;
  const yOf = (ratio: number) => padT + plotH - Math.min(1.05, Math.max(0, ratio)) * plotH;

  const pathOf = (arr: HysteresisPoint[]) =>
    arr.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.returnYrs).toFixed(1)} ${yOf(p.biomassRatio).toFixed(1)}`).join(' ');

  const areaD =
    forward.length > 0 && backward.length > 0
      ? `${forward.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.returnYrs)} ${yOf(p.biomassRatio)}`).join(' ')} ${backward
          .map((p) => `L ${xOf(p.returnYrs)} ${yOf(p.biomassRatio)}`)
          .join(' ')} Z`
      : '';

  return (
    <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={padL} y1={yOf(v)} x2={width - padR} y2={yOf(v)} stroke="#e2e8f0" />
          <text x={padL - 8} y={yOf(v) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
            {v.toFixed(2)}
          </text>
        </g>
      ))}

      {areaD && <path d={areaD} fill="#f59e0b" fillOpacity={0.14} />}
      <path d={pathOf(forward)} fill="none" stroke="#0f766e" strokeWidth={2.4} />
      <path d={pathOf(backward)} fill="none" stroke="#be123c" strokeWidth={2.4} strokeDasharray="5 3" />

      {forward.map((p) => (
        <circle key={`f-${p.returnYrs}`} cx={xOf(p.returnYrs)} cy={yOf(p.biomassRatio)} r={3.6} fill="#0f766e" />
      ))}
      {backward.map((p) => (
        <circle key={`b-${p.returnYrs}`} cx={xOf(p.returnYrs)} cy={yOf(p.biomassRatio)} r={3.6} fill="#ffffff" stroke="#be123c" strokeWidth={2} />
      ))}

      <line
        x1={xOf(Math.max(2.8, Math.min(22, currentReturnYrs)))}
        y1={padT}
        x2={xOf(Math.max(2.8, Math.min(22, currentReturnYrs)))}
        y2={padT + plotH}
        stroke="#0f172a"
        strokeDasharray="3 3"
      />
      <text
        x={xOf(Math.max(2.8, Math.min(22, currentReturnYrs))) + 6}
        y={padT + 12}
        className="fill-slate-700 text-[10px] font-mono"
      >
        Active Δt = {currentReturnYrs} yr
      </text>

      {[22, 18, 14, 11, 8, 6, 4, 2.8].map((ret) => (
        <text key={ret} x={xOf(ret)} y={height - 12} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
          {ret}y
        </text>
      ))}
      <text x={width / 2} y={height - 1} textAnchor="middle" className="fill-slate-400 text-[10px]">
        Compound Disturbance Return Interval Δt_dist (Shortening Stress →)
      </text>
    </svg>
  );
}

function SynchronizedEetCharts({
  svgRef,
  steps,
  mode,
  currentStep,
  hoverStepIdx,
  onHoverStep,
  pinnedBaseline,
  ablations,
  showNoEvo,
  showStaticWeb,
  showShuffledNull,
  empiricalOverlay,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  steps: EetArResult['steps'];
  mode: 'comparison' | 'guilds';
  currentStep: number;
  hoverStepIdx: number | null;
  onHoverStep: (idx: number | null) => void;
  pinnedBaseline: PinnedBaseline | null;
  ablations: { noEvolution: number[]; staticWeb: number[]; shuffledNull: number[] } | null;
  showNoEvo: boolean;
  showStaticWeb: boolean;
  showShuffledNull: boolean;
  empiricalOverlay: EmpiricalBenchmarkOverlay | null;
}) {
  const width = 760;
  const height = 395;
  const padL = 52;
  const padR = 20;
  const plotW = width - padL - padR;

  // Subpanel geometry: b (biomass), c (trait lag), d (EWS AR1)
  const bTop = 20;
  const bH = 165;
  const cTop = 212;
  const cH = 68;
  const dTop = 304;
  const dH = 68;

  const maxY =
    mode === 'comparison'
      ? Math.max(
          40,
          ...steps.map((s) => Math.max(s.controlBiomass, s.meanBiomass, s.singleBiomass)),
          ...(pinnedBaseline ? pinnedBaseline.series : [])
        ) * 1.08
      : Math.max(15, ...steps.flatMap((s) => s.guildTotals)) * 1.1;

  const maxLag = Math.max(1.2, ...steps.map((s) => s.traitLag)) * 1.1;

  const xOf = (t: number) => padL + (t / (steps.length - 1)) * plotW;
  const yBio = (v: number) => bTop + bH - (v / maxY) * bH;
  const yLag = (v: number) => cTop + cH - (v / maxLag) * cH;
  const yAr1 = (v: number) => dTop + dH - ((Math.max(-0.5, Math.min(1, v)) + 0.5) / 1.5) * dH;

  const makePath = (getter: (s: EetArResult['steps'][number]) => number, yFn: (v: number) => number) =>
    steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.t).toFixed(1)} ${yFn(getter(s)).toFixed(1)}`).join(' ');

  const makeArrPath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yBio(v).toFixed(1)}`).join(' ');

  const activeIdx = hoverStepIdx ?? currentStep;
  const activePoint = steps[Math.min(activeIdx, steps.length - 1)];

  return (
    <div className="pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {mode === 'comparison' ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-4 h-0.5 bg-slate-400 inline-block" /> No-Shock Control
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-4 h-0.5 bg-sky-700 inline-block" /> Isolated Single Shock
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-900 font-medium">
                <span className="w-4 h-0.5 bg-teal-700 inline-block" /> Compound Disturbance
              </span>
              {pinnedBaseline && (
                <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                  <span className="w-4 h-0.5 bg-slate-900 inline-block" /> Baseline A
                </span>
              )}
              {empiricalOverlay && (
                <span className="inline-flex items-center gap-1.5 text-purple-800 font-medium">
                  <span className="w-4 h-0.5 bg-purple-700 inline-block" /> {empiricalOverlay.label.split('(')[0]}
                </span>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-[#0f766e] inline-block" /> P1 Producer
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-[#0369a1] inline-block" /> P2 Producer
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-[#b45309] inline-block" /> Specialist Consumer
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="w-3 h-0.5 bg-[#be123c] inline-block" /> Generalist Predator
              </span>
            </>
          )}
        </div>
        {activePoint && (
          <div className="font-mono tabular-nums text-slate-700">
            t={activePoint.t} yr · Comp={activePoint.meanBiomass.toFixed(1)} · Lag={activePoint.traitLag.toFixed(2)} · AR(1)={activePoint.ar1.toFixed(2)}
          </div>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto cursor-crosshair select-none"
        onMouseLeave={() => onHoverStep(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
          onHoverStep(Math.round(frac * (steps.length - 1)));
        }}
      >
        {/* Panel b label */}
        <text x={padL} y={13} className="fill-slate-900 text-[11px] font-semibold">
          b  Total landscape biomass (g C m⁻²)
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = bTop + bH * (1 - f);
          return (
            <g key={`b-${f}`}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text x={padL - 8} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {(maxY * f).toFixed(0)}
              </text>
            </g>
          );
        })}

        {steps.map((s) =>
          s.disturbanceIntensity > 0.75 ? (
            <rect
              key={`shock-${s.t}`}
              x={xOf(s.t) - 3}
              y={bTop}
              width={6}
              height={bH}
              fill="#f59e0b"
              fillOpacity={Math.min(0.22, s.disturbanceIntensity * 0.08)}
            />
          ) : null
        )}

        {mode === 'comparison' ? (
          <>
            <path d={makePath((s) => s.controlBiomass, yBio)} fill="none" stroke="#94a3b8" strokeWidth={1.6} strokeDasharray="4 3" />
            <path d={makePath((s) => s.singleBiomass, yBio)} fill="none" stroke="#0369a1" strokeWidth={1.8} />
            {pinnedBaseline && (
              <path
                d={makeArrPath(pinnedBaseline.series)}
                fill="none"
                stroke="#0f172a"
                strokeWidth={1.8}
                strokeDasharray="6 3"
                strokeOpacity={0.65}
              />
            )}
            {empiricalOverlay && (
              <path
                d={empiricalOverlay.points
                  .map((pt, i) => {
                    const ctrlAtT = steps[Math.min(pt.t, steps.length - 1)]?.controlBiomass ?? 130;
                    return `${i === 0 ? 'M' : 'L'} ${xOf(pt.t).toFixed(1)} ${yBio(pt.ratio * ctrlAtT).toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="#7e22ce"
                strokeWidth={2}
                strokeDasharray="5 2"
              />
            )}
            {ablations && showNoEvo && (
              <path d={makeArrPath(ablations.noEvolution)} fill="none" stroke="#be123c" strokeWidth={1.6} strokeDasharray="3 3" />
            )}
            {ablations && showStaticWeb && (
              <path d={makeArrPath(ablations.staticWeb)} fill="none" stroke="#b45309" strokeWidth={1.6} strokeDasharray="4 2" />
            )}
            {ablations && showShuffledNull && (
              <path d={makeArrPath(ablations.shuffledNull)} fill="none" stroke="#4338ca" strokeWidth={1.6} strokeDasharray="2 3" />
            )}
            <path d={makePath((s) => s.meanBiomass, yBio)} fill="none" stroke="#0f766e" strokeWidth={2.5} />
          </>
        ) : (
          <>
            <path d={makePath((s) => s.guildTotals[0], yBio)} fill="none" stroke="#0f766e" strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[1], yBio)} fill="none" stroke="#0369a1" strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[2], yBio)} fill="none" stroke="#b45309" strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[3], yBio)} fill="none" stroke="#be123c" strokeWidth={2} />
          </>
        )}

        {/* Panel c: Trait lag */}
        <text x={padL} y={cTop - 6} className="fill-slate-900 text-[11px] font-semibold">
          c  Evolutionary trait mismatch lag |z* − z̄|
        </text>
        {[0, 0.5, 1].map((f) => {
          const val = maxLag * f;
          return (
            <g key={`c-${f}`}>
              <line x1={padL} y1={yLag(val)} x2={width - padR} y2={yLag(val)} stroke="#e2e8f0" />
              <text x={padL - 8} y={yLag(val) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}
        <path d={makePath((s) => s.traitLag, yLag)} fill="none" stroke="#b45309" strokeWidth={1.8} />

        {/* Panel d: EWS AR(1) */}
        <text x={padL} y={dTop - 6} className="fill-slate-900 text-[11px] font-semibold">
          d  Critical slowing down (12-yr detrended lag-1 AR(1))
        </text>
        {[0, 0.5, 0.9].map((v) => (
          <g key={`d-${v}`}>
            <line
              x1={padL}
              y1={yAr1(v)}
              x2={width - padR}
              y2={yAr1(v)}
              stroke={v === 0.5 ? '#be123c' : '#e2e8f0'}
              strokeDasharray={v === 0.5 ? '3 3' : undefined}
            />
            <text x={padL - 8} y={yAr1(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              {v.toFixed(1)}
            </text>
          </g>
        ))}
        <path d={makePath((s) => s.ar1, yAr1)} fill="none" stroke="#be123c" strokeWidth={1.8} />

        {/* Synchronized crosshair across all 3 stacked panels */}
        <line
          x1={xOf(activePoint.t)}
          y1={bTop}
          x2={xOf(activePoint.t)}
          y2={dTop + dH}
          stroke="#0f172a"
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {[0, 12, 24, 36, 48, 60, 72].map((tVal) => (
          <text
            key={tVal}
            x={xOf(Math.min(tVal, steps.length - 1))}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-mono"
          >
            {tVal} yr
          </text>
        ))}
      </svg>
    </div>
  );
}
