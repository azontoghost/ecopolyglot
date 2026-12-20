import { buildDeterministicInitialState, EET_AR_SPEC } from '../data/eetArCanonicalSpec';
import { EetArResult, PhaseGridCell, SensitivityBarItem } from '../types/models';

export interface HysteresisPoint {
  returnYrs: number;
  direction: 'forward' | 'backward';
  biomassRatio: number;
  survivingGuildsFrac: number;
  meanTrait: number;
}

export interface AblationTrajectories {
  noEvolution: number[];
  staticWeb: number[];
  shuffledNull: number[];
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function buildConnectivity(nPatches: number, connIndex: number, shockSynchrony: number) {
  const side = Math.ceil(Math.sqrt(nPatches));
  const coords = Array.from({ length: nPatches }, (_, i) => [Math.floor(i / side), i % side]);
  const cIdx = clamp(connIndex, 0, 1);
  const decayLen = 0.65 + 2.2 * cIdx;

  const connMat: number[][] = Array.from({ length: nPatches }, () => new Array(nPatches).fill(0));
  for (let i = 0; i < nPatches; i++) {
    let rowSum = 0;
    for (let p = 0; p < nPatches; p++) {
      if (i === p) continue;
      const d = Math.hypot(coords[i][0] - coords[p][0], coords[i][1] - coords[p][1]);
      const w = Math.exp(-d / decayLen);
      connMat[i][p] = w;
      rowSum += w;
    }
    if (rowSum > 0) {
      for (let p = 0; p < nPatches; p++) {
        connMat[i][p] = (connMat[i][p] / rowSum) * cIdx;
      }
    }
  }

  const sync = clamp(shockSynchrony, 0, 1);
  const patchWeights: number[] = [];
  for (let i = 0; i < nPatches; i++) {
    const raw = EET_AR_SPEC.rawPatchWeights[i % EET_AR_SPEC.rawPatchWeights.length];
    patchWeights.push(sync * EET_AR_SPEC.syncWeightBase + (1 - sync) * raw);
  }
  return { connMat, patchWeights };
}

export function forcingAtTime(
  t: number,
  distReturnYrs: number,
  patchWeights: number[],
  mode: 'none' | 'single' | 'compound' | 'shuffled'
): { env: number[]; mort: number[]; meanSignal: number } {
  const n = patchWeights.length;
  if (mode === 'none' || distReturnYrs <= 0 || t < EET_AR_SPEC.burnIn) {
    return { env: new Array(n).fill(0), mort: new Array(n).fill(0), meanSignal: 0 };
  }
  const dtc = (t - EET_AR_SPEC.burnIn) % distReturnYrs;
  const c1 = Math.min(1.4, 0.35 * distReturnYrs);
  const sigma = EET_AR_SPEC.pulseSigmaYrs;
  const p1 = Math.exp(-Math.pow((dtc - c1) / sigma, 2));
  const secular = EET_AR_SPEC.secularTrendSlope * (t - EET_AR_SPEC.burnIn);

  let envSig = secular;
  let mortSig = 0;
  if (mode === 'single') {
    envSig += EET_AR_SPEC.singleEnvAmp * p1;
    mortSig = EET_AR_SPEC.singleMortAmp * p1;
  } else if (mode === 'shuffled') {
    const c2s = Math.min(distReturnYrs - 0.8, Math.max(c1 + 2.2, 0.68 * distReturnYrs));
    const p2Sep = Math.exp(-Math.pow((dtc - c2s) / sigma, 2));
    envSig += EET_AR_SPEC.singleEnvAmp * p1 + EET_AR_SPEC.secondEnvAmp * p2Sep;
    mortSig = EET_AR_SPEC.singleMortAmp * p1 + EET_AR_SPEC.secondMortAmp * p2Sep;
  } else {
    const c2 = Math.min(distReturnYrs - 0.5, c1 + 0.75);
    const p2 = Math.exp(-Math.pow((dtc - c2) / sigma, 2));
    const overlap = p1 * p2;
    envSig +=
      EET_AR_SPEC.singleEnvAmp * p1 +
      EET_AR_SPEC.secondEnvAmp * p2 +
      EET_AR_SPEC.compoundEnvBoost * overlap;
    mortSig =
      EET_AR_SPEC.singleMortAmp * p1 +
      EET_AR_SPEC.secondMortAmp * p2 +
      EET_AR_SPEC.compoundMortBoost * overlap;
  }

  return {
    env: patchWeights.map((pw) => envSig * pw),
    mort: patchWeights.map((pw) => mortSig * pw),
    meanSignal: envSig,
  };
}

const INV_VAR = EET_AR_SPEC.traitWidth.map((w) => 1 / (w * w));

export function evalEetArRhs(
  t: number,
  B: number[][],
  Z: number[][],
  evoSpeed: number,
  connIndex: number,
  shockSynchrony: number,
  distReturnYrs: number,
  rewiringStrength: number,
  connMat: number[][],
  patchWeights: number[],
  mode: 'none' | 'single' | 'compound' | 'shuffled'
): { dB: number[][]; dZ: number[][] } {
  const nP = EET_AR_SPEC.nPatches;
  const nS = EET_AR_SPEC.nSpecies;
  const { env, mort } = forcingAtTime(t, distReturnYrs, patchWeights, mode);
  const cIdx = clamp(connIndex, 0, 1);
  const sync = clamp(shockSynchrony, 0, 1);

  const dB = Array.from({ length: nP }, () => new Array(nS).fill(0));
  const dZ = Array.from({ length: nP }, () => new Array(nS).fill(0));

  for (let i = 0; i < nP; i++) {
    const envMatch = new Array(nS);
    const diffZ = new Array(nS);
    for (let s = 0; s < nS; s++) {
      const zOptLocal = EET_AR_SPEC.zOptBase[s] + EET_AR_SPEC.envShiftCoeff * env[i];
      diffZ[s] = Z[i][s] - zOptLocal;
      envMatch[s] =
        EET_AR_SPEC.envMatchFloor +
        EET_AR_SPEC.envMatchSpan * Math.exp(-0.5 * diffZ[s] * diffZ[s] * INV_VAR[s]);
    }

    const predLoss = new Array(nS).fill(0);
    const trophicGain = new Array(nS).fill(0);

    for (let pred = 2; pred < nS; pred++) {
      let wSum = 0;
      const rw = [0, 0, 0, 0];
      for (let prey = 0; prey < nS; prey++) {
        const bw = EET_AR_SPEC.trophicMatrix[prey][pred];
        if (bw > 0) {
          rw[prey] = bw * (1 + rewiringStrength * Math.max(B[i][prey], 0));
          wSum += rw[prey];
        }
      }
      if (wSum > 1e-8) {
        let effPrey = 0;
        for (let prey = 0; prey < nS; prey++) {
          rw[prey] /= wSum;
          effPrey += rw[prey] * Math.max(B[i][prey], 0);
        }
        const denom = 1 + EET_AR_SPEC.attack[pred] * EET_AR_SPEC.handling[pred] * effPrey;
        for (let prey = 0; prey < nS; prey++) {
          if (rw[prey] > 0) {
            const cons =
              (EET_AR_SPEC.attack[pred] * rw[prey] * Math.max(B[i][prey], 0) * Math.max(B[i][pred], 0)) / denom;
            predLoss[prey] += cons;
            trophicGain[pred] += EET_AR_SPEC.convEff[pred] * cons;
          }
        }
      }
    }

    for (let s = 0; s < nS; s++) {
      const b = clamp(B[i][s], EET_AR_SPEC.bMin, EET_AR_SPEC.bMax);
      const intra = EET_AR_SPEC.intraComp[s] * b * b;
      const baseM = EET_AR_SPEC.mort[s] * b;
      const shockM =
        mort[i] * (EET_AR_SPEC.shockMortBase - EET_AR_SPEC.shockMortMatchRelief * envMatch[s]) * b;
      const transitM = EET_AR_SPEC.matrixTransitPenalty * cIdx * sync * mort[i] * b;
      const aThresh = EET_AR_SPEC.alleeThreshold[s];
      const aStrength = EET_AR_SPEC.alleeStrength[s];
      const alleeDrag = b < aThresh ? aStrength * (1 - b / aThresh) * b : 0;
      const seedBank = (EET_AR_SPEC.isBasal[s] ? EET_AR_SPEC.seedBankBasal : EET_AR_SPEC.seedBankConsumer) * envMatch[s];

      const netBio =
        (EET_AR_SPEC.isBasal[s] ? EET_AR_SPEC.rMax[s] * envMatch[s] * b : trophicGain[s]) +
        seedBank -
        intra -
        predLoss[s] -
        baseM -
        shockM -
        transitM -
        alleeDrag;

      let dispB = 0;
      let dispZ = 0;
      const bSafe = Math.max(b, 0.02);
      for (let p = 0; p < nP; p++) {
        if (connMat[i][p] > 0) {
          const bp = clamp(B[p][s], EET_AR_SPEC.bMin, EET_AR_SPEC.bMax);
          dispB += connMat[i][p] * (bp - b);
          dispZ += connMat[i][p] * (bp / bSafe) * (Z[p][s] - Z[i][s]);
        }
      }

      const rawDb = netBio + EET_AR_SPEC.baseDispersal * dispB;
      dB[i][s] = b <= EET_AR_SPEC.bMin && rawDb < 0 ? 0 : rawDb;
      const selGrad = -diffZ[s] * INV_VAR[s];
      dZ[i][s] = evoSpeed * selGrad + EET_AR_SPEC.traitDispersalRatio * EET_AR_SPEC.baseDispersal * dispZ;
    }
  }

  return { dB, dZ };
}

function addScaledState(
  B: number[][],
  Z: number[][],
  dB: number[][],
  dZ: number[][],
  scale: number
): { B: number[][]; Z: number[][] } {
  const nP = B.length;
  const nS = B[0].length;
  const outB: number[][] = new Array(nP);
  const outZ: number[][] = new Array(nP);
  for (let i = 0; i < nP; i++) {
    outB[i] = new Array(nS);
    outZ[i] = new Array(nS);
    for (let s = 0; s < nS; s++) {
      outB[i][s] = clamp(B[i][s] + scale * dB[i][s], EET_AR_SPEC.bMin, EET_AR_SPEC.bMax);
      outZ[i][s] = clamp(Z[i][s] + scale * dZ[i][s], EET_AR_SPEC.zMin, EET_AR_SPEC.zMax);
    }
  }
  return { B: outB, Z: outZ };
}

export function integrateFoodWeb(
  evoSpeed: number,
  connIndex: number,
  shockSynchrony: number,
  distReturnYrs: number,
  rewiringStrength: number,
  mode: 'none' | 'single' | 'compound' | 'shuffled',
  tMax: number = EET_AR_SPEC.defaultTMax,
  initialState?: { B: number[][]; Z: number[][] }
) {
  const nP = EET_AR_SPEC.nPatches;
  const nS = EET_AR_SPEC.nSpecies;
  const { connMat, patchWeights } = buildConnectivity(nP, connIndex, shockSynchrony);

  const init = initialState
    ? {
        B: initialState.B.map((row) => [...row]),
        Z: initialState.Z.map((row) => [...row]),
      }
    : buildDeterministicInitialState();

  let B = init.B;
  let Z = init.Z;

  const subSteps = distReturnYrs <= 6 ? 12 : 8;
  const dt = 1 / subSteps;

  const biomassSeries: number[][][] = [];
  const traitSeries: number[][][] = [];
  const signalSeries: number[] = [];

  for (let yr = 0; yr <= tMax; yr++) {
    biomassSeries.push(B.map((row) => [...row]));
    traitSeries.push(Z.map((row) => [...row]));
    const { meanSignal } = forcingAtTime(yr, distReturnYrs, patchWeights, mode);
    signalSeries.push(meanSignal);

    if (yr === tMax) break;

    for (let sub = 0; sub < subSteps; sub++) {
      const t = yr + sub * dt;

      const k1 = evalEetArRhs(
        t,
        B,
        Z,
        evoSpeed,
        connIndex,
        shockSynchrony,
        distReturnYrs,
        rewiringStrength,
        connMat,
        patchWeights,
        mode
      );

      const s2 = addScaledState(B, Z, k1.dB, k1.dZ, 0.5 * dt);
      const k2 = evalEetArRhs(
        t + 0.5 * dt,
        s2.B,
        s2.Z,
        evoSpeed,
        connIndex,
        shockSynchrony,
        distReturnYrs,
        rewiringStrength,
        connMat,
        patchWeights,
        mode
      );

      const s3 = addScaledState(B, Z, k2.dB, k2.dZ, 0.5 * dt);
      const k3 = evalEetArRhs(
        t + 0.5 * dt,
        s3.B,
        s3.Z,
        evoSpeed,
        connIndex,
        shockSynchrony,
        distReturnYrs,
        rewiringStrength,
        connMat,
        patchWeights,
        mode
      );

      const s4 = addScaledState(B, Z, k3.dB, k3.dZ, dt);
      const k4 = evalEetArRhs(
        t + dt,
        s4.B,
        s4.Z,
        evoSpeed,
        connIndex,
        shockSynchrony,
        distReturnYrs,
        rewiringStrength,
        connMat,
        patchWeights,
        mode
      );

      for (let i = 0; i < nP; i++) {
        for (let s = 0; s < nS; s++) {
          const dB = (k1.dB[i][s] + 2 * k2.dB[i][s] + 2 * k3.dB[i][s] + k4.dB[i][s]) / 6;
          const dZ = (k1.dZ[i][s] + 2 * k2.dZ[i][s] + 2 * k3.dZ[i][s] + k4.dZ[i][s]) / 6;
          B[i][s] = clamp(B[i][s] + dt * dB, EET_AR_SPEC.bMin, EET_AR_SPEC.bMax);
          Z[i][s] = clamp(Z[i][s] + dt * dZ, EET_AR_SPEC.zMin, EET_AR_SPEC.zMax);
        }
      }
    }
  }

  return { biomassSeries, traitSeries, signalSeries, patchWeights, connMat };
}

export function classifyEetArRegime(
  survivingGuildsFrac: number,
  tailBiomassRatio: number,
  meanTraitShift: number
): { regimeCode: EetArResult['regimeCode']; regimeState: EetArResult['regimeState'] } {
  if (
    survivingGuildsFrac <= 0.5 ||
    tailBiomassRatio < EET_AR_SPEC.collapseRatioCutoff
  ) {
    return { regimeCode: 'trophic_collapse', regimeState: 'Trophic Collapse' };
  }
  if (
    meanTraitShift >= EET_AR_SPEC.adaptiveTraitShiftCutoff &&
    tailBiomassRatio >= EET_AR_SPEC.rescueRatioCutoff
  ) {
    return { regimeCode: 'adaptive_rescue', regimeState: 'Adaptive Rescue' };
  }
  if (tailBiomassRatio >= EET_AR_SPEC.rescueRatioCutoff) {
    return { regimeCode: 'spatial_or_plastic_rescue', regimeState: 'Spatial / Plastic Rescue' };
  }
  return { regimeCode: 'transient_stress_hysteresis', regimeState: 'Transient Hysteresis' };
}

export function computeTailSummary(
  comp: { biomassSeries: number[][][]; traitSeries: number[][][] },
  ctrl: { biomassSeries: number[][][] }
) {
  const nFrames = comp.biomassSeries.length;
  const win = Math.min(EET_AR_SPEC.tailWindowYears, nFrames);
  const startIdx = nFrames - win;

  let ratioSum = 0;
  for (let t = startIdx; t < nFrames; t++) {
    const cTot = comp.biomassSeries[t].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0);
    const kTot = ctrl.biomassSeries[t].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0);
    ratioSum += cTot / Math.max(kTot, 0.1);
  }
  const tailRatio = ratioSum / win;

  const tailSlice = comp.biomassSeries.slice(startIdx);
  const guildTailMeans = [0, 1, 2, 3].map(
    (g) =>
      tailSlice.reduce((acc, frame) => acc + frame.reduce((s, p) => s + p[g], 0), 0) /
      (win * EET_AR_SPEC.nPatches)
  );
  const survivingGuildsFrac =
    guildTailMeans.filter((m) => m > EET_AR_SPEC.guildSurvivalThreshold).length / EET_AR_SPEC.nSpecies;

  const z0 =
    comp.traitSeries[0].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0) /
    (EET_AR_SPEC.nPatches * EET_AR_SPEC.nSpecies);
  const zEnd =
    comp.traitSeries[nFrames - 1].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0) /
    (EET_AR_SPEC.nPatches * EET_AR_SPEC.nSpecies);
  const meanTraitShift = Math.abs(zEnd - z0);

  return {
    tailRatio,
    survivingGuildsFrac,
    meanTraitShift,
  };
}

