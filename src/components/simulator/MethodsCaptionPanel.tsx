import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { MODEL_EQUATION_SUITES } from '../../data/equationsSpec';
import { NEE_MODELS } from '../../data/neeModels';
import { WORKBENCH_CITATION } from '../../data/reproducibilityExtras';
import {
  BefResult,
  EetArResult,
  ModelId,
  StochasticEnsembleSummary,
  TelecouplingResult,
} from '../../types/models';
import { EquationBlock } from '../MathTex';

interface MethodsCaptionPanelProps {
  modelId: ModelId;
  params: Record<string, number>;
  schemaHash: string;
  eetArResult: EetArResult;
  telecouplingResult: TelecouplingResult;
  befResult: BefResult;
  stochasticSummary: StochasticEnsembleSummary | null;
}

export function MethodsCaptionPanel({
  modelId,
  params,
  schemaHash,
  eetArResult,
  telecouplingResult,
  befResult,
  stochasticSummary,
}: MethodsCaptionPanelProps) {
  const [format, setFormat] = useState<'prose' | 'latex'>('prose');
  const [copiedKey, setCopiedKey] = useState<'methods' | 'caption' | 'citation' | null>(null);
  const spec = NEE_MODELS[modelId];

  const generated = useMemo(() => {
    const paramPairs = spec.parameters.map((p) => {
      const v = (params[p.key] ?? p.defaultValue).toFixed(p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0);
      return `${p.label.toLowerCase()} (${p.symbol} = ${v}${p.unit ? ` ${p.unit}` : ''})`;
    });
    const paramSentence = paramPairs.join(', ');

    const mcClause = stochasticSummary
      ? ` To quantify structural uncertainty, we propagated environmental and demographic process noise (σ = ${stochasticSummary.noiseSigma.toFixed(2)}) across a deterministic seeded Monte Carlo ensemble (n = ${stochasticSummary.nRuns} realizations), yielding ${stochasticSummary.collapseLabel} = ${stochasticSummary.collapseProbPct}% (median = ${stochasticSummary.medianFinalMetric}, 10th–90th percentile envelope [${stochasticSummary.p10FinalMetric}, ${stochasticSummary.p90FinalMetric}]).`
      : ' All trajectories were integrated deterministically with fixed initial states to guarantee exact cross-language reproducibility against Python SciPy RK45 checkpoints.';

    let methodsProse = '';
    let captionProse = '';

    if (modelId === 'eet-ar') {
      methodsProse = `Eco-evolutionary meta-food-web dynamics were simulated using EcoPolyglot v1.0.0 (schema lock ${schemaHash}; Sarkodie, 2026) on a coupled 9-patch × 4-guild (basal producers, specialist consumer, generalist predator) ODE system integrated via 4-stage Runge-Kutta (RK4) over t = 72 yr. The active parameterization specifies ${paramSentence}. Compound extremes were contrasted against single-pulse and undisturbed baseline trajectories to diagnose Allee fold hysteresis, quantitative genetic optimum tracking, and rolling detrended lag-1 autocorrelation AR(1).${mcClause}`;
      captionProse = `Mechanistic eco-evolutionary response under compound climate extremes (${paramPairs.slice(0, 3).join('; ')}). Under the active parameterization, the metacommunity classifies as ${eetArResult.regimeState}, retaining a terminal compound-to-control biomass ratio of ${eetArResult.finalBiomassRatio.toFixed(2)} with ${Math.round(eetArResult.survivingGuildsFrac * 4)} of 4 trophic guilds surviving, a mean adaptive trait shift of ${eetArResult.meanTraitShift.toFixed(2)} SD, and rolling detrended early-warning AR(1) = ${eetArResult.ewsLag1Autocorr.toFixed(2)}.${stochasticSummary ? ` Shaded band denotes the 10th–90th percentile Monte Carlo envelope (n = ${stochasticSummary.nRuns}, σ = ${stochasticSummary.noiseSigma.toFixed(2)}; collapse probability ${stochasticSummary.collapseProbPct}%).` : ''} Source: EcoPolyglot v1.0.0 (${schemaHash}).`;
    } else if (modelId === 'telecoupling') {
      const last = telecouplingResult.steps[telecouplingResult.steps.length - 1];
      methodsProse = `Telecoupled supply-chain and migratory flyway spillovers were modeled in EcoPolyglot v1.0.0 (schema lock ${schemaHash}; Sarkodie, 2026) using an 11-node coupled ODE network spanning 3 demand hubs, 4 transit corridors, and 4 biodiversity origin basins integrated over t = 60 yr with a demand/policy shock onset at t = 18 yr. Active parameters were set to ${paramSentence}. Remote spillover shares and Baselga beta-diversity turnover (β_sim) versus nestedness (β_nes) components were evaluated across exposure deciles.${mcClause}`;
      captionProse = `Telecoupled network propagation and biodiversity turnover under policy/demand shock (${paramPairs.slice(0, 3).join('; ')}). The system classifies as ${telecouplingResult.regimeState}, with telecoupled remote spillover accounting for ${telecouplingResult.spilloverSharePct.toFixed(1)}% of total ecological impact, terminal origin integrity at ${last.totalIntegrity.toFixed(1)}%, peak species turnover β_sim = ${telecouplingResult.peakTurnover.toFixed(3)}, and mean spillover elasticity = ${telecouplingResult.meanElasticity.toFixed(3)}.${stochasticSummary ? ` Shaded ribbon indicates the 10th–90th percentile Monte Carlo spillover envelope (n = ${stochasticSummary.nRuns}, cascade probability ${stochasticSummary.collapseProbPct}%).` : ''} Source: EcoPolyglot v1.0.0 (${schemaHash}).`;
    } else {
      methodsProse = `Non-equilibrium biodiversity–ecosystem functioning (BEF) trajectories were simulated in EcoPolyglot v1.0.0 (schema lock ${schemaHash}; Sarkodie, 2026) via a multi-species thermal-niche Lotka–Volterra ODE community with asymmetric incumbent priority competition over t = 60 yr. Active parameters were configured as ${paramSentence}. Emergent log-log BEF slopes were evaluated across richness cross-sections (S = 2–24) and compared against a zero-priority equilibrium benchmark to quantify climate debt and post-warming recovery hysteresis.${mcClause}`;
      captionProse = `Non-equilibrium biodiversity–functioning dynamics and thermal climate debt (${paramPairs.slice(0, 3).join('; ')}). The community enters the ${befResult.regimeState} regime, reaching a minimum transient BEF slope of ${befResult.slopeInversionDepth.toFixed(3)}, peak climate debt of ${befResult.peakClimateDebt.toFixed(2)} °C, final productivity of ${befResult.finalProductivity.toFixed(1)} g C m⁻² yr⁻¹, and post-peak recovery hysteresis lag of ${befResult.recoveryLagYears} yr.${stochasticSummary ? ` Shaded envelope shows 10th–90th percentile stochastic realizations (n = ${stochasticSummary.nRuns}, slope inversion probability ${stochasticSummary.collapseProbPct}%).` : ''} Source: EcoPolyglot v1.0.0 (${schemaHash}).`;
    }

    const latexRows = spec.parameters
      .map((p) => {
        const v = (params[p.key] ?? p.defaultValue).toFixed(p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0);
        return `    ${p.label.replace(/&/g, '\\&')} & \\texttt{${p.key}} & ${v} & ${p.unit || '---'} \\\\`;
      })
      .join('\n');

    const methodsLatex = `\\subsection*{Mechanistic Simulation Specification}
${methodsProse}

\\begin{table}[htbp]
  \\centering
  \\caption{Active parameterization for ${spec.shortTitle} (Schema Lock \\texttt{${schemaHash}}).}
  \\begin{tabular}{llrl}
    \\hline
    Parameter & Key & Value & Unit \\\\
    \\hline
${latexRows}
    \\hline
  \\end{tabular}
\\end{table}

% Software Citation:
% ${WORKBENCH_CITATION}`;

    const captionLatex = `\\caption{\\textbf{${spec.fullTitle}.} ${captionProse}}`;

    return {
      methods: format === 'latex' ? methodsLatex : `${methodsProse}\n\nSoftware citation: ${WORKBENCH_CITATION}`,
      caption: format === 'latex' ? captionLatex : captionProse,
    };
  }, [modelId, params, schemaHash, spec, eetArResult, telecouplingResult, befResult, stochasticSummary, format]);

  const copyText = async (key: 'methods' | 'caption' | 'citation', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadDraft = () => {
    const ext = format === 'latex' ? 'tex' : 'md';
    const content =
      format === 'latex'
        ? `${generated.methods}\n\n${generated.caption}\n`
        : `# Methods & Caption Draft — ${spec.fullTitle}\n\n## Methods\n${generated.methods}\n\n## Figure Caption\n${generated.caption}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_methods_${modelId}_${schemaHash}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Live Publication Methods &amp; Figure Caption Generator
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Automatically synced to active sliders, regime diagnostics, stochastic ensemble settings, and Zenodo software citation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 bg-[var(--bg-surface-muted)] rounded-md text-xs">
            <button
              type="button"
              onClick={() => setFormat('prose')}
              className={`px-2.5 py-1 rounded cursor-pointer font-medium ${
                format === 'prose'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              Journal Prose
            </button>
            <button
              type="button"
              onClick={() => setFormat('latex')}
              className={`px-2.5 py-1 rounded cursor-pointer font-medium ${
                format === 'latex'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              LaTeX (.tex)
            </button>
          </div>
          <button
            type="button"
            onClick={handleDownloadDraft}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export {format === 'latex' ? '.tex' : '.md'}
          </button>
        </div>
      </div>

      {/* Live Typeset Governing Equations Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {MODEL_EQUATION_SUITES[modelId].equations.slice(0, 2).map((eq) => (
          <EquationBlock
            key={eq.number}
            number={eq.number}
            title={eq.title}
            tex={eq.tex}
            surface="theme"
            compact
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-md p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              Synced Methods Paragraph {format === 'latex' ? '+ Parameter Table' : ''}
            </span>
            <button
              type="button"
              onClick={() => copyText('methods', generated.methods)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
            >
              {copiedKey === 'methods' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'methods' ? 'Copied' : 'Copy Methods'}
            </button>
          </div>
          <pre className="text-xs font-mono text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded p-3 max-h-60 overflow-y-auto">
            {generated.methods}
          </pre>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-md p-4 space-y-2 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-primary)]">Live Figure Caption</span>
              <button
                type="button"
                onClick={() => copyText('caption', generated.caption)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
              >
                {copiedKey === 'caption' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'caption' ? 'Copied' : 'Copy Caption'}
              </button>
            </div>
            <pre className="text-xs font-mono text-[var(--ink-primary)] whitespace-pre-wrap leading-relaxed bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded p-3 max-h-40 overflow-y-auto">
              {generated.caption}
            </pre>
          </div>

          <div className="bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-md p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-red-ink)]">
                Recommended Software Citation
              </span>
              <button
                type="button"
                onClick={() => copyText('citation', WORKBENCH_CITATION)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-primary)] hover:underline cursor-pointer"
              >
                {copiedKey === 'citation' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copiedKey === 'citation' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">{WORKBENCH_CITATION}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
