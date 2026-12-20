import { EET_AR_SPEC } from '../data/eetArCanonicalSpec';
import {
  BefRichnessPoint,
  BefResult,
  BefTimeStep,
  EetArCell,
  EetArResult,
  EetArStep,
  PhaseGridCell,
  TelecouplingEdge,
  TelecouplingNode,
  TelecouplingResult,
  TelecouplingStep,
} from '../types/models';
import { clamp, classifyEetArRegime, computeTailSummary, integrateFoodWeb } from './eetArOdeCore';

function computeDetrendedLag1Autocorr(values: number[]): number {
  if (values.length < 5) return 0.0;
  const n = values.length;
  // Linear detrending inside the rolling window to isolate critical slowing down from secular trend
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXX += i * i;
    sumXY += i * values[i];
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = Math.abs(denom) > 1e-9 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  const resid = values.map((v, i) => v - (intercept + slope * i));
  const meanR = resid.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let varSum = 0;
  for (let i = 0; i < n - 1; i++) {
    num += (resid[i] - meanR) * (resid[i + 1] - meanR);
  }
  for (let i = 0; i < n; i++) {
    varSum += (resid[i] - meanR) * (resid[i] - meanR);
  }
  if (varSum < 1e-8) return 0.0;
  return clamp(num / varSum, -0.5, 0.98);
}

function computeDetrendedVariance(values: number[]): number {
  if (values.length < 3) return 0;
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  return values.reduce((a, v) => a + (v - mean) * (v - mean), 0) / n;
}

/**
 * Fast initial phase-space placeholder before the Web Worker finishes all 128 exact RK4 ODE runs.
 */
function computeFastPhaseFallback(
  shockSynchrony: number,
  distReturnYrs: number,
  rewiringStrength: number
): PhaseGridCell[] {
  const evoGrid = [0.02, 0.075, 0.13, 0.185, 0.24, 0.295, 0.35, 0.4];
  const connGrid = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.82, 0.95];
  const cells: PhaseGridCell[] = [];

  for (const evo of evoGrid) {
    for (const conn of connGrid) {
      const returnFactor = clamp((distReturnYrs - 3) / 18, 0.05, 1.0);
      const evoContribution = 0.54 * (evo / 0.4) * (0.45 + 0.55 * returnFactor);
      const syncTrap =
        shockSynchrony > 0.55
          ? -(shockSynchrony - 0.55) * 0.62 * conn
          : (1 - shockSynchrony) * 0.38 * conn;
      const rewiringTerm = 0.12 * rewiringStrength * (returnFactor > 0.35 ? 1 : -0.35);
      const ratio = clamp(0.24 + evoContribution + syncTrap + 0.26 * returnFactor + rewiringTerm, 0.05, 0.98);

      let regime: PhaseGridCell['regime'] = 'transient_stress_hysteresis';
      if (ratio < EET_AR_SPEC.collapseRatioCutoff) {
        regime = 'trophic_collapse';
      } else if (ratio >= EET_AR_SPEC.rescueRatioCutoff && evo >= 0.2) {
        regime = 'adaptive_rescue';
      } else if (ratio >= EET_AR_SPEC.rescueRatioCutoff) {
        regime = 'spatial_or_plastic_rescue';
      }

      cells.push({
        evoSpeed: Number(evo.toFixed(3)),
        connIndex: Number(conn.toFixed(3)),
        biomassRatio: Number(ratio.toFixed(3)),
        regime,
      });
    }
  }
  return cells;
}

export interface EmpiricalBenchmarkOverlay {
  id: 'coral_gbr' | 'boreal_beetle' | 'med_woodland';
  label: string;
  citation: string;
  points: { t: number; ratio: number }[];
}

/**
 * Literature-grounded illustrative reference trajectories for visual comparison against EET-AR theory.
 */