/**
 * Exact 8x8 RK4 ODE phase-grid sweep (64 full ODE integrations per synchrony slice).
 * Invoked in a Web Worker for smooth 60fps UI responsiveness.
 */
export function computeExactPhaseSlice(
  shockSynchrony: number,
  distReturnYrs: number,
  rewiringStrength: number
): PhaseGridCell[] {
  const evoGrid = [0.02, 0.075, 0.13, 0.185, 0.24, 0.295, 0.35, 0.4];
  const connGrid = [0.05, 0.18, 0.31, 0.44, 0.57, 0.7, 0.82, 0.95];
  const tHorizon = 60;

  const cells: PhaseGridCell[] = [];
  for (const evo of evoGrid) {
    for (const conn of connGrid) {
      const ctrl = integrateFoodWeb(evo, conn, shockSynchrony, distReturnYrs, rewiringStrength, 'none', tHorizon);
      const comp = integrateFoodWeb(
        evo,
        conn,
        shockSynchrony,
        distReturnYrs,
        rewiringStrength,
        'compound',
        tHorizon
      );
      const summary = computeTailSummary(comp, ctrl);
      const ratio = clamp(summary.tailRatio, 0.01, 1.15);
      const { regimeCode } = classifyEetArRegime(
        summary.survivingGuildsFrac,
        ratio,
        summary.meanTraitShift
      );

      cells.push({
        evoSpeed: Number(evo.toFixed(3)),
        connIndex: Number(conn.toFixed(3)),
        biomassRatio: Number(ratio.toFixed(3)),
        regime: regimeCode,
        meanTraitShift: Number(summary.meanTraitShift.toFixed(3)),
        survivingGuildsFrac: Number(summary.survivingGuildsFrac.toFixed(2)),
      });
    }
  }
  return cells;
}

