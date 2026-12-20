import { ArrowRight, Compass, X } from 'lucide-react';
import { ModelId, WorkspaceTab } from '../../types/models';

export interface TourStepSpec {
  id: string;
  hypothesis: string;
  title: string;
  summary: string;
  targetModel: ModelId;
  targetTab: WorkspaceTab;
  targetLayer?: 'phase' | 'patches' | 'hysteresis';
  params?: Record<string, number>;
}

export const REVIEWER_TOUR_STEPS: TourStepSpec[] = [
  {
    id: 'h1-compound',
    hypothesis: 'Hypothesis H1',
    title: 'Trigger compound tipping & hysteresis',
    summary:
      'Overlapping 4-year compound extremes overwhelm slow evolutionary tracking, driving biomass below the Allee threshold into an asymmetric recovery fold.',
    targetModel: 'eet-ar',
    targetTab: 'simulator',
    targetLayer: 'hysteresis',
    params: {
      evoSpeed: 0.04,
      connIndex: 0.2,
      shockSynchrony: 0.8,
      distReturnYrs: 4,
      rewiringStrength: 0.2,
    },
  },
  {
    id: 'h2-rescue',
    hypothesis: 'Hypothesis H2',
    title: 'Observe evolutionary adaptive rescue',
    summary:
      'Raising additive genetic trait variance (h²σ²_z = 0.34) under 16-year return intervals allows rapid optimum tracking, preserving all 4 guilds.',
    targetModel: 'eet-ar',
    targetTab: 'simulator',
    targetLayer: 'phase',
    params: {
      evoSpeed: 0.34,
      connIndex: 0.65,
      shockSynchrony: 0.2,
      distReturnYrs: 16,
      rewiringStrength: 0.5,
    },
  },
  {
    id: 'h3-sync-trap',
    hypothesis: 'Hypothesis H3',
    title: 'Expose the connectivity synchrony trap',
    summary:
      'When compound extremes synchronize across neighboring patches (ρ = 0.90), high landscape connectivity (C_i = 0.90) turns dispersal into a regional collapse amplifier.',
    targetModel: 'eet-ar',
    targetTab: 'simulator',
    targetLayer: 'patches',
    params: {
      evoSpeed: 0.08,
      connIndex: 0.9,
      shockSynchrony: 0.9,
      distReturnYrs: 6,
      rewiringStrength: 0.45,
    },
  },
  {
    id: 'h4-empirical',
    hypothesis: 'Cross-Scale Verification',
    title: 'Verify causal panel & data export',
    summary:
      'Inspect distributed-lag local projections, phylogenetic moderation posteriors, and the interactive CMIP6 biome triage explorer—or upload empirical Stata/R estimates.',
    targetModel: 'eet-ar',
    targetTab: 'causal',
  },
];

interface GuidedTourBarProps {
  activeStepIdx: number | null;
  onSelectStep: (idx: number) => void;
  onClose: () => void;
}

export function GuidedTourBar({ activeStepIdx, onSelectStep, onClose }: GuidedTourBarProps) {
  if (activeStepIdx === null) return null;
  const step = REVIEWER_TOUR_STEPS[activeStepIdx] ?? REVIEWER_TOUR_STEPS[0];
  const isLast = activeStepIdx >= REVIEWER_TOUR_STEPS.length - 1;

  return (
    <div className="bg-[#161616] text-[#f5f3ef] rounded-md p-4 border border-[#dc2626]/45 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#f87171]">
            <Compass className="w-3.5 h-3.5" />
            <span>
              INTERACTIVE GUIDED TOUR · STEP {activeStepIdx + 1} / {REVIEWER_TOUR_STEPS.length}
            </span>
            <span className="text-neutral-500">·</span>
            <span className="text-neutral-300">{step.hypothesis}</span>
          </div>
          <p className="font-display text-base font-semibold text-white">{step.title}</p>
          <p className="text-xs text-neutral-300 leading-relaxed">{step.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {REVIEWER_TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`w-7 h-7 text-xs font-mono rounded transition-colors cursor-pointer ${
                idx === activeStepIdx
                  ? 'bg-[#dc2626] text-white font-semibold'
                  : 'bg-[#262626] text-neutral-300 hover:bg-[#333333]'
              }`}
              title={s.title}
            >
              {idx + 1}
            </button>
          ))}
          {!isLast && (
            <button
              type="button"
              onClick={() => onSelectStep(activeStepIdx + 1)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#dc2626] hover:bg-[#ef4444] text-white rounded cursor-pointer ml-1 transition-colors"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guided tour"
            className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
