import { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, Download, Play, Trash2, Upload } from 'lucide-react';
import { NEE_MODELS } from '../../data/neeModels';
import { ModelId, SavedScenario } from '../../types/models';
import { EDITORIAL_PALETTE } from '../../utils/editorialTheme';
import { EditorialFigureFrame } from '../EditorialFigureFrame';

interface ScenarioLibraryPanelProps {
  modelId: ModelId;
  params: Record<string, number>;
  regimeState: string;
  primaryMetricLabel: string;
  primaryMetricValue: number;
  primaryMetricFormatted: string;
  secondaryMetricLabel: string;
  secondaryMetricFormatted: string;
  scenarios: SavedScenario[];
  onSaveScenario: (name: string, note: string) => void;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (id: string) => void;
  onImportScenarios: (imported: SavedScenario[]) => void;
}

const SERIES_COLORS = [
  EDITORIAL_PALETTE.prussian,
  EDITORIAL_PALETTE.teal,
  EDITORIAL_PALETTE.gold,
  EDITORIAL_PALETTE.claret,
];

export function ScenarioLibraryPanel({
  modelId,
  params,
  regimeState,
  primaryMetricLabel,
  primaryMetricValue,
  primaryMetricFormatted,
  secondaryMetricLabel,
  secondaryMetricFormatted,
  scenarios,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
  onImportScenarios,
}: ScenarioLibraryPanelProps) {
  const spec = NEE_MODELS[modelId];
  const [nameDraft, setNameDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const [importError, setImportError] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const modelScenarios = useMemo(
    () => scenarios.filter((s) => s.modelId === modelId),
    [scenarios, modelId]
  );

  const comparedScenarios = useMemo(() => {
    const picked = modelScenarios.filter((s) => selectedIds.includes(s.id));
    return picked.length >= 2 ? picked.slice(0, 4) : modelScenarios.slice(0, Math.min(4, modelScenarios.length));
  }, [modelScenarios, selectedIds]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const label = nameDraft.trim() || `${spec.shortTitle} · ${regimeState} (#${modelScenarios.length + 1})`;
    onSaveScenario(label, noteDraft.trim());
    setNameDraft('');
    setNoteDraft('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const toggleCompare = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 4 ? [...prev, id] : [...prev.slice(1), id]
    );
  };

  const handleExportLibrary = () => {
    const blob = new Blob([JSON.stringify(scenarios, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ecopolyglot_saved_scenarios_${modelId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File) => {
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '[]'));
        if (!Array.isArray(parsed)) throw new Error('Expected a JSON array of saved scenarios.');
        const valid = parsed.filter(
          (item): item is SavedScenario =>
            Boolean(item && typeof item.id === 'string' && typeof item.modelId === 'string' && item.params)
        );
        if (valid.length === 0) throw new Error('No valid scenario objects found in JSON file.');
        onImportScenarios(valid);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Unable to import scenario JSON.');
      }
    };
    reader.readAsText(file);
  };

  const maxMetric = useMemo(() => {
    const vals = comparedScenarios.map((s) => Math.abs(s.primaryMetricValue));
    return Math.max(0.25, ...vals);
  }, [comparedScenarios]);

  return (
    <div className="space-y-5">
      {/* Save Current Scenario Form */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-md p-4"
      >
        <div className="lg:col-span-4">
          <label className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
            Scenario Name ({spec.shortTitle})
          </label>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder={`e.g., ${regimeState} — Corridor + Refugia`}
            className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
          />
        </div>
        <div className="lg:col-span-4">
          <label className="block text-[11px] font-medium text-[var(--ink-muted)] mb-1">
            Research Note (Optional)
          </label>
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Hypothesis test, biome calibration, or intervention notes"
            className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
          />
        </div>
        <div className="lg:col-span-4 flex flex-wrap items-center gap-2 justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer whitespace-nowrap transition-colors"
          >
            {justSaved ? <Check className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
            {justSaved ? 'Saved to Library' : 'Save Current Scenario'}
          </button>
          <button
            type="button"
            onClick={handleExportLibrary}
            disabled={scenarios.length === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 rounded cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
        </div>
        <div className="lg:col-span-12 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--ink-muted)] pt-1 border-t border-[var(--border-subtle)]">
          <span>
            Active snapshot: <strong className="text-[var(--ink-primary)]">{regimeState}</strong> ·{' '}
            {primaryMetricLabel} = {primaryMetricFormatted} · {secondaryMetricLabel} = {secondaryMetricFormatted}
          </span>
          <span>
            {Object.entries(params)
              .slice(0, 4)
              .map(([k, v]) => `${k}=${v}`)
              .join(' · ')}
          </span>
        </div>
        {importError && <p className="lg:col-span-12 text-xs text-[var(--accent-red-ink)]">{importError}</p>}
      </form>

      {/* Saved Scenarios List */}
      {modelScenarios.length === 0 ? (
        <div className="border border-dashed border-[var(--border-strong)] rounded-md p-6 text-center text-xs text-[var(--ink-secondary)]">
          No saved scenarios for <strong>{spec.shortTitle}</strong> yet. Save two or more parameter regimes above to unlock the side-by-side comparison board.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {modelScenarios.map((sc) => {
            const isChecked = selectedIds.includes(sc.id);
            return (
              <div
                key={sc.id}
                className={`rounded-md border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  isChecked
                    ? 'bg-[var(--accent-red-soft)] border-[var(--accent-red-border)]'
                    : 'bg-[var(--bg-surface-elevated)] border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">{sc.name}</p>
                    <p className="text-[11px] font-mono text-[var(--accent-red-ink)] mt-0.5">
                      {sc.regimeState} · {sc.primaryMetricFormatted}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleCompare(sc.id)}
                      className="accent-[var(--accent-red)]"
                    />
                    Compare
                  </label>
                </div>
                {sc.note && <p className="text-[11px] text-[var(--ink-secondary)] leading-snug">{sc.note}</p>}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px]">
                  <span className="font-mono text-[var(--ink-muted)]">{sc.savedAt}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(sc)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(sc.id)}
                      aria-label={`Delete ${sc.name}`}
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-red-ink)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Side-by-Side Comparison Board (White-Background Luxury Editorial Plate) */}
      {comparedScenarios.length >= 2 && (
        <EditorialFigureFrame
          kicker={`ECOPOLYGLOT  ·  MULTI-SCENARIO COMPARISON BOARD`}
          title={`${spec.shortTitle} Side-by-Side Parameter & Outcome Audit`}
          subtitle={`Comparing ${comparedScenarios.length} saved local scenarios against ${comparedScenarios[0].name} as baseline.`}
          source="Source: Local browser scenario library (saved from live deterministic RK4 runs)."
          methodNote={`Primary metric: ${primaryMetricLabel} · ${comparedScenarios.length} scenarios`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Editorial Horizontal Bar Visual */}
            <div className="lg:col-span-5 space-y-3">
              <p className="font-display text-sm font-semibold text-[#0f172a]">
                A. {primaryMetricLabel} Comparison
              </p>
              {comparedScenarios.map((sc, idx) => {
                const pct = Math.min(100, Math.max(6, (Math.abs(sc.primaryMetricValue) / maxMetric) * 100));
                const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                return (
                  <div key={sc.id} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-[#0f172a] truncate">{sc.name}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#0f172a] shrink-0">
                        {sc.primaryMetricFormatted}
                      </span>
                    </div>
                    <div className="h-3 bg-[#f9f8f4] border border-[#e2e8f0] rounded-xs overflow-hidden">
                      <div style={{ width: `${pct}%`, backgroundColor: color }} className="h-full" />
                    </div>
                    <p className="text-[10.5px] text-[#64748b]">
                      {sc.regimeState} · {sc.secondaryMetricLabel}: {sc.secondaryMetricFormatted}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Structured Parameter & Metric Matrix */}
            <div className="lg:col-span-7 overflow-x-auto">
              <p className="font-display text-sm font-semibold text-[#0f172a] mb-2">
                B. Parameter &amp; Outcome Matrix
              </p>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#94a3b8] text-[#475569]">
                    <th className="py-2 pr-3 font-semibold">Parameter / Outcome</th>
                    {comparedScenarios.map((sc, idx) => (
                      <th key={sc.id} className="py-2 px-2 font-semibold text-right">
                        <span
                          className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle"
                          style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                        />
                        {sc.name.slice(0, 18)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] font-mono tabular-nums">
                  <tr className="bg-[#f9f8f4]">
                    <td className="py-2 pr-3 font-sans font-semibold text-[#0f172a]">Regime</td>
                    {comparedScenarios.map((sc) => (
                      <td key={sc.id} className="py-2 px-2 text-right font-sans font-semibold text-[#0f172a]">
                        {sc.regimeState}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-sans text-[#475569]">{primaryMetricLabel}</td>
                    {comparedScenarios.map((sc, idx) => {
                      const diff = sc.primaryMetricValue - comparedScenarios[0].primaryMetricValue;
                      return (
                        <td key={sc.id} className="py-2 px-2 text-right text-[#0f172a] font-semibold">
                          {sc.primaryMetricFormatted}
                          {idx > 0 && (
                            <span className="block text-[10px] font-normal text-[#64748b]">
                              ({diff >= 0 ? '+' : ''}
                              {diff.toFixed(2)} vs #1)
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {spec.parameters.map((p) => (
                    <tr key={p.key}>
                      <td className="py-1.5 pr-3 font-sans text-[#475569]">
                        {p.label} <span className="font-mono text-[#64748b]">({p.symbol})</span>
                      </td>
                      {comparedScenarios.map((sc) => (
                        <td key={sc.id} className="py-1.5 px-2 text-right text-[#0f172a]">
                          {(sc.params[p.key] ?? p.defaultValue).toFixed(p.step < 0.1 ? 2 : p.step < 1 ? 1 : 0)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </EditorialFigureFrame>
      )}
    </div>
  );
}
