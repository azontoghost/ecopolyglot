import { NEE_MODELS } from '../data/neeModels';
import {
  ModelId,
  SensitivityBarItem,
  StochasticEnsembleSummary,
  StochasticEnvelopePoint,
} from '../types/models';
import {
  clamp,
  classifyEetArRegime,
  computeLocalSensitivity,
  computeTailSummary,
  integrateFoodWeb,
} from './eetArOdeCore';
import { runNonEqBefSimulation, runTelecouplingSimulation } from './simulations';

/**
 * Deterministic Mulberry32 PRNG for reproducible Monte Carlo realizations.
 */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Runs a reproducible seeded Monte Carlo ensemble (default n=16 runs) with environmental
 * and parameter process noise (noiseSigma in [0.05, 0.35]) to produce genuine 10th–90th
 * percentile uncertainty ribbons and collapse/cascade probability across all 3 models.
 */
export function runStochasticEnsemble(
  modelId: ModelId,
  params: Record<string, number>,
  noiseSigma = 0.18,
  nRuns = 16
): StochasticEnsembleSummary {
  const sigma = clamp(noiseSigma, 0.04, 0.4);
  const seedBase =
    Math.round(
      Object.values(params).reduce((acc, v, i) => acc + v * (i + 3) * 137, 202604)
    ) +
    Math.round(sigma * 1000) +
    (modelId === 'eet-ar' ? 11 : modelId === 'telecoupling' ? 29 : 47);
  const rng = mulberry32(seedBase);

  if (modelId === 'eet-ar') {
    const tMax = 72;
    const baseEvo = params.evoSpeed ?? 0.22;
    const baseConn = params.connIndex ?? 0.55;
    const baseSync = params.shockSynchrony ?? 0.25;
    const baseRet = params.distReturnYrs ?? 11;
    const baseRew = params.rewiringStrength ?? 0.45;

    const ctrl = integrateFoodWeb(baseEvo, baseConn, baseSync, baseRet, baseRew, 'none', tMax);
    const trajectories: number[][] = [];
    const finalRatios: number[] = [];
    let collapses = 0;

    for (let r = 0; r < nRuns; r++) {
      const evo = clamp(baseEvo * (1 + sigma * 0.75 * nextNormal(rng)), 0.02, 0.4);
      const conn = clamp(baseConn * (1 + sigma * 0.5 * nextNormal(rng)), 0.05, 0.95);
      const sync = clamp(baseSync + sigma * 0.35 * nextNormal(rng), 0.1, 0.95);
      const ret = clamp(baseRet * (1 + sigma * 0.65 * nextNormal(rng)), 3.2, 24);
      const rew = clamp(baseRew + sigma * 0.3 * nextNormal(rng), 0, 0.9);

      const comp = integrateFoodWeb(evo, conn, sync, ret, rew, 'compound', tMax);
      const totals = comp.biomassSeries.map((frame) =>
        frame.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0)
      );
      trajectories.push(totals);

      const tail = computeTailSummary(comp, ctrl);
      const ratio = clamp(tail.tailRatio, 0.01, 1.25);
      finalRatios.push(ratio);
      const cls = classifyEetArRegime(tail.survivingGuildsFrac, ratio, tail.meanTraitShift);
      if (cls.regimeCode === 'trophic_collapse') collapses++;
    }

    const series: StochasticEnvelopePoint[] = [];
    for (let t = 0; t <= tMax; t++) {
      const col = trajectories.map((tr) => tr[t]).sort((a, b) => a - b);
      series.push({
        t,
        p10: Number(quantile(col, 0.1).toFixed(2)),
        p50: Number(quantile(col, 0.5).toFixed(2)),
        p90: Number(quantile(col, 0.9).toFixed(2)),
      });
    }

    const sortedRatios = [...finalRatios].sort((a, b) => a - b);
    return {
      nRuns,
      noiseSigma: sigma,
      collapseProbPct: Math.round((collapses / nRuns) * 100),
      collapseLabel: 'P(Trophic Collapse)',
      medianFinalMetric: Number(quantile(sortedRatios, 0.5).toFixed(3)),
      p10FinalMetric: Number(quantile(sortedRatios, 0.1).toFixed(3)),
      p90FinalMetric: Number(quantile(sortedRatios, 0.9).toFixed(3)),
      metricUnit: 'ratio',
      series,
    };
  }

  if (modelId === 'telecoupling') {
    const tMax = 60;
    const trajectories: number[][] = [];
    const finalSpillovers: number[] = [];
    let cascades = 0;

    for (let r = 0; r < nRuns; r++) {
      const p: Record<string, number> = {
        demandElasticity: clamp((params.demandElasticity ?? 0.65) * (1 + sigma * 0.7 * nextNormal(rng)), 0.15, 1.3),
        corridorConnectivity: clamp((params.corridorConnectivity ?? 0.72) + sigma * 0.25 * nextNormal(rng), 0.1, 0.98),
        governanceBuffer: clamp((params.governanceBuffer ?? 0.35) + sigma * 0.28 * nextNormal(rng), 0.05, 0.95),
        migratorySensitivity: clamp((params.migratorySensitivity ?? 0.6) + sigma * 0.25 * nextNormal(rng), 0.1, 0.98),
        displacementShare: clamp((params.displacementShare ?? 0.58) + sigma * 0.25 * nextNormal(rng), 0.1, 0.95),
      };
      const res = runTelecouplingSimulation(p);
      trajectories.push(res.steps.map((s) => s.telecoupledSpillover));
      finalSpillovers.push(res.spilloverSharePct);
      if (res.regimeState === 'Systemic Cascade') cascades++;
    }

    const series: StochasticEnvelopePoint[] = [];
    for (let t = 0; t <= tMax; t++) {
      const col = trajectories.map((tr) => tr[t]).sort((a, b) => a - b);
      series.push({
        t,
        p10: Number(quantile(col, 0.1).toFixed(2)),
        p50: Number(quantile(col, 0.5).toFixed(2)),
        p90: Number(quantile(col, 0.9).toFixed(2)),
      });
    }

    const sortedSpill = [...finalSpillovers].sort((a, b) => a - b);
    return {
      nRuns,
      noiseSigma: sigma,
      collapseProbPct: Math.round((cascades / nRuns) * 100),
      collapseLabel: 'P(Systemic Cascade)',
      medianFinalMetric: Number(quantile(sortedSpill, 0.5).toFixed(1)),
      p10FinalMetric: Number(quantile(sortedSpill, 0.1).toFixed(1)),
      p90FinalMetric: Number(quantile(sortedSpill, 0.9).toFixed(1)),
      metricUnit: '% spillover',
      series,
    };
  }

  // Non-Equilibrium BEF
  const tMax = 60;
  const trajectories: number[][] = [];
  const finalSlopes: number[] = [];
  let inversions = 0;

  for (let r = 0; r < nRuns; r++) {
    const p: Record<string, number> = {
      climateVelocity: clamp((params.climateVelocity ?? 4.8) * (1 + sigma * 0.7 * nextNormal(rng)), 0.5, 10),
      thermalMismatch: clamp((params.thermalMismatch ?? 1.9) * (1 + sigma * 0.65 * nextNormal(rng)), 0.2, 4.5),
      priorityStrength: clamp((params.priorityStrength ?? 0.68) + sigma * 0.24 * nextNormal(rng), 0.05, 0.95),
      speciesRichness: clamp(Math.round((params.speciesRichness ?? 14) * (1 + sigma * 0.35 * nextNormal(rng))), 4, 24),
      extremeAnomaly: clamp((params.extremeAnomaly ?? 2.4) * (1 + sigma * 0.65 * nextNormal(rng)), 0.5, 5.0),
    };
    const res = runNonEqBefSimulation(p);
    trajectories.push(res.steps.map((s) => s.befSlope));
    finalSlopes.push(res.slopeInversionDepth);
    if (res.regimeState === 'Slope Inversion') inversions++;
  }

  const series: StochasticEnvelopePoint[] = [];
  for (let t = 0; t <= tMax; t++) {
    const col = trajectories.map((tr) => tr[t]).sort((a, b) => a - b);
    series.push({
      t,
      p10: Number(quantile(col, 0.1).toFixed(3)),
      p50: Number(quantile(col, 0.5).toFixed(3)),
      p90: Number(quantile(col, 0.9).toFixed(3)),
    });
  }

  const sortedSlopes = [...finalSlopes].sort((a, b) => a - b);
  return {
    nRuns,
    noiseSigma: sigma,
    collapseProbPct: Math.round((inversions / nRuns) * 100),
    collapseLabel: 'P(BEF Slope Inversion)',
    medianFinalMetric: Number(quantile(sortedSlopes, 0.5).toFixed(3)),
    p10FinalMetric: Number(quantile(sortedSlopes, 0.1).toFixed(3)),
    p90FinalMetric: Number(quantile(sortedSlopes, 0.9).toFixed(3)),
    metricUnit: 'min slope',
    series,
  };
}

