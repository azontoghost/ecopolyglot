import katex from 'katex';
import { describe, expect, it } from 'vitest';
import {
  getCausalEstimatingEquation,
  MODEL_EQUATION_SUITES,
  PARAM_TEX_SYMBOLS,
  PHYLO_EQUATION_SPECS,
} from '../src/data/equationsSpec';
import { computeSchemaFingerprint, generatePolyglotBundle, NEE_MODELS } from '../src/data/neeModels';
import { WORKBENCH_CITATION } from '../src/data/reproducibilityExtras';
import { computeHysteresisSweep } from '../src/engine/eetArOdeCore';
import { runGoldenParitySuite } from '../src/engine/parityCheck';
import {
  runEetArSimulation,
  runNonEqBefSimulation,
  runTelecouplingSimulation,
} from '../src/engine/simulations';
import {
  computeModelLocalSensitivity,
  runMultiModelSweep,
  runStochasticEnsemble,
} from '../src/engine/stochasticAndSensitivity';
import { ModelId } from '../src/types/models';
import {
  auditDatasetAgainstContract,
  estimatePanelIrfFromRawCsv,
  generateSampleRawEcologicalPanelCsv,
  parseDelimitedText,
  parseEmpiricalIrfUpload,
} from '../src/utils/csvParser';
import {
  buildRepoZipBlob,
  buildSourceDataZipBlob,
  generateLatexAndMethods,
} from '../src/utils/figureExport';

