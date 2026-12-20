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
  const [copiedField, setCopiedField] = useState<'url' | 'embed' | 'quarto' | 'bibtex' | null>(null);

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
  const embedSnippet = `<iframe src="${embedUrl}" width="100%" height="760" style="border:1px solid #e2e8f0;border-radius:6px;" title="EcoPolyglot Companion: ${modelSpec.shortTitle}"></iframe>`;
  const quartoSnippet = `\`\`\`{=html}\n<iframe src="${embedUrl}" width="100%" height="760" style="border:1px solid #e2e8f0;border-radius:6px;"></iframe>\n\`\`\`\n\n*Companion interactive simulation (${modelSpec.shortTitle}, schema ${schemaHash}). [Open full workbench](${shareUrl}).*`;

  const handleCopyText = async (field: 'url' | 'embed' | 'quarto' | 'bibtex', text: string) => {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-mono text-slate-500">
              {modelId}_pipeline · {schemaHash}
            </p>
            <h2 id="export-modal-title" className="font-display text-lg font-semibold text-slate-900 mt-0.5">
              {mode === 'bundle' ? 'Export Reproducible Code & Data Capsule' : 'Share Scenario, Cite & Regime Card'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => setMode('bundle')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                mode === 'bundle' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileArchive className="w-3.5 h-3.5" />
              Repository &amp; Data Archive ({bundle.files.length} files)
            </button>
            <button
              type="button"
              onClick={() => setMode('share')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                mode === 'share' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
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
              <p className="text-xs text-slate-600 leading-relaxed">
                Download a cross-platform <span className="font-semibold text-slate-900">.zip archive</span> containing all{' '}
                <span className="font-semibold text-slate-900">{bundle.files.length} files</span> for{' '}
                <em>{modelSpec.fullTitle}</em> (Python ODE, Stata LP, R synthesis, Parquet contract, pytest, Dockerfile, CITATION.cff, and CI), or export the data archive bundle.
              </p>

              <div className="border border-slate-200 rounded divide-y divide-slate-100 text-xs font-mono max-h-60 overflow-y-auto">
                {bundle.files.map((f) => (
                  <div key={f.id} className="px-3 py-2 flex items-center justify-between gap-2 text-slate-700">
                    <span className="truncate">{f.path}</span>
                    <span className="text-slate-400 shrink-0">{f.stage}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onDownloadSchemaJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Schema JSON
                </button>
                <button
                  type="button"
                  onClick={onDownloadBootstrap}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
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
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-300 hover:bg-teal-100 rounded-md cursor-pointer"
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
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded-md cursor-pointer"
                >
                  <FileArchive className="w-3.5 h-3.5" />
                  Download Repo (.zip)
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center border border-slate-200 rounded-md p-4 bg-slate-50/50">
                <div className="sm:col-span-4 flex flex-col items-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Scannable QR code for active simulation scenario"
                      className="w-36 h-36 border border-slate-200 rounded bg-white p-1"
                    />
                  ) : (
                    <div className="w-36 h-36 border border-slate-200 rounded bg-white flex items-center justify-center text-slate-400">
                      <QrCode className="w-8 h-8" />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadQr}
                    disabled={!qrDataUrl}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:text-teal-950 disabled:opacity-40 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Download Poster QR (PNG)
                  </button>
                </div>

                <div className="sm:col-span-8 space-y-3">
                  <div>
                    <p className="text-[11px] font-mono text-slate-500">ACTIVE CLASSIFIED REGIME</p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5">{regimeState}</p>
                    <p className="text-[11px] font-mono text-slate-600 mt-1 break-all">{paramLine}</p>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Export a 1200×630 editorial summary card featuring the live trajectory plot, regime verdict, QR code, and author ORCID attribution for Bluesky/X threads or posters.
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadCard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded-md cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Download Visual Regime Card (1200×630 PNG)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Reproducible Scenario Link</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('url', shareUrl)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                  >
                    {copiedField === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'url' ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full px-3 py-2 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Preprint / Quarto Companion Embed (`?embed=true`)
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleCopyText('quarto', quartoSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-950 cursor-pointer"
                    >
                      {copiedField === 'quarto' ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'quarto' ? 'Copied Quarto' : 'Copy Quarto/MD'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText('embed', embedSnippet)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                    >
                      {copiedField === 'embed' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedField === 'embed' ? 'Copied Iframe' : 'Copy Iframe'}
                    </button>
                  </div>
                </div>
                <pre className="p-2.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded overflow-x-auto">
                  <code>{embedSnippet}</code>
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    BibTeX Citation · Zenodo DOI{' '}
                    <a
                      href="https://doi.org/10.5281/zenodo.25459318"
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-teal-800 underline hover:text-teal-950"
                    >
                      10.5281/zenodo.25459318
                    </a>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('bibtex', bibtex)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                  >
                    {copiedField === 'bibtex' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedField === 'bibtex' ? 'Copied' : 'Copy BibTeX'}
                  </button>
                </div>
                <pre className="p-3 text-[11px] font-mono text-slate-100 bg-slate-900 rounded overflow-x-auto">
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
