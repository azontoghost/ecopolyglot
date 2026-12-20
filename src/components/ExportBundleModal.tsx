import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  FileSpreadsheet,
  Image as ImageIcon,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { PipelineBundle } from '../data/neeModels';
import { WORKBENCH_CITATION } from '../data/reproducibilityExtras';
import { ModelId, NEEModelSpec } from '../types/models';
import { exportRegimeSummaryCard, generateBibtex } from '../utils/figureExport';

interface ExportBundleModalProps {
  isOpen: boolean;
  initialMode: 'bundle' | 'share';
  onClose: () => void;
  modelId: ModelId;
  modelSpec: NEEModelSpec;
  schemaHash: string;
  bundle: PipelineBundle;
  shareUrl: string;
  embedUrl: string;
  regimeState: string;
  cardMetrics: { label: string; value: string }[];
  miniPlotSeries: { t: number; primary: number; reference: number }[];
  paramLine: string;
  onDownloadBootstrap: () => void;
  onDownloadRepoZip: () => void;
  onDownloadSourceDataZip: () => void;
  onDownloadSchemaJson: () => void;
}

export function ExportBundleModal({
  isOpen,
  initialMode,
  onClose,
  modelId,
  modelSpec,
  schemaHash,
  bundle,
  shareUrl,
  embedUrl,
  regimeState,
  cardMetrics,
  miniPlotSeries,
  paramLine,
  onDownloadBootstrap,
  onDownloadRepoZip,
  onDownloadSourceDataZip,
  onDownloadSchemaJson,
}: ExportBundleModalProps) {
  const [mode, setMode] = useState<'bundle' | 'share'>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedField, setCopiedField] = useState<'url' | 'embed' | 'quarto' | 'citation' | 'bibtex' | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 184,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shareUrl]);

  if (!isOpen) return null;

  const bibtex = generateBibtex(modelSpec, schemaHash, shareUrl);
  const embedSnippet = `<iframe src="${embedUrl}" width="100%" height="760" style="border:1px solid #d6d3cb;border-radius:6px;" title="EcoPolyglot Companion: ${modelSpec.shortTitle}"></iframe>`;
  const quartoSnippet = `\`\`\`{=html}\n<iframe src="${embedUrl}" width="100%" height="760" style="border:1px solid #d6d3cb;border-radius:6px;"></iframe>\n\`\`\`\n\n*Companion interactive simulation (${modelSpec.shortTitle}, schema ${schemaHash}). [Open full workbench](${shareUrl}).*`;

  const handleCopyText = async (field: 'url' | 'embed' | 'quarto' | 'citation' | 'bibtex', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ecopolyglot_${field}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `ecopolyglot_qr_${modelId}_${schemaHash}.png`;
    a.click();
  };

  const handleDownloadCard = () => {
    exportRegimeSummaryCard({
      modelTitle: modelSpec.fullTitle,
      regimeState,
      schemaHash,
      metrics: cardMetrics,
      paramLine,
      shareUrl,
      miniPlotSeries,
      qrDataUrl,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-subtle)] rounded-md shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-mono text-[var(--accent-red-ink)]">
              {modelId}_pipeline · {schemaHash}
            </p>
            <h2 id="export-modal-title" className="font-display text-lg font-semibold text-[var(--ink-primary)] mt-0.5">
              {mode === 'bundle' ? 'Export Reproducible Code & Data Capsule' : 'Share Scenario, Cite & Regime Card'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] rounded hover:bg-[var(--bg-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-md">
            <button
              type="button"
              onClick={() => setMode('bundle')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                mode === 'bundle'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <FileArchive className="w-3.5 h-3.5" />
              Repository &amp; Data Archive ({bundle.files.length} files)
            </button>
            <button
              type="button"
              onClick={() => setMode('share')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer transition-colors ${
                mode === 'share'
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs font-semibold'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              Share, Cite &amp; Regime Card
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {mode === 'bundle' ? (
            <>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Download a cross-platform <span className="font-semibold text-[var(--ink-primary)]">.zip archive</span> containing all{' '}
                <span className="font-semibold text-[var(--ink-primary)]">{bundle.files.length} files</span> for{' '}
                <em>{modelSpec.fullTitle}</em> (Python ODE, Stata LP, R synthesis, Parquet contract, pytest, Dockerfile, CITATION.cff, and CI), or export the data archive bundle.
              </p>

              <div className="border border-[var(--border-subtle)] rounded divide-y divide-[var(--border-subtle)] text-xs font-mono max-h-60 overflow-y-auto bg-[var(--bg-surface-elevated)]">
                {bundle.files.map((f) => (
                  <div key={f.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[var(--ink-primary)]">
                    <span className="truncate">{f.path}</span>
                    <span className="text-[var(--ink-muted)] shrink-0">{f.stage}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onDownloadSchemaJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Schema JSON
                </button>
                <button
                  type="button"
                  onClick={onDownloadBootstrap}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Bootstrap (.sh)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadSourceDataZip();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--accent-red-ink)] bg-[var(--accent-red-soft)] border border-[var(--accent-red-border)] hover:bg-[var(--accent-red)] hover:text-white rounded-md cursor-pointer transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Data Bundle (.zip)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadRepoZip();
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded-md cursor-pointer transition-colors"
                >
                  <FileArchive className="w-3.5 h-3.5" />
                  Download Repo (.zip)
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center border border-[var(--border-subtle)] rounded-md p-4 bg-[var(--bg-surface-elevated)]">
                <div className="sm:col-span-4 flex flex-col items-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Scannable QR code for active simulation scenario"
                      className="w-36 h-36 border border-[#d6d3cb] rounded bg-white p-1"
                    />
                  ) : (
                    <div className="w-36 h-36 border border-[#d6d3cb] rounded bg-white flex items-center justify-center text-slate-400">
                      <QrCode className="w-8 h-8" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    disabled={!qrDataUrl}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-red-ink)] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Download Poster QR (PNG)
                  </button>
                </div>

                <div className="sm:col-span-8 space-y-3">
                  <div>
                    <p className="text-[11px] font-mono text-[var(--ink-muted)]">ACTIVE CLASSIFIED REGIME</p>
                    <p className="text-sm font-semibold text-[var(--ink-primary)] mt-0.5">{regimeState}</p>
                    <p className="text-[11px] font-mono text-[var(--ink-secondary)] mt-1 break-all">{paramLine}</p>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    Export a 1200×630 publication-ready summary card featuring the live trajectory plot, regime verdict, QR code, and author ORCID attribution for threads, reports, or posters.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadCard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded-md cursor-pointer transition-colors"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Download Visual Regime Card (1200×630 PNG)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">Reproducible Scenario Link</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('url', shareUrl)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
                  >
                    {copiedField === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'url' ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full px-3 py-2 text-[11px] font-mono text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    Preprint / Quarto Companion Embed (`?embed=true`)
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleCopyText('quarto', quartoSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      {copiedField === 'quarto' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'quarto' ? 'Copied Quarto' : 'Copy Quarto/MD'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText('embed', embedSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
                    >
                      {copiedField === 'embed' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'embed' ? 'Copied Iframe' : 'Copy Iframe'}
                    </button>
                  </div>
                </div>
                <pre className="p-2.5 text-[11px] font-mono text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded overflow-x-auto">
                  <code>{embedSnippet}</code>
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    Recommended Software Citation (APA / Zenodo)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('citation', WORKBENCH_CITATION)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
                  >
                    {copiedField === 'citation' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'citation' ? 'Copied Citation' : 'Copy Citation'}
                  </button>
                </div>
                <p className="p-2.5 text-xs text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded leading-relaxed select-all">
                  {WORKBENCH_CITATION}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    BibTeX Citation · Zenodo DOI{' '}
                    <a
                      href="https://doi.org/10.5281/zenodo.25459318"
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[var(--accent-red-ink)] underline"
                    >
                      10.5281/zenodo.25459318
                    </a>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('bibtex', bibtex)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-red-ink)] hover:underline cursor-pointer"
                  >
                    {copiedField === 'bibtex' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'bibtex' ? 'Copied' : 'Copy BibTeX'}
                  </button>
                </div>
                <pre className="p-3 text-[11px] font-mono text-slate-100 bg-[#0f172a] rounded overflow-x-auto">
                  <code>{bibtex}</code>
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
