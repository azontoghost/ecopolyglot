import { useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { PrintWidthMm, TelecouplingNode, TelecouplingResult } from '../../types/models';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';

interface TelecouplingCanvasProps {
  result: TelecouplingResult;
  currentStep: number;
}

export function TelecouplingCanvas({ result, currentStep }: TelecouplingCanvasProps) {
  const [selectedNode, setSelectedNode] = useState<TelecouplingNode | null>(null);
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const netSvgRef = useRef<SVGSVGElement | null>(null);
  const trajSvgRef = useRef<SVGSVGElement | null>(null);

  const activeNode = selectedNode
    ? result.nodes.find((n) => n.id === selectedNode.id) ?? selectedNode
    : result.nodes.find((n) => n.id === 'O1') ?? result.nodes[0];

  const width = 760;
  const height = 240;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 32;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxY = 65;

  const xOf = (t: number) => padL + (t / (result.steps.length - 1)) * plotW;
  const yOf = (v: number) => padT + plotH - (Math.min(maxY, v) / maxY) * plotH;

  const pathOf = (getter: (s: TelecouplingResult['steps'][number]) => number) =>
    result.steps
      .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(s.t).toFixed(1)} ${yOf(getter(s)).toFixed(1)}`)
      .join(' ');

  return (
    <div className="space-y-6">
      {/* Panel a: Alluvial / Sankey Spatial Telecoupling Flow */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <div className="pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              <span className="font-bold mr-1.5">a</span>
              Telecoupled Supply-Chain &amp; Migratory Corridor Network (11-Node ODE)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ribbon thickness scales with dynamic commodity/migratory flux · Click any hub or biome node to inspect spillover
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
              onClick={() => exportSvgElement(netSvgRef.current, 'fig1a_telecoupling_network.svg', printWidthMm)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() => exportSvgAsHighResPng(netSvgRef.current, 'fig1a_telecoupling_300dpi.png', printWidthMm)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </div>
        </div>

        <div className="pt-4 grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
          <div className="xl:col-span-9">
            <svg ref={netSvgRef} viewBox="0 0 760 330" className="w-full h-auto cursor-crosshair">
              <text x="106" y="18" textAnchor="middle" className="fill-slate-500 text-[11px] font-medium">
                Demand &amp; Policy Hubs
              </text>
              <text x="380" y="18" textAnchor="middle" className="fill-slate-500 text-[11px] font-medium">
                Trade &amp; Flyway Corridors
              </text>
              <text x="654" y="18" textAnchor="middle" className="fill-slate-500 text-[11px] font-medium">
                Origin Biodiversity Hotspots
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
                      stroke={e.pathway === 'commodity' ? '#b45309' : '#0369a1'}
                      strokeWidth={sw}
                      strokeOpacity={isConnected ? 0.55 : 0.24}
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
                    ? '#334155'
                    : n.exposureIndex > 0.65
                      ? '#be123c'
                      : n.exposureIndex > 0.42
                        ? '#d97706'
                        : '#0f766e';
                return (
                  <g key={n.id} onClick={() => setSelectedNode(n)} className="cursor-pointer">
                    <rect
                      x={cx - 10}
                      y={cy - 14}
                      width={20}
                      height={28}
                      rx={4}
                      fill={fill}
                      stroke={isSel ? '#0f172a' : '#ffffff'}
                      strokeWidth={isSel ? 2.5 : 1.5}
                    />
                    <text x={cx} y={cy + 3} textAnchor="middle" className="fill-white text-[9px] font-mono font-semibold">
                      {n.id}
                    </text>
                    <text x={cx} y={cy + 27} textAnchor="middle" className="fill-slate-800 text-[10px] font-medium">
                      {n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activeNode && (
            <div className="xl:col-span-3 border border-slate-200 rounded p-4 bg-slate-50/70 space-y-2.5 text-xs">
              <p className="font-mono text-[11px] text-slate-500 uppercase">{activeNode.tier} node</p>
              <p className="text-sm font-semibold text-slate-900">{activeNode.label}</p>
              <p className="text-[11px] text-slate-500">{activeNode.biome}</p>
              <div className="pt-2 border-t border-slate-200 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Direct local loss</span>
                  <span className="font-semibold text-slate-900">{activeNode.directLoss}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Remote spillover</span>
                  <span className="font-semibold text-amber-800">{activeNode.spilloverLoss}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Exposure index</span>
                  <span className="font-semibold text-rose-700">{activeNode.exposureIndex.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Trait centroid shift</span>
                  <span className="font-semibold text-teal-800">{activeNode.traitShift.toFixed(2)} SD</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Panel b: Direct Loss vs. Remote Spillover & Baselga Turnover */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              <span className="font-bold mr-1.5">b</span>
              Direct Habitat Loss vs. Telecoupled Spillover &amp; Beta-Diversity Turnover
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Policy/demand shock enters at t = 18 yr; remote displacement propagates through coupled corridors
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportSvgElement(trajSvgRef.current, 'fig1b_telecoupling_trajectories.svg', printWidthMm)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer self-start"
          >
            <Download className="w-3.5 h-3.5" />
            SVG ({printWidthMm}mm)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs mt-3 mb-2">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-4 h-0.5 bg-slate-500 inline-block" /> Direct Local Loss (%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-900 font-medium">
            <span className="w-4 h-0.5 bg-amber-600 inline-block" /> Remote Telecoupled Spillover (%)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-4 h-0.5 bg-teal-700 inline-block" /> Species Turnover β_sim (×100)
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="w-4 h-0.5 bg-sky-700 inline-block" /> Nestedness β_nes (×100)
          </span>
        </div>

        <svg ref={trajSvgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {[0, 20, 40, 60].map((v) => (
            <g key={v}>
              <line x1={padL} y1={yOf(v)} x2={width - padR} y2={yOf(v)} stroke="#e2e8f0" strokeWidth={1} />
              <text x={padL - 8} y={yOf(v) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                {v}%
              </text>
            </g>
          ))}
          <line
            x1={xOf(18)}
            y1={padT}
            x2={xOf(18)}
            y2={padT + plotH}
            stroke="#be123c"
            strokeDasharray="3 3"
            strokeWidth={1.2}
          />
          <text x={xOf(18) + 6} y={padT + 12} className="fill-rose-700 text-[10px] font-mono">
            Demand Shock (t=18)
          </text>

          <path d={pathOf((s) => s.directImpact)} fill="none" stroke="#64748b" strokeWidth={1.8} />
          <path d={pathOf((s) => s.telecoupledSpillover)} fill="none" stroke="#d97706" strokeWidth={2.4} />
          <path
            d={pathOf((s) => s.betaTurnover * 100)}
            fill="none"
            stroke="#0f766e"
            strokeWidth={1.8}
            strokeDasharray="5 3"
          />
          <path
            d={pathOf((s) => s.betaNestedness * 100)}
            fill="none"
            stroke="#0369a1"
            strokeWidth={1.6}
            strokeDasharray="2 3"
          />

          <line
            x1={xOf(Math.min(currentStep, result.steps.length - 1))}
            y1={padT}
            x2={xOf(Math.min(currentStep, result.steps.length - 1))}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth={1}
            strokeOpacity={0.4}
          />
          {[0, 15, 30, 45, 60].map((tVal) => (
            <text key={tVal} x={xOf(tVal)} y={height - 8} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
              {tVal} yr
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
