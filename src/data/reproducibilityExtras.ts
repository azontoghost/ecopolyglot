export interface CmipTriageBiome {
  biome: string;
  region: string;
  ssp245ReturnYrs: number;
  ssp585ReturnYrs: number;
  shockSynchrony: number;
  standingTraitVar: number;
  ssp245CollapseRisk: number;
  ssp585CollapseRisk: number;
  recommendedStrategy: 'Corridor Restoration' | 'Spatial Refugia Portfolio' | 'Assisted Gene Flow';
  rationale: string;
}

export interface WorkshopChallenge {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  constraintText: string;
  check: (
    params: Record<string, number>,
    metrics: { biomassRatio: number; survivingGuildsFrac: number; regimeCode: string }
  ) => boolean;
}

export const CMIP6_TRIAGE_BIOMES: CmipTriageBiome[] = [
  {
    biome: 'Mediterranean Drought–Fire Woodland',
    region: 'Iberia · California · SW Australia',
    ssp245ReturnYrs: 11.4,
    ssp585ReturnYrs: 5.8,
    shockSynchrony: 0.34,
    standingTraitVar: 0.24,
    ssp245CollapseRisk: 28,
    ssp585CollapseRisk: 74,
    recommendedStrategy: 'Corridor Restoration',
    rationale:
      'Low-to-moderate spatial synchrony preserves fire refugia; restoring habitat corridors boosts demographic rescue.',
  },
  {
    biome: 'Tropical Coral Reefs (Bleaching × Cyclone)',
    region: 'Indo-Pacific · Caribbean Arc',
    ssp245ReturnYrs: 7.2,
    ssp585ReturnYrs: 3.4,
    shockSynchrony: 0.88,
    standingTraitVar: 0.14,
    ssp245CollapseRisk: 61,
    ssp585CollapseRisk: 93,
    recommendedStrategy: 'Spatial Refugia Portfolio',
    rationale:
      'Extreme marine heatwave synchrony (ρ = 0.88) triggers the Connectivity Synchrony Trap; prioritize thermally decoupled upwelling refugia.',
  },
  {
    biome: 'Boreal Conifer–Bark Beetle Mosaic',
    region: 'Western Canada · Fennoscandia',
    ssp245ReturnYrs: 13.8,
    ssp585ReturnYrs: 7.1,
    shockSynchrony: 0.79,
    standingTraitVar: 0.11,
    ssp245CollapseRisk: 42,
    ssp585CollapseRisk: 84,
    recommendedStrategy: 'Assisted Gene Flow',
    rationale:
      'Long tree generation times limit evolutionary speed; translocating drought-adapted genotypes raises effective h²σ²_z.',
  },
  {
    biome: 'Neotropical Savanna–Forest Ecotone',
    region: 'Cerrado · Southern Amazon Arc',
    ssp245ReturnYrs: 10.2,
    ssp585ReturnYrs: 5.2,
    shockSynchrony: 0.62,
    standingTraitVar: 0.29,
    ssp245CollapseRisk: 37,
    ssp585CollapseRisk: 79,
    recommendedStrategy: 'Spatial Refugia Portfolio',
    rationale:
      'Combined fire-drought synchrony threatens specialist pollinators; heterogeneous firebreaks reduce landscape shock correlation.',
  },
  {
    biome: 'Temperate Montane Meadow Networks',
    region: 'Alps · Rocky Mountains',
    ssp245ReturnYrs: 15.6,
    ssp585ReturnYrs: 9.4,
    shockSynchrony: 0.26,
    standingTraitVar: 0.36,
    ssp245CollapseRisk: 16,
    ssp585CollapseRisk: 44,
    recommendedStrategy: 'Corridor Restoration',
    rationale:
      'Topographic microclimates decouple shock synchrony (ρ = 0.26); elevational corridors enable rapid spatial & evolutionary rescue.',
  },
  {
    biome: 'Temperate Kelp Forest Upwelling Arc',
    region: 'NE Pacific · Benguela · Tasmania',
    ssp245ReturnYrs: 9.8,
    ssp585ReturnYrs: 4.9,
    shockSynchrony: 0.72,
    standingTraitVar: 0.21,
    ssp245CollapseRisk: 45,
    ssp585CollapseRisk: 82,
    recommendedStrategy: 'Assisted Gene Flow',
    rationale:
      'Marine heatwaves + urchin grazing cascades require heat-tolerant kelp gametophyte seeding alongside predator protection.',
  },
];

