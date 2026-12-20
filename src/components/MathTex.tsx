import { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  tex: string;
  display?: boolean;
  className?: string;
}

/**
 * Safe KaTeX renderer for static scientific LaTeX expressions (`trust: false`).
 * Automatically inherits currentColor for seamless Charcoal Dark, Editorial Cream,
 * and white-background monograph rendering.
 */
export function MathTex({ tex, display = false, className = '' }: MathTexProps) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        trust: false,
      }),
    [tex, display]
  );

  if (display) {
    return (
      <div
        className={`overflow-x-auto max-w-full ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`inline-block align-baseline ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface EquationBlockProps {
  number: string;
  title?: string;
  tex: string;
  note?: string;
  surface?: 'theme' | 'paper';
  compact?: boolean;
}

/**
 * Publication-grade numbered display equation block with right-aligned
 * monograph equation numbering (e.g., (1), (2), (3)) supporting both
 * Charcoal Dark / Editorial Cream theme surfaces and white monograph figure plates.
 */
export function EquationBlock({
  number,
  title,
  tex,
  note,
  surface = 'theme',
  compact = false,
}: EquationBlockProps) {
  const isPaper = surface === 'paper';

  return (
    <div
      className={`rounded-md ${
        isPaper ? 'eq-card-paper' : 'eq-card-theme'
      } ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'} space-y-1.5`}
    >
      {title && (
        <div className="flex items-baseline justify-between gap-2">
          <p
            className={`text-[11px] font-medium tracking-wide ${
              isPaper ? 'text-[#475569]' : 'text-[var(--ink-muted)]'
            }`}
          >
            {title}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div className="flex-1 min-w-0 overflow-x-auto py-0.5 text-[13.5px] sm:text-[14.5px]">
          <MathTex tex={tex} display />
        </div>
        <span
          className={`shrink-0 font-display text-xs sm:text-[13px] tabular-nums select-none ${
            isPaper ? 'text-[#475569]' : 'text-[var(--ink-muted)]'
          }`}
          aria-label={`Equation ${number}`}
        >
          ({number})
        </span>
      </div>

      {note && (
        <p
          className={`text-[11px] leading-relaxed ${
            isPaper ? 'text-[#64748b]' : 'text-[var(--ink-secondary)]'
          }`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
