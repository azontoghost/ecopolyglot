import { CausalEstimatorId, ModelId } from '../types/models';

export interface NumberedEquationSpec {
  number: string;
  title: string;
  tex: string;
  note?: string;
}

export interface ParameterSymbolTex {
  paramKey: string;
  tex: string;
  label: string;
}

export interface ModelEquationSuite {
  heading: string;
  solverTag: string;
  equations: NumberedEquationSpec[];
  symbols: ParameterSymbolTex[];
}

/**
 * Exact LaTeX symbol lookup for parameter sliders and interactive equation pills.
 */
export const PARAM_TEX_SYMBOLS: Record<string, string> = {
  // Model 01: EET-AR
  evoSpeed: 'h^2\\sigma_z^2',
  connIndex: 'C_{ip}',
  shockSynchrony: '\\rho_{\\mathrm{sync}}',
  distReturnYrs: '\\Delta t_{\\mathrm{dist}}',
  rewiringStrength: '\\omega_{\\mathrm{rew}}',
  // Model 02: Telecoupling
  demandElasticity: '\\varepsilon_d',
  corridorConnectivity: '\\kappa_{\\mathrm{corr}}',
  governanceBuffer: '\\gamma_{\\mathrm{gov}}',
  migratorySensitivity: '\\varphi_{\\mathrm{mig}}',
  displacementShare: '\\delta_{\\mathrm{disp}}',
  // Model 03: Non-Eq BEF
  climateVelocity: 'v_{\\mathrm{clim}}',
  thermalMismatch: '\\Delta T_{\\mathrm{mis}}',
  priorityStrength: '\\phi_{\\mathrm{prio}}',
  speciesRichness: 'S_{\\mathrm{pool}}',
  extremeAnomaly: '\\Delta T_{\\mathrm{ext}}',
};

/**
 * Mechanistic ODE governing equations for all 3 conceptual frameworks.
 */
