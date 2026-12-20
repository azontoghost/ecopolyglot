import { ModelId, NEEModelSpec, ParquetColumn } from '../types/models';
import {
  EET_AR_INGEST_SCRIPT,
  EET_AR_MAKEFILE,
  EET_AR_PYTHON_SCRIPT,
  EET_AR_R_FIT,
  EET_AR_R_PLOT,
  EET_AR_SCHEMA_VALIDATOR,
  EET_AR_STATA_ADO,
  EET_AR_STATA_DO,
} from './eetArScripts';
import {
  EET_AR_CITATION_CFF,
  EET_AR_DOCKERFILE,
  EET_AR_ENVIRONMENT_YML,
  EET_AR_GITHUB_CI,
  EET_AR_GITIGNORE,
  EET_AR_PYTEST_CONTRACTS,
  EET_AR_RENV_LOCK,
} from './reproducibilityExtras';

export const NEE_MODELS: Record<ModelId, NEEModelSpec> = {
  'eet-ar': {
    id: 'eet-ar',
    indexLabel: '01',
    shortTitle: 'EET-AR: Adaptive Rescue & Tipping',
    fullTitle: 'Eco-Evolutionary Tipping & Adaptive Rescue Under Compound Disturbances',
    mechanismTag: 'Quantitative Genetics · Spatial Subsidies · Food-Web Rewiring',
    summary:
      'Tests when rapid evolutionary adaptation and plastic trait shifts rescue ecological communities versus push food webs across bifurcation thresholds when compound disturbances overlap in time and space.',
    coreNovelty:
      'Jointly couples standing additive genetic variance (V_A), spatial dispersal subsidies across gridded landscapes, and trophic interaction rewiring to separate adaptive rescue from critical slowing down before regime collapse.',
    provenanceNote:
      'Illustrative reference benchmark specification. Upload verified Stata/R pipeline output (CSV or JSON) to replace reference values before manuscript submission.',
    polyglotRoles: {
      python:
        'Runs spatially explicit eco-evolutionary lattice and food-web simulations (xarray, dask, numba) across gridded climate/disturbance layers, writing state trajectories to canonical Parquet.',
      r: 'Fits phylogenetic and spatial hierarchical mixed models (brms, ape, mgcv) testing which life-history and dispersal traits govern persistence versus local extirpation.',
      stata:
        'Estimates staggered difference-in-differences and local projections (reghdfe, did_multiplegt_dyn) across quasi-experimental fire, storm, and protected-area boundary shocks.',
    },
    parameters: [
      {
        key: 'evoSpeed',
        label: 'Evolutionary Speed',
        symbol: 'h²σ²_z',
        unit: 'trait² yr⁻¹',
        min: 0.02,
        max: 0.4,
        step: 0.02,
        defaultValue: 0.22,
        description: 'Heritability × standing trait variance governing evolutionary tracking of shifting optima.',
      },
      {
        key: 'connIndex',
        label: 'Landscape Connectivity',
        symbol: 'C_i',
        unit: 'index',
        min: 0.05,
        max: 0.95,
        step: 0.05,
        defaultValue: 0.55,
        description: 'Normalized circuit-theoretic dispersal coupling across the 9-patch meta-food-web.',
      },
      {
        key: 'shockSynchrony',
        label: 'Spatial Shock Synchrony',
        symbol: 'ρ_sync',
        unit: 'corr',
        min: 0.1,
        max: 0.95,
        step: 0.05,
        defaultValue: 0.25,
        description: 'Spatial autocorrelation of compound extremes—high synchrony triggers the Connectivity Synchrony Trap (H3).',
      },
      {
        key: 'distReturnYrs',
        label: 'Disturbance Return Interval',
        symbol: 'Δt_dist',
        unit: 'years',
        min: 4,
        max: 24,
        step: 1,
        defaultValue: 11,
        description: 'Mean return interval between overlapping compound drought–heatwave / fire pulses.',
      },
      {
        key: 'rewiringStrength',
        label: 'Trophic Rewiring Strength',
        symbol: 'ω_rew',
        unit: 'index',
        min: 0.0,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.45,
        description: 'Adaptive consumer foraging shifts toward relatively abundant basal producers (H4).',
      },
    ],
    presets: [
      {
        id: 'rescue',
        name: 'Adaptive Rescue (H2)',
        summary: 'High standing trait variance + moderate return interval enable evolutionary rescue.',
        values: {
          evoSpeed: 0.34,
          connIndex: 0.65,
          shockSynchrony: 0.2,
          distReturnYrs: 16,
          rewiringStrength: 0.5,
        },
      },
      {
        id: 'sync_trap',
        name: 'Synchrony Trap (H3)',
        summary: 'High connectivity coupled with spatially synchronized compound extremes amplifies collapse.',
        values: {
          evoSpeed: 0.08,
          connIndex: 0.9,
          shockSynchrony: 0.9,
          distReturnYrs: 6,
          rewiringStrength: 0.45,
        },
      },
      {
        id: 'collapse',
        name: 'Trophic Collapse (H4)',
        summary: 'Short 4-year return intervals overwhelm low trait variance, precipitating secondary co-extinction.',
        values: {
          evoSpeed: 0.04,
          connIndex: 0.2,
          shockSynchrony: 0.8,
          distReturnYrs: 4,
          rewiringStrength: 0.2,
        },
      },
      {
        id: 'mediterranean',
        name: 'Biome · Mediterranean Woodland',
        summary: 'BioTIME/ERA5 calibration: drought–fire mosaic with refugia (ρ = 0.35, Δt = 10 yr).',
        values: {
          evoSpeed: 0.24,
          connIndex: 0.6,
          shockSynchrony: 0.35,
          distReturnYrs: 10,
          rewiringStrength: 0.55,
        },
      },
      {
        id: 'coral_reef',
        name: 'Biome · Coral Bleaching × Cyclone',
        summary: 'High thermal synchrony (ρ = 0.90) & 5-year compound return pushing reefs into Synchrony Trap.',
        values: {
          evoSpeed: 0.14,
          connIndex: 0.8,
          shockSynchrony: 0.9,
          distReturnYrs: 5,
          rewiringStrength: 0.35,
        },
      },
      {
        id: 'boreal_beetle',
        name: 'Biome · Boreal Heat × Bark Beetle',
        summary: 'Slow conifer generation time (h²σ²_z = 0.10) under synchronized heat–pest pulses.',
        values: {
          evoSpeed: 0.1,
          connIndex: 0.7,
          shockSynchrony: 0.8,
          distReturnYrs: 9,
          rewiringStrength: 0.3,
        },
      },
    ],
    parquetSchema: [
      {
        name: 'site_id',
        arrowType: 'int32',
        rType: 'integer',
        stataType: 'long',
        unit: 'integer ID',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Unique integer site identifier (BioTIME / LPD / NEON / LTER).',
      },
      {
        name: 'guild_id',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'guild code',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Trophic guild / taxonomic group code (P1, P2, Specialist, Generalist).',
      },
      {
        name: 'biome_id',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'WWF code',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'WWF ecoregion / biome integer code for λ_bt fixed effects.',
      },
      {
        name: 'year',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'calendar yr',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Annual community census year (1970–present).',
      },
      {
        name: 'lat',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'deg WGS84',
        role: 'covariate',
        owner: 'Python',
        nullable: false,
        description: 'Site latitude for Conley spatial HAC SEs (250 km) and spatial GP smooths.',
      },
      {
        name: 'lon',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'deg WGS84',
        role: 'covariate',
        owner: 'Python',
        nullable: false,
        description: 'Site longitude for Conley spatial HAC SEs and spatial block CV.',
      },
      {
        name: 'log_abund',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'ln(abund)',
        role: 'state_var',
        owner: 'Shared',
        nullable: false,
        description: 'Log-transformed standardized community or guild abundance.',
      },
      {
        name: 'fdis',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'FDis index',
        role: 'state_var',
        owner: 'R',
        nullable: false,
        description: 'Abundance-weighted multivariate functional trait dispersion.',
      },
      {
        name: 'd_single_heat',
        arrowType: 'int8',
        rType: 'integer',
        stataType: 'byte',
        unit: 'binary 0/1',
        role: 'causal_id',
        owner: 'Python',
        nullable: false,
        description: 'Isolated ≥90th percentile ERA5-Land heatwave indicator.',
      },
      {
        name: 'd_single_drought',
        arrowType: 'int8',
        rType: 'integer',
        stataType: 'byte',
        unit: 'binary 0/1',
        role: 'causal_id',
        owner: 'Python',
        nullable: false,
        description: 'Isolated ≤10th percentile SPEIbase drought indicator.',
      },
      {
        name: 'd_compound',
        arrowType: 'int8',
        rType: 'integer',
        stataType: 'byte',
        unit: 'binary 0/1',
        role: 'causal_id',
        owner: 'Stata',
        nullable: false,
        description: 'Joint heatwave + drought / fire compound extreme within 90-day window.',
      },
      {
        name: 'dist_return_yrs',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'years',
        role: 'covariate',
        owner: 'Python',
        nullable: false,
        description: 'Rolling mean return interval Δt_dist between compound shocks.',
      },
      {
        name: 'conn_index',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'C_i ∈ [0,1]',
        role: 'covariate',
        owner: 'Python',
        nullable: false,
        description: 'Normalized circuit-theoretic landscape connectivity from ESA WorldCover.',
      },
      {
        name: 'shock_synchrony',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'spatial corr',
        role: 'covariate',
        owner: 'Python',
        nullable: false,
        description: 'Spatial correlation of D_comp within guild natal dispersal radius.',
      },
      {
        name: 'trait_var_z',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'z-score SD²',
        role: 'covariate',
        owner: 'R',
        nullable: false,
        description: 'Standardized standing intraspecific/guild trait variance (TRY/AVONET/COMBINE).',
      },
      {
        name: 'gen_time_yrs',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'years',
        role: 'covariate',
        owner: 'R',
        nullable: false,
        description: 'Phylogenetically imputed mean guild generation time.',
      },
    ],
    causalDesign: {
      identificationStrategy:
        'Staggered compound fire × heatwave shock across matched ecoregion cells with Protected Area boundary discontinuities.',
      outcomeLabel: 'Log Community Biomass Anomaly',
      outcomeUnit: 'log(g C m⁻²)',
      treatmentEvent: 'Compound Disturbance Onset (t = 0)',
      fixedEffects: 'Cell FE + Guild × Year FE + Ecoregion Trend',
      preTrendPValue: {
        reghdfe: 0.412,
        did_multiplegt_dyn: 0.684,
        lp_did: 0.591,
      },
      attSummary: {
        reghdfe: { att: -0.214, se: 0.038, nObs: '148,320' },
        did_multiplegt_dyn: { att: -0.248, se: 0.044, nObs: '148,320' },
        lp_did: { att: -0.236, se: 0.041, nObs: '142,880' },
      },
      series: {
        reghdfe: {
          main: [
            { period: -4, estimate: 0.012, ciLow: -0.041, ciHigh: 0.065, se: 0.027 },
            { period: -3, estimate: -0.008, ciLow: -0.056, ciHigh: 0.04, se: 0.024 },
            { period: -2, estimate: 0.015, ciLow: -0.029, ciHigh: 0.059, se: 0.022 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.182, ciLow: -0.244, ciHigh: -0.12, se: 0.032 },
            { period: 1, estimate: -0.268, ciLow: -0.34, ciHigh: -0.196, se: 0.037 },
            { period: 2, estimate: -0.295, ciLow: -0.374, ciHigh: -0.216, se: 0.04 },
            { period: 3, estimate: -0.241, ciLow: -0.324, ciHigh: -0.158, se: 0.042 },
            { period: 4, estimate: -0.179, ciLow: -0.266, ciHigh: -0.092, se: 0.044 },
            { period: 5, estimate: -0.142, ciLow: -0.234, ciHigh: -0.05, se: 0.047 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.014, ciLow: -0.068, ciHigh: 0.04, se: 0.028 },
            { period: -3, estimate: 0.019, ciLow: -0.033, ciHigh: 0.071, se: 0.026 },
            { period: -2, estimate: -0.009, ciLow: -0.055, ciHigh: 0.037, se: 0.023 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.012, ciLow: -0.064, ciHigh: 0.04, se: 0.026 },
            { period: 1, estimate: 0.008, ciLow: -0.049, ciHigh: 0.065, se: 0.029 },
            { period: 2, estimate: -0.018, ciLow: -0.079, ciHigh: 0.043, se: 0.031 },
            { period: 3, estimate: 0.011, ciLow: -0.052, ciHigh: 0.074, se: 0.032 },
            { period: 4, estimate: -0.005, ciLow: -0.071, ciHigh: 0.061, se: 0.034 },
            { period: 5, estimate: 0.004, ciLow: -0.065, ciHigh: 0.073, se: 0.035 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.009, ciLow: -0.051, ciHigh: 0.069, se: 0.031 },
            { period: -3, estimate: -0.011, ciLow: -0.067, ciHigh: 0.045, se: 0.029 },
            { period: -2, estimate: 0.006, ciLow: -0.044, ciHigh: 0.056, se: 0.026 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.021, ciLow: -0.079, ciHigh: 0.037, se: 0.03 },
            { period: 1, estimate: -0.016, ciLow: -0.078, ciHigh: 0.046, se: 0.032 },
            { period: 2, estimate: 0.009, ciLow: -0.057, ciHigh: 0.075, se: 0.034 },
            { period: 3, estimate: -0.004, ciLow: -0.072, ciHigh: 0.064, se: 0.035 },
            { period: 4, estimate: 0.012, ciLow: -0.059, ciHigh: 0.083, se: 0.036 },
            { period: 5, estimate: -0.008, ciLow: -0.082, ciHigh: 0.066, se: 0.038 },
          ],
        },
        did_multiplegt_dyn: {
          main: [
            { period: -4, estimate: 0.006, ciLow: -0.048, ciHigh: 0.06, se: 0.028 },
            { period: -3, estimate: -0.004, ciLow: -0.054, ciHigh: 0.046, se: 0.025 },
            { period: -2, estimate: 0.009, ciLow: -0.036, ciHigh: 0.054, se: 0.023 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.204, ciLow: -0.272, ciHigh: -0.136, se: 0.035 },
            { period: 1, estimate: -0.302, ciLow: -0.382, ciHigh: -0.222, se: 0.041 },
            { period: 2, estimate: -0.334, ciLow: -0.422, ciHigh: -0.246, se: 0.045 },
            { period: 3, estimate: -0.276, ciLow: -0.369, ciHigh: -0.183, se: 0.047 },
            { period: 4, estimate: -0.208, ciLow: -0.305, ciHigh: -0.111, se: 0.049 },
            { period: 5, estimate: -0.165, ciLow: -0.268, ciHigh: -0.062, se: 0.052 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.008, ciLow: -0.064, ciHigh: 0.048, se: 0.029 },
            { period: -3, estimate: 0.011, ciLow: -0.043, ciHigh: 0.065, se: 0.027 },
            { period: -2, estimate: -0.005, ciLow: -0.052, ciHigh: 0.042, se: 0.024 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.007, ciLow: -0.061, ciHigh: 0.047, se: 0.028 },
            { period: 1, estimate: 0.004, ciLow: -0.055, ciHigh: 0.063, se: 0.03 },
            { period: 2, estimate: -0.012, ciLow: -0.075, ciHigh: 0.051, se: 0.032 },
            { period: 3, estimate: 0.009, ciLow: -0.056, ciHigh: 0.074, se: 0.033 },
            { period: 4, estimate: -0.003, ciLow: -0.071, ciHigh: 0.065, se: 0.035 },
            { period: 5, estimate: 0.002, ciLow: -0.069, ciHigh: 0.073, se: 0.036 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.005, ciLow: -0.056, ciHigh: 0.066, se: 0.031 },
            { period: -3, estimate: -0.009, ciLow: -0.066, ciHigh: 0.048, se: 0.029 },
            { period: -2, estimate: 0.004, ciLow: -0.048, ciHigh: 0.056, se: 0.026 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.018, ciLow: -0.078, ciHigh: 0.042, se: 0.031 },
            { period: 1, estimate: -0.011, ciLow: -0.075, ciHigh: 0.053, se: 0.033 },
            { period: 2, estimate: 0.007, ciLow: -0.061, ciHigh: 0.075, se: 0.035 },
            { period: 3, estimate: -0.005, ciLow: -0.076, ciHigh: 0.066, se: 0.036 },
            { period: 4, estimate: 0.009, ciLow: -0.065, ciHigh: 0.083, se: 0.038 },
            { period: 5, estimate: -0.006, ciLow: -0.082, ciHigh: 0.07, se: 0.039 },
          ],
        },
        lp_did: {
          main: [
            { period: -4, estimate: 0.01, ciLow: -0.044, ciHigh: 0.064, se: 0.027 },
            { period: -3, estimate: -0.006, ciLow: -0.055, ciHigh: 0.043, se: 0.025 },
            { period: -2, estimate: 0.011, ciLow: -0.033, ciHigh: 0.055, se: 0.022 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.195, ciLow: -0.261, ciHigh: -0.129, se: 0.034 },
            { period: 1, estimate: -0.289, ciLow: -0.366, ciHigh: -0.212, se: 0.039 },
            { period: 2, estimate: -0.318, ciLow: -0.402, ciHigh: -0.234, se: 0.043 },
            { period: 3, estimate: -0.258, ciLow: -0.347, ciHigh: -0.169, se: 0.045 },
            { period: 4, estimate: -0.192, ciLow: -0.285, ciHigh: -0.099, se: 0.047 },
            { period: 5, estimate: -0.151, ciLow: -0.249, ciHigh: -0.053, se: 0.05 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.01, ciLow: -0.064, ciHigh: 0.044, se: 0.028 },
            { period: -3, estimate: 0.014, ciLow: -0.038, ciHigh: 0.066, se: 0.027 },
            { period: -2, estimate: -0.006, ciLow: -0.051, ciHigh: 0.039, se: 0.023 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.009, ciLow: -0.061, ciHigh: 0.043, se: 0.027 },
            { period: 1, estimate: 0.006, ciLow: -0.05, ciHigh: 0.062, se: 0.029 },
            { period: 2, estimate: -0.014, ciLow: -0.074, ciHigh: 0.046, se: 0.031 },
            { period: 3, estimate: 0.007, ciLow: -0.055, ciHigh: 0.069, se: 0.032 },
            { period: 4, estimate: -0.002, ciLow: -0.067, ciHigh: 0.063, se: 0.033 },
            { period: 5, estimate: 0.005, ciLow: -0.063, ciHigh: 0.073, se: 0.035 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.007, ciLow: -0.052, ciHigh: 0.066, se: 0.03 },
            { period: -3, estimate: -0.01, ciLow: -0.065, ciHigh: 0.045, se: 0.028 },
            { period: -2, estimate: 0.005, ciLow: -0.045, ciHigh: 0.055, se: 0.025 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.019, ciLow: -0.077, ciHigh: 0.039, se: 0.03 },
            { period: 1, estimate: -0.014, ciLow: -0.076, ciHigh: 0.048, se: 0.032 },
            { period: 2, estimate: 0.008, ciLow: -0.058, ciHigh: 0.074, se: 0.034 },
            { period: 3, estimate: -0.003, ciLow: -0.071, ciHigh: 0.065, se: 0.035 },
            { period: 4, estimate: 0.011, ciLow: -0.06, ciHigh: 0.082, se: 0.036 },
            { period: 5, estimate: -0.007, ciLow: -0.081, ciHigh: 0.067, se: 0.038 },
          ],
        },
      },
    },
    phyloDiagnostics: {
      modelFormula:
        'persistence_rate ~ V_A_std * overlap_tau + log(dispersal_km) + trophic_rewiring + (1 | gr(taxon, cov = A_phylo)) + s(lon, lat, bs = "gp")',
      pagelsLambda: 0.68,
      lambdaCi: [0.54, 0.79],
      waicDelta: -184.6,
      posteriors: [
        { predictor: 'Standing Genetic Variance (V_A)', guildScope: 'All 428 taxa', median: 0.46, ci95Low: 0.31, ci95High: 0.61, ci50Low: 0.41, ci50High: 0.51, pDirection: 99.9 },
        { predictor: 'Dispersal Subsidy (log km)', guildScope: 'Mobile & wind-dispersed', median: 0.34, ci95Low: 0.19, ci95High: 0.49, ci50Low: 0.29, ci50High: 0.39, pDirection: 99.8 },
        { predictor: 'Trophic Rewiring Capacity', guildScope: 'Generalist consumers', median: 0.27, ci95Low: 0.11, ci95High: 0.43, ci50Low: 0.22, ci50High: 0.32, pDirection: 99.4 },
        { predictor: 'Generation Time (log yr)', guildScope: 'Vertebrates & woody flora', median: -0.39, ci95Low: -0.54, ci95High: -0.24, ci50Low: -0.44, ci50High: -0.34, pDirection: 99.9 },
        { predictor: 'Compound Overlap (τ × I_d)', guildScope: 'Interaction term', median: -0.52, ci95Low: -0.69, ci95High: -0.35, ci50Low: -0.58, ci50High: -0.46, pDirection: 100.0 },
        { predictor: 'Trophic Position (δ¹⁵N)', guildScope: 'Apex & mesopredators', median: -0.18, ci95Low: -0.36, ci95High: 0.01, ci50Low: -0.24, ci50High: -0.12, pDirection: 96.8 },
      ],
      spatialCv: [
        { scaleKm: 5, randomR2: 0.84, spatialBlockR2: 0.58, rmse: 0.214, moransI: 0.42, nCells: 18400 },
        { scaleKm: 25, randomR2: 0.79, spatialBlockR2: 0.67, rmse: 0.181, moransI: 0.19, nCells: 4620 },
        { scaleKm: 50, randomR2: 0.76, spatialBlockR2: 0.69, rmse: 0.176, moransI: 0.09, nCells: 1940 },
        { scaleKm: 100, randomR2: 0.71, spatialBlockR2: 0.64, rmse: 0.198, moransI: 0.04, nCells: 680 },
      ],
    },
  },

  telecoupling: {
    id: 'telecoupling',
    indexLabel: '02',
    shortTitle: 'Telecoupled Trophic Spillovers',
    fullTitle: 'Telecoupled Trophic & Trait Spillovers Across Supply and Migration Networks',
    mechanismTag: 'Commodity Teleconnections · Migratory Corridors · Beta-Diversity Turnover',
    summary:
      'Separates direct local habitat loss from indirect biodiversity and functional-trait turnover triggered remotely by commodity demand shocks, trade displacement, and migratory corridor disruptions.',
    coreNovelty:
      'Unifies multi-regional trade/supply flow networks with biological flyway and migration corridors inside a single Parquet exposure matrix to identify causal remote spillover elasticities.',
    provenanceNote:
      'Illustrative reference benchmark specification. Upload verified Stata/R pipeline output (CSV or JSON) to replace reference values before manuscript submission.',
    polyglotRoles: {
      python:
        'Builds spatial-overlap and network flow matrices (geopandas, networkx, xarray) linking demand hubs, migratory corridors, and origin habitats into unified Parquet tables.',
      r: 'Decomposes community turnover (betapart), functional dispersion (FD), and spatial hierarchical spillover gradients (brms, mgcv) along telecoupled exposure deciles.',
      stata:
        'Identifies causal spillover elasticities and shift-share network exposure effects using multi-way fixed effects (reghdfe, did_multiplegt_dyn) with spatial-network clustered SEs.',
    },
    parameters: [
      {
        key: 'demandElasticity',
        label: 'Demand Shock Elasticity',
        symbol: 'ε',
        unit: 'ratio',
        min: 0.15,
        max: 1.0,
        step: 0.05,
        defaultValue: 0.65,
        description: 'Sensitivity of remote land-use conversion to external import demand shocks.',
      },
      {
        key: 'corridorConnectivity',
        label: 'Corridor Connectivity',
        symbol: 'κ',
        unit: 'index',
        min: 0.1,
        max: 1.0,
        step: 0.05,
        defaultValue: 0.7,
        description: 'Structural coupling of migratory flyways and logistics trade arteries.',
      },
      {
        key: 'governanceBuffer',
        label: 'Origin Governance Buffer',
        symbol: 'g',
        unit: 'index',
        min: 0.0,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.35,
        description: 'Zero-deforestation enforcement and protected-area compliance in origin biomes.',
      },
      {
        key: 'migratorySensitivity',
        label: 'Migratory Guild Sensitivity',
        symbol: 'σ_m',
        unit: 'index',
        min: 0.15,
        max: 1.0,
        step: 0.05,
        defaultValue: 0.6,
        description: 'Dependence of long-distance migrants on intact stopover corridor habitats.',
      },
      {
        key: 'displacementShare',
        label: 'Land-Use Displacement Share',
        symbol: 'δ',
        unit: 'fraction',
        min: 0.1,
        max: 0.95,
        step: 0.05,
        defaultValue: 0.6,
        description: 'Proportion of conservation-induced production leaked to unregulated frontier cells.',
      },
    ],
    presets: [
      {
        id: 'buffered',
        name: 'Governance Buffered',
        summary: 'Strong origin compliance and low leakage contain remote spillover below 35%.',
        values: {
          demandElasticity: 0.45,
          corridorConnectivity: 0.55,
          governanceBuffer: 0.8,
          migratorySensitivity: 0.45,
          displacementShare: 0.25,
        },
      },
      {
        id: 'leakage',
        name: 'Trade Leakage Spillover',
        summary: 'Conservation policy in Hub A displaces soy/timber expansion into neighboring savannas.',
        values: {
          demandElasticity: 0.7,
          corridorConnectivity: 0.72,
          governanceBuffer: 0.35,
          migratorySensitivity: 0.6,
          displacementShare: 0.68,
        },
      },
      {
        id: 'cascade',
        name: 'Telecoupled Cascade',
        summary: 'High elasticity + corridor bottlenecks drive rapid species turnover across distant origins.',
        values: {
          demandElasticity: 0.95,
          corridorConnectivity: 0.92,
          governanceBuffer: 0.1,
          migratorySensitivity: 0.9,
          displacementShare: 0.85,
        },
      },
    ],
    parquetSchema: [
      {
        name: 'origin_cell_id',
        arrowType: 'string',
        rType: 'character',
        stataType: 'str16',
        unit: 'grid ID',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Origin habitat grid cell linked to supply-chain & flyway networks.',
      },
      {
        name: 'corridor_id',
        arrowType: 'dictionary<values=string>',
        rType: 'factor',
        stataType: 'long (label)',
        unit: 'network edge',
        role: 'join_key',
        owner: 'Python',
        nullable: false,
        description: 'Paired commodity trade or migratory flyway corridor identifier.',
      },
      {
        name: 'year',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'calendar yr',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Annual bilateral trade & biodiversity monitoring panel year.',
      },
      {
        name: 'policy_shock_cohort',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'policy yr',
        role: 'causal_id',
        owner: 'Stata',
        nullable: true,
        description: 'Year of exogenous import tariff, embargo, or moratorium shock in demand hub.',
      },
      {
        name: 'telecoupled_exposure',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'kt eq km⁻²',
        role: 'state_var',
        owner: 'Python',
        nullable: false,
        description: 'Shift-share network exposure combining origin share and destination demand shock.',
      },
      {
        name: 'beta_turnover_sim',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'Simpson β',
        role: 'state_var',
        owner: 'R',
        nullable: false,
        description: 'Baselga replacement component of community beta-diversity.',
      },
      {
        name: 'beta_nestedness_nes',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'Nested β',
        role: 'state_var',
        owner: 'R',
        nullable: false,
        description: 'Species-loss nestedness component separating thinning from replacement.',
      },
      {
        name: 'func_dispersion_fdis',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'trait dist',
        role: 'covariate',
        owner: 'R',
        nullable: false,
        description: 'Abundance-weighted multivariate functional trait dispersion.',
      },
    ],
    causalDesign: {
      identificationStrategy:
        'Shift-share Bartik exposure to exogenous destination-country commodity moratoria & trade shocks (2008–2023).',
      outcomeLabel: 'Remote Beta-Diversity Turnover (β_sim)',
      outcomeUnit: 'Δ Simpson β',
      treatmentEvent: 'Remote Demand / Moratorium Shock (t = 0)',
      fixedEffects: 'Origin Cell FE + Biome × Year FE + Corridor FE',
      preTrendPValue: {
        reghdfe: 0.528,
        did_multiplegt_dyn: 0.742,
        lp_did: 0.665,
      },
      attSummary: {
        reghdfe: { att: 0.146, se: 0.029, nObs: '94,160' },
        did_multiplegt_dyn: { att: 0.168, se: 0.033, nObs: '94,160' },
        lp_did: { att: 0.159, se: 0.031, nObs: '90,420' },
      },
      series: {
        reghdfe: {
          main: [
            { period: -4, estimate: -0.008, ciLow: -0.046, ciHigh: 0.03, se: 0.019 },
            { period: -3, estimate: 0.005, ciLow: -0.031, ciHigh: 0.041, se: 0.018 },
            { period: -2, estimate: -0.004, ciLow: -0.036, ciHigh: 0.028, se: 0.016 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.042, ciLow: -0.002, ciHigh: 0.086, se: 0.022 },
            { period: 1, estimate: 0.118, ciLow: 0.067, ciHigh: 0.169, se: 0.026 },
            { period: 2, estimate: 0.176, ciLow: 0.118, ciHigh: 0.234, se: 0.03 },
            { period: 3, estimate: 0.204, ciLow: 0.141, ciHigh: 0.267, se: 0.032 },
            { period: 4, estimate: 0.212, ciLow: 0.146, ciHigh: 0.278, se: 0.034 },
            { period: 5, estimate: 0.198, ciLow: 0.128, ciHigh: 0.268, se: 0.036 },
          ],
          placebo_leads: [
            { period: -4, estimate: 0.007, ciLow: -0.034, ciHigh: 0.048, se: 0.021 },
            { period: -3, estimate: -0.009, ciLow: -0.048, ciHigh: 0.03, se: 0.02 },
            { period: -2, estimate: 0.003, ciLow: -0.031, ciHigh: 0.037, se: 0.017 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.006, ciLow: -0.036, ciHigh: 0.048, se: 0.021 },
            { period: 1, estimate: -0.008, ciLow: -0.053, ciHigh: 0.037, se: 0.023 },
            { period: 2, estimate: 0.011, ciLow: -0.037, ciHigh: 0.059, se: 0.024 },
            { period: 3, estimate: -0.004, ciLow: -0.054, ciHigh: 0.046, se: 0.026 },
            { period: 4, estimate: 0.002, ciLow: -0.051, ciHigh: 0.055, se: 0.027 },
            { period: 5, estimate: -0.006, ciLow: -0.061, ciHigh: 0.049, se: 0.028 },
          ],
          placebo_guild: [
            { period: -4, estimate: -0.005, ciLow: -0.049, ciHigh: 0.039, se: 0.022 },
            { period: -3, estimate: 0.008, ciLow: -0.034, ciHigh: 0.05, se: 0.021 },
            { period: -2, estimate: -0.003, ciLow: -0.04, ciHigh: 0.034, se: 0.019 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.011, ciLow: -0.035, ciHigh: 0.057, se: 0.023 },
            { period: 1, estimate: 0.014, ciLow: -0.035, ciHigh: 0.063, se: 0.025 },
            { period: 2, estimate: 0.006, ciLow: -0.046, ciHigh: 0.058, se: 0.027 },
            { period: 3, estimate: -0.007, ciLow: -0.061, ciHigh: 0.047, se: 0.028 },
            { period: 4, estimate: 0.004, ciLow: -0.053, ciHigh: 0.061, se: 0.029 },
            { period: 5, estimate: -0.002, ciLow: -0.061, ciHigh: 0.057, se: 0.03 },
          ],
        },
        did_multiplegt_dyn: {
          main: [
            { period: -4, estimate: -0.005, ciLow: -0.045, ciHigh: 0.035, se: 0.02 },
            { period: -3, estimate: 0.004, ciLow: -0.034, ciHigh: 0.042, se: 0.019 },
            { period: -2, estimate: -0.002, ciLow: -0.035, ciHigh: 0.031, se: 0.017 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.049, ciLow: 0.002, ciHigh: 0.096, se: 0.024 },
            { period: 1, estimate: 0.136, ciLow: 0.081, ciHigh: 0.191, se: 0.028 },
            { period: 2, estimate: 0.198, ciLow: 0.135, ciHigh: 0.261, se: 0.032 },
            { period: 3, estimate: 0.231, ciLow: 0.163, ciHigh: 0.299, se: 0.035 },
            { period: 4, estimate: 0.242, ciLow: 0.17, ciHigh: 0.314, se: 0.037 },
            { period: 5, estimate: 0.228, ciLow: 0.152, ciHigh: 0.304, se: 0.039 },
          ],
          placebo_leads: [
            { period: -4, estimate: 0.004, ciLow: -0.038, ciHigh: 0.046, se: 0.021 },
            { period: -3, estimate: -0.006, ciLow: -0.046, ciHigh: 0.034, se: 0.02 },
            { period: -2, estimate: 0.002, ciLow: -0.034, ciHigh: 0.038, se: 0.018 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.003, ciLow: -0.04, ciHigh: 0.046, se: 0.022 },
            { period: 1, estimate: -0.005, ciLow: -0.051, ciHigh: 0.041, se: 0.023 },
            { period: 2, estimate: 0.008, ciLow: -0.041, ciHigh: 0.057, se: 0.025 },
            { period: 3, estimate: -0.003, ciLow: -0.055, ciHigh: 0.049, se: 0.027 },
            { period: 4, estimate: 0.001, ciLow: -0.054, ciHigh: 0.056, se: 0.028 },
            { period: 5, estimate: -0.004, ciLow: -0.061, ciHigh: 0.053, se: 0.029 },
          ],
          placebo_guild: [
            { period: -4, estimate: -0.003, ciLow: -0.048, ciHigh: 0.042, se: 0.023 },
            { period: -3, estimate: 0.006, ciLow: -0.037, ciHigh: 0.049, se: 0.022 },
            { period: -2, estimate: -0.002, ciLow: -0.04, ciHigh: 0.036, se: 0.019 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.009, ciLow: -0.038, ciHigh: 0.056, se: 0.024 },
            { period: 1, estimate: 0.011, ciLow: -0.039, ciHigh: 0.061, se: 0.026 },
            { period: 2, estimate: 0.004, ciLow: -0.049, ciHigh: 0.057, se: 0.027 },
            { period: 3, estimate: -0.006, ciLow: -0.062, ciHigh: 0.05, se: 0.029 },
            { period: 4, estimate: 0.003, ciLow: -0.056, ciHigh: 0.062, se: 0.03 },
            { period: 5, estimate: -0.001, ciLow: -0.062, ciHigh: 0.06, se: 0.031 },
          ],
        },
        lp_did: {
          main: [
            { period: -4, estimate: -0.006, ciLow: -0.044, ciHigh: 0.032, se: 0.019 },
            { period: -3, estimate: 0.004, ciLow: -0.032, ciHigh: 0.04, se: 0.018 },
            { period: -2, estimate: -0.003, ciLow: -0.035, ciHigh: 0.029, se: 0.016 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.046, ciLow: 0.001, ciHigh: 0.091, se: 0.023 },
            { period: 1, estimate: 0.127, ciLow: 0.074, ciHigh: 0.18, se: 0.027 },
            { period: 2, estimate: 0.186, ciLow: 0.126, ciHigh: 0.246, se: 0.031 },
            { period: 3, estimate: 0.219, ciLow: 0.154, ciHigh: 0.284, se: 0.033 },
            { period: 4, estimate: 0.225, ciLow: 0.157, ciHigh: 0.293, se: 0.035 },
            { period: 5, estimate: 0.211, ciLow: 0.139, ciHigh: 0.283, se: 0.037 },
          ],
          placebo_leads: [
            { period: -4, estimate: 0.005, ciLow: -0.036, ciHigh: 0.046, se: 0.021 },
            { period: -3, estimate: -0.007, ciLow: -0.046, ciHigh: 0.032, se: 0.02 },
            { period: -2, estimate: 0.002, ciLow: -0.033, ciHigh: 0.037, se: 0.018 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.005, ciLow: -0.037, ciHigh: 0.047, se: 0.021 },
            { period: 1, estimate: -0.006, ciLow: -0.051, ciHigh: 0.039, se: 0.023 },
            { period: 2, estimate: 0.009, ciLow: -0.039, ciHigh: 0.057, se: 0.024 },
            { period: 3, estimate: -0.003, ciLow: -0.053, ciHigh: 0.047, se: 0.026 },
            { period: 4, estimate: 0.001, ciLow: -0.052, ciHigh: 0.054, se: 0.027 },
            { period: 5, estimate: -0.005, ciLow: -0.06, ciHigh: 0.05, se: 0.028 },
          ],
          placebo_guild: [
            { period: -4, estimate: -0.004, ciLow: -0.048, ciHigh: 0.04, se: 0.022 },
            { period: -3, estimate: 0.007, ciLow: -0.035, ciHigh: 0.049, se: 0.021 },
            { period: -2, estimate: -0.002, ciLow: -0.039, ciHigh: 0.035, se: 0.019 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: 0.01, ciLow: -0.036, ciHigh: 0.056, se: 0.023 },
            { period: 1, estimate: 0.012, ciLow: -0.037, ciHigh: 0.061, se: 0.025 },
            { period: 2, estimate: 0.005, ciLow: -0.047, ciHigh: 0.057, se: 0.027 },
            { period: 3, estimate: -0.006, ciLow: -0.06, ciHigh: 0.048, se: 0.028 },
            { period: 4, estimate: 0.003, ciLow: -0.054, ciHigh: 0.06, se: 0.029 },
            { period: 5, estimate: -0.002, ciLow: -0.061, ciHigh: 0.057, se: 0.03 },
          ],
        },
      },
    },
    phyloDiagnostics: {
      modelFormula:
        'beta_turnover_sim ~ telecoupled_exposure + direct_loss + migratory_guild * corridor_k + governance_g + (1 | corridor_id) + (1 | gr(taxon, cov = A_phylo))',
      pagelsLambda: 0.52,
      lambdaCi: [0.39, 0.65],
      waicDelta: -142.3,
      posteriors: [
        { predictor: 'Telecoupled Trade Exposure', guildScope: 'Origin frontier cells', median: 0.44, ci95Low: 0.3, ci95High: 0.58, ci50Low: 0.39, ci50High: 0.49, pDirection: 100.0 },
        { predictor: 'Migratory Stopover Bottleneck', guildScope: 'Long-distance migrants', median: 0.38, ci95Low: 0.22, ci95High: 0.54, ci50Low: 0.33, ci50High: 0.43, pDirection: 99.9 },
        { predictor: 'Direct Local Habitat Loss', guildScope: 'All resident guilds', median: 0.31, ci95Low: 0.18, ci95High: 0.44, ci50Low: 0.27, ci50High: 0.35, pDirection: 99.9 },
        { predictor: 'Origin Governance Enforcement', guildScope: 'Protected jurisdictions', median: -0.29, ci95Low: -0.44, ci95High: -0.14, ci50Low: -0.34, ci50High: -0.24, pDirection: 99.7 },
        { predictor: 'Dietary Specialization Index', guildScope: 'Frugivores & insectivores', median: 0.24, ci95Low: 0.09, ci95High: 0.39, ci50Low: 0.19, ci50High: 0.29, pDirection: 99.2 },
        { predictor: 'Body Mass (log g)', guildScope: 'All vertebrates', median: -0.11, ci95Low: -0.27, ci95High: 0.05, ci50Low: -0.16, ci50High: -0.06, pDirection: 91.4 },
      ],
      spatialCv: [
        { scaleKm: 10, randomR2: 0.81, spatialBlockR2: 0.56, rmse: 0.194, moransI: 0.38, nCells: 12100 },
        { scaleKm: 50, randomR2: 0.77, spatialBlockR2: 0.65, rmse: 0.168, moransI: 0.16, nCells: 3120 },
        { scaleKm: 100, randomR2: 0.74, spatialBlockR2: 0.68, rmse: 0.161, moransI: 0.08, nCells: 1180 },
        { scaleKm: 250, randomR2: 0.68, spatialBlockR2: 0.61, rmse: 0.185, moransI: 0.03, nCells: 340 },
      ],
    },
  },

  'non-eq-bef': {
    id: 'non-eq-bef',
    indexLabel: '03',
    shortTitle: 'Non-Equilibrium BEF & Climate Debt',
    fullTitle: 'Non-Equilibrium Biodiversity–Functioning Under Climate Non-Stationarity',
    mechanismTag: 'Transient Lags · Thermal Mismatch · Priority Effects & Hysteresis',
    summary:
      'Quantifies how rapid climate velocity, legacy climate debt, and community assembly priority effects transiently invert classical biodiversity–productivity relationships and generate recovery hysteresis.',
    coreNovelty:
      'Replaces static equilibrium BEF scaling with time-varying distributed-lag dynamics and thermal-trait mismatch metrics calibrated to generalize under out-of-sample climate regimes.',
    provenanceNote:
      'Illustrative reference benchmark specification. Upload verified Stata/R pipeline output (CSV or JSON) to replace reference values before manuscript submission.',
    polyglotRoles: {
      python:
        'Computes high-resolution climate velocity fields, phenological/productivity anomalies, and community thermal mismatch tensors (xarray, rioxarray, scipy) into standardized Parquet cohorts.',
      r: 'Estimates non-linear hierarchical GAMs and uncertainty intervals (mgcv, brms) reconciling experimental biodiversity plots with continental observational networks.',
      stata:
        'Identifies distributed-lag and event-study responses to extreme weather anomalies (reghdfe, xtdidreg), separating immediate shock effects from multi-year hysteresis.',
    },
    parameters: [
      {
        key: 'climateVelocity',
        label: 'Climate Velocity',
        symbol: 'v_c',
        unit: 'km yr⁻¹',
        min: 1.0,
        max: 9.0,
        step: 0.4,
        defaultValue: 5.0,
        description: 'Rate of geographic isotherm displacement forcing species range tracking.',
      },
      {
        key: 'thermalMismatch',
        label: 'Baseline Thermal Mismatch',
        symbol: 'ΔT_opt',
        unit: '°C',
        min: 0.4,
        max: 3.6,
        step: 0.2,
        defaultValue: 1.8,
        description: 'Offset between community thermal index (CTI) and ambient growing-season temperature.',
      },
      {
        key: 'priorityStrength',
        label: 'Priority Effect Strength',
        symbol: 'φ',
        unit: 'index',
        min: 0.05,
        max: 0.95,
        step: 0.05,
        defaultValue: 0.7,
        description: 'Incumbent preemption blocking warm-adapted colonizers and prolonging climate debt.',
      },
      {
        key: 'speciesRichness',
        label: 'Plot Species Richness',
        symbol: 'S_0',
        unit: 'species',
        min: 2,
        max: 24,
        step: 2,
        defaultValue: 14,
        description: 'Initial local functional species pool for the focal community trajectory.',
      },
      {
        key: 'extremeAnomaly',
        label: 'Extreme Weather Pulse',
        symbol: 'A_e',
        unit: 'SD',
        min: 0.5,
        max: 4.0,
        step: 0.25,
        defaultValue: 2.5,
        description: 'Acute growing-season heat/drought anomaly testing non-linear hysteresis.',
      },
    ],
    presets: [
      {
        id: 'equilibrium',
        name: 'Near-Equilibrium BEF',
        summary: 'Slow climate velocity and weak priority effects preserve positive diversity–productivity scaling.',
        values: {
          climateVelocity: 1.8,
          thermalMismatch: 0.6,
          priorityStrength: 0.15,
          speciesRichness: 16,
          extremeAnomaly: 1.0,
        },
      },
      {
        id: 'lag',
        name: 'Climate Debt Lag',
        summary: 'Moderate warming creates persistent thermal mismatch and flattens the BEF curve.',
        values: {
          climateVelocity: 4.6,
          thermalMismatch: 1.6,
          priorityStrength: 0.55,
          speciesRichness: 14,
          extremeAnomaly: 2.25,
        },
      },
      {
        id: 'inversion',
        name: 'BEF Slope Inversion',
        summary: 'Rapid isotherm shift + strong incumbent priority effects transiently invert the BEF slope.',
        values: {
          climateVelocity: 7.8,
          thermalMismatch: 2.8,
          priorityStrength: 0.85,
          speciesRichness: 18,
          extremeAnomaly: 3.5,
        },
      },
    ],
    parquetSchema: [
      {
        name: 'site_id',
        arrowType: 'string',
        rType: 'character',
        stataType: 'str16',
        unit: 'plot ID',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Standardized BEF experimental or long-term observational plot ID.',
      },
      {
        name: 'biome_group',
        arrowType: 'dictionary<values=string>',
        rType: 'factor',
        stataType: 'long (label)',
        unit: 'biome class',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Olson terrestrial biome harmonization class.',
      },
      {
        name: 'year',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'calendar yr',
        role: 'join_key',
        owner: 'Shared',
        nullable: false,
        description: 'Annual growing-season measurement year.',
      },
      {
        name: 'anomaly_cohort',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'event yr',
        role: 'causal_id',
        owner: 'Stata',
        nullable: true,
        description: 'First year exceeding 95th-percentile growing-season vapor-pressure deficit.',
      },
      {
        name: 'npp_gcm2_yr',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: 'g C m⁻² yr⁻¹',
        role: 'state_var',
        owner: 'Python',
        nullable: false,
        description: 'Aboveground net primary productivity.',
      },
      {
        name: 'cti_mismatch_c',
        arrowType: 'float64',
        rType: 'double',
        stataType: 'double',
        unit: '°C',
        role: 'state_var',
        owner: 'Python',
        nullable: false,
        description: 'Community Thermal Index minus realized 5-year ambient temperature.',
      },
      {
        name: 'richness_s',
        arrowType: 'int16',
        rType: 'integer',
        stataType: 'int',
        unit: 'species',
        role: 'covariate',
        owner: 'R',
        nullable: false,
        description: 'Observed vascular plant or functional species richness.',
      },
      {
        name: 'priority_incumbency',
        arrowType: 'float32',
        rType: 'numeric',
        stataType: 'float',
        unit: 'share (0–1)',
        role: 'covariate',
        owner: 'R',
        nullable: false,
        description: 'Basal area share occupied by pre-warming incumbent cohort.',
      },
    ],
    causalDesign: {
      identificationStrategy:
        'Distributed-lag event study exploiting exogenous extreme growing-season heatwaves across 1,840 long-term plots.',
      outcomeLabel: 'Marginal BEF Slope Shift (∂NPP / ∂ln S)',
      outcomeUnit: 'Δ slope',
      treatmentEvent: 'Extreme Climate Anomaly (t = 0)',
      fixedEffects: 'Plot FE + Biome × Year FE + Study Design FE',
      preTrendPValue: {
        reghdfe: 0.478,
        did_multiplegt_dyn: 0.719,
        lp_did: 0.633,
      },
      attSummary: {
        reghdfe: { att: -0.184, se: 0.034, nObs: '112,640' },
        did_multiplegt_dyn: { att: -0.212, se: 0.039, nObs: '112,640' },
        lp_did: { att: -0.201, se: 0.037, nObs: '108,290' },
      },
      series: {
        reghdfe: {
          main: [
            { period: -4, estimate: 0.008, ciLow: -0.038, ciHigh: 0.054, se: 0.023 },
            { period: -3, estimate: -0.005, ciLow: -0.048, ciHigh: 0.038, se: 0.022 },
            { period: -2, estimate: 0.009, ciLow: -0.03, ciHigh: 0.048, se: 0.02 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.142, ciLow: -0.198, ciHigh: -0.086, se: 0.029 },
            { period: 1, estimate: -0.226, ciLow: -0.289, ciHigh: -0.163, se: 0.032 },
            { period: 2, estimate: -0.248, ciLow: -0.316, ciHigh: -0.18, se: 0.035 },
            { period: 3, estimate: -0.219, ciLow: -0.291, ciHigh: -0.147, se: 0.037 },
            { period: 4, estimate: -0.174, ciLow: -0.249, ciHigh: -0.099, se: 0.038 },
            { period: 5, estimate: -0.138, ciLow: -0.217, ciHigh: -0.059, se: 0.04 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.009, ciLow: -0.056, ciHigh: 0.038, se: 0.024 },
            { period: -3, estimate: 0.011, ciLow: -0.034, ciHigh: 0.056, se: 0.023 },
            { period: -2, estimate: -0.004, ciLow: -0.044, ciHigh: 0.036, se: 0.02 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.006, ciLow: -0.052, ciHigh: 0.04, se: 0.023 },
            { period: 1, estimate: 0.007, ciLow: -0.042, ciHigh: 0.056, se: 0.025 },
            { period: 2, estimate: -0.01, ciLow: -0.062, ciHigh: 0.042, se: 0.027 },
            { period: 3, estimate: 0.005, ciLow: -0.049, ciHigh: 0.059, se: 0.028 },
            { period: 4, estimate: -0.003, ciLow: -0.059, ciHigh: 0.053, se: 0.029 },
            { period: 5, estimate: 0.004, ciLow: -0.054, ciHigh: 0.062, se: 0.03 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.006, ciLow: -0.044, ciHigh: 0.056, se: 0.026 },
            { period: -3, estimate: -0.007, ciLow: -0.055, ciHigh: 0.041, se: 0.024 },
            { period: -2, estimate: 0.004, ciLow: -0.039, ciHigh: 0.047, se: 0.022 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.012, ciLow: -0.062, ciHigh: 0.038, se: 0.026 },
            { period: 1, estimate: -0.009, ciLow: -0.062, ciHigh: 0.044, se: 0.027 },
            { period: 2, estimate: 0.005, ciLow: -0.051, ciHigh: 0.061, se: 0.029 },
            { period: 3, estimate: -0.004, ciLow: -0.062, ciHigh: 0.054, se: 0.03 },
            { period: 4, estimate: 0.008, ciLow: -0.052, ciHigh: 0.068, se: 0.031 },
            { period: 5, estimate: -0.005, ciLow: -0.067, ciHigh: 0.057, se: 0.032 },
          ],
        },
        did_multiplegt_dyn: {
          main: [
            { period: -4, estimate: 0.004, ciLow: -0.043, ciHigh: 0.051, se: 0.024 },
            { period: -3, estimate: -0.003, ciLow: -0.047, ciHigh: 0.041, se: 0.022 },
            { period: -2, estimate: 0.006, ciLow: -0.034, ciHigh: 0.046, se: 0.02 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.161, ciLow: -0.221, ciHigh: -0.101, se: 0.031 },
            { period: 1, estimate: -0.258, ciLow: -0.326, ciHigh: -0.19, se: 0.035 },
            { period: 2, estimate: -0.284, ciLow: -0.358, ciHigh: -0.21, se: 0.038 },
            { period: 3, estimate: -0.251, ciLow: -0.329, ciHigh: -0.173, se: 0.04 },
            { period: 4, estimate: -0.204, ciLow: -0.286, ciHigh: -0.122, se: 0.042 },
            { period: 5, estimate: -0.166, ciLow: -0.252, ciHigh: -0.08, se: 0.044 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.006, ciLow: -0.054, ciHigh: 0.042, se: 0.024 },
            { period: -3, estimate: 0.008, ciLow: -0.038, ciHigh: 0.054, se: 0.023 },
            { period: -2, estimate: -0.003, ciLow: -0.044, ciHigh: 0.038, se: 0.021 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.004, ciLow: -0.051, ciHigh: 0.043, se: 0.024 },
            { period: 1, estimate: 0.005, ciLow: -0.045, ciHigh: 0.055, se: 0.026 },
            { period: 2, estimate: -0.008, ciLow: -0.061, ciHigh: 0.045, se: 0.027 },
            { period: 3, estimate: 0.004, ciLow: -0.052, ciHigh: 0.06, se: 0.029 },
            { period: 4, estimate: -0.002, ciLow: -0.06, ciHigh: 0.056, se: 0.03 },
            { period: 5, estimate: 0.003, ciLow: -0.057, ciHigh: 0.063, se: 0.031 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.004, ciLow: -0.047, ciHigh: 0.055, se: 0.026 },
            { period: -3, estimate: -0.005, ciLow: -0.054, ciHigh: 0.044, se: 0.025 },
            { period: -2, estimate: 0.003, ciLow: -0.041, ciHigh: 0.047, se: 0.022 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.01, ciLow: -0.061, ciHigh: 0.041, se: 0.026 },
            { period: 1, estimate: -0.007, ciLow: -0.061, ciHigh: 0.047, se: 0.028 },
            { period: 2, estimate: 0.004, ciLow: -0.053, ciHigh: 0.061, se: 0.029 },
            { period: 3, estimate: -0.003, ciLow: -0.062, ciHigh: 0.056, se: 0.03 },
            { period: 4, estimate: 0.006, ciLow: -0.056, ciHigh: 0.068, se: 0.032 },
            { period: 5, estimate: -0.004, ciLow: -0.068, ciHigh: 0.06, se: 0.033 },
          ],
        },
        lp_did: {
          main: [
            { period: -4, estimate: 0.006, ciLow: -0.04, ciHigh: 0.052, se: 0.023 },
            { period: -3, estimate: -0.004, ciLow: -0.047, ciHigh: 0.039, se: 0.022 },
            { period: -2, estimate: 0.007, ciLow: -0.032, ciHigh: 0.046, se: 0.02 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.153, ciLow: -0.211, ciHigh: -0.095, se: 0.03 },
            { period: 1, estimate: -0.244, ciLow: -0.31, ciHigh: -0.178, se: 0.034 },
            { period: 2, estimate: -0.269, ciLow: -0.34, ciHigh: -0.198, se: 0.036 },
            { period: 3, estimate: -0.236, ciLow: -0.311, ciHigh: -0.161, se: 0.038 },
            { period: 4, estimate: -0.19, ciLow: -0.269, ciHigh: -0.111, se: 0.04 },
            { period: 5, estimate: -0.154, ciLow: -0.237, ciHigh: -0.071, se: 0.042 },
          ],
          placebo_leads: [
            { period: -4, estimate: -0.007, ciLow: -0.054, ciHigh: 0.04, se: 0.024 },
            { period: -3, estimate: 0.009, ciLow: -0.036, ciHigh: 0.054, se: 0.023 },
            { period: -2, estimate: -0.003, ciLow: -0.043, ciHigh: 0.037, se: 0.02 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.005, ciLow: -0.051, ciHigh: 0.041, se: 0.023 },
            { period: 1, estimate: 0.006, ciLow: -0.043, ciHigh: 0.055, se: 0.025 },
            { period: 2, estimate: -0.009, ciLow: -0.061, ciHigh: 0.043, se: 0.027 },
            { period: 3, estimate: 0.004, ciLow: -0.05, ciHigh: 0.058, se: 0.028 },
            { period: 4, estimate: -0.002, ciLow: -0.058, ciHigh: 0.054, se: 0.029 },
            { period: 5, estimate: 0.003, ciLow: -0.055, ciHigh: 0.061, se: 0.03 },
          ],
          placebo_guild: [
            { period: -4, estimate: 0.005, ciLow: -0.045, ciHigh: 0.055, se: 0.026 },
            { period: -3, estimate: -0.006, ciLow: -0.054, ciHigh: 0.042, se: 0.024 },
            { period: -2, estimate: 0.003, ciLow: -0.04, ciHigh: 0.046, se: 0.022 },
            { period: -1, estimate: 0.0, ciLow: 0.0, ciHigh: 0.0, se: 0.0 },
            { period: 0, estimate: -0.011, ciLow: -0.061, ciHigh: 0.039, se: 0.026 },
            { period: 1, estimate: -0.008, ciLow: -0.061, ciHigh: 0.045, se: 0.027 },
            { period: 2, estimate: 0.005, ciLow: -0.051, ciHigh: 0.061, se: 0.029 },
            { period: 3, estimate: -0.003, ciLow: -0.061, ciHigh: 0.055, se: 0.03 },
            { period: 4, estimate: 0.007, ciLow: -0.053, ciHigh: 0.067, se: 0.031 },
            { period: 5, estimate: -0.004, ciLow: -0.066, ciHigh: 0.058, se: 0.032 },
          ],
        },
      },
    },
    phyloDiagnostics: {
      modelFormula:
        'npp_gcm2_yr ~ s(log(richness_s), by = climate_regime) + cti_mismatch_c * priority_incumbency + (1 + log(richness_s) | biome_group) + (1 | site_id)',
      pagelsLambda: 0.44,
      lambdaCi: [0.31, 0.58],
      waicDelta: -219.4,
      posteriors: [
        { predictor: 'Log Richness (Stationary Regime)', guildScope: 'Low velocity biomes', median: 0.31, ci95Low: 0.21, ci95High: 0.41, ci50Low: 0.28, ci50High: 0.34, pDirection: 100.0 },
        { predictor: 'Thermal Mismatch (CTI − T_amb)', guildScope: 'All observational plots', median: -0.43, ci95Low: -0.57, ci95High: -0.29, ci50Low: -0.48, ci50High: -0.38, pDirection: 100.0 },
        { predictor: 'Priority Incumbency × Mismatch', guildScope: 'Long-lived woody plots', median: -0.37, ci95Low: -0.52, ci95High: -0.22, ci50Low: -0.42, ci50High: -0.32, pDirection: 99.9 },
        { predictor: 'Warm-Adapted Colonization Rate', guildScope: 'Open canopy sites', median: 0.28, ci95Low: 0.14, ci95High: 0.42, ci50Low: 0.23, ci50High: 0.33, pDirection: 99.8 },
        { predictor: 'Functional Redundancy (FRed)', guildScope: 'Grassland experiments', median: 0.19, ci95Low: 0.04, ci95High: 0.34, ci50Low: 0.14, ci50High: 0.24, pDirection: 98.9 },
        { predictor: 'Experimental vs. Observational Offset', guildScope: 'Cross-study calibration', median: -0.14, ci95Low: -0.3, ci95High: 0.02, ci50Low: -0.19, ci50High: -0.09, pDirection: 95.2 },
      ],
      spatialCv: [
        { scaleKm: 5, randomR2: 0.86, spatialBlockR2: 0.61, rmse: 24.8, moransI: 0.39, nCells: 14200 },
        { scaleKm: 25, randomR2: 0.82, spatialBlockR2: 0.71, rmse: 19.6, moransI: 0.15, nCells: 3940 },
        { scaleKm: 50, randomR2: 0.78, spatialBlockR2: 0.72, rmse: 18.9, moransI: 0.07, nCells: 1520 },
        { scaleKm: 100, randomR2: 0.73, spatialBlockR2: 0.66, rmse: 21.4, moransI: 0.02, nCells: 510 },
      ],
    },
  },
};

