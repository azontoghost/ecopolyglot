/**
 * Canonical single-source-of-truth specification for the EET-AR 9-patch, 4-guild
 * eco-evolutionary meta-food-web ODE model.
 *
 * Shared verbatim between the browser RK4 integrator (src/engine/eetArOdeCore.ts)
 * and the exported Python SciPy RK45 script (01_python_mechanistic/simulate_eco_evo_foodweb.py).
 */
export const EET_AR_SPEC = {
  nPatches: 9,
  nSpecies: 4,
  baseDispersal: 0.1,
  burnIn: 10.0,
  defaultTMax: 72,
  bMin: 1e-4,
  bMax: 45.0,
  zMin: -2.5,
  zMax: 3.5,

  // Guild life-history parameters: [P1 (stress-tolerant), P2 (fast-growing), Spec (specialist), Gen (generalist)]
  rMax: [1.15, 1.3, 0.0, 0.0] as readonly number[],
  zOptBase: [0.2, -0.1, 0.15, 0.0] as readonly number[],
  traitWidth: [1.25, 1.15, 1.1, 1.35] as readonly number[],
  intraComp: [0.11, 0.12, 0.1, 0.09] as readonly number[],
  attack: [0.0, 0.0, 0.24, 0.22] as readonly number[],
  handling: [0.0, 0.0, 0.12, 0.12] as readonly number[],
  convEff: [0.0, 0.0, 0.48, 0.5] as readonly number[],
  mort: [0.08, 0.1, 0.1, 0.09] as readonly number[],
  isBasal: [true, true, false, false] as readonly boolean[],
  trophicMatrix: [
    [0.0, 0.0, 0.68, 0.45],
    [0.0, 0.0, 0.32, 0.55],
    [0.0, 0.0, 0.0, 0.18],
    [0.0, 0.0, 0.0, 0.0],
  ] as readonly (readonly number[])[],

  // Deterministic cross-language spatial patch heterogeneity & initial states
  rawPatchWeights: [0.52, 0.88, 1.24, 0.74, 1.06, 1.38, 0.62, 0.95, 1.29] as readonly number[],
  syncWeightBase: 1.18,

  // Physical time-domain forcing & dynamical coefficients
  pulseSigmaYrs: 0.72,
  secularTrendSlope: 0.006,
  singleEnvAmp: 1.35,
  singleMortAmp: 0.38,
  secondEnvAmp: 1.25,
  secondMortAmp: 0.36,
  compoundEnvBoost: 0.9,
  compoundMortBoost: 0.82,

  envShiftCoeff: 0.62,
  envMatchFloor: 0.16,
  envMatchSpan: 0.84,
  shockMortBase: 1.24,
  shockMortMatchRelief: 0.62,
  matrixTransitPenalty: 0.85,
  alleeThreshold: [2.2, 2.2, 0.45, 0.45] as readonly number[],
  alleeStrength: [1.14, 1.14, 0.2, 0.2] as readonly number[],
  seedBankBasal: 0.025,
  seedBankConsumer: 0.005,
  traitDispersalRatio: 0.25,

  // Shared regime classification thresholds & evaluation tail window
  tailWindowYears: 16,
  guildSurvivalThreshold: 0.25,
  collapseRatioCutoff: 0.48,
  rescueRatioCutoff: 0.68,
  adaptiveTraitShiftCutoff: 0.16,
} as const;

export function buildDeterministicInitialState(): { B: number[][]; Z: number[][] } {
  const B: number[][] = [];
  const Z: number[][] = [];
  for (let i = 0; i < EET_AR_SPEC.nPatches; i++) {
    const rowB: number[] = [];
    const rowZ: number[] = [];
    for (let s = 0; s < EET_AR_SPEC.nSpecies; s++) {
      const idx = (i * 5 + s * 3) % 9;
      rowB.push(s < 2 ? 6.8 + 0.09 * idx : 2.4 + 0.08 * idx);
      const zOff = (((i * 7 + s * 3) % 9) - 4) * 0.025;
      rowZ.push(EET_AR_SPEC.zOptBase[s] + zOff);
    }
    B.push(rowB);
    Z.push(rowZ);
  }
  return { B, Z };
}
