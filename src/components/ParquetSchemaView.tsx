import { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy, Download, FileSpreadsheet, Lock, Plus, Trash2, Unlock, Upload } from 'lucide-react';
import { NEE_MODELS } from '../data/neeModels';
import { EetArResult, EmpiricalUploadState, ModelId, ParquetColumn } from '../types/models';
import {
  auditDatasetAgainstContract,
  estimatePanelIrfFromRawCsv,
  FullByodAuditReport,
  generateSampleRawEcologicalPanelCsv,
  generateSanitizedCsv,
} from '../utils/csvParser';

interface ParquetSchemaViewProps {
  modelId: ModelId;
  columns: ParquetColumn[];
  schemaLocked: boolean;
  schemaHash: string;
  onToggleLock: () => void;
  onAddColumn: (col: ParquetColumn) => void;
  onRemoveColumn: (name: string) => void;
  eetArResult: EetArResult;
  onPushEmpiricalIrf?: (state: EmpiricalUploadState) => void;
}

const ARROW_TO_LANG: Record<string, { rType: string; stataType: string }> = {
  int8: { rType: 'integer', stataType: 'byte' },
  int16: { rType: 'integer', stataType: 'int' },
  int32: { rType: 'integer', stataType: 'long' },
  float32: { rType: 'numeric', stataType: 'float' },
  float64: { rType: 'double', stataType: 'double' },
  string: { rType: 'character', stataType: 'str16' },
  'dictionary<values=string>': { rType: 'factor', stataType: 'long (label)' },
};

function buildSampleCsv(columns: ParquetColumn[], faulty: boolean): string {
  const activeCols = faulty
    ? columns.filter((c) => c.name !== 'shock_synchrony' && c.name !== 'climate_debt_c')
    : columns;
  const header = activeCols.map((c) => c.name).join(',');

  const sampleRows = Array.from({ length: 8 }, (_, rIdx) =>
    activeCols
      .map((c) => {
        if (faulty && rIdx === 1 && c.role === 'join_key' && c.arrowType.startsWith('int')) {
          return `SITE_STR_${rIdx + 1}`;
        }
        if (faulty && rIdx === 2 && c.arrowType === 'int8') {
          return '0.75';
        }
        if (c.name === 'year') return String(2012 + rIdx);
        if (c.arrowType === 'int8') return String(rIdx % 2);
        if (c.arrowType === 'int16') return String(1 + (rIdx % 6));
        if (c.arrowType === 'int32') return String(1010 + rIdx * 5);
        if (c.arrowType === 'string' || c.arrowType.startsWith('dictionary')) return `UNIT_${rIdx + 1}`;
        return (0.25 + rIdx * 0.11).toFixed(3);
      })
      .join(',')
  );

  return [header, ...sampleRows].join('\n');
}

