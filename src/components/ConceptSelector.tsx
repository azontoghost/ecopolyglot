import { useState } from 'react';
import { ChevronDown, ChevronUp, Moon, Sun } from 'lucide-react';
import { MODEL_EQUATION_SUITES } from '../data/equationsSpec';
import { NEE_MODELS } from '../data/neeModels';
import { ModelId } from '../types/models';
import { EquationBlock } from './MathTex';

interface ConceptSelectorProps {
  activeModel: ModelId;
  onSelectModel: (id: ModelId) => void;
  schemaHash: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const MODEL_ORDER: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];

export function ConceptSelector({
  activeModel,
  onSelectModel,
  schemaHash,
  theme,
  onToggleTheme,
}: ConceptSelectorProps) {
  const current = NEE_MODELS[activeModel];
  const [archOpen, setArchOpen] = useState<boolean>(false);

  return (
    <section className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
      <div className="max-w-[1440px] mx-auto px-6 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span>Cross-Scale Eco-Evolutionary Modeling Architecture</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span>Python · Stata · R</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span className="font-mono text-[11px] text-[var(--ink-secondary)]">
                {schemaHash}
              </span>
              <button
                type="button"
                onClick={() => setArchOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[var(--accent-red-ink)] hover:underline font-medium cursor-pointer ml-1 no-print whitespace-nowrap"
              >
                {archOpen ? 'Hide Architecture' : 'Polyglot Architecture & Novelty'}
                {archOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink-primary)] mt-1 tracking-tight truncate">
              {current.fullTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <div
              role="tablist"
              aria-label="Research model concepts"
              className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)] rounded-md"
            >
              {MODEL_ORDER.map((id) => {
                const spec = NEE_MODELS[id];
                const isSelected = id === activeModel;
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    onClick={() => onSelectModel(id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] shadow-xs border border-[var(--border-subtle)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)] border border-transparent'
                    }`}
                  >
                    {spec.indexLabel}. {spec.shortTitle}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Editorial Cream light theme' : 'Switch to Charcoal Slate dark theme'}
              title={theme === 'dark' ? 'Switch to Editorial Cream' : 'Switch to Charcoal Slate'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] hover:border-[var(--accent-red)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[var(--accent-red-ink)]" />
                  Editorial Cream
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[var(--accent-red-ink)]" />
                  Charcoal Dark
                </>
              )}
            </button>
          </div>
        </div>

        {archOpen && (
          <div className="space-y-4 pt-4 mt-4 border-t border-[var(--border-subtle)] text-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between">
                <p className="text-[var(--ink-secondary)] leading-relaxed">{current.coreNovelty}</p>
                <p className="text-xs text-[var(--ink-muted)] mt-2">{current.mechanismTag}</p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] pt-4 lg:pt-0 lg:pl-6">
                <div>
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">Python · Mechanistic</p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{current.polyglotRoles.python}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">Stata · Causal Panel</p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{current.polyglotRoles.stata}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">R · Phylo Synthesis</p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{current.polyglotRoles.r}</p>
                </div>
              </div>
            </div>
            <EquationBlock
              number={MODEL_EQUATION_SUITES[activeModel].equations[0].number}
              title={`Governing Equation · ${MODEL_EQUATION_SUITES[activeModel].equations[0].title}`}
              tex={MODEL_EQUATION_SUITES[activeModel].equations[0].tex}
              surface="theme"
              compact
            />
          </div>
        )}
      </div>
    </section>
  );
}
