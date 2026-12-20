import { EET_AR_CITATION_CFF, CMIP6_TRIAGE_BIOMES } from '../data/reproducibilityExtras';
import {
  CausalEstimatorId,
  EventStudyPoint,
  ModelId,
  NEEModelSpec,
  PrintWidthMm,
  StandardErrorId,
  WorkspaceTab,
} from '../types/models';

const MM_TO_300DPI_PX: Record<PrintWidthMm, number> = {
  89: 1051,
  180: 2126,
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports any DOM <svg> element as a standalone Nature Ecology & Evolution print-scaled vector .svg file
 * (89 mm single-column or 180 mm double-column) with embedded sans-serif typography rules.
 */
export function exportSvgElement(
  svgEl: SVGSVGElement | null,
  filename: string,
  widthMm: PrintWidthMm = 180
) {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const viewBox = svgEl.viewBox.baseVal;
  const aspect = viewBox && viewBox.width > 0 ? viewBox.height / viewBox.width : 0.45;
  const heightMm = Number((widthMm * aspect).toFixed(2));
  clone.setAttribute('width', `${widthMm}mm`);
  clone.setAttribute('height', `${heightMm}mm`);

  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent =
    'text { font-family: "IBM Plex Sans", Arial, Helvetica, sans-serif; } .font-mono { font-family: "IBM Plex Mono", Menlo, Consolas, monospace; }';
  clone.insertBefore(styleEl, clone.firstChild);

  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', '100%');
  bg.setAttribute('height', '100%');
  bg.setAttribute('fill', '#ffffff');
  clone.insertBefore(bg, clone.firstChild);

  const serializer = new XMLSerializer();
  const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, filename.endsWith('.svg') ? filename : `${filename}.svg`);
}

/**
 * Exports any DOM <svg> element as a crisp 300-DPI PNG (89 mm = 1051 px; 180 mm = 2126 px).
 */
