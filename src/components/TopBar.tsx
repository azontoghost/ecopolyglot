import { WorkspaceTab } from '../types/models';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'causal', label: 'Causal Panel' },
  { id: 'schema', label: 'Parquet Schema' },
  { id: 'pipeline', label: 'Pipeline Export' },
];

export function TopBar({ activeTab, onSelectTab, onOpenExport }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-header)] backdrop-blur-sm border-b border-[var(--border-subtle)]">
      <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('simulator')}
          className="font-display text-xl font-semibold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-red)]"
        >
          EcoPolyglot
        </button>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav aria-label="Primary workspace navigation" className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent-red)] ${
                  isActive
                    ? 'text-[var(--accent-red-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 bottom-0 h-0.5 transition-opacity ${
                    isActive ? 'bg-[var(--accent-red)] opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenExport}
            className="px-4 py-2 text-sm font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-red)]"
          >
            Export Bundle
          </button>
        </div>
      </div>
    </header>
  );
}