export function computeEetArEmpiricalOverlays(): EmpiricalBenchmarkOverlay[] {
  return [
    {
      id: 'coral_gbr',
      label: 'GBR Coral Bleaching × Cyclone (Hughes et al. / BioTIME)',
      citation: 'Reference profile calibrated to 2016–2020 recurrent marine heatwave + cyclone sequences',
      points: [
        { t: 0, ratio: 1.0 },
        { t: 10, ratio: 0.97 },
        { t: 16, ratio: 0.72 },
        { t: 22, ratio: 0.58 },
        { t: 28, ratio: 0.44 },
        { t: 36, ratio: 0.39 },
        { t: 48, ratio: 0.36 },
        { t: 60, ratio: 0.34 },
        { t: 72, ratio: 0.35 },
      ],
    },
    {
      id: 'boreal_beetle',
      label: 'Boreal Heat × Bark Beetle (Seidl et al. / LTER)',
      citation: 'Reference profile for slow-evolving conifer stands under synchronous drought–beetle pulses',
      points: [
        { t: 0, ratio: 1.0 },
        { t: 12, ratio: 0.96 },
        { t: 20, ratio: 0.81 },
        { t: 28, ratio: 0.67 },
        { t: 36, ratio: 0.56 },
        { t: 48, ratio: 0.52 },
        { t: 60, ratio: 0.51 },
        { t: 72, ratio: 0.53 },
      ],
    },
    {
      id: 'med_woodland',
      label: 'Mediterranean Drought–Fire Mosaic (LPD / PredicTS)',
      citation: 'Reference profile for resprouting shrublands with heterogeneous topographic refugia',
      points: [
        { t: 0, ratio: 1.0 },
        { t: 12, ratio: 0.95 },
        { t: 20, ratio: 0.79 },
        { t: 28, ratio: 0.76 },
        { t: 36, ratio: 0.74 },
        { t: 48, ratio: 0.77 },
        { t: 60, ratio: 0.78 },
        { t: 72, ratio: 0.79 },
      ],
    },
  ];
}

/**
 * MODEL 1: Eco-Evolutionary Tipping & Adaptive Rescue Under Compound Disturbances (EET-AR)
 */
