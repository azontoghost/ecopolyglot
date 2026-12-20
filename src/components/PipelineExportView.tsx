import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  Image as ImageIcon,
  Play,
} from 'lucide-react';
import { PipelineBundle, PipelineFile } from '../data/neeModels';
import { ParityCheckpoint, runGoldenParitySuite } from '../engine/parityCheck';
import { ModelId } from '../types/models';
import { EDITORIAL_PALETTE, EditorialFigureMeta } from '../utils/editorialTheme';
import { exportSvgAsHighResPng, exportSvgElement } from '../utils/figureExport';
import { EditorialFigureFrame } from './EditorialFigureFrame';

interface PipelineExportViewProps {
  modelId: ModelId;
  bundle: PipelineBundle;
  schemaHash: string;
  onDownloadBootstrap: () => void;
  onDownloadRepoZip: () => void;
  onDownloadSourceDataZip: () => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function PipelineExportView({
  modelId,
  bundle,
  schemaHash,
  onDownloadBootstrap,
  onDownloadRepoZip,
  onDownloadSourceDataZip,
}: PipelineExportViewProps) {
  const [activeFileId, setActiveFileId] = useState<string>(bundle.files[0]?.id ?? 'makefile');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [parityResults, setParityResults] = useState<ParityCheckpoint[] | null>(null);
  const dagSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!bundle.files.some((f) => f.id === activeFileId)) {
      setActiveFileId(bundle.files[0]?.id ?? 'makefile');
    }
  }, [bundle.files, activeFileId]);

  const activeFile: PipelineFile =
    bundle.files.find((f) => f.id === activeFileId) ?? bundle.files[0];

  const handleCopy = async (file: PipelineFile) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      downloadTextFile(file.filename, file.content);
    }
  };

  const handleRunParity = () => {
    setParityResults(runGoldenParitySuite());
  };

  const hasCiFile = bundle.files.some((f) => f.id === 'ci');
  const hasPytestFile = bundle.files.some((f) => f.id === 'pytest');
  const modSnake = modelId.replace(/-/g, '_');

  const dagExportMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  REPRODUCIBLE COMPUTATION ARCHITECTURE',
    title: 'Polyglot Python–Stata–R Apache Parquet Pipeline',
    subtitle: `Deterministic cross-language execution DAG anchored by Schema Lock ${schemaHash} (${bundle.files.length} archival repository files).`,
    source: 'Source: EcoPolyglot canonical build contract (Python SciPy · Stata 18+ · R brms/fixest).',
    methodNote: `Schema Lock ${schemaHash} · Zero-copy Apache Arrow Parquet`,
  };

  const dagNodes = [
    {
      id: 'schema',
      title: '1. Canonical Parquet',
      subtitle: modelId === 'eet-ar' ? '04_panel_analysis_ready.parquet' : 'canonical_parquet_contract.json',
      targetFile: 'schema',
      x: 16,
      y: 62,
      w: 158,
    },
    {
      id: 'python',
      title: '2. Python Mechanistic',
      subtitle: modelId === 'eet-ar' ? 'simulate_eco_evo_foodweb.py' : `simulate_${modSnake}.py`,
      targetFile: 'python',
      x: 204,
      y: 16,
      w: 166,
    },
    {
      id: 'stata',
      title: '3. Stata Causal LP',
      subtitle: modelId === 'eet-ar' ? 'eet_ar_irf.ado + .do' : `run_causal_${modSnake}.do`,
      targetFile: 'stata_do',
      x: 204,
      y: 108,
      w: 166,
    },
    {
      id: 'r_fit',
      title: '4. R Phylo Synthesis',
      subtitle: modelId === 'eet-ar' ? 'fit_phylo_hierarchical.R' : `fit_${modSnake}.R`,
      targetFile: 'r_fit',
      x: 400,
      y: 62,
      w: 158,
    },
    {
      id: 'r_plot',
      title: '5. Editorial Figures',
      subtitle: 'plot_nature_figures.R',
      targetFile: bundle.files.some((f) => f.id === 'r_plot') ? 'r_plot' : 'makefile',
      x: 588,
      y: 62,
      w: 146,
    },
    {
      id: 'ci',
      title: '6. CI & Capsule',
      subtitle: hasCiFile ? 'Dockerfile · ci.yml · pytest' : 'Makefile reproducibility',
      targetFile: hasCiFile ? 'ci' : hasPytestFile ? 'pytest' : 'makefile',
      x: 764,
      y: 62,
      w: 152,
    },
  ];

  const allParityPassed = parityResults ? parityResults.every((r) => r.passed) : null;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Deterministic Pipeline DAG Diagram (Pure-White Luxury Editorial Plate) */}
      <EditorialFigureFrame
        kicker={dagExportMeta.kicker}
        title={dagExportMeta.title}
        subtitle={dagExportMeta.subtitle}
        source={dagExportMeta.source}
        methodNote={dagExportMeta.methodNote}
        controls={
          <>
            <button
              type="button"
              onClick={() =>
                exportSvgElement(dagSvgRef.current, `pipeline_dag_${modelId}.svg`, 180, dagExportMeta)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              DAG SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(
                  dagSvgRef.current,
                  `pipeline_dag_${modelId}_300dpi.png`,
                  180,
                  dagExportMeta
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
            <button
              type="button"
              onClick={onDownloadSourceDataZip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] border border-[#d6d3cb] hover:bg-[#eef4f8] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#1d4e89]" />
              Data Bundle (.zip)
            </button>
            <button
              type="button"
              onClick={onDownloadBootstrap}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Bootstrap (.sh)
            </button>
            <button
              type="button"
              onClick={onDownloadRepoZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileArchive className="w-3.5 h-3.5" />
              Download Repo (.zip)
            </button>
          </>
        }
      >
        <div className="overflow-x-auto">
          <svg ref={dagSvgRef} viewBox="0 0 932 176" className="w-full min-w-[740px] h-auto bg-white">
            <path d="M 174 88 C 190 88, 190 42, 204 42" fill="none" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={1.6} />
            <path d="M 174 88 C 190 88, 190 134, 204 134" fill="none" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={1.6} />
            <path d="M 370 42 C 385 42, 385 88, 400 88" fill="none" stroke={EDITORIAL_PALETTE.prussian} strokeWidth={1.8} />
            <path d="M 370 134 C 385 134, 385 88, 400 88" fill="none" stroke={EDITORIAL_PALETTE.prussian} strokeWidth={1.8} />
            <path d="M 558 88 L 588 88" fill="none" stroke={EDITORIAL_PALETTE.teal} strokeWidth={1.8} />
            <path
              d="M 734 88 L 764 88"
              fill="none"
              stroke={EDITORIAL_PALETTE.ruleGold}
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />

            {dagNodes.map((node) => {
              const isSelected = activeFile.id === node.targetFile;
              return (
                <g
                  key={node.id}
                  onClick={() => setActiveFileId(node.targetFile)}
                  className="cursor-pointer"
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={52}
                    rx={5}
                    fill={isSelected ? '#eef4f8' : EDITORIAL_PALETTE.ivory}
                    stroke={isSelected ? EDITORIAL_PALETTE.prussian : EDITORIAL_PALETTE.ivoryBorder}
                    strokeWidth={isSelected ? 1.8 : 1.1}
                  />
                  <text
                    x={node.x + 11}
                    y={node.y + 22}
                    fill={EDITORIAL_PALETTE.ink}
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="Georgia, serif"
                  >
                    {node.title}
                  </text>
                  <text
                    x={node.x + 11}
                    y={node.y + 39}
                    fill={EDITORIAL_PALETTE.subtitle}
                    fontSize={9.5}
                    fontFamily="ui-monospace, monospace"
                  >
                    {node.subtitle}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="text-xs text-[#64748b] mt-1.5">
            Click any stage node to inspect the corresponding production script, container capsule, or GitHub Actions CI workflow below.
          </p>
        </div>
      </EditorialFigureFrame>

      {/* Browser RK4 vs. Frozen Python SciPy RK45 Golden Parity Suite */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Cross-Language Numerical Verification · Browser RK4 vs. Frozen SciPy RK45 Reference
            </p>
            <h3 className="font-display text-lg font-semibold text-[var(--ink-primary)] mt-0.5">
              Browser RK4 vs. Python SciPy RK45 Parity Suite
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Compares live 4-stage RK4 browser integrations across 3 canonical regimes against frozen SciPy `solve_ivp(method=&quot;RK45&quot;, rtol=1e-7)` golden checkpoints (tolerance |Diff| &lt; 0.005, repeat diff &lt; 10⁻¹², exact regime match).
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {allParityPassed !== null && (
              <span
                className={`text-xs font-mono font-semibold ${
                  allParityPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--accent-red-ink)]'
                }`}
              >
                {allParityPassed ? '● 3/3 SciPy Checkpoints Matched' : '▲ Parity Check Failed'}
              </span>
            )}
            <button
              type="button"
              onClick={handleRunParity}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              {parityResults ? 'Re-Run Parity Suite' : 'Run SciPy Parity Suite'}
            </button>
          </div>
        </div>

        {parityResults && (
          <div className="overflow-x-auto pt-2 border-t border-[var(--border-subtle)]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-[var(--ink-muted)]">
                  <th className="py-2 pr-3 font-medium">Canonical Checkpoint</th>
                  <th className="py-2 px-3 font-medium text-right">SciPy RK45 Ref</th>
                  <th className="py-2 px-3 font-medium text-right">Browser RK4</th>
                  <th className="py-2 px-3 font-medium text-right">|Diff|</th>
                  <th className="py-2 px-3 font-medium">Regime Match</th>
                  <th className="py-2 px-3 font-medium text-right">Runtime</th>
                  <th className="py-2 pl-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                {parityResults.map((row) => (
                  <tr key={row.name} className="hover:bg-[var(--bg-surface-muted)]/50">
                    <td className="py-2.5 pr-3 font-sans font-semibold text-[var(--ink-primary)]">{row.name}</td>
                    <td className="py-2.5 px-3 text-right text-[var(--ink-secondary)]">{row.scipyReferenceRatio.toFixed(4)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[var(--ink-primary)]">
                      {row.computedRatio.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[var(--ink-secondary)]">{row.absError.toFixed(5)}</td>
                    <td className="py-2.5 px-3 text-[var(--ink-secondary)]">
                      {row.regimeMatch ? `✓ ${row.computedRegime}` : `✗ ${row.computedRegime}`}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[var(--ink-muted)]">{row.runtimeMs.toFixed(1)} ms</td>
                    <td className="py-2.5 pl-3 text-right font-sans font-medium whitespace-nowrap">
                      {row.passed ? (
                        <span className="text-emerald-700 dark:text-emerald-400">● Passed</span>
                      ) : (
                        <span className="text-[var(--accent-red-ink)]">▲ Failed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tabbed Reproducible Codebase Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <aside className="lg:col-span-4 xl:col-span-3 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md overflow-hidden flex flex-col h-full">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]">
            <p className="text-xs font-semibold text-[var(--ink-primary)]">Repository Files ({bundle.files.length})</p>
            <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5">{modelId}_pipeline/</p>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] max-h-[640px] overflow-y-auto">
            {bundle.files.map((file) => {
              const isSelected = file.id === activeFile.id;
              return (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setActiveFileId(file.id)}
                  className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-red-soft)] border-l-2 border-l-[var(--accent-red)]'
                      : 'hover:bg-[var(--bg-surface-muted)]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--ink-primary)] truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-red-ink)] shrink-0" />
                      {file.filename}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)] shrink-0">{file.stage}</span>
                  </div>
                  <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5 truncate">{file.path}</p>
                </button>
              );
            })}
          </div>
        </aside>

        <div className="lg:col-span-8 xl:col-span-9 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md overflow-hidden flex flex-col h-full">
          <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-mono font-semibold text-[var(--ink-primary)]">{activeFile.path}</p>
              <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{activeFile.summary}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopy(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedId === activeFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(activeFile.filename, activeFile.content)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <div className="p-5 bg-[#0f172a] text-slate-100 overflow-x-auto max-h-[620px] overflow-y-auto">
            <pre className="text-xs font-mono leading-relaxed whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
