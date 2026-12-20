import { useState } from 'react';
import { Check, Copy, Download, HelpCircle } from 'lucide-react';
import {
  BEF_WORKSHOP_CHALLENGES,
  EET_AR_WORKSHOP_CHALLENGES,
  TELECOUPLING_WORKSHOP_CHALLENGES,
  WORKBENCH_CITATION,
} from '../../data/reproducibilityExtras';
import { BefResult, EetArResult, ModelId, TelecouplingResult } from '../../types/models';

interface WorkshopLabDrawerProps {
  modelId: ModelId;
  params: Record<string, number>;
  eetArResult: EetArResult;
  telecouplingResult: TelecouplingResult;
  befResult: BefResult;
  shareUrl: string;
}

export function WorkshopLabDrawer({
  modelId,
  params,
  eetArResult,
  telecouplingResult,
  befResult,
  shareUrl,
}: WorkshopLabDrawerProps) {
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState(false);

  const challenges =
    modelId === 'eet-ar'
      ? EET_AR_WORKSHOP_CHALLENGES
      : modelId === 'telecoupling'
        ? TELECOUPLING_WORKSHOP_CHALLENGES
        : BEF_WORKSHOP_CHALLENGES;

  const evalMetrics = {
    biomassRatio: eetArResult.finalBiomassRatio,
    survivingGuildsFrac: eetArResult.survivingGuildsFrac,
    regimeCode:
      modelId === 'eet-ar'
        ? eetArResult.regimeCode
        : modelId === 'telecoupling'
          ? telecouplingResult.regimeState
          : befResult.regimeState,
    spilloverSharePct: telecouplingResult.spilloverSharePct,
    totalIntegrity: telecouplingResult.steps[telecouplingResult.steps.length - 1]?.totalIntegrity ?? 0,
    minBefSlope: befResult.slopeInversionDepth,
    peakClimateDebt: befResult.peakClimateDebt,
  };

  const activeRegimeLabel =
    modelId === 'eet-ar'
      ? eetArResult.regimeState
      : modelId === 'telecoupling'
        ? telecouplingResult.regimeState
        : befResult.regimeState;

  const solvedCount = challenges.filter((c) => c.check(params, evalMetrics)).length;

  const handleDownloadLabSheet = () => {
    const md = `# EcoPolyglot Graduate Seminar Lab (${modelId.toUpperCase()})

**Citation:** ${WORKBENCH_CITATION}
**Active Scenario URL:** ${shareUrl}

## Lab Challenges (${solvedCount} / ${challenges.length} solved in current session)

${challenges
  .map(
    (ch) => `### ${ch.title}
- **Prompt:** ${ch.prompt}
- **Quantitative Target:** \`${ch.constraintText}\`
- **Instructor Hint:** ${ch.hint}
- **Session Status:** ${ch.check(params, evalMetrics) ? 'SOLVED' : 'OPEN'}
`
  )
  .join('\n')}
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_seminar_lab_${modelId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCompletion = async () => {
    const summary = `EcoPolyglot Rescue Lab [${modelId}] (${solvedCount}/${challenges.length} solved) · Regime: ${activeRegimeLabel} · Reproduce: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
            Seminar Workshop Challenges — Interactive Parameter Mastery ({modelId.toUpperCase()})
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Adjust the mechanistic sliders to satisfy each quantitative criterion against live RK4 ODE outputs
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-[var(--accent-red-ink)] font-semibold pr-2">
            {solvedCount} / {challenges.length} solved
          </span>
          <button
            type="button"
            onClick={handleCopyCompletion}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded cursor-pointer transition-colors"
          >
            {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey ? 'Copied Link' : 'Share Progress'}
          </button>
          <button
            type="button"
            onClick={handleDownloadLabSheet}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Lab Worksheet (.md)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {challenges.map((ch) => {
          const solved = ch.check(params, evalMetrics);
          const hintOpen = Boolean(openHints[ch.id]);
          return (
            <div
              key={ch.id}
              className={`p-3.5 rounded border transition-colors ${
                solved
                  ? 'border-emerald-600/60 bg-emerald-500/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">{ch.title}</p>
                <span
                  className={`text-xs font-mono font-semibold shrink-0 ${
                    solved ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {solved ? '● Solved' : '○ Open'}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] mt-1.5 leading-relaxed">{ch.prompt}</p>
              <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-2">{ch.constraintText}</p>
              <button
                type="button"
                onClick={() => setOpenHints((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3 h-3" />
                {hintOpen ? 'Hide Hint' : 'Show Hint'}
              </button>
              {hintOpen && (
                <p className="mt-1.5 text-[11px] text-[var(--ink-secondary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded p-2">
                  {ch.hint}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