export function ParquetSchemaView({
  modelId,
  columns,
  schemaLocked,
  schemaHash,
  onToggleLock,
  onAddColumn,
  onRemoveColumn,
  eetArResult,
  onPushEmpiricalIrf,
}: ParquetSchemaViewProps) {
  const spec = NEE_MODELS[modelId];
  const [roleFilter, setRoleFilter] = useState<'all' | ParquetColumn['role']>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState('');
  const [newArrowType, setNewArrowType] = useState('float32');
  const [newUnit, setNewUnit] = useState('index');
  const [newRole, setNewRole] = useState<ParquetColumn['role']>('covariate');
  const [newOwner, setNewOwner] = useState<ParquetColumn['owner']>('Python');
  const [newDesc, setNewDesc] = useState('');
  const [formError, setFormError] = useState('');

  // BYOD CSV/TSV Validator state (RFC-4180 full-row audit)
  const [auditReport, setAuditReport] = useState<FullByodAuditReport | null>(null);
  const [uploadedRawText, setUploadedRawText] = useState<string>('');
  const [lpError, setLpError] = useState<string>('');
  const [copiedCast, setCopiedCast] = useState<boolean>(false);
  const [copiedPolyglot, setCopiedPolyglot] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredCols = useMemo(
    () => (roleFilter === 'all' ? columns : columns.filter((c) => c.role === roleFilter)),
    [columns, roleFilter]
  );

  const handleRunAudit = (text: string, filename: string) => {
    setLpError('');
    setUploadedRawText(text);
    setAuditReport(auditDatasetAgainstContract(text, filename, columns));
  };

  const handleEstimateAndOpenCausal = () => {
    if (!uploadedRawText || !auditReport || !onPushEmpiricalIrf) return;
    setLpError('');
    try {
      const estimated = estimatePanelIrfFromRawCsv(uploadedRawText, auditReport.filename);
      onPushEmpiricalIrf(estimated);
    } catch (err) {
      setLpError(
        err instanceof Error
          ? err.message
          : 'Could not estimate LP-DiD from this CSV. Ensure site_id, year, log_abund, and d_compound columns are present.'
      );
    }
  };

  const handleFileRead = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      handleRunAudit(text, file.name);
    };
    reader.readAsText(file);
  };

  const handleDownloadSanitizedCsv = () => {
    if (!uploadedRawText || !auditReport) return;
    const sanitized = generateSanitizedCsv(uploadedRawText, columns);
    const blob = new Blob([sanitized], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sanitized_${modelId}_${auditReport.filename.replace(/\.[^.]+$/, '')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pyarrowCastSnippet = useMemo(() => {
    const typeMap: Record<string, string> = {
      int8: 'pa.int8()',
      int16: 'pa.int16()',
      int32: 'pa.int32()',
      float32: 'pa.float32()',
      float64: 'pa.float64()',
      string: 'pa.string()',
    };
    const fields = columns
      .map(
        (c) =>
          `    pa.field("${c.name}", ${c.arrowType.startsWith('dictionary') ? 'pa.dictionary(pa.int16(), pa.string())' : (typeMap[c.arrowType] ?? 'pa.float64()')}, nullable=${c.nullable ? 'True' : 'False'}),`
      )
      .join('\n');
    return `import pandas as pd, pyarrow as pa, pyarrow.parquet as pq\nschema = pa.schema([\n${fields}\n])\ndf = pd.read_csv("sanitized_${modelId}.csv")\npq.write_table(pa.Table.from_pandas(df, schema=schema, preserve_index=False), "data_parquet/panel.parquet", compression="snappy")`;
  }, [columns, modelId]);

  const preWiredPolyglotSnippet = useMemo(() => {
    const m = auditReport?.mappedAliases ?? {};
    const siteCol = m.site_id ?? 'site_id';
    const yearCol = m.year ?? 'year';
    const yCol = m.log_abund ?? 'log_abund';
    const treatCol = m.d_compound ?? 'd_compound';
    return `# Pre-wired R (fixest) + Stata (reghdfe) script matched to ${auditReport?.filename ?? 'canonical schema'}
# ---- R ----
library(fixest); library(readr)
df <- read_csv("${auditReport?.filename ?? 'panel.csv'}")
est <- feols(f(${yCol}, 0:5) - l(${yCol}, 1) ~ ${treatCol} | ${siteCol} + ${yearCol}, data = df, conley = c(250))

* ---- Stata 18+ ----
import delimited "${auditReport?.filename ?? 'panel.csv'}", clear
reghdfe d_${yCol} ${treatCol}, absorb(${siteCol} ${yearCol}) vce(cluster ${siteCol} ${yearCol})`;
  }, [auditReport]);

  const handleCopyPyarrow = async () => {
    try {
      await navigator.clipboard.writeText(pyarrowCastSnippet);
      setCopiedCast(true);
      window.setTimeout(() => setCopiedCast(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCopyPreWired = async () => {
    try {
      await navigator.clipboard.writeText(preWiredPolyglotSnippet);
      setCopiedPolyglot(true);
      window.setTimeout(() => setCopiedPolyglot(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileRead(file);
  };

  const auditSummary = useMemo(() => {
    if (!auditReport) return null;
    const matched = auditReport.rows.filter((r) => r.status === 'matched').length;
    const mismatch = auditReport.rows.filter((r) => r.status === 'mismatch').length;
    const missing = auditReport.rows.filter((r) => r.status === 'missing').length;
    return { matched, mismatch, missing, passed: mismatch === 0 && missing === 0 };
  }, [auditReport]);

  // Live preview rows synced from the active simulation
  const previewRows = useMemo(() => {
    const sampleSteps = [12, 24, 36, 48, 60];
    return sampleSteps.map((stepIdx, rowIdx) => {
      const st = eetArResult.steps[Math.min(stepIdx, eetArResult.steps.length - 1)];
      if (modelId === 'eet-ar') {
        return {
          site_id: 1041 + rowIdx * 7,
          guild_id: (rowIdx % 4) + 1,
          biome_id: 4 + (rowIdx % 3),
          year: 2012 + rowIdx * 2,
          lat: (42.35 - rowIdx * 6.4).toFixed(2),
          lon: (-112.4 + rowIdx * 18.2).toFixed(2),
          log_abund: Math.log(Math.max(1, st.meanBiomass)).toFixed(3),
          fdis: (0.48 + st.biomassRatio * 0.24).toFixed(3),
          d_compound: st.disturbanceIntensity > 0.7 ? 1 : 0,
          conn_index: (0.35 + rowIdx * 0.12).toFixed(2),
          shock_synchrony: (0.25 + rowIdx * 0.14).toFixed(2),
        };
      }
      return {
        unit_id: modelId === 'telecoupling' ? `O${rowIdx + 1}_CELL_0${rowIdx + 4}` : `PLOT_BEF_${101 + rowIdx}`,
        year: 2014 + rowIdx * 2,
        primary_state: (st.meanBiomass * 0.84).toFixed(2),
        secondary_metric: st.ar1.toFixed(3),
        cohort: 2018 + (rowIdx % 3),
      };
    });
  }, [modelId, eetArResult]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!cleaned) {
      setFormError('Enter a valid snake_case column name.');
      return;
    }
    if (columns.some((c) => c.name === cleaned)) {
      setFormError(`Column "${cleaned}" already exists in the contract.`);
      return;
    }
    const mapped = ARROW_TO_LANG[newArrowType] ?? { rType: 'double', stataType: 'double' };
    onAddColumn({
      name: cleaned,
      arrowType: newArrowType,
      rType: mapped.rType,
      stataType: mapped.stataType,
      unit: newUnit.trim() || 'unitless',
      role: newRole,
      owner: newOwner,
      nullable: true,
      description: newDesc.trim() || 'Custom harmonized variable added to Parquet contract.',
    });
    setNewName('');
    setNewDesc('');
    setFormError('');
    setShowAddForm(false);
  };

  const handleDownloadContract = () => {
    const payload = JSON.stringify(
      {
        dataset: modelId === 'eet-ar' ? '04_panel_analysis_ready.parquet' : `${modelId}_panel.parquet`,
        fingerprint: schemaHash,
        locked: schemaLocked,
        columns,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'canonical_parquet_contract.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-6">
      {/* Contract Header & Lock Bar */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Single Source of Truth · Apache Parquet v2.6 (Snappy / ZSTD) · {columns.length} columns
            </p>
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)] mt-1">
              Canonical Parquet Contract ({modelId === 'eet-ar' ? '04_panel_analysis_ready.parquet' : `${modelId}_panel.parquet`})
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              Storing categorical identifiers as typed integer codes alongside lookup tables eliminates Stata string/missing-value drift across Python, R, and Stata.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="font-mono text-xs text-[var(--ink-secondary)] pr-2 border-r border-[var(--border-strong)]">
              {schemaLocked ? '● Locked' : '▲ Unlocked'} · {schemaHash}
            </span>
            <button
              type="button"
              onClick={onToggleLock}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                schemaLocked
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)] border-[var(--ink-primary)]'
                  : 'bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              {schemaLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {schemaLocked ? 'Unlock Schema' : 'Lock Schema'}
            </button>
            <button
              type="button"
              disabled={schemaLocked}
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Column
            </button>
            <button
              type="button"
              onClick={handleDownloadContract}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[var(--accent-red)] text-white hover:bg-[var(--accent-red-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        {/* Add Custom Column Inline Form */}
        {showAddForm && !schemaLocked && (
          <form
            onSubmit={handleAddSubmit}
            className="my-4 p-4 bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded space-y-3"
          >
            <p className="text-xs font-semibold text-[var(--ink-primary)]">Add Harmonized Column to Contract</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                placeholder="column_name (snake_case)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              />
              <select
                value={newArrowType}
                onChange={(e) => setNewArrowType(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                {Object.keys(ARROW_TO_LANG).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Physical unit (e.g. °C, km)"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as ParquetColumn['role'])}
                className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                <option value="join_key">Join Key</option>
                <option value="state_var">State Variable</option>
                <option value="causal_id">Causal Indicator</option>
                <option value="covariate">Moderator / Covariate</option>
              </select>
              <select
                value={newOwner}
                onChange={(e) => setNewOwner(e.target.value as ParquetColumn['owner'])}
                className="px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              >
                <option value="Python">Owner: Python</option>
                <option value="Stata">Owner: Stata</option>
                <option value="R">Owner: R</option>
                <option value="Shared">Owner: Shared</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="text"
                placeholder="Scientific definition and provenance"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-strong)] rounded"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer"
                >
                  Append Field
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
            {formError && <p className="text-xs text-[var(--accent-red-ink)]">{formError}</p>}
          </form>
        )}

        {/* Role Filter Bar */}
        <div className="py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-surface-muted)] rounded-md">
            {(
              [
                { id: 'all', label: 'All Columns' },
                { id: 'join_key', label: 'Join Keys' },
                { id: 'state_var', label: 'State Variables' },
                { id: 'causal_id', label: 'Causal Indicators' },
                { id: 'covariate', label: 'Moderators & Traits' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRoleFilter(f.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  roleFilter === f.id
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs font-semibold'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Showing {filteredCols.length} of {columns.length} fields · {spec.shortTitle}
          </p>
        </div>

        {/* Cross-Language Type Alignment Matrix Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--ink-muted)]">
                <th className="py-2.5 px-3 font-medium">Column</th>
                <th className="py-2.5 px-3 font-medium">Python / Arrow</th>
                <th className="py-2.5 px-3 font-medium">R (arrow)</th>
                <th className="py-2.5 px-3 font-medium">Stata 18+</th>
                <th className="py-2.5 px-3 font-medium">Unit</th>
                <th className="py-2.5 px-3 font-medium">Owner</th>
                <th className="py-2.5 px-3 font-medium">Definition</th>
                {!schemaLocked && <th className="py-2.5 px-2 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredCols.map((col) => (
                <tr key={col.name} className="hover:bg-[var(--bg-surface-muted)]/50 transition-colors">
                  <td className="py-2.5 px-3 font-mono font-semibold text-[var(--ink-primary)] whitespace-nowrap">
                    {col.name}
                    {col.role === 'join_key' && (
                      <span className="ml-1.5 text-[10px] font-sans font-semibold text-[var(--accent-red-ink)]">
                        PK
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[var(--accent-red-ink)] whitespace-nowrap">
                    {col.arrowType}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[var(--ink-primary)] whitespace-nowrap">{col.rType}</td>
                  <td className="py-2.5 px-3 font-mono text-[var(--ink-primary)] whitespace-nowrap">{col.stataType}</td>
                  <td className="py-2.5 px-3 font-mono text-[var(--ink-muted)] whitespace-nowrap">{col.unit}</td>
                  <td className="py-2.5 px-3 text-[var(--ink-secondary)] whitespace-nowrap">{col.owner}</td>
                  <td className="py-2.5 px-3 text-[var(--ink-secondary)] max-w-md">{col.description}</td>
                  {!schemaLocked && (
                    <td className="py-2.5 px-2 text-right">
                      {col.role !== 'join_key' && (
                        <button
                          type="button"
                          onClick={() => onRemoveColumn(col.name)}
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent-red-ink)] transition-colors cursor-pointer"
                          title={`Remove ${col.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Client-Side BYOD CSV/TSV Contract Validator */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              Zero-Upload Client-Side Schema Audit · PyArrow &amp; Stata 18+ Compliance
            </p>
            <h3 className="font-display text-lg font-semibold text-[var(--ink-primary)] mt-0.5">
              Bring-Your-Own-Data (BYOD) CSV / TSV Contract Validator
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Drop any local BioTIME, NEON, or custom ecological CSV/TSV file to verify column presence, Arrow type compatibility, and Stata integer-key compliance entirely in your browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleRunAudit(
                  generateSampleRawEcologicalPanelCsv(),
                  'biotime_raw_18site_panel.csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-surface-muted)] border border-[var(--border-strong)] rounded cursor-pointer whitespace-nowrap transition-colors"
            >
              Load 18-Site Panel Demo
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunAudit(
                  [
                    'STUDY_ID,TAXON_ID,REALM_ID,OBS_YEAR,CENT_LAT,CENT_LONG,ABUNDANCE,SHANNON_DIV,COMPOUND_EXTREME,HEAT_SHOCK,DROUGHT_SHOCK,TRAIT_BREADTH_Z,SPATIAL_CONN,SYNCHRONY,RETURN_YRS',
                    '47,1,1,2014,40.05,-105.59,4.215,0.612,0,1,0,0.42,0.58,0.64,7.8',
                    '47,2,1,2015,40.05,-105.59,3.840,0.598,1,1,1,0.42,0.58,0.64,7.8',
                    '88,3,2,2016,-14.67,145.46,5.120,0.701,1,1,1,-0.35,0.41,0.58,12.9',
                    '88,4,2,2017,-14.67,145.46,4.910,0.684,0,0,1,-0.35,0.41,0.58,12.9',
                  ].join('\n'),
                  'biotime_neon_alias_export.csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-surface-muted)] border border-[var(--border-strong)] rounded cursor-pointer whitespace-nowrap transition-colors"
            >
              Load BioTIME Alias Demo
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunAudit(buildSampleCsv(columns, false), `sample_biotime_${modelId}.csv`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer whitespace-nowrap transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Load Valid Sample CSV
            </button>
            <button
              type="button"
              onClick={() =>
                handleRunAudit(buildSampleCsv(columns, true), `faulty_field_export_${modelId}.csv`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--accent-red-ink)] bg-[var(--accent-red-soft)] hover:bg-[var(--accent-red)] hover:text-white border border-[var(--accent-red-border)] rounded cursor-pointer whitespace-nowrap transition-colors"
            >
              Load Faulty CSV Demo
            </button>
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-md px-5 py-6 text-center transition-colors cursor-pointer ${
            isDragging
              ? 'border-[var(--accent-red)] bg-[var(--accent-red-soft)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] hover:border-[var(--accent-red)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileRead(f);
            }}
          />
          <Upload className="w-5 h-5 text-[var(--ink-muted)] mx-auto mb-2" />
          <p className="text-xs font-medium text-[var(--ink-primary)]">
            Drop a CSV or TSV file here, or click to select from disk
          </p>
          <p className="text-[11px] text-[var(--ink-secondary)] mt-1">
            RFC-4180 client-side parser scanning 100% of rows in memory for Arrow physical types, null rates, and numeric bounds — zero server upload
          </p>
        </div>

        {/* Audit Report Output */}
        {auditReport && auditSummary && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-xs">
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span className="font-semibold text-[var(--ink-primary)]">{auditReport.filename}</span>
                <span className="text-[var(--ink-muted)]">
                  {auditReport.rowCount.toLocaleString()} rows scanned · {auditReport.columnCount} cols · {auditReport.delimiterLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums font-medium">
                <span className="text-emerald-700 dark:text-emerald-400">● {auditSummary.matched} Matched</span>
                <span className={auditSummary.mismatch > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--ink-muted)]'}>
                  ◆ {auditSummary.mismatch} Type Mismatch
                </span>
                <span className={auditSummary.missing > 0 ? 'text-[var(--accent-red-ink)]' : 'text-[var(--ink-muted)]'}>
                  ▲ {auditSummary.missing} Missing
                </span>
                {onPushEmpiricalIrf && (
                  <button
                    type="button"
                    onClick={handleEstimateAndOpenCausal}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-semibold text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer"
                  >
                    Estimate Live LP-DiD &amp; Plot
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadSanitizedCsv}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium text-white bg-[var(--accent-red)] hover:bg-[var(--accent-red-hover)] rounded cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Download Sanitized Schema-Aligned CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyPyarrow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium text-[var(--ink-primary)] bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] rounded cursor-pointer"
                >
                  {copiedCast ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedCast ? 'Copied PyArrow Cast' : 'Copy PyArrow Cast'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPreWired}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium text-[var(--accent-red-ink)] bg-[var(--accent-red-soft)] border border-[var(--accent-red-border)] hover:bg-[var(--accent-red)] hover:text-white rounded cursor-pointer"
                >
                  {copiedPolyglot ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedPolyglot ? 'Copied R/Stata Script' : 'Copy Pre-Wired R/Stata'}
                </button>
              </div>
            </div>

            {lpError && (
              <p className="text-xs text-[var(--accent-red-ink)] bg-[var(--accent-red-soft)] border border-[var(--accent-red-border)] rounded px-3 py-2">
                {lpError}
              </p>
            )}

            {auditReport.extraColumns.length > 0 && (
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Extra columns detected outside contract (dropped in sanitized export):{' '}
                <span className="font-mono text-[var(--ink-primary)]">{auditReport.extraColumns.join(', ')}</span>
              </p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--ink-muted)]">
                    <th className="py-2 px-3 font-medium">Contract Column</th>
                    <th className="py-2 px-3 font-medium">Expected Arrow</th>
                    <th className="py-2 px-3 font-medium">Detected Type</th>
                    <th className="py-2 px-3 font-medium text-right">Nulls (%)</th>
                    <th className="py-2 px-3 font-medium">Numeric Bounds</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">Remediation Guidance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {auditReport.rows.map((r) => (
                    <tr key={r.expectedName} className="hover:bg-[var(--bg-surface-muted)]/50">
                      <td className="py-2 px-3 font-mono font-semibold text-[var(--ink-primary)]">{r.expectedName}</td>
                      <td className="py-2 px-3 font-mono text-[var(--ink-secondary)]">{r.expectedArrow}</td>
                      <td className="py-2 px-3 font-mono text-[var(--ink-secondary)]">{r.inferredArrow}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-right text-[var(--ink-secondary)]">
                        {r.nullCount} ({r.nullPct}%)
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                        {r.numericStats ? `[${r.numericStats.min}, ${r.numericStats.max}] · μ=${r.numericStats.mean}` : '—'}
                      </td>
                      <td className="py-2 px-3 font-medium whitespace-nowrap">
                        {r.status === 'matched' && <span className="text-emerald-700 dark:text-emerald-400">● Matched</span>}
                        {r.status === 'mismatch' && <span className="text-amber-600 dark:text-amber-400">◆ Type Mismatch</span>}
                        {r.status === 'missing' && <span className="text-[var(--accent-red-ink)]">▲ Missing</span>}
                      </td>
                      <td className="py-2 px-3 text-[var(--ink-secondary)]">{r.guidance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Live Parquet Row Preview */}
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6">
        <div className="pb-3 border-b border-[var(--border-subtle)] flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
              Live Simulated Parquet Row Preview (Head 5)
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Generated directly from active simulation state verifying precision alignment before disk serialization
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--ink-muted)]">compression = snappy · zero-copy Arrow</span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[var(--border-strong)] text-[var(--ink-muted)]">
                {Object.keys(previewRows[0] ?? {}).map((k) => (
                  <th key={k} className="py-2 px-3 font-medium whitespace-nowrap">
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-[var(--ink-primary)]">
              {previewRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--bg-surface-muted)]/50">
                  {Object.values(row).map((val, cIdx) => (
                    <td key={cIdx} className="py-2 px-3 whitespace-nowrap">
                      {String(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