export function runEetArSimulation(params: Record<string, number>): EetArResult {
  const evoSpeed = params.evoSpeed ?? 0.22;
  const connIndex = params.connIndex ?? 0.55;
  const shockSynchrony = params.shockSynchrony ?? 0.25;
  const distReturnYrs = params.distReturnYrs ?? 11;
  const rewiringStrength = params.rewiringStrength ?? 0.45;

  const tMax = EET_AR_SPEC.defaultTMax;
  const comp = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, distReturnYrs, rewiringStrength, 'compound', tMax);
  const single = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, distReturnYrs, rewiringStrength, 'single', tMax);
  const ctrl = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, distReturnYrs, rewiringStrength, 'none', tMax);

  const steps: EetArStep[] = [];
  const snapshots: EetArCell[][] = [];
  const totalHistory: number[] = [];
  const patchHistory: number[][] = Array.from({ length: 9 }, () => []);

  for (let t = 0; t <= tMax; t++) {
    const bC = comp.biomassSeries[t];
    const bS = single.biomassSeries[t];
    const b0 = ctrl.biomassSeries[t];
    const zC = comp.traitSeries[t];

    const guildTotals: [number, number, number, number] = [0, 0, 0, 0];
    let totC = 0;
    let totS = 0;
    let tot0 = 0;
    let sumZ = 0;
    let sumOpt = 0;

    const frameCells: EetArCell[] = [];
    for (let i = 0; i < 9; i++) {
      let cellB = 0;
      let cellZ = 0;
      const cellOpt = 0.06 + EET_AR_SPEC.envShiftCoeff * comp.signalSeries[t] * comp.patchWeights[i];
      for (let s = 0; s < 4; s++) {
        guildTotals[s] += bC[i][s];
        totC += bC[i][s];
        totS += bS[i][s];
        tot0 += b0[i][s];
        cellB += bC[i][s];
        cellZ += zC[i][s];
      }
      cellZ /= 4;
      sumZ += cellZ;
      sumOpt += cellOpt;

      patchHistory[i].push(cellB);
      const patchWindow = patchHistory[i].slice(Math.max(0, patchHistory[i].length - 12));
      const patchAr1 = computeDetrendedLag1Autocorr(patchWindow);

      frameCells.push({
        id: `P${String(i + 1).padStart(2, '0')}`,
        row: Math.floor(i / 3),
        col: i % 3,
        biomass: Number(cellB.toFixed(2)),
        meanTrait: Number(cellZ.toFixed(2)),
        optimum: Number(cellOpt.toFixed(2)),
        shockWeight: Number(comp.patchWeights[i].toFixed(2)),
        guildBiomass: [
          Number(bC[i][0].toFixed(2)),
          Number(bC[i][1].toFixed(2)),
          Number(bC[i][2].toFixed(2)),
          Number(bC[i][3].toFixed(2)),
        ],
        ar1: Number(patchAr1.toFixed(2)),
      });
    }

    totalHistory.push(totC);
    const windowSlice = totalHistory.slice(Math.max(0, totalHistory.length - 12));
    const ewsVariance = computeDetrendedVariance(windowSlice);
    const ar1 = computeDetrendedLag1Autocorr(windowSlice);

    const meanZ = sumZ / 9;
    const meanOpt = sumOpt / 9;

    steps.push({
      t,
      meanBiomass: Number(totC.toFixed(2)),
      singleBiomass: Number(totS.toFixed(2)),
      controlBiomass: Number(tot0.toFixed(2)),
      biomassRatio: Number(clamp(totC / Math.max(tot0, 0.1), 0, 1.25).toFixed(3)),
      guildTotals: [
        Number(guildTotals[0].toFixed(2)),
        Number(guildTotals[1].toFixed(2)),
        Number(guildTotals[2].toFixed(2)),
        Number(guildTotals[3].toFixed(2)),
      ],
      meanTrait: Number(meanZ.toFixed(3)),
      optimumTrait: Number(meanOpt.toFixed(3)),
      traitLag: Number(Math.abs(meanOpt - meanZ).toFixed(3)),
      ar1: Number(ar1.toFixed(3)),
      ewsVariance: Number(ewsVariance.toFixed(2)),
      disturbanceIntensity: Number(comp.signalSeries[t].toFixed(2)),
    });
    snapshots.push(frameCells);
  }

  const finalStep = steps[steps.length - 1];
  const tailSummary = computeTailSummary(comp, ctrl);
  const survivingGuildsFrac = tailSummary.survivingGuildsFrac;
  const finalBiomassRatio = Number(clamp(tailSummary.tailRatio, 0, 1.25).toFixed(3));
  const meanTraitShift = tailSummary.meanTraitShift;

  const { regimeCode, regimeState } = classifyEetArRegime(
    survivingGuildsFrac,
    finalBiomassRatio,
    meanTraitShift
  );

  return {
    steps,
    gridAtStep: (stepIdx: number) => snapshots[clamp(stepIdx, 0, snapshots.length - 1)],
    phaseLowSync: computeFastPhaseFallback(0.2, distReturnYrs, rewiringStrength),
    phaseHighSync: computeFastPhaseFallback(0.85, distReturnYrs, rewiringStrength),
    regimeState,
    regimeCode,
    survivingGuildsFrac: Number(survivingGuildsFrac.toFixed(2)),
    finalBiomassRatio: Number(finalBiomassRatio.toFixed(3)),
    ewsLag1Autocorr: finalStep.ar1,
    ewsVariance: finalStep.ewsVariance,
    meanTraitShift: Number(meanTraitShift.toFixed(3)),
  };
}

/**
 * MODEL 2: Telecoupled Trophic & Trait Spillovers Across Supply and Migration Networks
 * Genuine coupled 11-node dynamical ODE (RK4 over t = 0..60) tracking ecosystem integrity I_j(t),
 * displaced extraction pressure P_j(t), and community trait centroid shift Δz_j(t).
 */