export function exportSvgAsHighResPng(
  svgEl: SVGSVGElement | null,
  filename: string,
  widthMm: PrintWidthMm = 180
) {
  if (!svgEl) return;
  const targetWidth = MM_TO_300DPI_PX[widthMm] ?? 2126;
  const viewBox = svgEl.viewBox.baseVal;
  const aspect = viewBox && viewBox.width > 0 ? viewBox.height / viewBox.width : 0.45;
  const width = targetWidth;
  const height = Math.round(width * aspect);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent =
    'text { font-family: "IBM Plex Sans", Arial, Helvetica, sans-serif; } .font-mono { font-family: "IBM Plex Mono", Menlo, Consolas, monospace; }';
  clone.insertBefore(styleEl, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        triggerBlobDownload(pngBlob, filename.endsWith('.png') ? filename : `${filename}.png`);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/**
 * Generates a visual-first 1200x630 shareable regime summary card PNG with embedded trajectory plot,
 * optional QR code, classified regime verdict, and author/ORCID attribution.
 */
export function exportRegimeSummaryCard(opts: {
  modelTitle: string;
  regimeState: string;
  schemaHash: string;
  metrics: { label: string; value: string }[];
  paramLine: string;
  shareUrl: string;
  miniPlotSeries?: { t: number; primary: number; reference: number }[];
  qrDataUrl?: string;
  filename?: string;
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const drawCard = (qrImg?: HTMLImageElement) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1200, 630);

    // Top structural bar
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 1200, 10);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(40, 40, 1120, 550);

    // Kicker
    ctx.fillStyle = '#64748b';
    ctx.font = '600 16px "IBM Plex Mono", monospace';
    ctx.fillText(`ECOPOLYGLOT · ECO-EVOLUTIONARY MODELING WORKBENCH · ${opts.schemaHash}`, 76, 86);

    // Model Title
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 30px Georgia, serif';
    const words = opts.modelTitle.split(' ');
    let line = '';
    let y = 132;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 740) {
        ctx.fillText(line, 76, y);
        line = w;
        y += 38;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 76, y);

    // Regime classification highlight (left column)
    const low = opts.regimeState.toLowerCase();
    const regimeColor =
      low.includes('collapse') || low.includes('cascade') || low.includes('inversion')
        ? '#be123c'
        : low.includes('hysteresis') || low.includes('lag') || low.includes('displaced')
          ? '#b45309'
          : '#0f766e';

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(76, 212, 610, 82);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(76, 212, 610, 82);

    ctx.fillStyle = '#64748b';
    ctx.font = '600 13px "IBM Plex Sans", sans-serif';
    ctx.fillText('CLASSIFIED ECO-EVOLUTIONARY REGIME', 98, 240);

    ctx.fillStyle = regimeColor;
    ctx.font = '700 28px "IBM Plex Sans", sans-serif';
    ctx.fillText(`●  ${opts.regimeState}`, 98, 276);

    // 3 metric cards
    const cellW = 194;
    opts.metrics.slice(0, 3).forEach((m, idx) => {
      const x = 76 + idx * (cellW + 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, 314, cellW, 112);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(x, 314, cellW, 112);

      ctx.fillStyle = '#64748b';
      ctx.font = '500 13px "IBM Plex Sans", sans-serif';
      ctx.fillText(m.label.slice(0, 22), x + 16, 346);

      ctx.fillStyle = '#0f172a';
      ctx.font = '600 28px "IBM Plex Mono", monospace';
      ctx.fillText(m.value, x + 16, 396);
    });

    // Embedded mini trajectory plot on right
    const px = 716;
    const py = 212;
    const pw = 408;
    const ph = 214;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(px, py, pw, ph);

    ctx.fillStyle = '#475569';
    ctx.font = '600 13px "IBM Plex Sans", sans-serif';
    ctx.fillText('TRAJECTORY vs. COUNTERFACTUAL', px + 18, py + 28);

    const series = opts.miniPlotSeries && opts.miniPlotSeries.length > 2 ? opts.miniPlotSeries : null;
    if (series) {
      const vals = series.flatMap((d) => [d.primary, d.reference]);
      const vMin = Math.min(...vals) * 0.92;
      const vMax = Math.max(...vals, vMin + 1) * 1.05;
      const gx0 = px + 22;
      const gy0 = py + 44;
      const gw = pw - 44;
      const gh = ph - 74;

      // Baseline grid line
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx0, gy0 + gh);
      ctx.lineTo(gx0 + gw, gy0 + gh);
      ctx.stroke();

      const mapX = (idx: number) => gx0 + (idx / Math.max(series.length - 1, 1)) * gw;
      const mapY = (val: number) => gy0 + gh - ((val - vMin) / Math.max(vMax - vMin, 1e-4)) * gh;

      // Reference dashed
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      series.forEach((d, idx) => {
        const x = mapX(idx);
        const yy = mapY(d.reference);
        if (idx === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Primary curve
      ctx.strokeStyle = regimeColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      series.forEach((d, idx) => {
        const x = mapX(idx);
        const yy = mapY(d.primary);
        if (idx === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      });
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillText(`t = ${series[0].t}`, gx0, py + ph - 12);
      ctx.fillText(`t = ${series[series.length - 1].t} yr`, gx0 + gw - 52, py + ph - 12);
    }

    // QR Code in top-right if provided
    if (qrImg) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1014, 70, 110, 110);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(1014, 70, 110, 110);
      ctx.drawImage(qrImg, 1020, 76, 98, 98);
    }

    // Parameters & author attribution footer
    ctx.fillStyle = '#334155';
    ctx.font = '500 15px "IBM Plex Mono", monospace';
    ctx.fillText(opts.paramLine.slice(0, 96), 76, 476);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 13px "IBM Plex Sans", sans-serif';
    ctx.fillText(
      'Samuel Asumadu Sarkodie (Independent Researcher) · ORCID 0000-0001-5035-5983',
      76,
      518
    );

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 13px "IBM Plex Mono", monospace';
    ctx.fillText(`Reproduce scenario: ${opts.shareUrl.slice(0, 86)}`, 76, 548);

    canvas.toBlob((blob) => {
      if (!blob) return;
      triggerBlobDownload(
        blob,
        opts.filename ?? `ecopolyglot_regime_card_${opts.schemaHash}.png`
      );
    }, 'image/png');
  };

  if (opts.qrDataUrl) {
    const qrImg = new Image();
    qrImg.onload = () => drawCard(qrImg);
    qrImg.onerror = () => drawCard();
    qrImg.src = opts.qrDataUrl;
  } else {
    drawCard();
  }
}

/**
 * Generates structured table and summary text with explicit data-provenance disclosure.
 */
