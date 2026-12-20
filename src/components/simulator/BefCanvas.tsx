import { useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { BefResult, PrintWidthMm } from '../../types/models';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';

interface BefCanvasProps {
  result: BefResult;
  priorityStrength: number;
  currentStep: number;
}

export function BefCanvas({ result, priorityStrength, currentStep }: BefCanvasProps) {
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const width = 760;
  const height = 430;
  const padL = 48;
  const padR = 20;
  const panelW = 320;
  const panelH = 155;
  const leftX = padL;
  const rightX = 418;
  const topY = 26;
  const botY = 236;

  // Panel a: Richness-Productivity
  const maxProd = 280;
  const xRich = (s: number) => leftX + ((s - 2) / 22) * panelW;
  const yProdA = (p: number) => topY + panelH - (Math.min(maxProd, Math.max(0, p)) / maxProd) * panelH;

  // Panel b: Time-varying BEF slope
  const xTimeR = (t: number) => rightX + (t / (result.steps.length - 1)) * panelW;
  const ySlope = (sl: number) => topY + panelH - ((sl + 0.35) / 0.7) * panelH;

  // Panel c: Climate Debt (°C)
  const xTimeL = (t: number) => leftX + (t / (result.steps.length - 1)) * panelW;
  const maxDebt = Math.max(2.5, ...result.steps.map((s) => s.climateDebt)) * 1.1;
  const yDebt = (d: number) => botY + panelH - (d / maxDebt) * panelH;

  // Panel d: Warming-vs-Recovery Hysteresis Loop
  const maxAnom = Math.max(2.5, ...result.hysteresisLoop.map((p) => p.anomaly)) * 1.08;
  const xAnom = (a: number) => rightX + (Math.max(0, a) / maxAnom) * panelW;
  const yProdD = (p: number) => botY + panelH - (Math.min(maxProd, Math.max(0, p)) / maxProd) * panelH;

  const warmingPts = result.hysteresisLoop.filter((p) => p.phase === 'warming');
  const recoveryPts = result.hysteresisLoop.filter((p) => p.phase === 'recovery');

  return (
    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
      <div className="pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Non-Equilibrium BEF Scaling, Climate Debt &amp; Hysteresis Loop (Thermal-Niche LV ODE)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Priority effect strength φ = {priorityStrength.toFixed(2)} slows incumbent turnover, creating transient BEF slope inversion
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
            onClick={() => exportSvgElement(svgRef.current, 'fig1_non_eq_bef.svg', printWidthMm)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => exportSvgAsHighResPng(svgRef.current, 'fig1_non_eq_bef_300dpi.png', printWidthMm)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            300 DPI
          </button>
        </div>
      </div>

      <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {/* Panel a */}
        <text x={leftX} y={14} className="fill-slate-900 text-[11px] font-semibold">
          a  Richness–productivity scaling (peak t = 28)
        </text>
        {[0, 70, 140, 210, 280].map((v) => (
          <g key={`pa-${v}`}>
            <line x1={leftX} y1={yProdA(v)} x2={leftX + panelW} y2={yProdA(v)} stroke="#e2e8f0" />
            <text x={leftX - 6} y={yProdA(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              {v}
            </text>
          </g>
        ))}
        <path
          d={result.richnessCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xRich(p.richness)} ${yProdA(p.equilibriumProd)}`).join(' ')}
          fill="none"
          stroke="#94a3b8"
          strokeWidth={1.6}
          strokeDasharray="4 3"
        />
        <path
          d={result.richnessCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xRich(p.richness)} ${yProdA(p.transientProd)}`).join(' ')}
          fill="none"
          stroke="#0f766e"
          strokeWidth={2.3}
        />
        {[2, 8, 14, 20, 24].map((s) => (
          <text key={`sr-${s}`} x={xRich(s)} y={topY + panelH + 14} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            S={s}
          </text>
        ))}

        {/* Panel b */}
        <text x={rightX} y={14} className="fill-slate-900 text-[11px] font-semibold">
          b  Transient BEF slope trajectory
        </text>
        {[-0.3, -0.15, 0, 0.15, 0.3].map((v) => (
          <g key={`pb-${v}`}>
            <line
              x1={rightX}
              y1={ySlope(v)}
              x2={rightX + panelW}
              y2={ySlope(v)}
              stroke={v === 0 ? '#be123c' : '#e2e8f0'}
              strokeDasharray={v === 0 ? '4 3' : undefined}
            />
            <text x={rightX - 6} y={ySlope(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              {v.toFixed(2)}
            </text>
          </g>
        ))}
        <path
          d={result.steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xTimeR(s.t)} ${ySlope(s.befSlope)}`).join(' ')}
          fill="none"
          stroke="#b45309"
          strokeWidth={2.3}
        />
        <line
          x1={xTimeR(Math.min(currentStep, result.steps.length - 1))}
          y1={topY}
          x2={xTimeR(Math.min(currentStep, result.steps.length - 1))}
          y2={topY + panelH}
          stroke="#0f172a"
          strokeDasharray="3 3"
        />
        {[0, 15, 30, 45, 60].map((t) => (
          <text key={`tb-${t}`} x={xTimeR(t)} y={topY + panelH + 14} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            {t} yr
          </text>
        ))}

        {/* Panel c */}
        <text x={leftX} y={222} className="fill-slate-900 text-[11px] font-semibold">
          c  Community climate debt (°C lag)
        </text>
        {[0, 0.5, 1].map((f) => {
          const val = maxDebt * f;
          return (
            <g key={`pc-${f}`}>
              <line x1={leftX} y1={yDebt(val)} x2={leftX + panelW} y2={yDebt(val)} stroke="#e2e8f0" />
              <text x={leftX - 6} y={yDebt(val) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {val.toFixed(1)}°
              </text>
            </g>
          );
        })}
        <path
          d={result.steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xTimeL(s.t)} ${yDebt(s.climateDebt)}`).join(' ')}
          fill="none"
          stroke="#be123c"
          strokeWidth={2.2}
        />
        {[0, 15, 30, 45, 60].map((t) => (
          <text key={`tc-${t}`} x={xTimeL(t)} y={botY + panelH + 14} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
            {t} yr
          </text>
        ))}

        {/* Panel d */}
        <text x={rightX} y={222} className="fill-slate-900 text-[11px] font-semibold">
          d  Warming vs. recovery hysteresis loop
        </text>
        {[0, 140, 280].map((v) => (
          <g key={`pd-${v}`}>
            <line x1={rightX} y1={yProdD(v)} x2={rightX + panelW} y2={yProdD(v)} stroke="#e2e8f0" />
            <text x={rightX - 6} y={yProdD(v) + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              {v}
            </text>
          </g>
        ))}
        <path
          d={warmingPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAnom(p.anomaly)} ${yProdD(p.productivity)}`).join(' ')}
          fill="none"
          stroke="#0f766e"
          strokeWidth={2.2}
        />
        <path
          d={recoveryPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAnom(p.anomaly)} ${yProdD(p.productivity)}`).join(' ')}
          fill="none"
          stroke="#be123c"
          strokeWidth={2.2}
          strokeDasharray="5 3"
        />
        <text x={rightX + panelW / 2} y={botY + panelH + 16} textAnchor="middle" className="fill-slate-500 text-[9px] font-mono">
          Thermal anomaly (°C) · Teal = warming · Dashed crimson = recovery
        </text>
      </svg>
    </div>
  );
}
