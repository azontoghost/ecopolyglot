import { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { EET_AR_HYPOTHESES } from '../../data/eetArScripts';
import { HysteresisPoint } from '../../engine/eetArOdeCore';
import {
  computeEetArEmpiricalOverlays,
  EmpiricalBenchmarkOverlay,
} from '../../engine/simulations';
import {
  EetArCell,
  EetArResult,
  PhaseGridCell,
  PrintWidthMm,
  StochasticEnsembleSummary,
} from '../../types/models';
import {
  biomassRatioToHeatColor,
  EDITORIAL_PALETTE,
  EditorialFigureMeta,
} from '../../utils/editorialTheme';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';
import { EditorialFigureFrame } from '../EditorialFigureFrame';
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
  stochasticSummary?: StochasticEnsembleSummary | null;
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
  stochasticSummary = null,
}: EetArCanvasProps) {
  const [eetChartMode, setEetChartMode] = useState<'comparison' | 'guilds'>('comparison');
  const [hoveredPatch, setHoveredPatch] = useState<EetArCell | null>(null);
  const [hoveredPhase, setHoveredPhase] = useState<{ sync: string; cell: PhaseGridCell } | null>(null);
  const [hoverStepIdx, setHoverStepIdx] = useState<number | null>(null);
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const [activeOverlayId, setActiveOverlayId] = useState<EmpiricalBenchmarkOverlay['id'] | 'none'>('none');

  const trajSvgRef = useRef<SVGSVGElement | null>(null);
  const hystSvgRef = useRef<SVGSVGElement | null>(null);

  const overlays = useMemo(() => computeEetArEmpiricalOverlays(), []);
  const selectedOverlay = overlays.find((o) => o.id === activeOverlayId) ?? null;

  const currentPatches = useMemo(
    () => eetArResult.gridAtStep(currentStep),
    [eetArResult, currentStep]
  );

  const evoValsDesc = [0.4, 0.35, 0.295, 0.24, 0.185, 0.13, 0.075, 0.02];
  const connValsAsc = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.82, 0.95];

  const hysteresisMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  HYSTERESIS CONTINUATION',
    title: 'Intrinsic Forward–Backward Hysteresis Fold',
    subtitle: `9-patch × 4-guild coupled meta-food-web ODE continuation across compound return interval Δt ∈ [2.8, 22] yr (C_i = ${(params.connIndex ?? 0.55).toFixed(2)}, ρ = ${(params.shockSynchrony ?? 0.25).toFixed(2)}).`,
    source: 'Source: EcoPolyglot Mechanistic ODE Core (9-patch × 4-guild RK4)',
    methodNote: 'Fixed-step RK4 synchronized to SciPy RK45 (rtol=1e-7)',
  };

  const trajectoryMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  ECO-EVOLUTIONARY DYNAMICS',
    title: 'Coupled Biomass Trajectories, Trait Lag & Critical Slowing Down',
    subtitle: `72-year compound vs. single-shock forcing (Δt = ${(params.distReturnYrs ?? 11).toFixed(0)} yr, h²σ²_z = ${(params.evoSpeed ?? 0.22).toFixed(2)}, ρ = ${(params.shockSynchrony ?? 0.25).toFixed(2)}).`,
    source: 'Source: EcoPolyglot Coupled Meta-Food-Web Simulator',
    methodNote: '12-yr detrended rolling AR(1)',
  };

  return (
    <div className="space-y-6">
      {/* Phase Space, 9-Patch Network & Intrinsic Hysteresis Fold */}
      <EditorialFigureFrame
        kicker="ECOPOLYGLOT  ·  MECHANISTIC STABILITY LANDSCAPE"
        title="Phase Space, Connectivity Network & Intrinsic Hysteresis Continuation"
        subtitle={`Return interval Δt = ${(params.distReturnYrs ?? 11).toFixed(0)} yr · ${
          workerMeta.busy
            ? 'Computing 128 exact RK4 ODE sweeps & intrinsic continuation in Web Worker...'
            : workerMeta.exact
              ? `Exact 8×8×2 RK4 ODE Worker (${workerMeta.ms} ms)`
              : 'Initializing exact RK4 Web Worker...'
        }`}
        source="Source: EcoPolyglot 9-Patch × 4-Guild Eco-Evolutionary ODE Core"
        methodNote="Sequential risk ramp · 0.48 Allee tipping contour · RK4 / SciPy RK45"
        controls={
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-md">
            {(
              [
                { id: 'phase', label: 'Synchrony Phase Space' },
                { id: 'patches', label: '9-Patch Network' },
                { id: 'hysteresis', label: 'Hysteresis Fold' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeLayer(tab.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  eetLayer === tab.id
                    ? 'bg-white text-[#0f172a] shadow-xs border border-[#d6d3cb]'
                    : 'text-[#475569] hover:text-[#0f172a] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        }
      >
        {eetLayer === 'phase' && (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                {
                  panelLabel: 'A. Low Shock Synchrony (ρ = 0.20)',
                  subtitle: 'Refugia enable connectivity-driven spatial rescue',
                  cells: phaseLowSync,
                  isActiveFacet: (params.shockSynchrony ?? 0.25) < 0.55,
                },
                {
                  panelLabel: 'B. High Shock Synchrony (ρ = 0.85)',
                  subtitle: 'Connectivity Synchrony Trap (H3) amplifies regional collapse',
                  cells: phaseHighSync,
                  isActiveFacet: (params.shockSynchrony ?? 0.25) >= 0.55,
                },
              ].map((facet) => {
                const curConn = params.connIndex ?? 0.55;
                const curEvo = params.evoSpeed ?? 0.22;
                const markerX = ((curConn - 0.05) / 0.9) * 100;
                const markerY = (1 - (curEvo - 0.02) / 0.38) * 100;

                const getCell = (rIdx: number, cIdx: number) =>
                  facet.cells.find(
                    (c) =>
                      Math.abs(c.evoSpeed - evoValsDesc[rIdx]) < 0.015 &&
                      Math.abs(c.connIndex - connValsAsc[cIdx]) < 0.015
                  );

                return (
                  <div key={facet.panelLabel}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <p className="font-display text-xs sm:text-[13px] font-semibold text-[#0f172a]">
                        {facet.panelLabel}
                      </p>
                      {facet.isActiveFacet && (
                        <span
                          className="text-[11px] font-mono font-medium whitespace-nowrap"
                          style={{ color: EDITORIAL_PALETTE.kickerGold }}
                        >
                          Active slice
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#475569] mb-3">{facet.subtitle}</p>
                    <div className="flex items-stretch gap-2">
                      <div className="flex flex-col justify-between text-[10px] font-mono tabular-nums text-[#64748b] py-1 pr-1">
                        {evoValsDesc.map((v) => (
                          <span key={v}>{v.toFixed(2)}</span>
                        ))}
                      </div>
                      <div className="relative flex-1 aspect-[4/3] border-l border-b border-[#94a3b8] cursor-crosshair overflow-hidden">
                        <div className="grid grid-cols-8 grid-rows-8 w-full h-full gap-px bg-white">
                          {evoValsDesc.map((evo) =>
                            connValsAsc.map((conn) => {
                              const cell = facet.cells.find(
                                (c) => Math.abs(c.evoSpeed - evo) < 0.015 && Math.abs(c.connIndex - conn) < 0.015
                              );
                              if (!cell) return <div key={`${evo}-${conn}`} className="bg-[#f9f8f4]" />;
                              const { fill, ink } = biomassRatioToHeatColor(cell.biomassRatio);
                              return (
                                <div
                                  key={`${evo}-${conn}`}
                                  onMouseEnter={() => setHoveredPhase({ sync: facet.panelLabel, cell })}
                                  onMouseLeave={() => setHoveredPhase(null)}
                                  style={{ backgroundColor: fill, color: ink }}
                                  className="flex items-center justify-center text-[9px] font-mono tabular-nums font-medium transition-opacity hover:opacity-85"
                                >
                                  {cell.biomassRatio.toFixed(2)}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* Tipping boundary contour (0.48 threshold) */}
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
                                    strokeWidth={1.1}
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
                                    strokeWidth={1.1}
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
                            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 border-2 border-[#0f172a] bg-white/80 rounded-full shadow-xs"
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#64748b] pl-8 pt-1.5">
                      <span>C_i = 0.05</span>
                      <span className="font-sans">Landscape Connectivity</span>
                      <span>0.95</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Unified Horizontal Sequential Risk Colorbar + Probe */}
            <div className="mt-4 pt-3 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-[#475569]">
                <span className="text-[11px] font-medium text-[#0f172a]">Biomass Ratio (Rescue → Collapse):</span>
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-mono text-[10px]">≥ 0.85</span>
                  <div className="flex h-3 w-36 rounded-xs overflow-hidden border border-[#d6d3cb]">
                    {EDITORIAL_PALETTE.heatRamp.map((hex) => (
                      <span key={hex} className="flex-1" style={{ backgroundColor: hex }} />
                    ))}
                  </div>
                  <span className="font-mono text-[10px]">&lt; 0.30</span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px]">
                  <span className="w-4 border-t border-dashed border-[#0f172a] inline-block" /> 0.48 Tipping Contour
                </span>
              </div>
              <div className="font-mono text-xs tabular-nums text-[#0f172a]">
                {hoveredPhase
                  ? `${hoveredPhase.sync} · C_i=${hoveredPhase.cell.connIndex.toFixed(2)}, h²σ²=${hoveredPhase.cell.evoSpeed.toFixed(2)} → Ratio ${hoveredPhase.cell.biomassRatio.toFixed(3)} (${hoveredPhase.cell.regime})`
                  : 'Hover any tile to inspect exact RK4 ODE biomass ratio and regime'}
              </div>
            </div>
          </div>
        )}

        {eetLayer === 'patches' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            <div className="md:col-span-7 relative flex flex-col justify-between">
              <p className="font-display text-xs font-semibold text-[#0f172a] mb-2">
                A. 9-Patch Dispersal Lattice &amp; Local Critical Slowing Down
              </p>
              <svg
                viewBox="0 0 360 300"
                className="w-full h-auto border border-[#d6d3cb] rounded bg-white cursor-crosshair"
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
                        stroke={isTrap ? EDITORIAL_PALETTE.claret : EDITORIAL_PALETTE.prussian}
                        strokeOpacity={0.22 + conn * 0.6}
                        strokeWidth={1 + conn * 4.2}
                        strokeDasharray={dist > 1.1 ? '4 4' : undefined}
                      />
                    );
                  })
                )}

                {currentPatches.map((patch) => {
                  const cx = 68 + patch.col * 112;
                  const cy = 56 + patch.row * 94;
                  const rel = Math.min(1, patch.biomass / 18);
                  const { fill, ink } = biomassRatioToHeatColor(rel);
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
                        rx={4}
                        fill={fill}
                        stroke={isActive ? EDITORIAL_PALETTE.ink : EDITORIAL_PALETTE.ivoryBorder}
                        strokeWidth={isActive ? 2.4 : 1.2}
                      />
                      <text x={cx - 32} y={cy - 14} fill={ink} fontSize={10} fontFamily="monospace" fontWeight={600}>
                        {patch.id}
                      </text>
                      <text x={cx + 32} y={cy - 14} textAnchor="end" fill={ink} fillOpacity={0.85} fontSize={9} fontFamily="monospace">
                        AR1={patch.ar1.toFixed(2)}
                      </text>
                      <text x={cx} y={cy + 6} textAnchor="middle" fill={ink} fontSize={14} fontFamily="monospace" fontWeight={600}>
                        {patch.biomass.toFixed(1)}
                      </text>
                      <text x={cx} y={cy + 21} textAnchor="middle" fill={ink} fillOpacity={0.9} fontSize={9} fontFamily="monospace">
                        z̄={patch.meanTrait.toFixed(2)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <p className="text-[11px] text-[#64748b] mt-2">
                Edge thickness scales with C_i = {(params.connIndex ?? 0.55).toFixed(2)}; AR1 shows rolling detrended lag-1 autocorrelation per patch
              </p>
            </div>

            <div className="md:col-span-5 border border-[#d6d3cb] rounded p-4 bg-[#f9f8f4] space-y-3 flex flex-col justify-between h-full">
              <p className="font-display text-xs font-semibold text-[#0f172a]">
                B. Patch Inspector · {(hoveredPatch ?? currentPatches[4])?.id ?? 'P05'} (t = {currentStep} yr)
              </p>
              {(hoveredPatch ?? currentPatches[4]) && (
                <>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-[#64748b] block font-sans text-[11px]">Biomass</span>
                      <span className="text-[#0f172a] font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).biomass.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b] block font-sans text-[11px]">Shock Wt</span>
                      <span className="text-[#0f172a] font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).shockWeight.toFixed(2)}×
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748b] block font-sans text-[11px]">Patch AR(1)</span>
                      <span className="text-[#0f172a] font-semibold">
                        {(hoveredPatch ?? currentPatches[4]).ar1.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2 border-t border-[#d6d3cb]">
                    <p className="text-[11px] font-medium text-[#475569]">4-Guild Food-Web Biomass Breakdown</p>
                    {[
                      { name: 'P1 · Stress-tolerant producer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[0], color: EDITORIAL_PALETTE.teal },
                      { name: 'P2 · Fast-growing producer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[1], color: EDITORIAL_PALETTE.prussian },
                      { name: 'Spec · Specialist consumer', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[2], color: EDITORIAL_PALETTE.gold },
                      { name: 'Gen · Generalist predator', val: (hoveredPatch ?? currentPatches[4]).guildBiomass[3], color: EDITORIAL_PALETTE.claret },
                    ].map((g) => (
                      <div key={g.name} className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#0f172a]">{g.name}</span>
                          <span className="font-mono tabular-nums text-[#0f172a]">{g.val.toFixed(2)}</span>
                        </div>
                        <div className="h-1.5 bg-[#e2e8f0] rounded-xs overflow-hidden">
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
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <div className="inline-flex flex-wrap items-center gap-4 px-3 py-1.5 bg-white border border-[#d6d3cb] rounded">
                <span className="inline-flex items-center gap-1.5 text-[#0f172a] font-medium">
                  <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.prussian }} /> Forward Stress (Δt: 22 → 2.8 yr)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: EDITORIAL_PALETTE.claret }}>
                  <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.claret }} /> Intrinsic Backward Recovery (Δt: 2.8 → 22 yr)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportSvgElement(hystSvgRef.current, 'eet_ar_hysteresis_loop.svg', printWidthMm, hysteresisMeta)
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  SVG ({printWidthMm}mm)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportSvgAsHighResPng(
                      hystSvgRef.current,
                      'eet_ar_hysteresis_300dpi.png',
                      printWidthMm,
                      hysteresisMeta
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  300 DPI PNG
                </button>
              </div>
            </div>
            {!hysteresisPoints ? (
              <div className="h-56 flex items-center justify-center border border-[#d6d3cb] rounded bg-[#f9f8f4] text-xs text-[#64748b]">
                Computing intrinsic forward/backward continuation sweep in Web Worker...
              </div>
            ) : (
              <HysteresisLoopChart
                svgRef={hystSvgRef}
                points={hysteresisPoints}
                currentReturnYrs={params.distReturnYrs ?? 11}
              />
            )}
          </div>
        )}
      </EditorialFigureFrame>

      {/* Synchronized Multi-Channel Trajectories, Trait Lag & Early-Warning Signals */}
      <EditorialFigureFrame
        kicker="ECOPOLYGLOT  ·  MULTI-CHANNEL TRAJECTORIES & EWS"
        title="Coupled Eco-Evolutionary Trajectories, Trait Lag & Critical Slowing Down"
        subtitle="Synchronized crosshair inspection across landscape biomass (A), evolutionary trait mismatch lag (B), and 12-year detrended EWS AR(1) (C)."
        source="Source: EcoPolyglot 9-Patch × 4-Guild RK4 Integration"
        methodNote="12-yr detrended rolling AR(1) · RK4 / SciPy RK45"
        controls={
          <>
            <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded-md">
              <button
                type="button"
                onClick={() => setEetChartMode('comparison')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  eetChartMode === 'comparison'
                    ? 'bg-white text-[#0f172a] shadow-xs border border-[#d6d3cb]'
                    : 'text-[#475569] hover:text-[#0f172a] border border-transparent'
                }`}
              >
                Compound vs. Single
              </button>
              <button
                type="button"
                onClick={() => setEetChartMode('guilds')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  eetChartMode === 'guilds'
                    ? 'bg-white text-[#0f172a] shadow-xs border border-[#d6d3cb]'
                    : 'text-[#475569] hover:text-[#0f172a] border border-transparent'
                }`}
              >
                4-Guild Food Web
              </button>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 bg-[#f9f8f4] border border-[#d6d3cb] rounded text-[11px] font-mono">
              {([89, 180] as PrintWidthMm[]).map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setPrintWidthMm(mm)}
                  className={`px-2 py-1 rounded cursor-pointer ${
                    printWidthMm === mm
                      ? 'bg-white text-[#0f172a] shadow-xs font-semibold border border-[#d6d3cb]'
                      : 'text-[#64748b] border border-transparent'
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                exportSvgElement(trajSvgRef.current, 'eet_ar_trajectories.svg', printWidthMm, trajectoryMeta)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
              title="Export publication vector SVG"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(
                  trajSvgRef.current,
                  'eet_ar_trajectories_300dpi.png',
                  printWidthMm,
                  trajectoryMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
              title="Export 300-DPI editorial PNG"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </>
        }
      >
        {/* Ablation / Null-Model Checkboxes + Empirical Case-Study Overlays */}
        {eetChartMode === 'comparison' && (
          <div className="pb-3 mb-2 border-b border-[#e2e8f0] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs text-[#0f172a] no-print">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-medium text-[#64748b]">Ablation nulls:</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNoEvo}
                  onChange={(e) => onToggleNoEvo(e.target.checked)}
                  className="accent-[#9f1d35]"
                />
                No-Evolution (h²σ²_z = 0)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStaticWeb}
                  onChange={(e) => onToggleStaticWeb(e.target.checked)}
                  className="accent-[#c86d2d]"
                />
                Static Food Web (ω_rew = 0)
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showShuffledNull}
                  onChange={(e) => onToggleShuffledNull(e.target.checked)}
                  className="accent-[#6b3fa0]"
                />
                Temporal Shuffle Null
              </label>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-medium text-[#64748b] whitespace-nowrap">Empirical case overlay:</span>
              <select
                value={activeOverlayId}
                onChange={(e) => setActiveOverlayId(e.target.value as EmpiricalBenchmarkOverlay['id'] | 'none')}
                className="px-2.5 py-1 text-xs bg-white text-[#0f172a] border border-[#d6d3cb] rounded"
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
          svgRef={trajSvgRef}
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
          stochasticSummary={stochasticSummary}
        />
      </EditorialFigureFrame>

      {/* Falsifiable Hypotheses Reference Strip (Themed Workspace Surface) */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-5">
        <div className="flex items-baseline justify-between pb-3 border-b border-[var(--border-subtle)]">
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Core Falsifiable Hypotheses (EET-AR Framework)
          </h3>
          <span className="text-xs text-[var(--ink-muted)]">H1–H4 Cross-Scale Mapping</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
          {EET_AR_HYPOTHESES.map((h) => (
            <div key={h.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                  {h.id}. {h.title}
                </p>
                <span className="text-[11px] font-mono text-[var(--accent-red-ink)] whitespace-nowrap">
                  {h.testStage}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{h.statement}</p>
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
  const height = 264;
  const padL = 56;
  const padR = 26;
  const padT = 28;
  const padB = 42;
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

  const activeX = xOf(Math.max(2.8, Math.min(22, currentReturnYrs)));
  const calloutLeft = activeX > width - 190 ? activeX - 134 : activeX + 10;

  return (
    <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-white">
      <text x={padL} y={16} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
        A. Forward Stress vs. Backward Recovery Continuation
      </text>

      {/* Subtle light gridlines */}
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={padL} y1={yOf(v)} x2={width - padR} y2={yOf(v)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
          <text x={padL - 8} y={yOf(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
            {v.toFixed(2)}
          </text>
        </g>
      ))}

      {/* Left & bottom spines only */}
      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
      <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />

      {areaD && <path d={areaD} fill={EDITORIAL_PALETTE.gold} fillOpacity={0.14} />}
      <path d={pathOf(forward)} fill="none" stroke={EDITORIAL_PALETTE.prussian} strokeWidth={2.2} />
      <path d={pathOf(backward)} fill="none" stroke={EDITORIAL_PALETTE.claret} strokeWidth={2.2} strokeDasharray="5 3" />

      {/* White-centered markers */}
      {forward.map((p) => (
        <circle
          key={`f-${p.returnYrs}`}
          cx={xOf(p.returnYrs)}
          cy={yOf(p.biomassRatio)}
          r={3.8}
          fill="#ffffff"
          stroke={EDITORIAL_PALETTE.prussian}
          strokeWidth={1.6}
        />
      ))}
      {backward.map((p) => (
        <circle
          key={`b-${p.returnYrs}`}
          cx={xOf(p.returnYrs)}
          cy={yOf(p.biomassRatio)}
          r={3.8}
          fill="#ffffff"
          stroke={EDITORIAL_PALETTE.claret}
          strokeWidth={1.6}
        />
      ))}

      {/* Active return interval guide + white-bordered gold callout pill */}
      <line
        x1={activeX}
        y1={padT}
        x2={activeX}
        y2={padT + plotH}
        stroke={EDITORIAL_PALETTE.ink}
        strokeWidth={1}
        strokeDasharray="3 3"
      />
      <rect
        x={calloutLeft}
        y={padT + 4}
        width={122}
        height={20}
        rx={3}
        fill="#ffffff"
        stroke={EDITORIAL_PALETTE.ruleGold}
        strokeWidth={0.9}
      />
      <text
        x={calloutLeft + 61}
        y={padT + 17}
        textAnchor="middle"
        fill={EDITORIAL_PALETTE.ink}
        fontSize={9.5}
        fontFamily="monospace"
        fontWeight={600}
      >
        Active Δt = {currentReturnYrs} yr
      </text>

      {[22, 18, 14, 11, 8, 6, 4, 2.8].map((ret) => (
        <text key={ret} x={xOf(ret)} y={padT + plotH + 15} textAnchor="middle" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
          {ret}y
        </text>
      ))}
      <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" fill={EDITORIAL_PALETTE.subtitle} fontSize={10}>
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
  stochasticSummary,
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
  stochasticSummary: StochasticEnsembleSummary | null;
}) {
  const width = 760;
  const height = 415;
  const padL = 56;
  const padR = 22;
  const plotW = width - padL - padR;

  const bTop = 26;
  const bH = 166;
  const cTop = 224;
  const cH = 68;
  const dTop = 320;
  const dH = 68;

  const maxY =
    mode === 'comparison'
      ? Math.max(
          40,
          ...steps.map((s) => Math.max(s.controlBiomass, s.meanBiomass, s.singleBiomass)),
          ...(pinnedBaseline ? pinnedBaseline.series : []),
          ...(stochasticSummary ? stochasticSummary.series.map((s) => s.p90) : [])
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

  const markerIndices = [0, 12, 24, 36, 48, 60, 72].filter((idx) => idx < steps.length);

  const activeIdx = hoverStepIdx ?? currentStep;
  const activePoint = steps[Math.min(activeIdx, steps.length - 1)];

  return (
    <div>
      {/* Crisp white legend bar with #d6d3cb hairline frame */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 px-3 py-2 bg-white border border-[#d6d3cb] rounded text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {mode === 'comparison' ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-[#475569]">
                <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.ink }} /> No-Shock Control
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.teal }} /> Isolated Single Shock
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a] font-medium">
                <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.prussian }} /> Compound Disturbance
              </span>
              {pinnedBaseline && (
                <span className="inline-flex items-center gap-1.5 text-[#0f172a] font-medium">
                  <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.gold }} /> Baseline A
                </span>
              )}
              {empiricalOverlay && (
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: EDITORIAL_PALETTE.plum }}>
                  <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.plum }} /> {empiricalOverlay.label.split('(')[0]}
                </span>
              )}
              {stochasticSummary && (
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: EDITORIAL_PALETTE.prussian }}>
                  <span
                    className="w-4 h-2.5 inline-block rounded-xs border"
                    style={{
                      backgroundColor: 'rgba(29, 78, 137, 0.16)',
                      borderColor: EDITORIAL_PALETTE.prussian,
                    }}
                  />{' '}
                  MC 10–90% ({stochasticSummary.collapseLabel}: {stochasticSummary.collapseProbPct}%)
                </span>
              )}
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <span className="w-3.5 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.teal }} /> P1 Producer
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <span className="w-3.5 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.prussian }} /> P2 Producer
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <span className="w-3.5 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.gold }} /> Specialist Consumer
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <span className="w-3.5 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.claret }} /> Generalist Predator
              </span>
            </>
          )}
        </div>
        {activePoint && (
          <div className="font-mono tabular-nums text-[#0f172a] text-[11px]">
            t={activePoint.t} yr · Comp={activePoint.meanBiomass.toFixed(1)} · Lag={activePoint.traitLag.toFixed(2)} · AR(1)={activePoint.ar1.toFixed(2)}
          </div>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto cursor-crosshair select-none bg-white"
        onMouseLeave={() => onHoverStep(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = ((e.clientX - rect.left) / rect.width) * width;
          const frac = Math.max(0, Math.min(1, (relX - padL) / plotW));
          onHoverStep(Math.round(frac * (steps.length - 1)));
        }}
      >
        {/* Panel A: Biomass */}
        <text x={padL} y={16} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          A. Total Landscape Biomass (g C m⁻²)
        </text>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = bTop + bH * (1 - f);
          return (
            <g key={`b-${f}`}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
              <text x={padL - 8} y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
                {(maxY * f).toFixed(0)}
              </text>
            </g>
          );
        })}
        {/* Left & bottom spines */}
        <line x1={padL} y1={bTop} x2={padL} y2={bTop + bH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={padL} y1={bTop + bH} x2={width - padR} y2={bTop + bH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />

        {steps.map((s) =>
          s.disturbanceIntensity > 0.75 ? (
            <rect
              key={`shock-${s.t}`}
              x={xOf(s.t) - 3}
              y={bTop}
              width={6}
              height={bH}
              fill={EDITORIAL_PALETTE.gold}
              fillOpacity={Math.min(0.2, s.disturbanceIntensity * 0.08)}
            />
          ) : null
        )}

        {mode === 'comparison' ? (
          <>
            <path d={makePath((s) => s.controlBiomass, yBio)} fill="none" stroke={EDITORIAL_PALETTE.ink} strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="4 3" />
            <path d={makePath((s) => s.singleBiomass, yBio)} fill="none" stroke={EDITORIAL_PALETTE.teal} strokeWidth={1.9} />
            {pinnedBaseline && (
              <path
                d={makeArrPath(pinnedBaseline.series)}
                fill="none"
                stroke={EDITORIAL_PALETTE.gold}
                strokeWidth={1.9}
                strokeDasharray="6 3"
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
                stroke={EDITORIAL_PALETTE.plum}
                strokeWidth={2}
                strokeDasharray="5 2"
              />
            )}
            {ablations && showNoEvo && (
              <path d={makeArrPath(ablations.noEvolution)} fill="none" stroke={EDITORIAL_PALETTE.claret} strokeWidth={1.7} strokeDasharray="3 3" />
            )}
            {ablations && showStaticWeb && (
              <path d={makeArrPath(ablations.staticWeb)} fill="none" stroke={EDITORIAL_PALETTE.terracotta} strokeWidth={1.7} strokeDasharray="4 2" />
            )}
            {ablations && showShuffledNull && (
              <path d={makeArrPath(ablations.shuffledNull)} fill="none" stroke={EDITORIAL_PALETTE.plum} strokeWidth={1.7} strokeDasharray="2 3" />
            )}
            {stochasticSummary && stochasticSummary.series.length > 1 && (
              <g>
                <path
                  d={`${stochasticSummary.series
                    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.t).toFixed(1)} ${yBio(pt.p90).toFixed(1)}`)
                    .join(' ')} ${[...stochasticSummary.series]
                    .reverse()
                    .map((pt) => `L ${xOf(pt.t).toFixed(1)} ${yBio(pt.p10).toFixed(1)}`)
                    .join(' ')} Z`}
                  fill={EDITORIAL_PALETTE.prussian}
                  fillOpacity={0.14}
                />
                <path
                  d={stochasticSummary.series
                    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.t).toFixed(1)} ${yBio(pt.p90).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={EDITORIAL_PALETTE.prussian}
                  strokeOpacity={0.45}
                  strokeWidth={0.9}
                  strokeDasharray="3 2"
                />
                <path
                  d={stochasticSummary.series
                    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.t).toFixed(1)} ${yBio(pt.p10).toFixed(1)}`)
                    .join(' ')}
                  fill="none"
                  stroke={EDITORIAL_PALETTE.prussian}
                  strokeOpacity={0.45}
                  strokeWidth={0.9}
                  strokeDasharray="3 2"
                />
                <rect
                  x={width - padR - 208}
                  y={bTop + 4}
                  width={202}
                  height={20}
                  rx={3}
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.ruleGold}
                  strokeWidth={0.85}
                />
                <text
                  x={width - padR - 107}
                  y={bTop + 17}
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.ink}
                  fontSize={9}
                  fontFamily="monospace"
                  fontWeight={600}
                >
                  MC n={stochasticSummary.nRuns} · {stochasticSummary.collapseLabel} {stochasticSummary.collapseProbPct}%
                </text>
              </g>
            )}
            <path d={makePath((s) => s.meanBiomass, yBio)} fill="none" stroke={EDITORIAL_PALETTE.prussian} strokeWidth={2.4} />
            {markerIndices.map((idx) => (
              <circle
                key={`mk-comp-${idx}`}
                cx={xOf(steps[idx].t)}
                cy={yBio(steps[idx].meanBiomass)}
                r={3.4}
                fill="#ffffff"
                stroke={EDITORIAL_PALETTE.prussian}
                strokeWidth={1.6}
              />
            ))}
          </>
        ) : (
          <>
            <path d={makePath((s) => s.guildTotals[0], yBio)} fill="none" stroke={EDITORIAL_PALETTE.teal} strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[1], yBio)} fill="none" stroke={EDITORIAL_PALETTE.prussian} strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[2], yBio)} fill="none" stroke={EDITORIAL_PALETTE.gold} strokeWidth={2} />
            <path d={makePath((s) => s.guildTotals[3], yBio)} fill="none" stroke={EDITORIAL_PALETTE.claret} strokeWidth={2} />
          </>
        )}

        {/* Panel B: Trait Lag */}
        <text x={padL} y={cTop - 8} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          B. Evolutionary Trait Mismatch Lag |z* − z̄|
        </text>
        {[0, 0.5, 1].map((f) => {
          const val = maxLag * f;
          return (
            <g key={`c-${f}`}>
              <line x1={padL} y1={yLag(val)} x2={width - padR} y2={yLag(val)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
              <text x={padL - 8} y={yLag(val) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={cTop} x2={padL} y2={cTop + cH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={padL} y1={cTop + cH} x2={width - padR} y2={cTop + cH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <path d={makePath((s) => s.traitLag, yLag)} fill="none" stroke={EDITORIAL_PALETTE.terracotta} strokeWidth={1.9} />
        {markerIndices.map((idx) => (
          <circle
            key={`mk-lag-${idx}`}
            cx={xOf(steps[idx].t)}
            cy={yLag(steps[idx].traitLag)}
            r={3}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.terracotta}
            strokeWidth={1.6}
          />
        ))}

        {/* Panel C: EWS AR(1) */}
        <text x={padL} y={dTop - 8} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          C. Critical Slowing Down (12-yr Detrended Lag-1 AR(1))
        </text>
        {[0, 0.5, 0.9].map((v) => (
          <g key={`d-${v}`}>
            <line
              x1={padL}
              y1={yAr1(v)}
              x2={width - padR}
              y2={yAr1(v)}
              stroke={v === 0.5 ? EDITORIAL_PALETTE.claret : EDITORIAL_PALETTE.gridLight}
              strokeWidth={v === 0.5 ? 0.9 : 0.7}
              strokeDasharray={v === 0.5 ? '3 3' : undefined}
            />
            <text x={padL - 8} y={yAr1(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
              {v.toFixed(1)}
            </text>
          </g>
        ))}
        <line x1={padL} y1={dTop} x2={padL} y2={dTop + dH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={padL} y1={dTop + dH} x2={width - padR} y2={dTop + dH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <path d={makePath((s) => s.ar1, yAr1)} fill="none" stroke={EDITORIAL_PALETTE.claret} strokeWidth={1.9} />
        {markerIndices.map((idx) => (
          <circle
            key={`mk-ar1-${idx}`}
            cx={xOf(steps[idx].t)}
            cy={yAr1(steps[idx].ar1)}
            r={3}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.claret}
            strokeWidth={1.6}
          />
        ))}

        {/* Synchronized crosshair across all 3 stacked panels */}
        <line
          x1={xOf(activePoint.t)}
          y1={bTop}
          x2={xOf(activePoint.t)}
          y2={dTop + dH}
          stroke={EDITORIAL_PALETTE.ink}
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {[0, 12, 24, 36, 48, 60, 72].map((tVal) => (
          <text
            key={tVal}
            x={xOf(Math.min(tVal, steps.length - 1))}
            y={height - 8}
            textAnchor="middle"
            fill={EDITORIAL_PALETTE.footer}
            fontSize={9.5}
            fontFamily="monospace"
          >
            {tVal} yr
          </text>
        ))}
      </svg>
    </div>
  );
}