/**
 * Unified ±15% local sensitivity Tornado elasticity computation across all 3 models.
 */
export function computeModelLocalSensitivity(
  modelId: ModelId,
  params: Record<string, number>
): SensitivityBarItem[] {
  if (modelId === 'eet-ar') {
    return computeLocalSensitivity(params);
  }

  const spec = NEE_MODELS[modelId];
  const evalMetric = (p: Record<string, number>): number => {
    if (modelId === 'telecoupling') {
      const res = runTelecouplingSimulation(p);
      // Higher integrity retention (0..1) = stabilizing
      return res.steps[res.steps.length - 1].totalIntegrity / 100;
    }
    const res = runNonEqBefSimulation(p);
    // Higher min BEF slope shifted to positive scale or final productivity ratio
    return res.finalProductivity / 200;
  };

  const baseVal = evalMetric(params);

  return spec.parameters
    .map((d) => {
      const val = params[d.key] ?? d.defaultValue;
      const span = Math.max((d.max - d.min) * 0.15, Math.abs(val) * 0.15);
      const lowVal = clamp(val - span, d.min, d.max);
      const highVal = clamp(val + span, d.min, d.max);
      const lowRatio = evalMetric({ ...params, [d.key]: lowVal });
      const highRatio = evalMetric({ ...params, [d.key]: highVal });
      const swing = Math.abs(highRatio - lowRatio);
      const relInputSpan = Math.max((highVal - lowVal) / Math.max(Math.abs(val), 0.05), 0.01);
      const elasticity = (highRatio - lowRatio) / Math.max(Math.abs(baseVal), 0.05) / relInputSpan;

      return {
        key: d.key,
        label: d.label,
        symbol: d.symbol,
        lowRatio: Number(lowRatio.toFixed(3)),
        highRatio: Number(highRatio.toFixed(3)),
        swing: Number(swing.toFixed(3)),
        elasticity: Number(elasticity.toFixed(2)),
      };
    })
    .sort((a, b) => b.swing - a.swing);
}

