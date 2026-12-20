import { ReactNode } from 'react';
import { EDITORIAL_PALETTE } from '../utils/editorialTheme';

interface EditorialFigureFrameProps {
  kicker: string;
  title: string;
  subtitle: string;
  source: string;
  methodNote: string;
  controls?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Pure white-background (#ffffff) monograph figure plate styled to integrate
 * cleanly onto white LaTeX PDFs and reports regardless of workspace theme.
 */
export function EditorialFigureFrame({
  kicker,
  title,
  subtitle,
  source,
  methodNote,
  controls,
  children,
  className = '',
}: EditorialFigureFrameProps) {
  return (
    <section
      className={`bg-white text-[#0f172a] border border-[#d6d3cb] rounded-md p-6 shadow-xs ${className}`}
    >
      {/* Top Editorial Header Band */}
      <div className="space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p
              className="text-[11px] font-sans font-bold uppercase tracking-[0.14em]"
              style={{ color: EDITORIAL_PALETTE.kickerGold }}
            >
              {kicker}
            </p>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#0f172a] mt-1 leading-snug">
              {title}
            </h2>
          </div>
          {controls && (
            <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">{controls}</div>
          )}
        </div>

        {/* Full-width Antique-Gold Horizontal Hairline Divider */}
        <div
          aria-hidden="true"
          className="w-full h-[1px]"
          style={{ backgroundColor: EDITORIAL_PALETTE.ruleGold, opacity: 0.65 }}
        />

        {/* Muted-Slate Concise Subtitle */}
        <p className="text-xs leading-relaxed" style={{ color: EDITORIAL_PALETTE.subtitle }}>
          {subtitle}
        </p>
      </div>

      {/* Main Pure-White Figure Stage */}
      <div className="pt-4">{children}</div>

      {/* Bottom Micro-Footer */}
      <div className="mt-5 pt-2.5 border-t border-[#e2e8f0] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-[11px] leading-snug"
        style={{ color: EDITORIAL_PALETTE.footer }}
      >
        <span>{source}</span>
        <span className="font-mono text-[10.5px] sm:text-right">{methodNote}</span>
      </div>
    </section>
  );
}