export function generateLatexAndMethods(
  spec: NEEModelSpec,
  estimator: CausalEstimatorId,
  seType: StandardErrorId,
  series: EventStudyPoint[],
  schemaHash: string,
  options?: {
    isEmpiricalVerified?: boolean;
    empiricalSourceLabel?: string;
    attOverride?: { att: number; se: number; nObs: string };
  }
): { latex: string; methods: string } {
  const isVerified = Boolean(options?.isEmpiricalVerified);
  const srcLabel = options?.empiricalSourceLabel ?? 'Uploaded Empirical IRF';

  const estName =
    estimator === 'lp_did'
      ? 'Distributed-Lag Local Projections (\\texttt{eet\\_ar\\_irf.ado})'
      : estimator === 'did_multiplegt_dyn'
        ? 'Heterogeneity-Robust Staggered DiD (\\texttt{did\\_multiplegt\\_dyn})'
        : 'Two-Way High-Dimensional Fixed Effects (\\texttt{reghdfe})';

  const seLabel =
    seType === 'conley_250km'
      ? 'Conley Spatial-Temporal HAC (250 km, 3 lags)'
      : seType === 'twoway_cluster'
        ? 'Two-Way Clustered (Site-Guild $\\times$ Year)'
        : 'Wild Cluster Bootstrap (999 replications)';

  const rows = series
    .filter((pt) => pt.period !== -1)
    .map((pt) => {
      const h = pt.period >= 0 ? `+$${pt.period}$` : `$${pt.period}$`;
      const sig =
        Math.abs(pt.estimate / Math.max(pt.se, 0.001)) > 2.58
          ? '***'
          : Math.abs(pt.estimate / Math.max(pt.se, 0.001)) > 1.96
            ? '**'
            : '';
      return `    ${h} & ${pt.estimate.toFixed(3)}${sig} & (${pt.se.toFixed(3)}) & [${pt.ciLow.toFixed(3)}, ${pt.ciHigh.toFixed(3)}] \\\\`;
    })
    .join('\n');

  const att = options?.attOverride ?? spec.causalDesign.attSummary[estimator];
  const preP = spec.causalDesign.preTrendPValue[estimator];

  const provenanceComment = isVerified
    ? `% VERIFIED EMPIRICAL OUTPUT: ${srcLabel} (Schema ${schemaHash})`
    : `% [ILLUSTRATIVE BENCHMARK ONLY] — Replace with verified Stata/R pipeline output.`;

  const captionSuffix = isVerified ? '' : ' [Illustrative Benchmark]';

  const latex = `${provenanceComment}
\\begin{table}[htbp]
  \\centering
  \\caption{${spec.shortTitle}: Dynamic Impulse Responses (${spec.causalDesign.outcomeLabel})${captionSuffix}}
  \\label{tab:${spec.id.replace(/-/g, '_')}_irf}
  \\begin{tabular}{lccc}
    \\toprule
    Horizon ($h$, years) & Estimate ($\\hat{\\beta}_h$) & Std. Error & 95\\% Confidence Interval \\\\
    \\midrule
${rows}
    \\midrule
    Pooled Post-Shock ATT & ${att.att.toFixed(3)} & (${att.se.toFixed(3)}) & $N = ${att.nObs}$ \\\\
    Pre-Trend Joint $F$-test & \\multicolumn{3}{c}{$p = ${preP.toFixed(3)}$ (leads $h \\in [-4,-2]$)} \\\\
    Fixed Effects & \\multicolumn{3}{c}{${spec.causalDesign.fixedEffects}} \\\\
    Variance Estimator & \\multicolumn{3}{c}{${seLabel}} \\\\
    Parquet Contract Hash & \\multicolumn{3}{c}{\\texttt{${schemaHash}}} \\\\
    \\bottomrule
  \\end{tabular}
  \\begin{tablenotes}
    \\small
    \\item \\textit{Notes:} Estimated via ${estName}. Reference period is $h = -1$ (normalized to 0). $^{**}p<0.05$, $^{***}p<0.01$.
  \\end{tablenotes}
\\end{table}`;

  const provenanceBanner = isVerified
    ? `[VERIFIED EMPIRICAL SOURCE: ${srcLabel}]`
    : `[ILLUSTRATIVE REFERENCE BENCHMARK — UPLOAD VERIFIED STATA/R OUTPUT]`;

  const methods = `${provenanceBanner}
Methods Excerpt — Quasi-Experimental Panel Identification (${spec.shortTitle}):
We harmonized empirical community monitoring panels and gridded climate extremes into a schema-locked Apache Parquet dataset (contract fingerprint: ${schemaHash}). Using ${estName.replace(/\\texttt\{|\}/g, '')}, we estimated dynamic cumulative horizon responses (${spec.causalDesign.outcomeLabel}, ${spec.causalDesign.outcomeUnit}) from h = -4 to h = +5 years relative to ${spec.causalDesign.treatmentEvent}, absorbing ${spec.causalDesign.fixedEffects}. Inference accounts for spatial and serial dependence using ${seLabel.replace(/\$\\times\$/g, '×')}. Across N = ${att.nObs} observations, the pooled post-shock ATT is ${att.att.toFixed(3)} (SE = ${att.se.toFixed(3)}), with pre-trend joint test p = ${preP.toFixed(3)}.`;

  return { latex, methods };
}