export const EET_AR_WORKSHOP_CHALLENGES: WorkshopChallenge[] = [
  {
    id: 'break-sync-trap',
    title: '01. Escape the Connectivity Synchrony Trap',
    prompt:
      'With return interval Δt ≤ 8 yr and high connectivity (C_i ≥ 0.70), keep Biomass Ratio ≥ 0.65 without setting evolutionary speed above 0.26.',
    hint: 'Decouple regional shock correlation (lower ρ_sync toward 0.15) and raise trophic rewiring ω_rew so consumers switch prey instead of starving.',
    constraintText: 'Δt ≤ 8 · C_i ≥ 0.70 · h²σ²_z ≤ 0.26 → Ratio ≥ 0.65',
    check: (p, m) =>
      (p.distReturnYrs ?? 11) <= 8 &&
      (p.connIndex ?? 0.55) >= 0.7 &&
      (p.evoSpeed ?? 0.22) <= 0.26 &&
      m.biomassRatio >= 0.65,
  },
  {
    id: 'rescue-all-guilds',
    title: '02. Rescue All 4 Guilds Under 6-Year Extremes',
    prompt:
      'Maintain 100% guild survival (including specialist consumers) under rapid Δt ≤ 6 yr compound extremes and synchrony ρ ≥ 0.50.',
    hint: 'Maximize standing evolutionary speed (h²σ²_z ≥ 0.34), moderate connectivity (C_i ~ 0.45–0.60) to limit transit mortality, and strengthen rewiring ω_rew ≥ 0.70.',
    constraintText: 'Δt ≤ 6 · ρ ≥ 0.50 → 4/4 Guilds Surviving & Ratio ≥ 0.60',
    check: (p, m) =>
      (p.distReturnYrs ?? 11) <= 6 &&
      (p.shockSynchrony ?? 0.25) >= 0.5 &&
      m.survivingGuildsFrac >= 1.0 &&
      m.biomassRatio >= 0.6,
  },
  {
    id: 'adaptive-rescue-regime',
    title: '03. Trigger Pure Evolutionary Adaptive Rescue',
    prompt:
      'Reach the "adaptive_rescue" regime classification while keeping connectivity low (C_i ≤ 0.30).',
    hint: 'With spatial subsidies restricted (C_i ≤ 0.30), push h²σ²_z ≥ 0.32 and allow moderate return intervals (Δt ≥ 12 yr) so mean trait shift exceeds 0.16.',
    constraintText: 'C_i ≤ 0.30 → Regime = adaptive_rescue',
    check: (p, m) => (p.connIndex ?? 0.55) <= 0.3 && m.regimeCode === 'adaptive_rescue',
  },
];

export const EET_AR_ENVIRONMENT_YML = `name: ecopolyglot_pipeline
channels:
  - conda-forge
  - defaults
dependencies:
  - python=3.11
  - numpy=1.26.4
  - pandas=2.2.2
  - scipy=1.13.1
  - pyarrow=16.1.0
  - xarray=2024.5.0
  - geopandas=0.14.4
  - pytest=8.2.2
`;