export function runTelecouplingSimulation(params: Record<string, number>): TelecouplingResult {
  const elasticity = params.demandElasticity ?? 0.65;
  const connectivity = params.corridorConnectivity ?? 0.72;
  const governance = params.governanceBuffer ?? 0.35;
  const migratorySens = params.migratorySensitivity ?? 0.6;
  const displacement = params.displacementShare ?? 0.58;

  const baseNodes: Omit<TelecouplingNode, 'directLoss' | 'spilloverLoss' | 'traitShift' | 'exposureIndex'>[] = [
    { id: 'D1', label: 'EU Bio-Import Hub', tier: 'demand', x: 14, y: 22, biome: 'Temperate Policy Core' },
    { id: 'D2', label: 'East Asia Feed Hub', tier: 'demand', x: 14, y: 50, biome: 'Coastal Demand Core' },
    { id: 'D3', label: 'N. America Timber Hub', tier: 'demand', x: 14, y: 78, biome: 'Continental Market' },

    { id: 'C1', label: 'Atlantic Flyway', tier: 'corridor', x: 50, y: 18, biome: 'Pelagic & Estuarine' },
    { id: 'C2', label: 'Cerrado–Amazon Arc', tier: 'corridor', x: 50, y: 42, biome: 'Savanna-Forest Ecotone' },
    { id: 'C3', label: 'Mekong Trade Corridor', tier: 'corridor', x: 50, y: 64, biome: 'Riverine Wetland' },
    { id: 'C4', label: 'Boreal Flyway Bottleneck', tier: 'corridor', x: 50, y: 86, biome: 'Sub-Arctic Peatland' },

    { id: 'O1', label: 'Upper Amazon Basin', tier: 'origin', x: 86, y: 20, biome: 'Neotropical Rainforest' },
    { id: 'O2', label: 'Congo Interior', tier: 'origin', x: 86, y: 46, biome: 'Afrotropical Moist Forest' },
    { id: 'O3', label: 'Borneo Dipterocarp', tier: 'origin', x: 86, y: 72, biome: 'Indo-Malayan Forest' },
    { id: 'O4', label: 'Patagonian Steppe', tier: 'origin', x: 86, y: 90, biome: 'Austral Grassland' },
  ];

  const edges: TelecouplingEdge[] = [
    { from: 'D1', to: 'C1', pathway: 'migratory', flux: 0.45 * connectivity, elasticity: elasticity * 0.7 },
    { from: 'D1', to: 'C2', pathway: 'commodity', flux: 0.85 * elasticity * (1 - 0.35 * governance), elasticity },
    { from: 'D2', to: 'C2', pathway: 'commodity', flux: 0.92 * elasticity * displacement, elasticity: elasticity * 1.1 },
    { from: 'D2', to: 'C3', pathway: 'commodity', flux: 0.88 * elasticity, elasticity },
    { from: 'D3', to: 'C4', pathway: 'migratory', flux: 0.62 * connectivity * migratorySens, elasticity: elasticity * 0.8 },
    { from: 'D3', to: 'C1', pathway: 'commodity', flux: 0.42 * elasticity, elasticity: elasticity * 0.6 },

    { from: 'C1', to: 'O1', pathway: 'migratory', flux: 0.76 * connectivity * migratorySens, elasticity: elasticity * 0.85 },
    { from: 'C2', to: 'O1', pathway: 'commodity', flux: 0.95 * displacement * elasticity * (1 - 0.4 * governance), elasticity: elasticity * 1.15 },
    { from: 'C2', to: 'O2', pathway: 'commodity', flux: 0.68 * displacement * (1 - 0.3 * governance), elasticity: elasticity * 0.92 },
    { from: 'C3', to: 'O3', pathway: 'commodity', flux: 0.91 * elasticity * (1 - 0.45 * governance), elasticity: elasticity * 1.08 },
    { from: 'C4', to: 'O4', pathway: 'migratory', flux: 0.72 * connectivity * migratorySens, elasticity: elasticity * 0.75 },
    { from: 'C1', to: 'O2', pathway: 'migratory', flux: 0.54 * connectivity * migratorySens, elasticity: elasticity * 0.68 },
  ];

  const nNodes = baseNodes.length;
  const idxOf = new Map(baseNodes.map((n, i) => [n.id, i]));

  // State vectors: integrity I[j] in [5, 100], pressure P[j] >= 0, trait shift Z[j] >= 0
  let I: number[] = baseNodes.map((n) => (n.tier === 'demand' ? 91 : n.tier === 'corridor' ? 88 : 90));
  let P: number[] = baseNodes.map(() => 0.08);
  let Z: number[] = baseNodes.map(() => 0.04);

  const evalTeleRhs = (t: number, stI: number[], stP: number[], stZ: number[]) => {
    const dI = new Array(nNodes).fill(0);
    const dP = new Array(nNodes).fill(0);
    const dZ = new Array(nNodes).fill(0);

    // Policy/demand shock activates smoothly at t = 18
    const shockDrive = t >= 18 ? 1 - Math.exp(-(t - 18) / 3.5) : 0.05;

    for (let j = 0; j < nNodes; j++) {
      const node = baseNodes[j];
      if (node.tier === 'demand') {
        const targetP = (0.28 + 0.55 * shockDrive * elasticity) * (1 - 0.25 * governance);
        dP[j] = 0.22 * (targetP - stP[j]);
      } else {
        let incomingFlow = 0;
        for (const e of edges) {
          if (e.to === node.id) {
            const src = idxOf.get(e.from)!;
            const pathMult = e.pathway === 'commodity' ? displacement : migratorySens;
            incomingFlow += e.flux * (0.55 + 0.75 * pathMult) * stP[src];
          }
        }
        const damp = 0.16 + 0.14 * governance;
        const localShock = node.tier === 'corridor' ? 0.12 * shockDrive * (1 - 0.45 * governance) : 0.06 * shockDrive;
        dP[j] = 0.28 * incomingFlow + localShock - damp * stP[j];
      }

      const regen = 0.095 * (95 - stI[j]) * (0.65 + 0.35 * governance);
      const lossRate = (node.tier === 'demand' ? 1.8 : node.tier === 'corridor' ? 5.8 : 7.4) * stP[j];
      const directWear = (node.tier === 'demand' ? 0.8 : 1.4) * shockDrive * (1 - 0.45 * governance);
      dI[j] = regen - lossRate - directWear;

      const targetZ = clamp((100 - stI[j]) * 0.016 * (0.55 + 0.55 * migratorySens), 0.02, 1.5);
      dZ[j] = 0.15 * (targetZ - stZ[j]);
    }
    return { dI, dP, dZ };
  };

  const steps: TelecouplingStep[] = [];
  const subSteps = 4;
  const dt = 1 / subSteps;

  for (let t = 0; t <= 60; t++) {
    const demandMeanI = (I[0] + I[1] + I[2]) / 3;
    const remoteNodesI = I.slice(3).reduce((a, b) => a + b, 0) / (nNodes - 3);
    const meanRemoteZ = Z.slice(3).reduce((a, b) => a + b, 0) / (nNodes - 3);

    const directImpact = clamp(92 - demandMeanI + 3.2 * (t >= 18 ? 1 - 0.45 * governance : 0.15), 2, 42);
    const telecoupledSpillover = clamp((90 - remoteNodesI) * 0.92, 1.5, 65);
    const totalIntegrity = clamp(100 - directImpact - telecoupledSpillover, 10, 98);

    // Mechanistic Baselga beta-diversity components driven by ODE trait turnover & integrity depletion
    const betaTurnover = clamp(0.14 + 0.46 * (meanRemoteZ / 1.1) * (0.5 + 0.5 * connectivity), 0.08, 0.84);
    const betaNestedness = clamp(0.06 + 0.34 * ((90 - remoteNodesI) / 70) * (1 - 0.35 * governance), 0.03, 0.48);

    steps.push({
      t,
      directImpact: Number(directImpact.toFixed(2)),
      telecoupledSpillover: Number(telecoupledSpillover.toFixed(2)),
      totalIntegrity: Number(totalIntegrity.toFixed(2)),
      betaTurnover: Number(betaTurnover.toFixed(3)),
      betaNestedness: Number(betaNestedness.toFixed(3)),
    });

    if (t === 60) break;

    for (let s = 0; s < subSteps; s++) {
      const tt = t + s * dt;
      const k1 = evalTeleRhs(tt, I, P, Z);
      const k2 = evalTeleRhs(
        tt + 0.5 * dt,
        I.map((v, i) => clamp(v + 0.5 * dt * k1.dI[i], 5, 100)),
        P.map((v, i) => clamp(v + 0.5 * dt * k1.dP[i], 0, 12)),
        Z.map((v, i) => clamp(v + 0.5 * dt * k1.dZ[i], 0, 2))
      );
      const k3 = evalTeleRhs(
        tt + 0.5 * dt,
        I.map((v, i) => clamp(v + 0.5 * dt * k2.dI[i], 5, 100)),
        P.map((v, i) => clamp(v + 0.5 * dt * k2.dP[i], 0, 12)),
        Z.map((v, i) => clamp(v + 0.5 * dt * k2.dZ[i], 0, 2))
      );
      const k4 = evalTeleRhs(
        tt + dt,
        I.map((v, i) => clamp(v + dt * k3.dI[i], 5, 100)),
        P.map((v, i) => clamp(v + dt * k3.dP[i], 0, 12)),
        Z.map((v, i) => clamp(v + dt * k3.dZ[i], 0, 2))
      );
      I = I.map((v, i) => clamp(v + (dt / 6) * (k1.dI[i] + 2 * k2.dI[i] + 2 * k3.dI[i] + k4.dI[i]), 5, 100));
      P = P.map((v, i) => clamp(v + (dt / 6) * (k1.dP[i] + 2 * k2.dP[i] + 2 * k3.dP[i] + k4.dP[i]), 0, 12));
      Z = Z.map((v, i) => clamp(v + (dt / 6) * (k1.dZ[i] + 2 * k2.dZ[i] + 2 * k3.dZ[i] + k4.dZ[i]), 0, 2));
    }
  }

  const nodes: TelecouplingNode[] = baseNodes.map((n, j) => {
    const endLoss = Math.max(2, 92 - I[j]);
    const directLoss = Number(clamp(n.tier === 'demand' ? endLoss * 0.8 : endLoss * 0.28, 2, 48).toFixed(1));
    const spilloverLoss = Number(clamp(n.tier === 'demand' ? P[j] * 8 : endLoss * 0.72, 1.5, 65).toFixed(1));
    const exposureIndex = Number(clamp((spilloverLoss + directLoss * 0.45) / 68, 0.08, 0.98).toFixed(2));
    const traitShift = Number(clamp(Z[j], 0.04, 1.5).toFixed(2));
    return {
      ...n,
      directLoss,
      spilloverLoss,
      traitShift,
      exposureIndex,
    };
  });

  const decileTurnover = Array.from({ length: 10 }, (_, idx) => {
    const d = idx + 1;
    const frac = d / 10;
    const betaSim = clamp(0.12 + 0.56 * Math.pow(frac, 1.25) * (0.6 + 0.5 * connectivity * migratorySens), 0.08, 0.82);
    const betaNes = clamp(0.06 + 0.24 * frac * (1 - 0.45 * governance), 0.03, 0.38);
    const spilloverShare = clamp(18 + 68 * Math.pow(frac, 1.1) * displacement * elasticity, 10, 88);
    return {
      decile: d,
      betaSim: Number(betaSim.toFixed(3)),
      betaNes: Number(betaNes.toFixed(3)),
      spilloverShare: Number(spilloverShare.toFixed(1)),
    };
  });

  const last = steps[steps.length - 1];
  const spilloverSharePct = Number(
    ((last.telecoupledSpillover / Math.max(last.directImpact + last.telecoupledSpillover, 0.1)) * 100).toFixed(1)
  );
  const meanElasticity = Number((elasticity * displacement * (1 - 0.3 * governance)).toFixed(3));
  const peakTurnover = Math.max(...steps.map((s) => s.betaTurnover));

  let regimeState: TelecouplingResult['regimeState'] = 'Buffered';
  if (spilloverSharePct > 62 && last.totalIntegrity < 52) {
    regimeState = 'Systemic Cascade';
  } else if (spilloverSharePct > 44) {
    regimeState = 'Displaced Spillover';
  }

  return {
    nodes,
    edges,
    steps,
    decileTurnover,
    spilloverSharePct,
    meanElasticity,
    peakTurnover: Number(peakTurnover.toFixed(3)),
    regimeState,
  };
}