/**
 * Intrinsic forward-and-backward continuation sweep over disturbance return interval Δt_dist
 * demonstrating fold bifurcation and hysteretic recovery lag without artificial state scaling.
 */
export function computeHysteresisSweep(
  evoSpeed: number,
  connIndex: number,
  shockSynchrony: number,
  rewiringStrength: number
): HysteresisPoint[] {
  const forwardIntervals = [22, 18, 14, 11, 8, 6, 4, 2.8];
  const backwardIntervals = [2.8, 4, 6, 8, 11, 14, 18, 22];

  const ctrl = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, 12, rewiringStrength, 'none', 48);
  const ctrlTotal = ctrl.biomassSeries[48].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0);

  const points: HysteresisPoint[] = [];
  let carryState: { B: number[][]; Z: number[][] } | undefined = undefined;

  for (const ret of forwardIntervals) {
    const run = integrateFoodWeb(
      evoSpeed,
      connIndex,
      shockSynchrony,
      ret,
      rewiringStrength,
      'compound',
      48,
      carryState
    );
    const lastB = run.biomassSeries[48];
    const lastZ = run.traitSeries[48];
    carryState = { B: lastB, Z: lastZ };

    const win = Math.max(6, Math.min(22, Math.round(ret)));
    const tail = run.biomassSeries.slice(48 - win + 1);
    const meanTot =
      tail.reduce((acc, f) => acc + f.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0), 0) /
      tail.length;
    const guildSurv =
      [0, 1, 2, 3].filter(
        (g) =>
          tail.reduce((a, f) => a + f.reduce((s, p) => s + p[g], 0), 0) / (tail.length * 9) >
          EET_AR_SPEC.guildSurvivalThreshold
      ).length / 4;
    const meanZ = lastZ.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0) / 36;

    points.push({
      returnYrs: ret,
      direction: 'forward',
      biomassRatio: Number(clamp(meanTot / Math.max(ctrlTotal, 0.1), 0.01, 1.05).toFixed(3)),
      survivingGuildsFrac: guildSurv,
      meanTrait: Number(meanZ.toFixed(3)),
    });
  }

  for (const ret of backwardIntervals) {
    const run = integrateFoodWeb(
      evoSpeed,
      connIndex,
      shockSynchrony,
      ret,
      rewiringStrength,
      'compound',
      48,
      carryState
    );
    const lastB = run.biomassSeries[48];
    const lastZ = run.traitSeries[48];
    carryState = { B: lastB, Z: lastZ };

    const win = Math.max(6, Math.min(22, Math.round(ret)));
    const tail = run.biomassSeries.slice(48 - win + 1);
    const meanTot =
      tail.reduce((acc, f) => acc + f.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0), 0) /
      tail.length;
    const guildSurv =
      [0, 1, 2, 3].filter(
        (g) =>
          tail.reduce((a, f) => a + f.reduce((s, p) => s + p[g], 0), 0) / (tail.length * 9) >
          EET_AR_SPEC.guildSurvivalThreshold
      ).length / 4;
    const meanZ = lastZ.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0) / 36;

    points.push({
      returnYrs: ret,
      direction: 'backward',
      biomassRatio: Number(clamp(meanTot / Math.max(ctrlTotal, 0.1), 0.01, 1.05).toFixed(3)),
      survivingGuildsFrac: guildSurv,
      meanTrait: Number(meanZ.toFixed(3)),
    });
  }

  return points;
}

