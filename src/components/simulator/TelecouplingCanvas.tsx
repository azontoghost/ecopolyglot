import { useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import {
  PrintWidthMm,
  StochasticEnsembleSummary,
  TelecouplingNode,
  TelecouplingResult,
} from '../../types/models';
import { EDITORIAL_PALETTE, EditorialFigureMeta } from '../../utils/editorialTheme';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';
import { EditorialFigureFrame } from '../EditorialFigureFrame';

interface TelecouplingCanvasProps {
  result: TelecouplingResult;
  currentStep: number;
  stochasticSummary?: StochasticEnsembleSummary | null;
}

export function TelecouplingCanvas({
  result,
  currentStep,
  stochasticSummary = null,
}: TelecouplingCanvasProps) {
  const [selectedNode, setSelectedNode] = useState<TelecouplingNode | null>(null);
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const netSvgRef = useRef<SVGSVGElement | null>(null);
  const trajSvgRef = useRef<SVGSVGElement | null>(null);

  const activeNode = selectedNode
    ? result.nodes.find((n) => n.id === selectedNode.id) ?? selectedNode
    : result.nodes.find((n) => n.id === 'O1') ?? result.nodes[0];

  const width = 760;
  const height = 262;
  const padL = 54;
  const padR = 24;
  const padT = 28;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxY = 65;

  const xOf = (t: number) => padL + (t / (result.steps.length - 1)) * plotW;
  const yOf = (v: number) => padT + plotH - (Math.min(maxY, v) / maxY) * plotH;

  const pathOf = (getter: (s: TelecouplingResult['steps'][number]) => number) =>
    result.steps
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.t).toFixed(1)} ${yOf(getter(s)).toFixed(1)}`)
      .join(' ');

  const markerSteps = [0, 10, 20, 30, 40, 50, 60].filter((idx) => idx < result.steps.length);

  const networkMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  TELECOUPLED SPILLOVER NETWORK',
    title: 'Supply-Chain & Migratory Corridor Network (11-Node ODE)',
    subtitle: 'Ribbon width scales with dynamic commodity/migratory flux across demand hubs, trade corridors, and biodiversity hotspots.',
    source: 'Source: EcoPolyglot 11-Node Telecoupling ODE Model',
    methodNote: 'Coupled supply-chain & flyway displacement',
  };

  const trajMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  REMOTE DISPLACEMENT & TURNOVER',
    title: 'Direct Habitat Loss vs. Telecoupled Spillover & Beta-Diversity Turnover',
    subtitle: 'Policy/demand shock enters at t = 18 yr; remote displacement propagates along coupled corridors and drives Baselga turnover (β_sim).',
    source: 'Source: EcoPolyglot Telecoupling Dynamic Integration',
    methodNote: 'Baselga β-diversity decomposition',
  };

  return (
    <div className="space-y-6">
      {/* Alluvial / Sankey Spatial Telecoupling Flow */}
      <EditorialFigureFrame
        kicker={networkMeta.kicker}
        title={networkMeta.title}
        subtitle="Ribbon thickness scales with dynamic commodity/migratory flux · Click any hub or biome node to inspect spillover."
        source={networkMeta.source}
        methodNote={networkMeta.methodNote}
        controls={
          <>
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
              onClick={() => exportSvgElement(netSvgRef.current, 'telecoupling_network.svg', printWidthMm, networkMeta)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(netSvgRef.current, 'telecoupling_network_300dpi.png', printWidthMm, networkMeta)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-9">
            <svg ref={netSvgRef} viewBox="0 0 760 330" className="w-full h-auto cursor-crosshair bg-white">
              <text x="106" y="18" textAnchor="middle" fill={EDITORIAL_PALETTE.ink} fontSize={11} fontWeight={700} className="editorial-serif">
                A. Demand &amp; Policy Hubs
              </text>
              <text x="380" y="18" textAnchor="middle" fill={EDITORIAL_PALETTE.ink} fontSize={11} fontWeight={700} className="editorial-serif">
                B. Trade &amp; Flyway Corridors
              </text>
              <text x="654" y="18" textAnchor="middle" fill={EDITORIAL_PALETTE.ink} fontSize={11} fontWeight={700} className="editorial-serif">
                C. Origin Biodiversity Hotspots
              </text>

              {result.edges.map((e) => {
                const src = result.nodes.find((n) => n.id === e.from);
                const dst = result.nodes.find((n) => n.id === e.to);
                if (!src || !dst) return null;
                const x1 = src.x * 7.6;
                const y1 = 34 + src.y * 2.8;
                const x2 = dst.x * 7.6;
                const y2 = 34 + dst.y * 2.8;
                const mx = (x1 + x2) / 2;
                const isConnected = activeNode?.id === src.id || activeNode?.id === dst.id;
                const sw = 2 + e.flux * 9.5;
                return (
                  <g key={`${e.from}-${e.to}`}>
                    <path
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={e.pathway === 'commodity' ? EDITORIAL_PALETTE.terracotta : EDITORIAL_PALETTE.prussian}
                      strokeWidth={sw}
                      strokeOpacity={isConnected ? 0.58 : 0.24}
                      strokeDasharray={e.pathway === 'migratory' ? '6 4' : undefined}
                    />
                  </g>
                );
              })}

              {result.nodes.map((n) => {
                const cx = n.x * 7.6;
                const cy = 34 + n.y * 2.8;
                const isSel = activeNode?.id === n.id;
                const fill =
                  n.tier === 'demand'
                    ? EDITORIAL_PALETTE.ink
                    : n.exposureIndex > 0.65
                      ? EDITORIAL_PALETTE.claret
                      : n.exposureIndex > 0.42
                        ? EDITORIAL_PALETTE.gold
                        : EDITORIAL_PALETTE.teal;
                return (
                  <g key={n.id} onClick={() => setSelectedNode(n)} className="cursor-pointer">
                    <rect
                      x={cx - 10}
                      y={cy - 14}
                      width={20}
                      height={28}
                      rx={4}
                      fill={fill}
                      stroke={isSel ? EDITORIAL_PALETTE.ruleGold : '#ffffff'}
                      strokeWidth={isSel ? 2.6 : 1.5}
                    />
                    <text x={cx} y={cy + 3} textAnchor="middle" fill="#ffffff" fontSize={9} fontFamily="monospace" fontWeight={600}>
                      {n.id}
                    </text>
                    <text x={cx} y={cy + 27} textAnchor="middle" fill={EDITORIAL_PALETTE.ink} fontSize={10} fontWeight={500}>
                      {n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activeNode && (
            <div className="xl:col-span-3 border border-[#d6d3cb] rounded p-4 bg-[#f9f8f4] space-y-2.5 text-xs">
              <p className="font-mono text-[10.5px] uppercase tracking-wider font-semibold" style={{ color: EDITORIAL_PALETTE.kickerGold }}>
                {activeNode.tier} node
              </p>
              <p className="font-display text-sm font-semibold text-[#0f172a]">{activeNode.label}</p>
              <p className="text-[11px] text-[#64748b]">{activeNode.biome}</p>
              <div className="pt-2 border-t border-[#d6d3cb] space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="font-sans text-[#475569]">Direct local loss</span>
                  <span className="font-semibold text-[#0f172a]">{activeNode.directLoss}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#475569]">Remote spillover</span>
                  <span className="font-semibold" style={{ color: EDITORIAL_PALETTE.terracotta }}>
                    {activeNode.spilloverLoss}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#475569]">Exposure index</span>
                  <span className="font-semibold" style={{ color: EDITORIAL_PALETTE.claret }}>
                    {activeNode.exposureIndex.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-[#475569]">Trait centroid shift</span>
                  <span className="font-semibold" style={{ color: EDITORIAL_PALETTE.teal }}>
                    {activeNode.traitShift.toFixed(2)} SD
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </EditorialFigureFrame>

      {/* Direct Loss vs. Remote Spillover & Baselga Turnover */}
      <EditorialFigureFrame
        kicker={trajMeta.kicker}
        title={trajMeta.title}
        subtitle={trajMeta.subtitle}
        source={trajMeta.source}
        methodNote={trajMeta.methodNote}
        controls={
          <>
            <button
              type="button"
              onClick={() => exportSvgElement(trajSvgRef.current, 'telecoupling_trajectories.svg', printWidthMm, trajMeta)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              SVG ({printWidthMm}mm)
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(trajSvgRef.current, 'telecoupling_trajectories_300dpi.png', printWidthMm, trajMeta)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </>
        }
      >
        <div className="inline-flex flex-wrap items-center gap-4 text-xs px-3 py-2 mb-3 bg-white border border-[#d6d3cb] rounded">
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.ink }} /> Direct Local Loss (%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0f172a] font-medium">
            <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.terracotta }} /> Remote Telecoupled Spillover (%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
            <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.teal }} /> Species Turnover β_sim (×100)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
            <span className="w-4 h-0.5 border-t-2 border-dotted inline-block" style={{ borderColor: EDITORIAL_PALETTE.prussian }} /> Nestedness β_nes (×100)
          </span>
          {stochasticSummary && (
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: EDITORIAL_PALETTE.terracotta }}>
              <span
                className="w-4 h-2.5 inline-block rounded-xs border"
                style={{
                  backgroundColor: 'rgba(200, 109, 45, 0.16)',
                  borderColor: EDITORIAL_PALETTE.terracotta,
                }}
              />{' '}
              MC 10–90% ({stochasticSummary.collapseLabel}: {stochasticSummary.collapseProbPct}%)
            </span>
          )}
        </div>

        <svg ref={trajSvgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-white">
          <text x={padL} y={16} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
            A. Telecoupled Displacement &amp; Community Turnover (%)
          </text>

          {[0, 20, 40, 60].map((v) => (
            <g key={v}>
              <line x1={padL} y1={yOf(v)} x2={width - padR} y2={yOf(v)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
              <text x={padL - 8} y={yOf(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
                {v}%
              </text>
            </g>
          ))}

          {/* Left & bottom slate spines */}
          <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
          <line x1={padL} y1={padT + plotH} x2={width - padR} y2={padT + plotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />

          <line
            x1={xOf(18)}
            y1={padT}
            x2={xOf(18)}
            y2={padT + plotH}
            stroke={EDITORIAL_PALETTE.claret}
            strokeDasharray="3 3"
            strokeWidth={1.1}
          />
          <rect
            x={xOf(18) + 6}
            y={padT + 4}
            width={118}
            height={19}
            rx={3}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.ruleGold}
            strokeWidth={0.85}
          />
          <text x={xOf(18) + 65} y={padT + 16.5} textAnchor="middle" fill={EDITORIAL_PALETTE.claret} fontSize={9.2} fontFamily="monospace" fontWeight={600}>
            Demand Shock (t=18)
          </text>

          {stochasticSummary && stochasticSummary.series.length > 1 && (
            <g>
              <path
                d={`${stochasticSummary.series
                  .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xOf(pt.t).toFixed(1)} ${yOf(pt.p90).toFixed(1)}`)
                  .join(' ')} ${[...stochasticSummary.series]
                  .reverse()
                  .map((pt) => `L ${xOf(pt.t).toFixed(1)} ${yOf(pt.p10).toFixed(1)}`)
                  .join(' ')} Z`}
                fill={EDITORIAL_PALETTE.terracotta}
                fillOpacity={0.16}
              />
              <rect
                x={width - padR - 214}
                y={padT + 4}
                width={208}
                height={19}
                rx={3}
                fill="#ffffff"
                stroke={EDITORIAL_PALETTE.ruleGold}
                strokeWidth={0.85}
              />
              <text
                x={width - padR - 110}
                y={padT + 16.5}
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
          <path d={pathOf((s) => s.directImpact)} fill="none" stroke={EDITORIAL_PALETTE.ink} strokeOpacity={0.65} strokeWidth={1.8} />
          <path d={pathOf((s) => s.telecoupledSpillover)} fill="none" stroke={EDITORIAL_PALETTE.terracotta} strokeWidth={2.4} />
          <path
            d={pathOf((s) => s.betaTurnover * 100)}
            fill="none"
            stroke={EDITORIAL_PALETTE.teal}
            strokeWidth={1.9}
            strokeDasharray="5 3"
          />
          <path
            d={pathOf((s) => s.betaNestedness * 100)}
            fill="none"
            stroke={EDITORIAL_PALETTE.prussian}
            strokeWidth={1.7}
            strokeDasharray="2 3"
          />

          {markerSteps.map((idx) => (
            <circle
              key={`mk-sp-${idx}`}
              cx={xOf(result.steps[idx].t)}
              cy={yOf(result.steps[idx].telecoupledSpillover)}
              r={3.5}
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.terracotta}
              strokeWidth={1.6}
            />
          ))}

          <line
            x1={xOf(Math.min(currentStep, result.steps.length - 1))}
            y1={padT}
            x2={xOf(Math.min(currentStep, result.steps.length - 1))}
            y2={padT + plotH}
            stroke={EDITORIAL_PALETTE.ink}
            strokeWidth={1}
            strokeOpacity={0.45}
          />
          {[0, 15, 30, 45, 60].map((tVal) => (
            <text key={tVal} x={xOf(tVal)} y={height - 10} textAnchor="middle" fill={EDITORIAL_PALETTE.footer} fontSize={9.5} fontFamily="monospace">
              {tVal} yr
            </text>
          ))}
        </svg>
      </EditorialFigureFrame>
    </div>
  );
}