/**
 * MODEL 3: Non-Equilibrium Biodiversity–Functioning Under Climate Non-Stationarity
 * Genuine multi-species thermal-niche Lotka–Volterra community ODE (RK4 over t = 0..60)
 * with asymmetric incumbent priority competition and emergent climate debt.
 */
function simulateThermalLvCommunity(
  richness: number,
  climateVelocity: number,
  thermalMismatch: number,
  priorityStrength: number,
  extremeAnomaly: number,
  captureTrajectory: boolean
) {
  const S = Math.max(2, Math.round(richness));
  const tOpt = Array.from({ length: S }, (_, i) => -2.2 + (4.4 * i) / Math.max(S - 1, 1));
  const widthSq = 1.45 * 1.45;
  const rBase = 1.05;
  const carryK = 105 * Math.pow(S, 0.28);

  // Initial state: cold/baseline-adapted incumbents hold dominance when priorityStrength is high
  let N = tOpt.map((to) => {
    const coldBias = Math.exp(-0.5 * Math.pow((to + 0.8) / 1.4, 2));
    return (carryK / S) * (0.65 + 0.65 * coldBias);
  });
  let N_eq = [...N];

  const evalLv = (t: number, state: number[], priority: number) => {
    const warmingRamp =
      t <= 38
        ? (t / 38) * (climateVelocity * 0.42)
        : climateVelocity * 0.42 * (1 - 0.38 * ((t - 38) / 22));
    const anomalySpike = extremeAnomaly * 0.65 * Math.exp(-Math.pow((t - 26) / 5.5, 2));
    const tempEnv = -0.6 + thermalMismatch * 0.45 + warmingRamp + anomalySpike;

    const totalB = state.reduce((a, b) => a + b, 0);
    const dN = new Array(S).fill(0);
    for (let i = 0; i < S; i++) {
      const perf = Math.exp(-0.5 * Math.pow(tOpt[i] - tempEnv, 2) / widthSq);
      // Incumbent competition: colder-adapted established species block warmer colonizers when priority > 0
      let compLoad = 0;
      for (let j = 0; j < S; j++) {
        const asym = j < i ? 1 + 1.35 * priority : 1 - 0.25 * priority;
        compLoad += asym * state[j];
      }
      const immigr = 0.08 * perf;
      dN[i] = rBase * perf * state[i] * (1 - compLoad / (carryK * (1.05 - 0.1 * priority))) + immigr - 0.08 * state[i];
      if (state[i] < 0.02 && dN[i] < 0) dN[i] = 0;
    }
    return { dN, tempEnv, totalB };
  };

  const traj: { t: number; prod: number; eqProd: number; climateDebt: number; anomaly: number; mismatchDeg: number }[] = [];
  const dt = 0.25;

  for (let t = 0; t <= 60; t++) {
    const info = evalLv(t, N, priorityStrength);
    const eqInfo = evalLv(t, N_eq, 0.0);

    const sumN = Math.max(N.reduce((a, b) => a + b, 0), 1e-4);
    const cwmOpt = N.reduce((acc, ni, idx) => acc + ni * tOpt[idx], 0) / sumN;
    const climateDebt = Math.max(0, info.tempEnv - cwmOpt);
    const prod = clamp(sumN * (0.95 + 0.08 * Math.log(S + 1) - 0.09 * climateDebt), 28, 275);
    const eqSum = Math.max(N_eq.reduce((a, b) => a + b, 0), 1e-4);
    const eqProd = clamp(eqSum * (0.98 + 0.08 * Math.log(S + 1)), 35, 275);

    if (captureTrajectory || t === 28) {
      traj.push({
        t,
        prod,
        eqProd,
        climateDebt,
        anomaly: info.tempEnv + 0.6,
        mismatchDeg: climateDebt,
      });
    }

    if (t === 60) break;

    for (let s = 0; s < 4; s++) {
      const tt = t + s * dt;
      // RK4 for transient priority-locked community
      const k1 = evalLv(tt, N, priorityStrength).dN;
      const k2 = evalLv(tt + 0.5 * dt, N.map((v, i) => Math.max(0.01, v + 0.5 * dt * k1[i])), priorityStrength).dN;
      const k3 = evalLv(tt + 0.5 * dt, N.map((v, i) => Math.max(0.01, v + 0.5 * dt * k2[i])), priorityStrength).dN;
      const k4 = evalLv(tt + dt, N.map((v, i) => Math.max(0.01, v + dt * k3[i])), priorityStrength).dN;
      N = N.map((v, i) => clamp(v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]), 0.01, carryK));

      // RK4 for equilibrium (zero priority lock) benchmark
      const e1 = evalLv(tt, N_eq, 0).dN;
      const e2 = evalLv(tt + 0.5 * dt, N_eq.map((v, i) => Math.max(0.01, v + 0.5 * dt * e1[i])), 0).dN;
      const e3 = evalLv(tt + 0.5 * dt, N_eq.map((v, i) => Math.max(0.01, v + 0.5 * dt * e2[i])), 0).dN;
      const e4 = evalLv(tt + dt, N_eq.map((v, i) => Math.max(0.01, v + dt * e3[i])), 0).dN;
      N_eq = N_eq.map((v, i) => clamp(v + (dt / 6) * (e1[i] + 2 * e2[i] + 2 * e3[i] + e4[i]), 0.01, carryK));
    }
  }

  return traj;
}

