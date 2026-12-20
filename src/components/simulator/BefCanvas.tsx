import { useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import { BefResult, PrintWidthMm, StochasticEnsembleSummary } from '../../types/models';
import { EDITORIAL_PALETTE, EditorialFigureMeta } from '../../utils/editorialTheme';
import { exportSvgAsHighResPng, exportSvgElement } from '../../utils/figureExport';
import { EditorialFigureFrame } from '../EditorialFigureFrame';

interface BefCanvasProps {
  result: BefResult;
  priorityStrength: number;
  currentStep: number;
  stochasticSummary?: StochasticEnsembleSummary | null;
}

export function BefCanvas({
  result,
  priorityStrength,
  currentStep,
  stochasticSummary = null,
}: BefCanvasProps) {
  const [printWidthMm, setPrintWidthMm] = useState<PrintWidthMm>(180);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const width = 760;
  const height = 450;
  const padL = 52;
  const panelW = 316;
  const panelH = 156;
  const leftX = padL;
  const rightX = 422;
  const topY = 30;
  const botY = 248;

  const maxProd = 280;
  const xRich = (s: number) => leftX + ((s - 2) / 22) * panelW;
  const yProdA = (p: number) => topY + panelH - (Math.min(maxProd, Math.max(0, p)) / maxProd) * panelH;

  const xTimeR = (t: number) => rightX + (t / (result.steps.length - 1)) * panelW;
  const ySlope = (sl: number) => topY + panelH - ((sl + 0.35) / 0.7) * panelH;

  const xTimeL = (t: number) => leftX + (t / (result.steps.length - 1)) * panelW;
  const maxDebt = Math.max(2.5, ...result.steps.map((s) => s.climateDebt)) * 1.1;
  const yDebt = (d: number) => botY + panelH - (d / maxDebt) * panelH;

  const maxAnom = Math.max(2.5, ...result.hysteresisLoop.map((p) => p.anomaly)) * 1.08;
  const xAnom = (a: number) => rightX + (Math.max(0, a) / maxAnom) * panelW;
  const yProdD = (p: number) => botY + panelH - (Math.min(maxProd, Math.max(0, p)) / maxProd) * panelH;

  const warmingPts = result.hysteresisLoop.filter((p) => p.phase === 'warming');
  const recoveryPts = result.hysteresisLoop.filter((p) => p.phase === 'recovery');
  const stepMarkers = [0, 12, 24, 36, 48, 60].filter((i) => i < result.steps.length);

  const befMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  NON-EQUILIBRIUM BEF SYNTHESIS',
    title: 'Non-Equilibrium BEF Scaling, Climate Debt & Hysteresis Loop',
    subtitle: `Thermal-niche Lotka–Volterra ODE with priority strength φ = ${priorityStrength.toFixed(2)} slowing incumbent turnover and inducing transient BEF slope inversion.`,
    source: 'Source: EcoPolyglot Non-Equilibrium BEF Simulator',
    methodNote: 'Thermal-niche Lotka–Volterra ODE',
  };

  return (
    <EditorialFigureFrame
      kicker={befMeta.kicker}
      title={befMeta.title}
      subtitle={befMeta.subtitle}
      source={befMeta.source}
      methodNote={befMeta.methodNote}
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
            onClick={() => exportSvgElement(svgRef.current, 'non_eq_bef.svg', printWidthMm, befMeta)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => exportSvgAsHighResPng(svgRef.current, 'non_eq_bef_300dpi.png', printWidthMm, befMeta)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            300 DPI
          </button>
        </>
      }
    >
      {/* Unified Horizontal Legend */}
      <div className="inline-flex flex-wrap items-center gap-4 text-xs px-3 py-2 mb-3 bg-white border border-[#d6d3cb] rounded">
        <span className="inline-flex items-center gap-1.5 text-[#475569]">
          <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.ink }} /> Equilibrium BEF
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#0f172a] font-medium">
          <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.prussian }} /> Transient / Warming Trajectory
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
          <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.gold }} /> BEF Slope (z)
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
          <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.claret }} /> Climate Debt &amp; Recovery Path
        </span>
        {stochasticSummary && (
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: EDITORIAL_PALETTE.gold }}>
            <span
              className="w-4 h-2.5 inline-block rounded-xs border"
              style={{
                backgroundColor: 'rgba(176, 125, 43, 0.18)',
                borderColor: EDITORIAL_PALETTE.gold,
              }}
            />{' '}
            MC 10–90% ({stochasticSummary.collapseLabel}: {stochasticSummary.collapseProbPct}%)
          </span>
        )}
      </div>

      <svg ref={svgRef} viewBox={`0 0 ${width} ${height}`} className="w-full h-auto bg-white">
        {/* Panel A */}
        <text x={leftX} y={18} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          A. Richness–Productivity Scaling (t = 28 yr)
        </text>
        {[0, 70, 140, 210, 280].map((v) => (
          <g key={`pa-${v}`}>
            <line x1={leftX} y1={yProdA(v)} x2={leftX + panelW} y2={yProdA(v)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
            <text x={leftX - 7} y={yProdA(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
              {v}
            </text>
          </g>
        ))}
        <line x1={leftX} y1={topY} x2={leftX} y2={topY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={leftX} y1={topY + panelH} x2={leftX + panelW} y2={topY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <path
          d={result.richnessCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xRich(p.richness)} ${yProdA(p.equilibriumProd)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.ink}
          strokeOpacity={0.55}
          strokeWidth={1.6}
          strokeDasharray="4 3"
        />
        <path
          d={result.richnessCurve.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xRich(p.richness)} ${yProdA(p.transientProd)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.prussian}
          strokeWidth={2.2}
        />
        {result.richnessCurve.filter((_, i) => i % 2 === 0).map((p) => (
          <circle
            key={`rc-${p.richness}`}
            cx={xRich(p.richness)}
            cy={yProdA(p.transientProd)}
            r={3.2}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.prussian}
            strokeWidth={1.6}
          />
        ))}
        {[2, 8, 14, 20, 24].map((s) => (
          <text key={`sr-${s}`} x={xRich(s)} y={topY + panelH + 15} textAnchor="middle" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
            S={s}
          </text>
        ))}

        {/* Panel B */}
        <text x={rightX} y={18} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          B. Transient BEF Slope Trajectory
        </text>
        {[-0.3, -0.15, 0, 0.15, 0.3].map((v) => (
          <g key={`pb-${v}`}>
            <line
              x1={rightX}
              y1={ySlope(v)}
              x2={rightX + panelW}
              y2={ySlope(v)}
              stroke={v === 0 ? EDITORIAL_PALETTE.claret : EDITORIAL_PALETTE.gridLight}
              strokeWidth={v === 0 ? 0.9 : 0.7}
              strokeDasharray={v === 0 ? '4 3' : undefined}
            />
            <text x={rightX - 7} y={ySlope(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
              {v.toFixed(2)}
            </text>
          </g>
        ))}
        <line x1={rightX} y1={topY} x2={rightX} y2={topY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={rightX} y1={topY + panelH} x2={rightX + panelW} y2={topY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        {stochasticSummary && stochasticSummary.series.length > 1 && (
          <g>
            <path
              d={`${stochasticSummary.series
                .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xTimeR(pt.t).toFixed(1)} ${ySlope(pt.p90).toFixed(1)}`)
                .join(' ')} ${[...stochasticSummary.series]
                .reverse()
                .map((pt) => `L ${xTimeR(pt.t).toFixed(1)} ${ySlope(pt.p10).toFixed(1)}`)
                .join(' ')} Z`}
              fill={EDITORIAL_PALETTE.gold}
              fillOpacity={0.2}
            />
            <rect
              x={rightX + panelW - 184}
              y={topY + 4}
              width={180}
              height={18}
              rx={3}
              fill="#ffffff"
              stroke={EDITORIAL_PALETTE.ruleGold}
              strokeWidth={0.85}
            />
            <text
              x={rightX + panelW - 94}
              y={topY + 15.5}
              textAnchor="middle"
              fill={EDITORIAL_PALETTE.ink}
              fontSize={8.5}
              fontFamily="monospace"
              fontWeight={600}
            >
              MC n={stochasticSummary.nRuns} · P(Inv) {stochasticSummary.collapseProbPct}%
            </text>
          </g>
        )}
        <path
          d={result.steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xTimeR(s.t)} ${ySlope(s.befSlope)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.gold}
          strokeWidth={2.2}
        />
        {stepMarkers.map((i) => (
          <circle
            key={`bs-${i}`}
            cx={xTimeR(result.steps[i].t)}
            cy={ySlope(result.steps[i].befSlope)}
            r={3.2}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.gold}
            strokeWidth={1.6}
          />
        ))}
        <line
          x1={xTimeR(Math.min(currentStep, result.steps.length - 1))}
          y1={topY}
          x2={xTimeR(Math.min(currentStep, result.steps.length - 1))}
          y2={topY + panelH}
          stroke={EDITORIAL_PALETTE.ink}
          strokeDasharray="3 3"
        />
        {[0, 15, 30, 45, 60].map((t) => (
          <text key={`tb-${t}`} x={xTimeR(t)} y={topY + panelH + 15} textAnchor="middle" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
            {t} yr
          </text>
        ))}

        {/* Panel C */}
        <text x={leftX} y={234} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          C. Community Climate Debt (°C Lag)
        </text>
        {[0, 0.5, 1].map((f) => {
          const val = maxDebt * f;
          return (
            <g key={`pc-${f}`}>
              <line x1={leftX} y1={yDebt(val)} x2={leftX + panelW} y2={yDebt(val)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
              <text x={leftX - 7} y={yDebt(val) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
                {val.toFixed(1)}°
              </text>
            </g>
          );
        })}
        <line x1={leftX} y1={botY} x2={leftX} y2={botY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={leftX} y1={botY + panelH} x2={leftX + panelW} y2={botY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <path
          d={result.steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xTimeL(s.t)} ${yDebt(s.climateDebt)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.claret}
          strokeWidth={2.2}
        />
        {stepMarkers.map((i) => (
          <circle
            key={`cd-${i}`}
            cx={xTimeL(result.steps[i].t)}
            cy={yDebt(result.steps[i].climateDebt)}
            r={3.2}
            fill="#ffffff"
            stroke={EDITORIAL_PALETTE.claret}
            strokeWidth={1.6}
          />
        ))}
        {[0, 15, 30, 45, 60].map((t) => (
          <text key={`tc-${t}`} x={xTimeL(t)} y={botY + panelH + 15} textAnchor="middle" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
            {t} yr
          </text>
        ))}

        {/* Panel D */}
        <text x={rightX} y={234} fill={EDITORIAL_PALETTE.ink} fontSize={11.5} fontWeight={700} className="editorial-serif">
          D. Warming vs. Recovery Hysteresis Loop
        </text>
        {[0, 140, 280].map((v) => (
          <g key={`pd-${v}`}>
            <line x1={rightX} y1={yProdD(v)} x2={rightX + panelW} y2={yProdD(v)} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth={0.7} />
            <text x={rightX - 7} y={yProdD(v) + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footer} fontSize={9.2} fontFamily="monospace">
              {v}
            </text>
          </g>
        ))}
        <line x1={rightX} y1={botY} x2={rightX} y2={botY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <line x1={rightX} y1={botY + panelH} x2={rightX + panelW} y2={botY + panelH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
        <path
          d={warmingPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAnom(p.anomaly)} ${yProdD(p.productivity)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.prussian}
          strokeWidth={2.2}
        />
        <path
          d={recoveryPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAnom(p.anomaly)} ${yProdD(p.productivity)}`).join(' ')}
          fill="none"
          stroke={EDITORIAL_PALETTE.claret}
          strokeWidth={2.2}
          strokeDasharray="5 3"
        />
        <text x={rightX + panelW / 2} y={botY + panelH + 18} textAnchor="middle" fill={EDITORIAL_PALETTE.subtitle} fontSize={9.2}>
          Thermal Anomaly (°C) · Prussian Blue = Warming · Dashed Claret = Recovery
        </text>
      </svg>
    </EditorialFigureFrame>
  );
}
