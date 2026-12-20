/**
 * Unified White-Background Luxury Editorial Design System
 * (Nature / Econometrica / Financial Times monograph style, 300 DPI)
 */
export const EDITORIAL_PALETTE = {
  // Canvas & Surfaces
  canvas: '#ffffff',
  ivory: '#f9f8f4',
  ivoryBorder: '#d6d3cb',

  // Typography & Chrome
  ink: '#0f172a',          // Ground Truth / Primary Ink (Deep Obsidian)
  subtitle: '#475569',     // Muted-slate subtitle
  footer: '#64748b',       // Micro-footer attribution
  kickerGold: '#9a7332',   // Uppercase spaced antique-gold kicker
  ruleGold: '#b08d57',     // Hairline divider / callout border / Tropics
  spineSlate: '#94a3b8',   // Left & bottom axes spines (lw=0.85)
  gridLight: '#e2e8f0',    // Subtle light gridlines (lw=0.7)

  // Harmonized Publication Series Palette (No Default Rainbow Colors)
  prussian: '#1d4e89',     // Proposed / Primary Series (Royal Prussian Blue)
  teal: '#0f766e',         // Secondary Proposed Series (Deep Emerald Teal)
  gold: '#b07d2b',         // Highlight / Accent Series (Burnished Gold)
  terracotta: '#c86d2d',   // Alternative / Unconstrained Baseline (Warm Terracotta)
  claret: '#9f1d35',       // Naive / Shock / Warning Series (Imperial Claret)
  plum: '#6b3fa0',         // ML / Tree Baseline (Velvet Plum)

  // Spatial Map Surfaces (Equal Earth EPSG:8857)
  oceanPearl: '#eef4f8',
  graticule: '#cbd5e1',
  landNeutral: '#e8e2d5',

  // Sequential Heat / Risk Ramp (on white)
  heatRamp: ['#efeae0', '#e5cca3', '#d99252', '#b5383c', '#7a1632', '#3b0a1c'] as const,
} as const;

export interface EditorialFigureMeta {
  kicker: string;
  title: string;
  subtitle: string;
  source: string;
  methodNote: string;
}

/**
 * Maps a normalized risk/collapse severity value [0 = low risk/high rescue, 1 = extreme risk/collapse]
 * onto the 6-step sequential white-background heat/risk ramp, returning both fill and accessible text ink.
 */
export function riskHeatRampColor(risk01: number): { fill: string; ink: string } {
  const clamped = Math.max(0, Math.min(1, risk01));
  const ramp = EDITORIAL_PALETTE.heatRamp;
  const idx = Math.min(ramp.length - 1, Math.floor(clamped * ramp.length));
  const fill = ramp[idx];
  const ink = idx <= 1 ? EDITORIAL_PALETTE.ink : '#ffffff';
  return { fill, ink };
}

/**
 * Maps biomass ratio (1.0 = full rescue, 0.0 = collapse) onto the sequential risk ramp.
 */
export function biomassRatioToHeatColor(ratio: number): { fill: string; ink: string } {
  const risk = 1 - Math.max(0, Math.min(1, (ratio - 0.2) / 0.72));
  return riskHeatRampColor(risk);
}