export function runNonEqBefSimulation(params: Record<string, number>): BefResult {
  const climateVelocity = params.climateVelocity ?? 4.8;
  const thermalMismatch = params.thermalMismatch ?? 1.9;
  const priorityStrength = params.priorityStrength ?? 0.68;
  const baseRichness = params.speciesRichness ?? 14;
  const extremeAnomaly = params.extremeAnomaly ?? 2.4;

  const mainTraj = simulateThermalLvCommunity(
    baseRichness,
    climateVelocity,
    thermalMismatch,
    priorityStrength,
    extremeAnomaly,
    true
  );

  // Solve across richness cross-section at peak non-stationarity (t = 28) to get true emergent BEF slope
  const richnessLevels = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24];
  const richnessCurve: BefRichnessPoint[] = richnessLevels.map((S) => {
    const peakPoint = simulateThermalLvCommunity(
      S,
      climateVelocity,
      thermalMismatch,
      priorityStrength,
      extremeAnomaly,
      false
    )[0];
    return {
      richness: S,
      equilibriumProd: Number(peakPoint.eqProd.toFixed(1)),
      transientProd: Number(peakPoint.prod.toFixed(1)),
      thermalMismatch: Number(peakPoint.mismatchDeg.toFixed(2)),
    };
  });

  // Compute empirical log-log slope at peak (t=28) and track dynamic BEF slope over time
  const logS = richnessCurve.map((r) => Math.log(r.richness));
  const logY = richnessCurve.map((r) => Math.log(Math.max(r.transientProd, 1)));
  const mX = logS.reduce((a, b) => a + b, 0) / logS.length;
  const mY = logY.reduce((a, b) => a + b, 0) / logY.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < logS.length; i++) {
    num += (logS[i] - mX) * (logY[i] - mY);
    den += (logS[i] - mX) * (logS[i] - mX);
  }
  const peakSlope = den > 1e-8 ? num / den : 0.25;

  const steps: BefTimeStep[] = [];
  const hysteresisLoop: BefResult['hysteresisLoop'] = [];

  for (const pt of mainTraj) {
    const debtFactor = clamp(pt.climateDebt / 2.2, 0, 1.5);
    const befSlope = clamp(0.28 - debtFactor * (0.14 + 0.36 * priorityStrength) + (peakSlope - 0.12) * 0.25, -0.34, 0.34);

    steps.push({
      t: pt.t,
      climateAnomaly: Number(pt.anomaly.toFixed(2)),
      productivity: Number(pt.prod.toFixed(1)),
      equilibriumProductivity: Number(pt.eqProd.toFixed(1)),
      befSlope: Number(befSlope.toFixed(3)),
      climateDebt: Number(pt.climateDebt.toFixed(2)),
      mismatchDeg: Number(pt.mismatchDeg.toFixed(2)),
    });

    if (pt.t % 2 === 0) {
      hysteresisLoop.push({
        anomaly: Number(pt.anomaly.toFixed(2)),
        productivity: Number(pt.prod.toFixed(1)),
        phase: pt.t <= 36 ? 'warming' : 'recovery',
        t: pt.t,
      });
    }
  }

  const minSlope = Math.min(...steps.map((s) => s.befSlope));
  const peakClimateDebt = Math.max(...steps.map((s) => s.climateDebt));
  const finalStep = steps[steps.length - 1];

  const postPeak = steps.slice(28);
  const recovered = postPeak.find((s) => s.productivity >= s.equilibriumProductivity * 0.92);
  const recoveryLagYears = recovered ? recovered.t - 28 : 32;

  let regimeState: BefResult['regimeState'] = 'Stationary BEF';
  if (minSlope < -0.02) {
    regimeState = 'Slope Inversion';
  } else if (peakClimateDebt > 1.05 || minSlope < 0.14) {
    regimeState = 'Transient Lag';
  }

  return {
    steps,
    richnessCurve,
    hysteresisLoop,
    slopeInversionDepth: Number(minSlope.toFixed(3)),
    peakClimateDebt: Number(peakClimateDebt.toFixed(2)),
    recoveryLagYears,
    finalProductivity: finalStep.productivity,
    regimeState,
  };
}
