import { useState } from 'react';
import { Check, Copy, Download, HelpCircle } from 'lucide-react';
import { EET_AR_WORKSHOP_CHALLENGES } from '../../data/reproducibilityExtras';
import { EetArResult } from '../../types/models';

interface WorkshopLabDrawerProps {
  params: Record<string, number>;
  eetArResult: EetArResult;
  shareUrl: string;
}

export function WorkshopLabDrawer({ params, eetArResult, shareUrl }: WorkshopLabDrawerProps) {
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState(false);

  const solvedCount = EET_AR_WORKSHOP_CHALLENGES.filter((c) =>
    c.check(params, {
      biomassRatio: eetArResult.finalBiomassRatio,
      survivingGuildsFrac: eetArResult.survivingGuildsFrac,
      regimeCode: eetArResult.regimeCode,
    })
  ).length;

  const handleDownloadLabSheet = () => {
    const md = `# EcoPolyglot Graduate Seminar Lab: Eco-Evolutionary Rescue & Tipping

**Corresponding Author:** Samuel Asumadu Sarkodie (ORCID: https://orcid.org/0000-0001-5035-5983)
**Active Scenario URL:** ${shareUrl}

## Learning Objectives
1. Diagnose when landscape connectivity flips from spatial demographic rescue to a **Connectivity Synchrony Trap (H3)**.
2. Quantify the **Evolutionary Rescue Window (H2)** under short-return compound climate extremes.
3. Separate evolutionary trait tracking from trophic interaction rewiring (**H4**).

## Lab Challenges (${solvedCount} / ${EET_AR_WORKSHOP_CHALLENGES.length} solved in current session)

${EET_AR_WORKSHOP_CHALLENGES.map(
  (ch, idx) => `### ${ch.title}
- **Prompt:** ${ch.prompt}
- **Quantitative Target:** \`${ch.constraintText}\`
- **Instructor Hint:** ${ch.hint}
- **Session Status:** ${
    ch.check(params, {
      biomassRatio: eetArResult.finalBiomassRatio,
      survivingGuildsFrac: eetArResult.survivingGuildsFrac,
      regimeCode: eetArResult.regimeCode,
    })
      ? 'SOLVED'
      : 'OPEN'
  }
`
).join('\n')}
`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ecopolyglot_seminar_lab_worksheet.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCompletion = async () => {
    const summary = `EcoPolyglot Rescue Lab (${solvedCount}/${EET_AR_WORKSHOP_CHALLENGES.length} solved) · Regime: ${eetArResult.regimeState} · Ratio=${eetArResult.finalBiomassRatio.toFixed(3)} · Reproduce: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Seminar Workshop Challenges — Find the Eco-Evolutionary Rescue Boundary
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Adjust the mechanistic sliders to satisfy each quantitative criterion against live RK4 ODE outputs
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-teal-800 font-semibold pr-2">
            {solvedCount} / {EET_AR_WORKSHOP_CHALLENGES.length} solved
          </span>
          <button
            type="button"
            onClick={handleCopyCompletion}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
          >
            {copiedKey ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey ? 'Copied Link' : 'Share Progress'}
          </button>
          <button
            type="button"
            onClick={handleDownloadLabSheet}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Lab Worksheet (.md)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
        {EET_AR_WORKSHOP_CHALLENGES.map((ch) => {
          const solved = ch.check(params, {
            biomassRatio: eetArResult.finalBiomassRatio,
            survivingGuildsFrac: eetArResult.survivingGuildsFrac,
            regimeCode: eetArResult.regimeCode,
          });
          const hintOpen = Boolean(openHints[ch.id]);
          return (
            <div
              key={ch.id}
              className={`p-3.5 rounded border transition-colors ${
                solved ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">{ch.title}</p>
                <span className={`text-xs font-mono font-semibold ${solved ? 'text-teal-800' : 'text-slate-400'}`}>
                  {solved ? '● Solved' : '○ Open'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{ch.prompt}</p>
              <p className="text-[11px] font-mono text-slate-500 mt-2">{ch.constraintText}</p>
              <button
                type="button"
                onClick={() => setOpenHints((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:underline cursor-pointer"
              >
                <HelpCircle className="w-3 h-3" />
                {hintOpen ? 'Hide Hint' : 'Show Hint'}
              </button>
              {hintOpen && (
                <p className="mt-1.5 text-[11px] text-slate-600 bg-white border border-slate-200 rounded p-2">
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