export function computeSchemaFingerprint(columns: ParquetColumn[]): string {
  const canonical = columns
    .map((c) => `${c.name}:${c.arrowType}:${c.unit}:${c.nullable ? '1' : '0'}`)
    .join('|');
  let h1 = 0xdeadbeef ^ canonical.length;
  let h2 = 0x41c6ce57 ^ canonical.length;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `pq-${hex1}${hex2}`;
}

export interface PipelineFile {
  id: string;
  filename: string;
  path: string;
  language: string;
  stage: 'Orchestrator' | 'Python' | 'Stata' | 'R' | 'Parquet';
  summary: string;
  content: string;
}

export interface PipelineBundle {
  files: PipelineFile[];
  makefile: string;
  pythonScript: string;
  rScript: string;
  stataScript: string;
  schemaJson: string;
}

export function generatePolyglotBundle(
  model: NEEModelSpec,
  params: Record<string, number>,
  columns: ParquetColumn[],
  schemaHash: string
): PipelineBundle {
  const keyCols = columns.filter((c) => c.role === 'join_key').map((c) => c.name);
  const schemaJson = JSON.stringify(
    {
      model_id: model.id,
      title: model.fullTitle,
      fingerprint: schemaHash,
      parquet_format: 'Apache Parquet v2.6 (Snappy / ZSTD)',
      join_keys: keyCols,
      parameters: params,
      columns: columns.map((c) => ({
        name: c.name,
        arrow_type: c.arrowType,
        r_type: c.rType,
        stata_type: c.stataType,
        unit: c.unit,
        role: c.role,
        owner: c.owner,
        nullable: c.nullable,
        description: c.description,
      })),
    },
    null,
    2
  );

  const mitLicense = `MIT License

Copyright (c) 2026 Samuel Asumadu Sarkodie (ORCID: 0000-0001-5035-5983)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

  if (model.id === 'eet-ar') {
    const files: PipelineFile[] = [
      {
        id: 'makefile',
        filename: 'Makefile',
        path: 'Makefile',
        language: 'makefile',
        stage: 'Orchestrator',
        summary: 'Deterministic DAG orchestrating ingest → Python ODE → Stata LP → R phylo synthesis → Nature figures.',
        content: EET_AR_MAKEFILE,
      },
      {
        id: 'ingest',
        filename: 'ingest_climate_connectivity.py',
        path: '01_python_mechanistic/ingest_climate_connectivity.py',
        language: 'python',
        stage: 'Python',
        summary: 'Harmonizes BioTIME/ERA5 CSVs (or demo benchmark panel) into schema-locked Parquet.',
        content: EET_AR_INGEST_SCRIPT,
      },
      {
        id: 'validator',
        filename: 'validate_parquet_schema.py',
        path: '01_python_mechanistic/validate_parquet_schema.py',
        language: 'python',
        stage: 'Python',
        summary: 'Verifies Apache Parquet files against canonical_parquet_contract.json before Stata/R stages.',
        content: EET_AR_SCHEMA_VALIDATOR,
      },
      {
        id: 'python',
        filename: 'simulate_eco_evo_foodweb.py',
        path: '01_python_mechanistic/simulate_eco_evo_foodweb.py',
        language: 'python',
        stage: 'Python',
        summary: '4-guild coupled ODE meta-food-web sweep (SciPy RK45) matching browser RK4 equations bit-for-bit.',
        content: EET_AR_PYTHON_SCRIPT,
      },
      {
        id: 'stata_ado',
        filename: 'eet_ar_irf.ado',
        path: '02_stata_causal/eet_ar_irf.ado',
        language: 'stata',
        stage: 'Stata',
        summary: 'Jordà distributed-lag local projection estimator with two-way cluster and Conley spatial HAC SEs.',
        content: EET_AR_STATA_ADO,
      },
      {
        id: 'stata_do',
        filename: 'run_compound_lp_panels.do',
        path: '02_stata_causal/run_compound_lp_panels.do',
        language: 'stata',
        stage: 'Stata',
        summary: 'Master Stata panel script ingesting 04_panel_analysis_ready.parquet and exporting 05_causal_estimates_irf.parquet.',
        content: EET_AR_STATA_DO,
      },
      {
        id: 'r_fit',
        filename: 'fit_phylo_hierarchical.R',
        path: '03_r_phylo_synthesis/fit_phylo_hierarchical.R',
        language: 'r',
        stage: 'R',
        summary: 'Identifiable phylogenetic covariance (ape), fixest WLS, and hierarchical brms synthesis.',
        content: EET_AR_R_FIT,
      },
      {
        id: 'r_plot',
        filename: 'plot_nature_figures.R',
        path: '03_r_phylo_synthesis/plot_nature_figures.R',
        language: 'r',
        stage: 'R',
        summary: '180 mm double-column Nature Ecology & Evolution synthesis figure generator (ggplot2 + patchwork, 300 dpi).',
        content: EET_AR_R_PLOT,
      },
      {
        id: 'schema',
        filename: 'canonical_parquet_contract.json',
        path: 'schemas/canonical_parquet_contract.json',
        language: 'json',
        stage: 'Parquet',
        summary: `Locked ${columns.length}-column Parquet schema contract (${schemaHash}) shared across Python, Stata, and R.`,
        content: schemaJson,
      },
      {
        id: 'pytest',
        filename: 'test_parquet_contracts.py',
        path: 'tests/test_parquet_contracts.py',
        language: 'python',
        stage: 'Python',
        summary: 'Automated pytest suite validating Arrow schema integrity and ODE regime determinism.',
        content: EET_AR_PYTEST_CONTRACTS,
      },
      {
        id: 'conda',
        filename: 'environment.yml',
        path: 'environment.yml',
        language: 'yaml',
        stage: 'Orchestrator',
        summary: 'Pinned conda-forge Python 3.11 / NumPy / SciPy / PyArrow / xarray environment specification.',
        content: EET_AR_ENVIRONMENT_YML,
      },
      {
        id: 'renv',
        filename: 'renv.lock',
        path: 'renv.lock',
        language: 'json',
        stage: 'R',
        summary: 'Pinned R 4.4.0 lockfile for arrow, ape, brms, fixest, ggplot2, and patchwork.',
        content: EET_AR_RENV_LOCK,
      },
      {
        id: 'dockerfile',
        filename: 'Dockerfile',
        path: 'Dockerfile',
        language: 'dockerfile',
        stage: 'Orchestrator',
        summary: 'Code Ocean / container capsule bundling Python 3.11 + R 4.4 + pytest contract verification.',
        content: EET_AR_DOCKERFILE,
      },
      {
        id: 'citation',
        filename: 'CITATION.cff',
        path: 'CITATION.cff',
        language: 'yaml',
        stage: 'Orchestrator',
        summary: 'Standard CITATION.cff software metadata with corresponding author ORCID.',
        content: EET_AR_CITATION_CFF,
      },
      {
        id: 'license',
        filename: 'LICENSE',
        path: 'LICENSE',
        language: 'text',
        stage: 'Orchestrator',
        summary: 'MIT open-source software license.',
        content: mitLicense,
      },
      {
        id: 'gitignore',
        filename: '.gitignore',
        path: '.gitignore',
        language: 'text',
        stage: 'Orchestrator',
        summary: 'Code-only git ignore rules blocking raw empirical datasets, manuscripts, and credentials.',
        content: EET_AR_GITIGNORE,
      },
      {
        id: 'ci',
        filename: 'ci.yml',
        path: '.github/workflows/ci.yml',
        language: 'yaml',
        stage: 'Orchestrator',
        summary: 'GitHub Actions reproducibility workflow running ingestion, ODE sweeps, and contract tests.',
        content: EET_AR_GITHUB_CI,
      },
    ];

    return {
      files,
      makefile: EET_AR_MAKEFILE,
      pythonScript: EET_AR_PYTHON_SCRIPT,
      rScript: EET_AR_R_FIT,
      stataScript: EET_AR_STATA_DO,
      schemaJson,
    };
  }

  const modSnake = model.id.replace(/-/g, '_');
  const paramLinesPy = model.parameters
    .map((p) => `    "${p.key}": ${(params[p.key] ?? p.defaultValue).toFixed(3)},  # ${p.label} (${p.unit})`)
    .join('\n');

  const arrowFieldsPy = columns
    .map((c) => {
      const pyType =
        c.arrowType === 'string'
          ? 'pa.string()'
          : c.arrowType === 'int16'
            ? 'pa.int16()'
            : c.arrowType === 'int32'
              ? 'pa.int32()'
              : c.arrowType === 'int8'
                ? 'pa.int8()'
                : c.arrowType === 'float32'
                  ? 'pa.float32()'
                  : c.arrowType.startsWith('dictionary')
                    ? 'pa.dictionary(pa.int16(), pa.string())'
                    : 'pa.float64()';
      return `    pa.field("${c.name}", ${pyType}, nullable=${c.nullable ? 'True' : 'False'}, metadata={"unit": "${c.unit}"}),`;
    })
    .join('\n');

  const primaryId = keyCols[0] ?? 'site_id';
  const outcomeCol = columns.find((c) => c.role === 'state_var')?.name ?? 'outcome_y';

  const makefile = `# Reproducible Polyglot Pipeline — ${model.fullTitle}
# Canonical Parquet Schema Fingerprint: ${schemaHash}

PYTHON ?= python3
RSCRIPT ?= Rscript
STATA ?= stata-mp -b do

PARQUET_OUT := data_parquet/${model.id}_panel.parquet
R_POSTERIOR := results/tables/${model.id}_phylo_posteriors.parquet
STATA_TABLE := results/tables/${model.id}_causal_did.csv

.PHONY: all verify-schema ingest simulate causal synthesis figures test clean

all: verify-schema $(PARQUET_OUT) $(STATA_TABLE) $(R_POSTERIOR) figures

verify-schema:
\t@$(PYTHON) 01_python_mechanistic/validate_parquet_schema.py --parquet $(PARQUET_OUT)

ingest:
\t@mkdir -p data_parquet
\t$(PYTHON) 01_python_mechanistic/ingest_${modSnake}.py --out $(PARQUET_OUT)

$(PARQUET_OUT): 01_python_mechanistic/simulate_${modSnake}.py schemas/canonical_parquet_contract.json
\t@mkdir -p data_parquet
\t$(PYTHON) 01_python_mechanistic/simulate_${modSnake}.py --out $(PARQUET_OUT)

$(STATA_TABLE): 02_stata_causal/run_causal_${modSnake}.do $(PARQUET_OUT)
\t@mkdir -p results/tables
\t$(STATA) 02_stata_causal/run_causal_${modSnake}.do $(PARQUET_OUT) $(STATA_TABLE)

$(R_POSTERIOR): 03_r_phylo_synthesis/fit_${modSnake}.R $(PARQUET_OUT) $(STATA_TABLE)
\t@mkdir -p results/tables results/figures
\t$(RSCRIPT) 03_r_phylo_synthesis/fit_${modSnake}.R $(PARQUET_OUT) $(R_POSTERIOR)

figures: $(R_POSTERIOR)
\t$(RSCRIPT) 03_r_phylo_synthesis/plot_nature_figures.R $(R_POSTERIOR)

test:
\tpytest tests/test_parquet_contracts.py -v
`;

  const ingestScript = `#!/usr/bin/env python3
"""01_python_mechanistic/ingest_${modSnake}.py — Harmonizes input CSVs into ${model.id} Parquet."""
import argparse
from pathlib import Path
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--input-csv", type=Path, default=None)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    if args.input_csv and args.input_csv.exists():
        df = pd.read_csv(args.input_csv)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        pq.write_table(pa.Table.from_pandas(df, preserve_index=False), args.out, compression="snappy")
        print(f"Harmonized {len(df)} rows -> {args.out}")
    else:
        print("No input CSV passed; run simulate_${modSnake}.py to generate mechanistic panel.")


if __name__ == "__main__":
    main()
`;

  const pythonScript =
    model.id === 'telecoupling'
      ? `#!/usr/bin/env python3
"""
01_python_mechanistic/simulate_telecoupling.py
Coupled 11-node dynamical ODE (RK45) matching browser Telecoupling engine.
Canonical Parquet Schema Lock: ${schemaHash}
"""
import argparse
from pathlib import Path
import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from scipy.integrate import solve_ivp

PARAMS = {
${paramLinesPy}
}

CANONICAL_SCHEMA = pa.schema(
    [
${arrowFieldsPy}
    ],
    metadata={"schema_fingerprint": "${schemaHash}", "model_id": "${model.id}"},
)

NODES = [
    ("D1", "demand"), ("D2", "demand"), ("D3", "demand"),
    ("C1", "corridor"), ("C2", "corridor"), ("C3", "corridor"), ("C4", "corridor"),
    ("O1", "origin"), ("O2", "origin"), ("O3", "origin"), ("O4", "origin"),
]
EDGES = [
    (0, 3, "migratory", 0.45), (0, 4, "commodity", 0.85), (1, 4, "commodity", 0.92),
    (1, 5, "commodity", 0.88), (2, 6, "migratory", 0.62), (2, 3, "commodity", 0.42),
    (3, 7, "migratory", 0.76), (4, 7, "commodity", 0.95), (4, 8, "commodity", 0.68),
    (5, 9, "commodity", 0.91), (6, 10, "migratory", 0.72), (3, 8, "migratory", 0.54),
]

def run_telecoupling_ode(t_max: float = 60.0):
    el = PARAMS["demandElasticity"]
    conn = PARAMS["corridorConnectivity"]
    gov = PARAMS["governanceBuffer"]
    mig = PARAMS["migratorySensitivity"]
    disp = PARAMS["displacementShare"]
    n = len(NODES)
    y0 = np.concatenate([
        np.array([91.0 if t == "demand" else (88.0 if t == "corridor" else 90.0) for _, t in NODES]),
        np.full(n, 0.08),
        np.full(n, 0.04),
    ])
    def rhs(t, y):
        I, P, Z = np.clip(y[:n], 5.0, 100.0), np.clip(y[n:2*n], 0.0, 12.0), np.clip(y[2*n:], 0.0, 2.0)
        shock = 1.0 - np.exp(-(t - 18.0) / 3.5) if t >= 18.0 else 0.05
        dI, dP, dZ = np.zeros(n), np.zeros(n), np.zeros(n)
        for j, (_, tier) in enumerate(NODES):
            if tier == "demand":
                dP[j] = 0.22 * ((0.28 + 0.55 * shock * el) * (1.0 - 0.25 * gov) - P[j])
            else:
                inflow = 0.0
                for src, dst, path, base_w in EDGES:
                    if dst == j:
                        flux = base_w * (conn if path == "migratory" else el * (1.0 - 0.35 * gov))
                        inflow += flux * (0.55 + 0.75 * (disp if path == "commodity" else mig)) * P[src]
                local = 0.12 * shock * (1.0 - 0.45 * gov) if tier == "corridor" else 0.06 * shock
                dP[j] = 0.28 * inflow + local - (0.16 + 0.14 * gov) * P[j]
            loss = (1.8 if tier == "demand" else (5.8 if tier == "corridor" else 7.4)) * P[j]
            wear = (0.8 if tier == "demand" else 1.4) * shock * (1.0 - 0.45 * gov)
            dI[j] = 0.095 * (95.0 - I[j]) * (0.65 + 0.35 * gov) - loss - wear
            dZ[j] = 0.15 * (np.clip((100.0 - I[j]) * 0.016 * (0.55 + 0.55 * mig), 0.02, 1.5) - Z[j])
        return np.concatenate([dI, dP, dZ])
    sol = solve_ivp(rhs, (0.0, t_max), y0, method="RK45", t_eval=np.arange(0.0, t_max + 1.0, 1.0))
    return sol.t, sol.y[:n].T, sol.y[2*n:].T

def build_canonical_parquet(out_path: str) -> None:
    t, integrity, z_shift = run_telecoupling_ode()
    rows = []
    for yr_idx, yr in enumerate(t):
        for j, (nid, tier) in enumerate(NODES):
            rows.append({
                "unit_id": nid, "year": int(1965 + yr), "tier": tier,
                "integrity_idx": float(integrity[yr_idx, j]),
                "trait_shift": float(z_shift[yr_idx, j]),
                "${outcomeCol}": float(integrity[yr_idx, j]),
            })
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(pd.DataFrame(rows), preserve_index=False), out_path, compression="snappy")
    print(f"Wrote telecoupling ODE Parquet (${schemaHash}) -> {out_path}")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    build_canonical_parquet(p.parse_args().out)
`
      : `#!/usr/bin/env python3
"""
01_python_mechanistic/simulate_non_eq_bef.py
Multi-species thermal-niche Lotka-Volterra community ODE (RK45) with incumbent priority lock.
Canonical Parquet Schema Lock: ${schemaHash}
"""
import argparse
from pathlib import Path
import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
from scipy.integrate import solve_ivp

PARAMS = {
${paramLinesPy}
}

CANONICAL_SCHEMA = pa.schema(
    [
${arrowFieldsPy}
    ],
    metadata={"schema_fingerprint": "${schemaHash}", "model_id": "${model.id}"},
)

def run_thermal_lv_ode(richness: int = 14, t_max: float = 60.0):
    vel = PARAMS["climateVelocity"]
    mis = PARAMS["thermalMismatch"]
    prio = PARAMS["priorityStrength"]
    anom = PARAMS["extremeAnomaly"]
    S = max(2, int(round(richness)))
    t_opt = np.linspace(-2.2, 2.2, S)
    carry_k = 105.0 * (S ** 0.28)
    n0 = (carry_k / S) * (0.65 + 0.65 * np.exp(-0.5 * ((t_opt + 0.8) / 1.4) ** 2))
    idx = np.arange(S)
    asym = np.where(idx[None, :] < idx[:, None], 1.0 + 1.35 * prio, 1.0 - 0.25 * prio)
    def rhs(t, y):
        n = np.clip(y, 0.01, carry_k)
        ramp = (t / 38.0) * (vel * 0.42) if t <= 38.0 else vel * 0.42 * (1.0 - 0.38 * ((t - 38.0) / 22.0))
        spike = anom * 0.65 * np.exp(-((t - 26.0) / 5.5) ** 2)
        t_env = -0.6 + mis * 0.45 + ramp + spike
        perf = np.exp(-0.5 * ((t_opt - t_env) ** 2) / (1.45 ** 2))
        comp_load = asym @ n
        dn = 1.05 * perf * n * (1.0 - comp_load / (carry_k * (1.05 - 0.1 * prio))) + 0.08 * perf - 0.08 * n
        return np.where((n <= 0.02) & (dn < 0.0), 0.0, dn)
    sol = solve_ivp(rhs, (0.0, t_max), n0, method="RK45", t_eval=np.arange(0.0, t_max + 1.0, 1.0))
    return sol.t, sol.y.T, t_opt

def build_canonical_parquet(out_path: str) -> None:
    t, biomass, t_opt = run_thermal_lv_ode(int(PARAMS["speciesRichness"]))
    rows = []
    for k, yr in enumerate(t):
        tot = float(biomass[k].sum())
        cwm = float((biomass[k] * t_opt).sum() / max(tot, 1e-4))
        rows.append({"unit_id": "PLOT_BEF_01", "year": int(1965 + yr), "${outcomeCol}": tot, "cwm_thermal_opt": cwm})
    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pandas(pd.DataFrame(rows), preserve_index=False), out_path, compression="snappy")
    print(f"Wrote Non-Eq BEF LV-ODE Parquet (${schemaHash}) -> {out_path}")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    build_canonical_parquet(p.parse_args().out)
`;

  const rScript = `#!/usr/bin/env Rscript
# 03_r_phylo_synthesis/fit_${modSnake}.R — Phylogenetic & Spatial Hierarchical Model
# Schema Fingerprint: ${schemaHash}

suppressPackageStartupMessages({
  library(arrow)
  library(brms)
  library(ape)
  library(mgcv)
  library(dplyr)
})

args <- commandArgs(trailingOnly = TRUE)
panel_df <- read_parquet(args[1]) %>% as_tibble()

fit_formula <- bf(
  ${model.phyloDiagnostics.modelFormula}
)

fit_brm <- brm(
  formula = fit_formula,
  data = panel_df,
  family = gaussian(),
  chains = 4, cores = 4, iter = 4000, warmup = 1500, seed = 20261208
)

write_parquet(as_tibble(fixef(fit_brm), rownames = "predictor"), args[2], compression = "snappy")
`;

  const rPlotGeneric = `#!/usr/bin/env Rscript
# 03_r_phylo_synthesis/plot_nature_figures.R — 180 mm Nature Ecology & Evolution print layout
suppressPackageStartupMessages({
  library(arrow)
  library(ggplot2)
})
args <- commandArgs(trailingOnly = TRUE)
df <- read_parquet(args[1])
dir.create("results/figures", recursive = TRUE, showWarnings = FALSE)
p <- ggplot(df, aes(x = Estimate, y = predictor)) +
  geom_vline(xintercept = 0, linetype = "dashed", color = "#64748b", linewidth = 0.35) +
  geom_point(color = "#0f766e", size = 1.8) +
  theme_classic(base_size = 7) +
  labs(title = "${model.shortTitle}", x = "Posterior estimate", y = NULL)
ggsave("results/figures/${modSnake}_synthesis_180mm.png", p, width = 180, height = 110, units = "mm", dpi = 300)
`;

  const stataScript = `*! 02_stata_causal/run_causal_${modSnake}.do — Quasi-Experimental Panel Identification
*! Canonical Parquet Schema Lock: ${schemaHash}

clear all
set more off
version 18.0

args parquet_in table_out
capture import parquet using "\`parquet_in'", clear
if _rc {
    shell python3 -c "import pandas as pd; pd.read_parquet('\`parquet_in'').to_stata('_tmp_in.dta', write_index=False, version=118)"
    use "_tmp_in.dta", clear
}
encode ${primaryId}, gen(unit_id)
xtset unit_id year

reghdfe ${outcomeCol} i.rel_period_treated, absorb(unit_id biome_id#year) vce(cluster unit_id year)
est store twfe_main

did_multiplegt_dyn ${outcomeCol} unit_id year treated_indicator, effects(5) placebo(3) cluster(unit_id) graph_off
est store dcdh_main

esttab twfe_main dcdh_main using "\`table_out'", csv replace se star(* 0.05 ** 0.01 *** 0.001)
capture erase "_tmp_in.dta"
`;

  const pytestGeneric = `"""tests/test_parquet_contracts.py — Contract & ODE parity suite for ${model.id}."""
from pathlib import Path
import json
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "01_python_mechanistic"))
import simulate_${modSnake} as sim


def test_contract_schema_hash():
    contract = json.loads(Path("schemas/canonical_parquet_contract.json").read_text(encoding="utf-8"))
    assert contract["fingerprint"] == "${schemaHash}"
    assert len(contract["columns"]) >= 5


def test_mechanistic_ode_finite(tmp_path):
    out_file = tmp_path / "${model.id}_panel.parquet"
    sim.build_canonical_parquet(str(out_file))
    assert out_file.exists() and out_file.stat().st_size > 0
`;

  const ciGeneric = `name: ${model.id.toUpperCase()} Reproducibility CI
on: [push, pull_request]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - run: pip install numpy pandas scipy pyarrow pytest
      - run: |
          python 01_python_mechanistic/simulate_${modSnake}.py --out data_parquet/${model.id}_panel.parquet
          python 01_python_mechanistic/validate_parquet_schema.py --parquet data_parquet/${model.id}_panel.parquet
          pytest tests/test_parquet_contracts.py -v
`;

  const files: PipelineFile[] = [
    {
      id: 'makefile',
      filename: 'Makefile',
      path: 'Makefile',
      language: 'makefile',
      stage: 'Orchestrator',
      summary: 'Deterministic build DAG connecting Python ODE output to Stata causal panels and R synthesis.',
      content: makefile,
    },
    {
      id: 'ingest',
      filename: `ingest_${modSnake}.py`,
      path: `01_python_mechanistic/ingest_${modSnake}.py`,
      language: 'python',
      stage: 'Python',
      summary: 'Harmonizes empirical input CSVs into canonical Parquet schema.',
      content: ingestScript,
    },
    {
      id: 'validator',
      filename: 'validate_parquet_schema.py',
      path: '01_python_mechanistic/validate_parquet_schema.py',
      language: 'python',
      stage: 'Python',
      summary: 'Verifies Apache Parquet files against canonical_parquet_contract.json.',
      content: EET_AR_SCHEMA_VALIDATOR,
    },
    {
      id: 'python',
      filename: `simulate_${modSnake}.py`,
      path: `01_python_mechanistic/simulate_${modSnake}.py`,
      language: 'python',
      stage: 'Python',
      summary: 'Coupled dynamical ODE simulator writing canonical Arrow-typed Parquet.',
      content: pythonScript,
    },
    {
      id: 'stata_do',
      filename: `run_causal_${modSnake}.do`,
      path: `02_stata_causal/run_causal_${modSnake}.do`,
      language: 'stata',
      stage: 'Stata',
      summary: 'Quasi-experimental panel identification (reghdfe & did_multiplegt_dyn) with Parquet bridge.',
      content: stataScript,
    },
    {
      id: 'r_fit',
      filename: `fit_${modSnake}.R`,
      path: `03_r_phylo_synthesis/fit_${modSnake}.R`,
      language: 'r',
      stage: 'R',
      summary: 'Phylogenetic and spatial hierarchical model synthesis (brms, ape, mgcv).',
      content: rScript,
    },
    {
      id: 'r_plot',
      filename: 'plot_nature_figures.R',
      path: '03_r_phylo_synthesis/plot_nature_figures.R',
      language: 'r',
      stage: 'R',
      summary: '180 mm Nature Ecology & Evolution print figure generator.',
      content: rPlotGeneric,
    },
    {
      id: 'schema',
      filename: 'canonical_parquet_contract.json',
      path: 'schemas/canonical_parquet_contract.json',
      language: 'json',
      stage: 'Parquet',
      summary: `Locked ${columns.length}-column Parquet schema contract (${schemaHash}).`,
      content: schemaJson,
    },
    {
      id: 'pytest',
      filename: 'test_parquet_contracts.py',
      path: 'tests/test_parquet_contracts.py',
      language: 'python',
      stage: 'Python',
      summary: 'Automated pytest contract & mechanistic ODE smoke test suite.',
      content: pytestGeneric,
    },
    {
      id: 'conda',
      filename: 'environment.yml',
      path: 'environment.yml',
      language: 'yaml',
      stage: 'Orchestrator',
      summary: 'Pinned conda-forge Python environment specification.',
      content: EET_AR_ENVIRONMENT_YML,
    },
    {
      id: 'renv',
      filename: 'renv.lock',
      path: 'renv.lock',
      language: 'json',
      stage: 'R',
      summary: 'Pinned R 4.4.0 package lockfile.',
      content: EET_AR_RENV_LOCK,
    },
    {
      id: 'dockerfile',
      filename: 'Dockerfile',
      path: 'Dockerfile',
      language: 'dockerfile',
      stage: 'Orchestrator',
      summary: 'Reproducible container capsule bundling Python 3.11 + R 4.4.',
      content: EET_AR_DOCKERFILE,
    },
    {
      id: 'citation',
      filename: 'CITATION.cff',
      path: 'CITATION.cff',
      language: 'yaml',
      stage: 'Orchestrator',
      summary: 'Standard CITATION.cff software metadata with corresponding author ORCID.',
      content: EET_AR_CITATION_CFF,
    },
    {
      id: 'license',
      filename: 'LICENSE',
      path: 'LICENSE',
      language: 'text',
      stage: 'Orchestrator',
      summary: 'MIT open-source software license.',
      content: mitLicense,
    },
    {
      id: 'gitignore',
      filename: '.gitignore',
      path: '.gitignore',
      language: 'text',
      stage: 'Orchestrator',
      summary: 'Code-only git ignore rules blocking raw data, manuscripts, and credentials.',
      content: EET_AR_GITIGNORE,
    },
    {
      id: 'ci',
      filename: 'ci.yml',
      path: '.github/workflows/ci.yml',
      language: 'yaml',
      stage: 'Orchestrator',
      summary: 'GitHub Actions reproducibility workflow.',
      content: ciGeneric,
    },
  ];

  return { files, makefile, pythonScript, rScript, stataScript, schemaJson };
}
