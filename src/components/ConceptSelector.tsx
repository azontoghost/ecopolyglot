import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { NEE_MODELS } from '../data/neeModels';
import { ModelId } from '../types/models';

interface ConceptSelectorProps {
  activeModel: ModelId;
  onSelectModel: (id: ModelId) => void;
  schemaHash: string;
}

const MODEL_ORDER: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];

export function ConceptSelector({ activeModel, onSelectModel, schemaHash }: ConceptSelectorProps) {
  const current = NEE_MODELS[activeModel];
  const [archOpen, setArchOpen] = useState<boolean>(false);

  return (
    <section className="bg-white border-b border-slate-200">
      <div className="max-w-[1440px] mx-auto px-6 py-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Cross-Scale Eco-Evolutionary Modeling Architecture</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>Python · Stata · R</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-700">
                {schemaHash}
              </span>
              <button
                type="button"
                onClick={() => setArchOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 text-teal-800 hover:text-teal-950 font-medium cursor-pointer ml-1 no-print"
              >
                {archOpen ? 'Hide Architecture' : 'Polyglot Architecture & Novelty'}
                {archOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 mt-1 tracking-tight truncate">
              {current.fullTitle}
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Research model concepts"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 no-print"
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {spec.indexLabel}. {spec.shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {archOpen && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 mt-4 border-t border-slate-100 text-sm items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between">
              <p className="text-slate-700 leading-relaxed">{current.coreNovelty}</p>
              <p className="text-xs text-slate-500 mt-2">{current.mechanismTag}</p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t lg:border-t-0 lg:border-l border-slate-200 pt-4 lg:pt-0 lg:pl-6">
              <div>
                <p className="text-xs font-semibold text-slate-900">Python · Mechanistic</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{current.polyglotRoles.python}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">Stata · Causal Panel</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{current.polyglotRoles.stata}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">R · Phylo Synthesis</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{current.polyglotRoles.r}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