/**
 * Generates clean BibTeX citation populated with corresponding author metadata.
 */
export function generateBibtex(spec: NEEModelSpec, schemaHash: string, shareUrl: string): string {
  const key = `sarkodie_ecopolyglot_${spec.id.replace(/-/g, '_')}_2026`;
  return `@software{${key},
  author  = {Sarkodie, Samuel Asumadu},
  title   = {EcoPolyglot: ${spec.fullTitle}},
  year    = {2026},
  version = {1.0.0},
  doi     = {10.5281/zenodo.25459318},
  orcid   = {https://orcid.org/0000-0001-5035-5983},
  email   = {asumadusarkodiesamuel@yahoo.com},
  note    = {Deterministic Python--Stata--R Apache Parquet Research Workbench (Schema ${schemaHash}; Concept DOI 10.5281/zenodo.25459317)},
  url     = {https://doi.org/10.5281/zenodo.25459318}
}`;
}

/**
 * Builds a cross-platform .zip archive containing the complete runnable repository files.
 */
export async function buildRepoZipBlob(
  files: { path: string; content: string }[]
): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.path, f.content);
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function exportRepoZipBundle(
  modelId: ModelId,
  schemaHash: string,
  files: { path: string; content: string }[]
): Promise<void> {
  const blob = await buildRepoZipBlob(files);
  triggerBlobDownload(blob, `ecopolyglot_${modelId}_${schemaHash}.zip`);
}

/**
 * Builds a Data & Reproducibility zip package.
 */
export async function buildSourceDataZipBlob(opts: {
  modelSpec: NEEModelSpec;
  schemaHash: string;
  fig1Csv: string;
  causalSeries: EventStudyPoint[];
  estimator: string;
  isEmpiricalVerified: boolean;
  empiricalSourceLabel?: string;
}): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  zip.file('SourceData_Fig1_Mechanistic.csv', opts.fig1Csv);

  const fig2Header = 'period,estimate,se,ci_low,ci_high,estimator,provenance\n';
  const fig2Rows = opts.causalSeries
    .map(
      (pt) =>
        `${pt.period},${pt.estimate},${pt.se},${pt.ciLow},${pt.ciHigh},${opts.estimator},${
          opts.isEmpiricalVerified ? 'empirical_verified' : 'illustrative_benchmark'
        }`
    )
    .join('\n');
  zip.file('SourceData_Fig2_CausalPanel.csv', fig2Header + fig2Rows);

  const fig3Header = 'predictor,guild_scope,median,ci95_low,ci95_high,ci50_low,ci50_high,p_direction\n';
  const fig3Rows = opts.modelSpec.phyloDiagnostics.posteriors
    .map(
      (p) =>
        `"${p.predictor}","${p.guildScope}",${p.median},${p.ci95Low},${p.ci95High},${p.ci50Low},${p.ci50High},${p.pDirection}`
    )
    .join('\n');
  zip.file('SourceData_Fig3_PhyloPosteriors.csv', fig3Header + fig3Rows);

  const fig4Header =
    'biome,region,ssp245_return_yrs,ssp585_return_yrs,shock_synchrony,standing_trait_var,ssp245_collapse_risk_pct,ssp585_collapse_risk_pct,recommended_strategy\n';
  const fig4Rows = CMIP6_TRIAGE_BIOMES.map(
    (b) =>
      `"${b.biome}","${b.region}",${b.ssp245ReturnYrs},${b.ssp585ReturnYrs},${b.shockSynchrony},${b.standingTraitVar},${b.ssp245CollapseRisk},${b.ssp585CollapseRisk},"${b.recommendedStrategy}"`
  ).join('\n');
  zip.file('SourceData_Fig4_CMIP6Triage.csv', fig4Header + fig4Rows);

  const reportingSummary = `# EcoPolyglot Data & Reproducibility Manifest — ${opts.modelSpec.fullTitle}

## Author & Software Identification
- **Corresponding Author:** Samuel Asumadu Sarkodie
- **Affiliation:** Independent Researcher
- **Email:** asumadusarkodiesamuel@yahoo.com
- **ORCID:** https://orcid.org/0000-0001-5035-5983
- **Parquet Schema Contract Fingerprint:** \`${opts.schemaHash}\`

## Provenance Status
- **Causal Panel Source:** ${
    opts.isEmpiricalVerified
      ? `Verified Empirical Upload (${opts.empiricalSourceLabel ?? 'Custom IRF'})`
      : 'Illustrative Reference Benchmark (replace with verified Stata/R outputs)'
  }

## Software & Code Availability
- **Mechanistic Integration:** Browser 4-stage RK4 ODE core synchronized with Python 3.11 + SciPy \`solve_ivp\` (\`RK45\`, \`rtol=1e-7\`, \`atol=1e-9\`).
- **Causal Econometrics:** Stata 17/18 (\`reghdfe\`, \`did_multiplegt_dyn\`, \`eet_ar_irf.ado\` Jordà local projections with two-way clustering and Conley 250 km HAC SEs).
- **Phylogenetic Synthesis:** R 4.4.0 (\`arrow\`, \`ape\`, \`fixest\`, \`brms\`, \`ggplot2\`, \`patchwork\`).

## Statistical & Reproducibility Details
- **Identification Strategy:** ${opts.modelSpec.causalDesign.identificationStrategy}
- **Fixed Effects:** ${opts.modelSpec.causalDesign.fixedEffects}
- **Phylogenetic Signal (Pagel's lambda):** ${opts.modelSpec.phyloDiagnostics.pagelsLambda} (95% CI [${opts.modelSpec.phyloDiagnostics.lambdaCi[0]}, ${opts.modelSpec.phyloDiagnostics.lambdaCi[1]}])
`;

  zip.file('Nature_Reporting_Summary_Draft.md', reportingSummary);
  zip.file('CITATION.cff', EET_AR_CITATION_CFF);

  return zip.generateAsync({ type: 'blob' });
}

