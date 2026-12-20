export type ModelId = 'eet-ar' | 'telecoupling' | 'non-eq-bef';

export type WorkspaceTab = 'simulator' | 'causal' | 'schema' | 'pipeline';

export type PrintWidthMm = 89 | 180;

export interface ParameterDef {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  description: string;
}

export interface ScenarioPreset {
  id: string;
  name: string;
  summary: string;
  values: Record<string, number>;
}

export interface ParquetColumn {
  name: string;
  arrowType: string;
  rType: string;
  stataType: string;
  unit: string;
  role: 'join_key' | 'state_var' | 'covariate' | 'causal_id';
  owner: 'Python' | 'R' | 'Stata' | 'Shared';
  nullable: boolean;
  description: string;
}

export interface EventStudyPoint {
  period: number;
  estimate: number;
  ciLow: number;
  ciHigh: number;
  se: number;
}

export type CausalEstimatorId = 'reghdfe' | 'did_multiplegt_dyn' | 'lp_did';
export type StandardErrorId = 'conley_250km' | 'twoway_cluster' | 'wild_bootstrap';
export type FalsificationMode = 'main' | 'placebo_leads' | 'placebo_guild';

export interface EmpiricalUploadState {
  source: 'illustrative' | 'empirical';
  filename?: string;
  uploadedAt?: string;
  nObs?: string;
  seriesOverride?: EventStudyPoint[];
  attOverride?: { att: number; se: number; nObs: string };
  preTrendPOverride?: number;
}

export interface SensitivityBarItem {
  key: string;
  label: string;
  symbol: string;
  lowRatio: number;
  highRatio: number;
  swing: number;
  elasticity: number;
}

export interface StochasticEnvelopePoint {
  t: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface StochasticEnsembleSummary {
  nRuns: number;
  noiseSigma: number;
  collapseProbPct: number;
  collapseLabel: string;
  medianFinalMetric: number;
  p10FinalMetric: number;
  p90FinalMetric: number;
  metricUnit: string;
  series: StochasticEnvelopePoint[];
}

export interface SavedScenario {
  id: string;
  name: string;
  note: string;
  modelId: ModelId;
  params: Record<string, number>;
  regimeState: string;
  primaryMetricLabel: string;
  primaryMetricValue: number;
  primaryMetricFormatted: string;
  secondaryMetricLabel: string;
  secondaryMetricFormatted: string;
  savedAt: string;
}

export interface TraitPosterior {
  predictor: string;
  guildScope: string;
  median: number;
  ci95Low: number;
  ci95High: number;
  ci50Low: number;
  ci50High: number;
  pDirection: number;
}

export interface SpatialCvRow {
  scaleKm: number;
  randomR2: number;
  spatialBlockR2: number;
  rmse: number;
  moransI: number;
  nCells: number;
}

export interface NEEModelSpec {
  id: ModelId;
  indexLabel: string;
  shortTitle: string;
  fullTitle: string;
  mechanismTag: string;
  summary: string;
  coreNovelty: string;
  provenanceNote: string;
  polyglotRoles: {
    python: string;
    r: string;
    stata: string;
  };
  parameters: ParameterDef[];
  presets: ScenarioPreset[];
  parquetSchema: ParquetColumn[];
  causalDesign: {
    identificationStrategy: string;
    outcomeLabel: string;
    outcomeUnit: string;
    treatmentEvent: string;
    fixedEffects: string;
    preTrendPValue: Record<CausalEstimatorId, number>;
    attSummary: Record<CausalEstimatorId, { att: number; se: number; nObs: string }>;
    series: Record<CausalEstimatorId, Record<FalsificationMode, EventStudyPoint[]>>;
  };
  phyloDiagnostics: {
    modelFormula: string;
    pagelsLambda: number;
    lambdaCi: [number, number];
    waicDelta: number;
    posteriors: TraitPosterior[];
    spatialCv: SpatialCvRow[];
  };
}

// Simulation outputs
export interface EetArCell {
  id: string;
  row: number;
  col: number;
  biomass: number;
  meanTrait: number;
  optimum: number;
  shockWeight: number;
  guildBiomass: [number, number, number, number]; // P1, P2, Spec, Gen
  ar1: number;
}

export interface EetArStep {
  t: number;
  meanBiomass: number;
  singleBiomass: number;
  controlBiomass: number;
  biomassRatio: number;
  guildTotals: [number, number, number, number]; // P1, P2, Spec, Gen
  meanTrait: number;
  optimumTrait: number;
  traitLag: number;
  ar1: number;
  ewsVariance: number;
  disturbanceIntensity: number;
}

export interface PhaseGridCell {
  evoSpeed: number;
  connIndex: number;
  biomassRatio: number;
  regime: 'adaptive_rescue' | 'spatial_or_plastic_rescue' | 'transient_stress_hysteresis' | 'trophic_collapse';
  meanTraitShift?: number;
  survivingGuildsFrac?: number;
}

export interface EetArResult {
  steps: EetArStep[];
  gridAtStep: (stepIdx: number) => EetArCell[];
  phaseLowSync: PhaseGridCell[];
  phaseHighSync: PhaseGridCell[];
  regimeState: 'Adaptive Rescue' | 'Spatial / Plastic Rescue' | 'Transient Hysteresis' | 'Trophic Collapse';
  regimeCode: 'adaptive_rescue' | 'spatial_or_plastic_rescue' | 'transient_stress_hysteresis' | 'trophic_collapse';
  survivingGuildsFrac: number;
  finalBiomassRatio: number;
  ewsLag1Autocorr: number;
  ewsVariance: number;
  meanTraitShift: number;
}

export interface TelecouplingNode {
  id: string;
  label: string;
  tier: 'demand' | 'corridor' | 'origin';
  x: number;
  y: number;
  directLoss: number;
  spilloverLoss: number;
  traitShift: number;
  exposureIndex: number;
  biome: string;
}

export interface TelecouplingEdge {
  from: string;
  to: string;
  pathway: 'commodity' | 'migratory';
  flux: number;
  elasticity: number;
}

export interface TelecouplingStep {
  t: number;
  directImpact: number;
  telecoupledSpillover: number;
  totalIntegrity: number;
  betaTurnover: number;
  betaNestedness: number;
}

export interface TelecouplingResult {
  nodes: TelecouplingNode[];
  edges: TelecouplingEdge[];
  steps: TelecouplingStep[];
  decileTurnover: { decile: number; betaSim: number; betaNes: number; spilloverShare: number }[];
  spilloverSharePct: number;
  meanElasticity: number;
  peakTurnover: number;
  regimeState: 'Buffered' | 'Displaced Spillover' | 'Systemic Cascade';
}

export interface BefRichnessPoint {
  richness: number;
  equilibriumProd: number;
  transientProd: number;
  thermalMismatch: number;
}

export interface BefTimeStep {
  t: number;
  climateAnomaly: number;
  productivity: number;
  equilibriumProductivity: number;
  befSlope: number;
  climateDebt: number;
  mismatchDeg: number;
}

export interface BefResult {
  steps: BefTimeStep[];
  richnessCurve: BefRichnessPoint[];
  hysteresisLoop: { anomaly: number; productivity: number; phase: 'warming' | 'recovery'; t: number }[];
  slopeInversionDepth: number;
  peakClimateDebt: number;
  recoveryLagYears: number;
  finalProductivity: number;
  regimeState: 'Stationary BEF' | 'Transient Lag' | 'Slope Inversion';
}