export function computeAblationTrajectories(
  params: Record<string, number>,
  tMax: number = EET_AR_SPEC.defaultTMax
): AblationTrajectories {
  const evoSpeed = params.evoSpeed ?? 0.22;
  const connIndex = params.connIndex ?? 0.55;
  const shockSynchrony = params.shockSynchrony ?? 0.25;
  const distReturnYrs = params.distReturnYrs ?? 11;
  const rewiringStrength = params.rewiringStrength ?? 0.45;

  const noEvo = integrateFoodWeb(0.0, connIndex, shockSynchrony, distReturnYrs, rewiringStrength, 'compound', tMax);
  const staticWeb = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, distReturnYrs, 0.0, 'compound', tMax);
  const shuffled = integrateFoodWeb(evoSpeed, connIndex, shockSynchrony, distReturnYrs, rewiringStrength, 'shuffled', tMax);

  const sumFrame = (series: number[][][]) =>
    series.map((frame) => Number(frame.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0).toFixed(2)));

  return {
    noEvolution: sumFrame(noEvo.biomassSeries),
    staticWeb: sumFrame(staticWeb.biomassSeries),
    shuffledNull: sumFrame(shuffled.biomassSeries),
  };
}

/**
 * Local ±15% finite-difference sensitivity (Tornado elasticities) around the active operating point.
 */