export const MODEL_EQUATION_SUITES: Record<ModelId, ModelEquationSuite> = {
  'eet-ar': {
    heading:
      'Coupled Eco-Evolutionary Meta-Food-Web Equations (Hover or click a symbol to highlight its slider)',
    solverTag: '9 patches × 4 guilds · RK4 / SciPy RK45',
    equations: [
      {
        number: '1',
        title: 'Meta-Food-Web Biomass Dynamics (Allee Fold, Trophic Rewiring & Spatial Dispersal)',
        tex: '\\frac{dB_{ik}}{dt} = B_{ik}\\!\\left[r_k(\\bar{z}_{ik}, E_i) - \\alpha_k B_{ik} + \\sum_{l} F_{kl}(\\omega_{\\mathrm{rew}}) - M_{\\mathrm{shock}}(\\Delta t_{\\mathrm{dist}}, \\rho_{\\mathrm{sync}}) - A_k(B_{ik})\\right] + \\sum_{p \\neq i} m\\, C_{ip}\\,(B_{pk} - B_{ik})',
      },
      {
        number: '2',
        title: 'Quantitative Genetic Trait Evolution & Dispersal-Mediated Gene Flow',
        tex: '\\frac{d\\bar{z}_{ik}}{dt} = \\left(h^2\\sigma_z^2\\right)\\frac{\\partial W_{ik}}{\\partial \\bar{z}_{ik}} + \\sum_{p \\neq i} \\frac{1}{4}\\, m\\, C_{ip}\\,\\frac{B_{pk}}{B_{ik}}\\left(\\bar{z}_{pk} - \\bar{z}_{ik}\\right)',
      },
      {
        number: '3',
        title: 'Critical Slowing Down Early-Warning Signal (Detrended Rolling Lag-1 Autocorrelation)',
        tex: '\\mathrm{AR}(1)_t = \\frac{\\sum_{s=t-w+1}^{t} \\tilde{B}_{s-1}\\,\\tilde{B}_s}{\\sum_{s=t-w+1}^{t} \\tilde{B}_{s-1}^2}, \\qquad w = 12\\,\\mathrm{yr}',
      },
    ],
    symbols: [
      { tex: 'h^2\\sigma_z^2', paramKey: 'evoSpeed', label: 'Evolutionary speed' },
      { tex: 'C_{ip}', paramKey: 'connIndex', label: 'Landscape connectivity' },
      { tex: '\\rho_{\\mathrm{sync}}', paramKey: 'shockSynchrony', label: 'Spatial shock synchrony' },
      { tex: '\\Delta t_{\\mathrm{dist}}', paramKey: 'distReturnYrs', label: 'Return interval' },
      { tex: '\\omega_{\\mathrm{rew}}', paramKey: 'rewiringStrength', label: 'Trophic rewiring' },
    ],
  },
  telecoupling: {
    heading:
      'Telecoupled Supply-Chain & Migratory Flyway Network ODEs (Hover or click a symbol to highlight its slider)',
    solverTag: '11-node coupled network · RK4 · Baselga β-diversity',
    equations: [
      {
        number: '1',
        title: 'Origin Node Ecological Integrity & Cross-Scale Spillover Flux',
        tex: '\\frac{dI_i}{dt} = r_i I_i\\!\\left(1 - I_i\\right) - D_{\\mathrm{local},i} - \\sum_{j \\in \\mathcal{N}(i)} \\varepsilon_d\\,\\kappa_{\\mathrm{corr}}\\, W_{ji}\\, S_j(t)\\,(1 - \\gamma_{\\mathrm{gov}})\\,\\delta_{\\mathrm{disp}}',
      },
      {
        number: '2',
        title: 'Baselga Spatial Beta-Diversity Turnover & Nestedness Decomposition',
        tex: '\\beta_{\\mathrm{sim}}(t) = \\frac{\\min(b, c)}{a + \\min(b, c)}, \\qquad \\beta_{\\mathrm{nes}}(t) = \\beta_{\\mathrm{sor}}(t) - \\beta_{\\mathrm{sim}}(t)',
      },
      {
        number: '3',
        title: 'Migratory Flyway Bottleneck Amplification Across Stopover Nodes',
        tex: '\\Psi_{\\mathrm{mig},i}(t) = \\varphi_{\\mathrm{mig}} \\sum_{k \\in \\mathcal{F}(i)} \\omega_{ik}\\!\\left(1 - I_k(t)\\right)',
      },
    ],
    symbols: [
      { tex: '\\varepsilon_d', paramKey: 'demandElasticity', label: 'Demand elasticity' },
      { tex: '\\kappa_{\\mathrm{corr}}', paramKey: 'corridorConnectivity', label: 'Corridor connectivity' },
      { tex: '\\gamma_{\\mathrm{gov}}', paramKey: 'governanceBuffer', label: 'Governance buffer' },
      { tex: '\\varphi_{\\mathrm{mig}}', paramKey: 'migratorySensitivity', label: 'Migratory sensitivity' },
      { tex: '\\delta_{\\mathrm{disp}}', paramKey: 'displacementShare', label: 'Displacement share' },
    ],
  },
  'non-eq-bef': {
    heading:
      'Non-Equilibrium Thermal-Niche BEF Community ODEs (Hover or click a symbol to highlight its slider)',
    solverTag: 'Multi-species Lotka–Volterra · RK4 · Richness S = 2–24',
    equations: [
      {
        number: '1',
        title: 'Thermal-Niche Lotka–Volterra Biomass with Incumbent Priority Competition',
        tex: '\\frac{dB_i}{dt} = B_i\\!\\left[r_i \\exp\\!\\left(-\\frac{\\left(T(t) - T_{\\mathrm{opt},i}\\right)^2}{2\\sigma_T^2}\\right) - \\sum_{j=1}^{S_{\\mathrm{pool}}} \\alpha_{ij}(\\phi_{\\mathrm{prio}})\\, B_j\\right] + m_{\\mathrm{imm}}\\, B_{\\mathrm{pool},i}',
      },
      {
        number: '2',
        title: 'Transient Biodiversity–Ecosystem Functioning Scaling Slope',
        tex: 'b_{\\mathrm{BEF}}(t) = \\frac{\\partial \\ln P(S, t)}{\\partial \\ln S}',
      },
      {
        number: '3',
        title: 'Biomass-Weighted Community Thermal Climate Debt',
        tex: '\\Delta T_{\\mathrm{debt}}(t) = T(t) - \\frac{\\sum_{i=1}^{S_{\\mathrm{pool}}} B_i(t)\\, T_{\\mathrm{opt},i}}{\\sum_{i=1}^{S_{\\mathrm{pool}}} B_i(t)}',
      },
    ],
    symbols: [
      { tex: 'v_{\\mathrm{clim}}', paramKey: 'climateVelocity', label: 'Climate velocity' },
      { tex: '\\Delta T_{\\mathrm{mis}}', paramKey: 'thermalMismatch', label: 'Thermal mismatch' },
      { tex: '\\phi_{\\mathrm{prio}}', paramKey: 'priorityStrength', label: 'Priority effect strength' },
      { tex: 'S_{\\mathrm{pool}}', paramKey: 'speciesRichness', label: 'Regional species pool' },
      { tex: '\\Delta T_{\\mathrm{ext}}', paramKey: 'extremeAnomaly', label: 'Extreme thermal anomaly' },
    ],
  },
};

/**
 * Causal panel econometric estimating equations dynamically synced to the active estimator.
 */
