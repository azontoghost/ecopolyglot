# EcoPolyglot

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25459318.svg)](https://doi.org/10.5281/zenodo.25459318)

Interactive cross-scale eco-evolutionary modeling workbench unifying **Python** (mechanistic ODE integration & empirical harmonization), **Stata** (quasi-experimental panel local projections & LP-DiD), and **R** (phylogenetic & spatial hierarchical synthesis) around a schema-locked **Apache Parquet** data contract.

**Live Interactive Workbench:** https://azontoghost.github.io/ecopolyglot/

## Core Research Architecture

1. **Eco-Evolutionary Tipping & Adaptive Rescue Under Compound Disturbances (EET-AR):** 9-patch, 4-guild spatial meta-food-web ODE solver (`RK4` in browser paired with `scipy.integrate.solve_ivp` `RK45` in Python verified to $|\Delta| \le 4 \times 10^{-5}$) testing compound nonlinearity, evolutionary rescue windows, connectivity synchrony traps, intrinsic fold-bifurcation hysteresis, 210-run Poisson-compound Monte Carlo collapse risk, and pre-terminal early-warning ROC-AUC.
2. **Telecoupled Trophic & Trait Spillovers Across Supply and Migration Networks:** Coupled 11-node dynamical ODE tracking demand/policy shocks propagating across commodity and migratory flyway corridors into origin biomes and Baselga beta-diversity turnover.
3. **Non-Equilibrium Biodiversity–Functioning Under Climate Non-Stationarity:** Multi-species thermal-niche Lotka–Volterra community ODE modeling priority-effect incumbent lock, accumulated climate debt, and transient BEF slope inversion.
4. **Empirical & Phylogenetic Verification Pipeline (`pipeline/`):** Harmonizes standardized longitudinal BioTIME cohorts (23 untreated studies, 108 plots, 2,124 plot-years) and opportunistic GBIF station records (36 stations, 5,616 rows) with daily ERA5/NASA POWER climatic water balance ($P - \mathrm{ET}_0$), 2022–2023 Marine SST/wave cross-validation, 5-GCM CMIP6 HighResMIP mid-century projections, and Open Tree of Life v3 species-level REML PGLS (`Pagel's λ`, `Blomberg's K`) + Spatial Block CV.

## Quick Start

```bash
npm install
npm run dev
```

### Verification & Build

```bash
npm run lint   # TypeScript type check
npm test       # Vitest parity, ODE, BioTIME alias CSV, and bundle suite
npm run build  # Production Vite bundle
```

## Author & Citation

- **Corresponding Author:** Samuel Asumadu Sarkodie (El99Link Research and Technologies LTD, Kumasi, Ghana)
- **Email:** `asumadusarkodiesamuel@yahoo.com`
- **ORCID:** [0000-0001-5035-5983](https://orcid.org/0000-0001-5035-5983)
- **Zenodo DOI (v1.0.0):** [10.5281/zenodo.25459318](https://doi.org/10.5281/zenodo.25459318) (Concept DOI: [10.5281/zenodo.25459317](https://doi.org/10.5281/zenodo.25459317))

```bibtex
@software{sarkodie_ecopolyglot_2026,
  author  = {Sarkodie, Samuel Asumadu},
  title   = {EcoPolyglot: Cross-Scale Eco-Evolutionary Modeling Workbench},
  year    = {2026},
  version = {1.0.0},
  doi     = {10.5281/zenodo.25459318},
  url     = {https://doi.org/10.5281/zenodo.25459318}
}
```

See `CITATION.cff` and `LICENSE` (Dual `AGPL-3.0-or-later` + El99Link Commercial Enterprise License; harmonized datasets under `CC BY-NC 4.0`).