export function computeLocalSensitivity(params: Record<string, number>): SensitivityBarItem[] {
  const defs: { key: string; label: string; symbol: string; min: number; max: number }[] = [
    { key: 'evoSpeed', label: 'Evolutionary Speed', symbol: 'h²σ²_z', min: 0.02, max: 0.4 },
    { key: 'connIndex', label: 'Landscape Connectivity', symbol: 'C_i', min: 0.05, max: 0.95 },
    { key: 'shockSynchrony', label: 'Shock Synchrony', symbol: 'ρ_sync', min: 0.1, max: 0.95 },
    { key: 'distReturnYrs', label: 'Return Interval', symbol: 'Δt_dist', min: 4, max: 24 },
    { key: 'rewiringStrength', label: 'Trophic Rewiring', symbol: 'ω_rew', min: 0.0, max: 0.9 },
  ];

  const evalRatio = (p: Record<string, number>) => {
    const evo = p.evoSpeed ?? 0.22;
    const conn = p.connIndex ?? 0.55;
    const sync = p.shockSynchrony ?? 0.25;
    const ret = p.distReturnYrs ?? 11;
    const rew = p.rewiringStrength ?? 0.45;
    const comp = integrateFoodWeb(evo, conn, sync, ret, rew, 'compound', 72);
    const ctrl = integrateFoodWeb(evo, conn, sync, ret, rew, 'none', 72);
    return clamp(computeTailSummary(comp, ctrl).tailRatio, 0.01, 1.15);
  };

  const baseRatio = evalRatio(params);

  return defs
    .map((d) => {
      const val = params[d.key] ?? 0.5 * (d.min + d.max);
      const span = Math.max((d.max - d.min) * 0.15, Math.abs(val) * 0.15);
      const lowVal = clamp(val - span, d.min, d.max);
      const highVal = clamp(val + span, d.min, d.max);
      const lowRatio = evalRatio({ ...params, [d.key]: lowVal });
      const highRatio = evalRatio({ ...params, [d.key]: highVal });
      const swing = Math.abs(highRatio - lowRatio);
      const relInputSpan = Math.max((highVal - lowVal) / Math.max(val, 0.05), 0.01);
      const elasticity = (highRatio - lowRatio) / Math.max(baseRatio, 0.05) / relInputSpan;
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