export async function exportNatureSourceDataZip(opts: {
  modelSpec: NEEModelSpec;
  schemaHash: string;
  fig1Csv: string;
  causalSeries: EventStudyPoint[];
  estimator: string;
  isEmpiricalVerified: boolean;
  empiricalSourceLabel?: string;
}): Promise<void> {
  const blob = await buildSourceDataZipBlob(opts);
  triggerBlobDownload(blob, `NEE_SourceData_${opts.modelSpec.id}_${opts.schemaHash}.zip`);
}

/**
 * URL state serialization so any model, tab, and parameter set is bookmarkable & embeddable (?embed=true).
 */
export function parseUrlScenarioState(): {
  model?: ModelId;
  tab?: WorkspaceTab;
  embed: boolean;
  params: Record<string, number>;
} {
  if (typeof window === 'undefined') return { embed: false, params: {} };
  const sp = new URLSearchParams(window.location.search);
  const modelRaw = sp.get('model');
  const tabRaw = sp.get('tab');
  const embed = sp.get('embed') === 'true' || sp.get('embed') === '1';

  const validModels: ModelId[] = ['eet-ar', 'telecoupling', 'non-eq-bef'];
  const validTabs: WorkspaceTab[] = ['simulator', 'causal', 'schema', 'pipeline'];

  const model = validModels.includes(modelRaw as ModelId) ? (modelRaw as ModelId) : undefined;
  const tab = validTabs.includes(tabRaw as WorkspaceTab) ? (tabRaw as WorkspaceTab) : undefined;

  const params: Record<string, number> = {};
  sp.forEach((val, key) => {
    if (key.startsWith('p_')) {
      const num = parseFloat(val);
      if (!Number.isNaN(num)) {
        params[key.slice(2)] = num;
      }
    }
  });

  return { model, tab, embed, params };
}

export function buildScenarioShareUrl(
  model: ModelId,
  tab: WorkspaceTab,
  params: Record<string, number>,
  embed = false
): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('model', model);
  url.searchParams.set('tab', tab);
  if (embed) url.searchParams.set('embed', 'true');
  Object.entries(params).forEach(([k, v]) => {
    url.searchParams.set(`p_${k}`, String(Number(v.toFixed(3))));
  });
  return url.toString();
}