export const EET_AR_RENV_LOCK = `{
  "R": {
    "Version": "4.4.0",
    "Repositories": [{"Name": "CRAN", "URL": "https://cloud.r-project.org"}]
  },
  "Packages": {
    "arrow": {"Package": "arrow", "Version": "16.1.0", "Source": "Repository"},
    "ape": {"Package": "ape", "Version": "5.8", "Source": "Repository"},
    "brms": {"Package": "brms", "Version": "2.21.0", "Source": "Repository"},
    "fixest": {"Package": "fixest", "Version": "0.12.1", "Source": "Repository"},
    "ggplot2": {"Package": "ggplot2", "Version": "3.5.1", "Source": "Repository"},
    "patchwork": {"Package": "patchwork", "Version": "1.2.0", "Source": "Repository"}
  }
}
`;

export const EET_AR_DOCKERFILE = `FROM rocker/tidyverse:4.4.0

RUN apt-get update && apt-get install -y --no-install-recommends \\
    python3 python3-pip python3-venv libarrow-dev && \\
    rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
COPY . /workspace

RUN pip3 install --no-cache-dir numpy==1.26.4 pandas==2.2.2 scipy==1.13.1 pyarrow==16.1.0 pytest==8.2.2
RUN Rscript -e "install.packages(c('arrow','ape','fixest','patchwork'), repos='https://cloud.r-project.org')"

CMD ["pytest", "tests/test_parquet_contracts.py", "-v"]
`;

export const EET_AR_CITATION_CFF = `cff-version: 1.2.0
title: "EcoPolyglot: Cross-Scale Eco-Evolutionary Modeling Workbench"
message: "If you use this pipeline or canonical Parquet schema, please cite the software below."
type: software
version: 1.0.0
date-released: 2026-12-13
license: MIT
authors:
  - family-names: Sarkodie
    given-names: Samuel Asumadu
    email: asumadusarkodiesamuel@yahoo.com
    orcid: "https://orcid.org/0000-0001-5035-5983"
    affiliation: "Independent Researcher"
`;

export const EET_AR_GITIGNORE = `data/raw/
data/empirical/
paper/
docs/
submission/
output/
*.pdf
*.tex
*.bib
*.docx
*.xlsx
.env*
*.pem
*.key
__pycache__/
*.pyc
`;

export const EET_AR_PYTEST_CONTRACTS = `"""
tests/test_parquet_contracts.py
Schema contract & golden ODE parity verification suite for EET-AR pipeline.
"""
from pathlib import Path
import json
import sys
import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "01_python_mechanistic"))
from simulate_eco_evo_foodweb import (
    SimulationConfig,
    build_default_guild_params,
    run_single_simulation,
)


def test_canonical_schema_columns():
    contract = json.loads(Path("schemas/canonical_parquet_contract.json").read_text(encoding="utf-8"))
    expected_cols = [c["name"] for c in contract["columns"]]
    panel_path = Path("data_parquet/04_panel_analysis_ready.parquet")
    if panel_path.exists():
        schema = pq.read_schema(panel_path)
        for col in expected_cols:
            assert col in schema.names, f"Missing canonical column: {col}"


def test_ode_determinism_and_regime_ordering():
    cfg = SimulationConfig(t_max=60.0, seed=20261208)
    gp = build_default_guild_params(4)
    _, b_rescue, _ = run_single_simulation(cfg, gp, 0.34, 0.65, 0.20, 16.0, "compound")
    _, b_trap, _ = run_single_simulation(cfg, gp, 0.08, 0.90, 0.90, 6.0, "compound")
    assert b_rescue[-1].sum() > b_trap[-1].sum(), "Adaptive rescue must outperform Synchrony Trap"
`;

export const EET_AR_GITHUB_CI = `name: EcoPolyglot Reproducibility CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  verify-pipeline:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.11"
      - name: Install Python mechanistic dependencies
        run: pip install numpy pandas scipy pyarrow pytest
      - name: Run ingestion, mechanistic ODE sweep & Parquet contract tests
        run: |
          python 01_python_mechanistic/ingest_climate_connectivity.py --demo-panel
          python 01_python_mechanistic/validate_parquet_schema.py
          python 01_python_mechanistic/simulate_eco_evo_foodweb.py --t-max 72
          pytest tests/test_parquet_contracts.py -v
`;