export function getCausalEstimatingEquation(
  modelId: ModelId,
  estimator: CausalEstimatorId
): NumberedEquationSpec {
  const outcome =
    modelId === 'eet-ar'
      ? '\\ln B_{ig,t'
      : modelId === 'telecoupling'
        ? '\\beta_{\\mathrm{sim},i,t'
        : '\\ln P_{i,t';

  const treatment =
    modelId === 'eet-ar'
      ? 'D^{\\mathrm{comp}}_{it}'
      : modelId === 'telecoupling'
        ? 'Z^{\\mathrm{tele}}_{it}'
        : 'D^{\\mathrm{vel}}_{it}';

  const singleControl =
    modelId === 'eet-ar'
      ? '+ \\gamma_h\\, D^{\\mathrm{single}}_{it}'
      : modelId === 'telecoupling'
        ? '+ \\gamma_h\\, D^{\\mathrm{local}}_{it}'
        : '+ \\gamma_h\\, \\Delta T^{\\mathrm{mis}}_{it}';

  if (estimator === 'lp_did') {
    return {
      number: '4',
      title: 'Distributed-Lag Local Projections Event-Study Specification (LP-DiD)',
      tex: `${outcome}+h} - ${outcome}-1} = \\beta_h\\,${treatment} ${singleControl} + \\alpha_{i,h} + \\lambda_{b(i),t,h} + \\varepsilon_{i,t+h}, \\qquad h \\in \\{-4,\\dots,+5\\}`,
    };
  }

  if (estimator === 'reghdfe') {
    return {
      number: '4',
      title: 'Two-Way Fixed-Effects Dynamic Event-Study Specification (reghdfe)',
      tex: `${outcome}} = \\sum_{\\substack{h=-4 \\\\ h \\neq -1}}^{+5} \\beta_h\\,\\mathbf{1}\\!\\left[t - E_i = h\\right] ${singleControl.replace('_h', '')} + \\alpha_i + \\lambda_{b(i),t} + \\varepsilon_{it}`,
    };
  }

  return {
    number: '4',
    title: 'Heterogeneity-Robust Staggered Difference-in-Differences Estimator (dCDH)',
    tex: '\\widehat{\\mathrm{DID}}_{+,h} = \\sum_{g,\\,t:\\,D_{g,t-1}=0,\\,D_{g,t}=1} w_{g,t}\\!\\left[\\left(Y_{g,t+h} - Y_{g,t-1}\\right) - \\bar{\\Delta}_{t+h}^{\\mathrm{never}}\\right], \\qquad h \\in \\{0,\\dots,+5\\}',
  };
}

/**
 * Bayesian phylogenetic hierarchical model equations (R brms / ape / fixest) per model.
 */
export const PHYLO_EQUATION_SPECS: Record<ModelId, NumberedEquationSpec> = {
  'eet-ar': {
    number: '5',
    title: 'Hierarchical Bayesian Phylogenetic & Spatial Gaussian-Process Synthesis',
    tex: 'y_{i,s} \\sim \\mathcal{N}\\!\\left(\\mu_0 + \\beta_1 V_{A,s} + \\beta_2 \\tau_i + \\beta_3\\left(V_{A,s}\\times\\tau_i\\right) + \\beta_4 \\ln d_s + \\beta_5 \\omega_{\\mathrm{rew},s} + u_{\\mathrm{phylo},s} + f_{\\mathrm{GP}}(\\mathrm{lon}_i, \\mathrm{lat}_i),\\; \\sigma^2\\right), \\quad \\mathbf{u}_{\\mathrm{phylo}} \\sim \\mathcal{N}\\!\\left(\\mathbf{0},\\; \\sigma_{\\mathrm{phylo}}^2\\,\\mathbf{A}_{\\mathrm{phylo}}(\\lambda)\\right)',
  },
  telecoupling: {
    number: '5',
    title: 'Hierarchical Bayesian Telecoupling Turnover & Phylogenetic Random-Effects Model',
    tex: '\\beta_{\\mathrm{sim},i,s} \\sim \\mathcal{N}\\!\\left(\\mu_0 + \\beta_1 E^{\\mathrm{tele}}_i + \\beta_2 L^{\\mathrm{dir}}_i + \\beta_3\\left(M_s \\times \\kappa_i\\right) + \\beta_4 \\gamma_{\\mathrm{gov},i} + u_{\\mathrm{corr},c(i)} + u_{\\mathrm{phylo},s},\\; \\sigma^2\\right), \\quad \\mathbf{u}_{\\mathrm{phylo}} \\sim \\mathcal{N}\\!\\left(\\mathbf{0},\\; \\sigma_{\\mathrm{phylo}}^2\\,\\mathbf{A}_{\\mathrm{phylo}}(\\lambda)\\right)',
  },
  'non-eq-bef': {
    number: '5',
    title: 'Hierarchical Generalized Additive Non-Equilibrium BEF & Climate-Debt Model',
    tex: '\\mathrm{NPP}_{i,b} \\sim \\mathcal{N}\\!\\left(\\mu_0 + f_{\\mathrm{reg}}\\left(\\ln S_i\\right) + \\beta_1 \\Delta T_{\\mathrm{mis},i} + \\beta_2 \\phi_{\\mathrm{prio},i} + \\beta_3\\left(\\Delta T_{\\mathrm{mis},i}\\times\\phi_{\\mathrm{prio},i}\\right) + u_{0,b} + u_{1,b}\\ln S_i + v_i,\\; \\sigma^2\\right)',
  },
};