export interface GenericSweepRow {
  xVal: number;
  yVal: number;
  primaryMetric: number;
  secondaryMetric: string;
  tertiaryMetric: number;
  regime: string;
}

/**
 * Multi-model 2D parameter sweep engine for Telecoupling and Non-Eq BEF.
 */
export function runMultiModelSweep(
  modelId: Exclude<ModelId, 'eet-ar'>,
  xParam: string,
  yParam: string,
  xValues: number[],
  yValues: number[],
  baseParams: Record<string, number>
): GenericSweepRow[] {
  const rows: GenericSweepRow[] = [];
  for (const xv of xValues) {
    for (const yv of yValues) {
      const p = { ...baseParams, [xParam]: xv, [yParam]: yv };
      if (modelId === 'telecoupling') {
        const res = runTelecouplingSimulation(p);
        const last = res.steps[res.steps.length - 1];
        rows.push({
          xVal: Number(xv.toFixed(3)),
          yVal: Number(yv.toFixed(3)),
          primaryMetric: Number(res.spilloverSharePct.toFixed(1)),
          secondaryMetric: `${last.totalIntegrity.toFixed(1)}%`,
          tertiaryMetric: Number(res.peakTurnover.toFixed(3)),
          regime: res.regimeState,
        });
      } else {
        const res = runNonEqBefSimulation(p);
        rows.push({
          xVal: Number(xv.toFixed(3)),
          yVal: Number(yv.toFixed(3)),
          primaryMetric: Number(res.slopeInversionDepth.toFixed(3)),
          secondaryMetric: `${res.peakClimateDebt.toFixed(2)} °C`,
          tertiaryMetric: Number(res.finalProductivity.toFixed(1)),
          regime: res.regimeState,
        });
      }
    }
  }
  return rows;
}