describe('EcoPolyglot Scientific & Reproducibility Suite', () => {
  it('matches frozen Python SciPy RK45 golden checkpoints within tolerance and regime', () => {
    const results = runGoldenParitySuite();
    expect(results.length).toBe(3);
    for (const r of results) {
      expect(r.absError).toBeLessThan(0.005);
      expect(r.repeatDiff).toBeLessThan(1e-12);
      expect(r.regimeMatch).toBe(true);
      expect(r.passed).toBe(true);
    }
  }, 15000);

  it('produces intrinsic deterministic hysteresis continuation without artificial scaling', () => {
    const sweep1 = computeHysteresisSweep(0.18, 0.55, 0.45, 0.45);
    const sweep2 = computeHysteresisSweep(0.18, 0.55, 0.45, 0.45);
    expect(sweep1.length).toBe(16);
    expect(sweep1).toEqual(sweep2);
    const fwd = sweep1.filter((p) => p.direction === 'forward');
    const bwd = sweep1.filter((p) => p.direction === 'backward');
    expect(fwd.length).toBe(8);
    expect(bwd.length).toBe(8);
    for (const pt of sweep1) {
      expect(Number.isFinite(pt.biomassRatio)).toBe(true);
      expect(pt.biomassRatio).toBeGreaterThan(0);
    }
  }, 15000);

  it('computes genuine detrended rolling patch AR(1) rather than a linear biomass ratio proxy', () => {
    const res = runEetArSimulation({
      evoSpeed: 0.22,
      connIndex: 0.55,
      shockSynchrony: 0.25,
      distReturnYrs: 11,
      rewiringStrength: 0.45,
    });
    const gridEnd = res.gridAtStep(72);
    expect(gridEnd.length).toBe(9);
    for (const cell of gridEnd) {
      expect(cell.ar1).toBeGreaterThanOrEqual(-0.5);
      expect(cell.ar1).toBeLessThanOrEqual(0.98);
      // Verify it does not match the old hardcoded formula 1 - cellRatio * 0.72
      const oldProxy = Number((1 - (cell.biomass / 15) * 0.72).toFixed(2));
      expect(cell.ar1).not.toBe(oldProxy);
    }
  });

  it('runs Model 02 Telecoupling coupled 11-node ODE and responds to governance buffer', () => {
    const lowGov = runTelecouplingSimulation({
      demandElasticity: 0.85,
      corridorConnectivity: 0.8,
      governanceBuffer: 0.1,
      migratorySensitivity: 0.7,
      displacementShare: 0.8,
    });
    const highGov = runTelecouplingSimulation({
      demandElasticity: 0.85,
      corridorConnectivity: 0.8,
      governanceBuffer: 0.9,
      migratorySensitivity: 0.7,
      displacementShare: 0.8,
    });
    expect(lowGov.steps.length).toBe(61);
    const lowEnd = lowGov.steps[60];
    const highEnd = highGov.steps[60];
    expect(highEnd.totalIntegrity).toBeGreaterThan(lowEnd.totalIntegrity);
    expect(highEnd.telecoupledSpillover).toBeLessThan(lowEnd.telecoupledSpillover);
  });

  it('runs Model 03 Non-Equilibrium BEF thermal-niche LV ODE and exhibits priority debt', () => {
    const lowPrio = runNonEqBefSimulation({
      climateVelocity: 5.5,
      thermalMismatch: 2.2,
      priorityStrength: 0.05,
      speciesRichness: 14,
      extremeAnomaly: 2.6,
    });
    const highPrio = runNonEqBefSimulation({
      climateVelocity: 5.5,
      thermalMismatch: 2.2,
      priorityStrength: 0.9,
      speciesRichness: 14,
      extremeAnomaly: 2.6,
    });
    expect(highPrio.steps.length).toBe(61);
    expect(highPrio.peakClimateDebt).toBeGreaterThanOrEqual(lowPrio.peakClimateDebt);
    expect(highPrio.richnessCurve.length).toBe(12);
  });

  it('parses RFC-4180 CSV with quoted commas/escapes and audits >100 rows without truncation', () => {
    const cols = NEE_MODELS['eet-ar'].parquetSchema;
    const header = `${cols.map((c) => c.name).join(',')},region_note`;
    const dataRows = Array.from({ length: 120 }, (_, i) => {
      const vals = cols.map((c) => {
        if (c.name === 'year') return String(2000 + (i % 20));
        if (c.arrowType === 'int8') return String(i % 2);
        if (c.arrowType === 'int16') return String(1 + (i % 4));
        if (c.arrowType === 'int32') return String(100 + i);
        return (0.4 + (i % 7) * 0.1).toFixed(2);
      });
      return `${vals.join(',')},"Amazon, ""Upper"" Basin"`;
    });
    const csv = [header, ...dataRows].join('\n');
    const parsed = parseDelimitedText(csv);
    expect(parsed.rows.length).toBe(120);
    expect(parsed.rows[0][parsed.rows[0].length - 1]).toBe('Amazon, "Upper" Basin');

    const report = auditDatasetAgainstContract(csv, 'biotime_120.csv', cols);
    expect(report.rowCount).toBe(120);
    expect(report.rows.every((r) => r.status === 'matched')).toBe(true);
  });

  it('auto-maps BioTIME and NEON header aliases cleanly onto the canonical Parquet contract', () => {
    const cols = NEE_MODELS['eet-ar'].parquetSchema;
    const csv = [
      'STUDY_ID,GUILD_ID,REALM_ID,OBS_YEAR,CENT_LAT,CENT_LONG,ABUNDANCE,SHANNON_DIV,COMPOUND_EXTREME,HEAT_SHOCK,D_SINGLE_STRESS2,THERMAL_BREADTH_Z,CONNECTIVITY,RHO_SYNC,RETURN_INTERVAL,GENERATION_TIME',
      '42,1,1,2005,40.05,-105.59,3.41,0.78,1,1,1,0.45,0.62,0.41,9.5,2.5',
      '42,1,1,2006,40.05,-105.59,3.12,0.74,0,0,0,0.45,0.62,0.41,9.5,2.5',
    ].join('\n');
    const report = auditDatasetAgainstContract(csv, 'biotime_aliased.csv', cols);
    expect(report.mappedAliases.site_id).toBe('STUDY_ID');
    expect(report.mappedAliases.log_abund).toBe('ABUNDANCE');
    expect(report.mappedAliases.d_compound).toBe('COMPOUND_EXTREME');
    expect(report.mappedAliases.year).toBe('OBS_YEAR');
    expect(report.mappedAliases.fdis).toBe('SHANNON_DIV');
    expect(report.extraColumns.length).toBe(0);
    expect(report.rows.filter((r) => r.status === 'missing').length).toBe(0);
  });

  it('parses empirical Stata/R IRF CSV uploads and updates LaTeX provenance cleanly', () => {
    const csv = `horizon,coef,se,n_obs\n-2,0.01,0.02,50000\n-1,0,0,50000\n0,-0.15,0.03,50000\n1,-0.25,0.04,50000`;
    const uploaded = parseEmpiricalIrfUpload(csv, 'real_irf.csv');
    expect(uploaded.source).toBe('empirical');
    expect(uploaded.seriesOverride?.length).toBe(4);

    const spec = NEE_MODELS['eet-ar'];
    const bench = generateLatexAndMethods(spec, 'lp_did', 'conley_250km', uploaded.seriesOverride!, 'HASH123', {
      isEmpiricalVerified: false,
    });
    expect(bench.latex).toContain('ILLUSTRATIVE BENCHMARK ONLY');
    const verified = generateLatexAndMethods(spec, 'lp_did', 'conley_250km', uploaded.seriesOverride!, 'HASH123', {
      isEmpiricalVerified: true,
      empiricalSourceLabel: 'real_irf.csv',
    });
    expect(verified.latex).toContain('VERIFIED EMPIRICAL OUTPUT: real_irf.csv');
  });

  it('generates complete runnable bundles, valid Python imports, ORCID metadata, and zip archives for all 3 models', async () => {
    const modelIds: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];
    for (const id of modelIds) {
      const spec = NEE_MODELS[id];
      const schemaHash = computeSchemaFingerprint(spec.parquetSchema);
      const defaults: Record<string, number> = {};
      spec.parameters.forEach((p) => {
        defaults[p.key] = p.defaultValue;
      });
      const bundle = generatePolyglotBundle(spec, defaults, spec.parquetSchema, schemaHash);

      const paths = new Set(bundle.files.map((f) => f.path));
      expect(paths.has('Makefile')).toBe(true);
      expect(paths.has('CITATION.cff')).toBe(true);
      expect(paths.has('LICENSE')).toBe(true);
      expect(paths.has('.gitignore')).toBe(true);
      expect(paths.has('Dockerfile')).toBe(true);
      expect(paths.has('tests/test_parquet_contracts.py')).toBe(true);
      expect(paths.has('01_python_mechanistic/validate_parquet_schema.py')).toBe(true);

      const citation = bundle.files.find((f) => f.path === 'CITATION.cff')!.content;
      expect(citation).toContain('Samuel Asumadu');
      expect(citation).toContain('0000-0001-5035-5983');

      const pytestFile = bundle.files.find((f) => f.path === 'tests/test_parquet_contracts.py')!.content;
      expect(pytestFile).not.toContain('from 01_python_mechanistic');

      const zipBlob = await buildRepoZipBlob(bundle.files);
      expect(zipBlob.size).toBeGreaterThan(2000);
    }

    const sdBlob = await buildSourceDataZipBlob({
      modelSpec: NEE_MODELS['eet-ar'],
      schemaHash: 'TESTHASH',
      fig1Csv: 't_yr,ratio\n0,1.0\n',
      causalSeries: NEE_MODELS['eet-ar'].causalDesign.series.lp_did.main,
      estimator: 'lp_did',
      isEmpiricalVerified: false,
    });
    expect(sdBlob.size).toBeGreaterThan(500);
  });

  it('computes deterministic Monte Carlo uncertainty ribbons and ±15% sensitivity across all 3 models', () => {
    const models: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];
    for (const id of models) {
      const defaults: Record<string, number> = {};
      NEE_MODELS[id].parameters.forEach((p) => {
        defaults[p.key] = p.defaultValue;
      });
      const ens1 = runStochasticEnsemble(id, defaults, 0.18, 8);
      const ens2 = runStochasticEnsemble(id, defaults, 0.18, 8);
      expect(ens1).toEqual(ens2);
      expect(ens1.series.length).toBeGreaterThan(50);
      for (const pt of ens1.series) {
        expect(pt.p10).toBeLessThanOrEqual(pt.p50 + 1e-6);
        expect(pt.p50).toBeLessThanOrEqual(pt.p90 + 1e-6);
      }

      const sens = computeModelLocalSensitivity(id, defaults);
      expect(sens.length).toBe(5);
      expect(sens[0].swing).toBeGreaterThanOrEqual(sens[4].swing);
    }

    const sweep = runMultiModelSweep(
      'telecoupling',
      'governanceBuffer',
      'demandElasticity',
      [0.2, 0.7],
      [0.4, 0.9],
      { corridorConnectivity: 0.7, migratorySensitivity: 0.6, displacementShare: 0.6 }
    );
    expect(sweep.length).toBe(4);
  }, 15000);

  it('estimates live two-way FE Local Projections (LP-DiD) event study from raw ecological panel CSV', () => {
    const rawCsv = generateSampleRawEcologicalPanelCsv();
    const res = estimatePanelIrfFromRawCsv(rawCsv, 'biotime_raw_18site_panel.csv');
    expect(res.source).toBe('empirical');
    expect(res.seriesOverride?.length).toBe(10);
    const ref = res.seriesOverride?.find((p) => p.period === -1);
    const impact = res.seriesOverride?.find((p) => p.period === 1);
    expect(ref?.estimate).toBe(0);
    expect(impact?.estimate).toBeLessThan(-0.1);
    expect(res.attOverride?.att).toBeLessThan(-0.1);
  });

  it('exposes the exact canonical Zenodo software citation string', () => {
    expect(WORKBENCH_CITATION).toBe(
      'Sarkodie, S. A. (2026). EcoPolyglot: Cross-Scale Eco-Evolutionary Modeling Workbench (Version v1.0.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25459318'
    );
  });

  it('compiles all workbench LaTeX equations and parameter symbols strictly via KaTeX without errors', () => {
    const models: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];
    const estimators = ['lp_did', 'reghdfe', 'did_multiplegt_dyn'] as const;

    for (const id of models) {
      const suite = MODEL_EQUATION_SUITES[id];
      expect(suite.equations.length).toBeGreaterThanOrEqual(3);
      for (const eq of suite.equations) {
        const html = katex.renderToString(eq.tex, {
          displayMode: true,
          throwOnError: true,
          strict: false,
          trust: false,
        });
        expect(html).toContain('katex');
      }

      for (const est of estimators) {
        const causalEq = getCausalEstimatingEquation(id, est);
        const html = katex.renderToString(causalEq.tex, {
          displayMode: true,
          throwOnError: true,
          strict: false,
          trust: false,
        });
        expect(html).toContain('katex');
      }

      const phyloHtml = katex.renderToString(PHYLO_EQUATION_SPECS[id].tex, {
        displayMode: true,
        throwOnError: true,
        strict: false,
        trust: false,
      });
      expect(phyloHtml).toContain('katex');
    }

    for (const tex of Object.values(PARAM_TEX_SYMBOLS)) {
      const html = katex.renderToString(tex, {
        displayMode: false,
        throwOnError: true,
        strict: false,
        trust: false,
      });
      expect(html).toContain('katex');
    }
  });
});
