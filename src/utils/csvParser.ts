import { EmpiricalUploadState, EventStudyPoint, ParquetColumn } from '../types/models';

export interface ParsedDelimitedTable {
  headers: string[];
  rows: string[][];
  delimiter: string;
}

/**
 * RFC-4180 compliant delimited text parser (supports quoted fields, embedded commas/newlines, "" escapes).
 */
export function parseDelimitedText(rawText: string): ParsedDelimitedTable {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    return { headers: [], rows: [], delimiter: ',' };
  }

  // Detect delimiter from first non-empty line outside quotes
  const firstLineEnd = text.search(/\r?\n/);
  const sampleLine = firstLineEnd === -1 ? text : text.slice(0, firstLineEnd);
  const countOutsideQuotes = (ch: string) => {
    let inQ = false;
    let count = 0;
    for (let i = 0; i < sampleLine.length; i++) {
      if (sampleLine[i] === '"') inQ = !inQ;
      else if (!inQ && sampleLine[i] === ch) count++;
    }
    return count;
  };

  const tabCount = countOutsideQuotes('\t');
  const commaCount = countOutsideQuotes(',');
  const semiCount = countOutsideQuotes(';');
  const delimiter =
    tabCount > commaCount && tabCount >= semiCount
      ? '\t'
      : semiCount > commaCount
        ? ';'
        : ',';

  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      currentRow.push(currentField.trim());
      currentField = '';
      if (currentRow.some((c) => c !== '')) {
        records.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c !== '')) {
      records.push(currentRow);
    }
  }

  if (records.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  return {
    headers: records[0],
    rows: records.slice(1),
    delimiter,
  };
}

export interface ColumnAuditRow {
  expectedName: string;
  expectedArrow: string;
  expectedStata: string;
  inferredArrow: string;
  nullCount: number;
  nullPct: number;
  numericStats?: { min: number; max: number; mean: number };
  status: 'matched' | 'mismatch' | 'missing';
  guidance: string;
}

export interface FullByodAuditReport {
  filename: string;
  rowCount: number;
  columnCount: number;
  delimiterLabel: string;
  rows: ColumnAuditRow[];
  extraColumns: string[];
  mappedAliases: Record<string, string>;
}

const BIOTIME_NEON_ALIASES: Record<string, string[]> = {
  site_id: ['study_id', 'plot_id', 'siteid', 'neon_site', 'station_id'],
  guild_id: ['taxon_id', 'id_species', 'guild', 'trophic_guild'],
  biome_id: ['realm_id', 'biome', 'ecoregion_id'],
  year: ['obs_year', 'survey_year', 'yr'],
  lat: ['latitude', 'cent_lat', 'decimallatitude'],
  lon: ['longitude', 'cent_long', 'decimallongitude'],
  log_abund: ['abundance', 'sum.allrawdata.abundance', 'total_abund', 'ln_abund'],
  fdis: ['shannon_div', 'shannon', 'functional_dispersion', 'richness_norm'],
  d_compound: ['compound_shock', 'd_comp', 'compound_extreme'],
  d_single_heat: ['heat_shock', 'd_heat'],
  d_single_drought: ['drought_shock', 'd_drought', 'd_single_stress2'],
  trait_var_z: ['trait_breadth_z', 'thermal_breadth_z', 'h2_sigma2_z'],
  conn_index: ['connectivity', 'spatial_conn', 'c_i'],
  shock_synchrony: ['synchrony', 'rho_sync', 'climate_sync'],
  dist_return_yrs: ['return_interval', 'return_yrs', 'delta_t_dist'],
  gen_time_yrs: ['generation_time', 'gen_time'],
};

function inferColumnProfile(values: string[]): {
  inferredArrow: string;
  nullCount: number;
  numericStats?: { min: number; max: number; mean: number };
} {
  let nullCount = 0;
  let numericCount = 0;
  let allInts = true;
  let minVal = Infinity;
  let maxVal = -Infinity;
  let sumVal = 0;
  let nonEmptyCount = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i].trim();
    const low = v.toLowerCase();
    if (v === '' || low === 'na' || low === 'nan' || low === 'null' || low === '.') {
      nullCount++;
      continue;
    }
    nonEmptyCount++;
    const num = Number(v);
    if (!Number.isNaN(num) && Number.isFinite(num)) {
      numericCount++;
      if (!Number.isInteger(num)) allInts = false;
      if (num < minVal) minVal = num;
      if (num > maxVal) maxVal = num;
      sumVal += num;
    }
  }

  if (nonEmptyCount === 0) {
    return { inferredArrow: 'null', nullCount };
  }
  if (numericCount < nonEmptyCount) {
    return { inferredArrow: 'string', nullCount };
  }

  const numericStats = {
    min: Number(minVal.toFixed(3)),
    max: Number(maxVal.toFixed(3)),
    mean: Number((sumVal / nonEmptyCount).toFixed(3)),
  };

  if (!allInts) {
    return { inferredArrow: 'float64', nullCount, numericStats };
  }
  if (minVal >= -128 && maxVal <= 127) {
    return { inferredArrow: 'int8', nullCount, numericStats };
  }
  if (minVal >= -32768 && maxVal <= 32767) {
    return { inferredArrow: 'int16', nullCount, numericStats };
  }
  return { inferredArrow: 'int32', nullCount, numericStats };
}

function isArrowCompatible(expected: string, inferred: string): boolean {
  if (inferred === 'null') return true;
  if (expected === inferred) return true;
  const intRank: Record<string, number> = { int8: 1, int16: 2, int32: 3 };
  if (expected in intRank && inferred in intRank) {
    return intRank[inferred] <= intRank[expected];
  }
  if ((expected === 'float32' || expected === 'float64') && (inferred in intRank || inferred === 'float64' || inferred === 'float32')) {
    return true;
  }
  if (expected.startsWith('dictionary') && (inferred === 'string' || inferred in intRank)) {
    return true;
  }
  return false;
}

/**
 * Audits 100% of rows in a user-uploaded CSV/TSV file against the canonical Parquet schema contract.
 */
export function auditDatasetAgainstContract(
  rawText: string,
  filename: string,
  contractCols: ParquetColumn[]
): FullByodAuditReport {
  const parsed = parseDelimitedText(rawText);
  const delimiterLabel =
    parsed.delimiter === '\t' ? 'TSV (\\t)' : parsed.delimiter === ';' ? 'Semicolon (;)' : 'CSV (,)';

  if (parsed.headers.length === 0) {
    return {
      filename,
      rowCount: 0,
      columnCount: 0,
      delimiterLabel,
      rows: [],
      extraColumns: [],
      mappedAliases: {},
    };
  }

  const headerIndex = new Map<string, number>();
  const lowerHeaderIndex = new Map<string, { idx: number; raw: string }>();
  parsed.headers.forEach((h, i) => {
    headerIndex.set(h, i);
    lowerHeaderIndex.set(h.trim().toLowerCase(), { idx: i, raw: h.trim() });
  });
  const totalRows = parsed.rows.length;
  const mappedAliases: Record<string, string> = {};

  const auditRows: ColumnAuditRow[] = contractCols.map((col) => {
    let idx = headerIndex.get(col.name);
    if (idx === undefined) {
      const candidates = [col.name.toLowerCase(), ...(BIOTIME_NEON_ALIASES[col.name] ?? [])];
      for (const cand of candidates) {
        const match = lowerHeaderIndex.get(cand);
        if (match !== undefined) {
          idx = match.idx;
          mappedAliases[col.name] = match.raw;
          break;
        }
      }
    } else {
      mappedAliases[col.name] = col.name;
    }
    if (idx === undefined) {
      return {
        expectedName: col.name,
        expectedArrow: col.arrowType,
        expectedStata: col.stataType,
        inferredArrow: '—',
        nullCount: 0,
        nullPct: 0,
        status: 'missing',
        guidance: `Missing required ${col.role.replace('_', ' ')} column; harmonize in Stage 01 ingestion.`,
      };
    }

    const colValues = parsed.rows.map((r) => r[idx] ?? '');
    const profile = inferColumnProfile(colValues);
    const nullPct = totalRows > 0 ? Number(((profile.nullCount / totalRows) * 100).toFixed(1)) : 0;
    const compatible = isArrowCompatible(col.arrowType, profile.inferredArrow);

    if (!compatible) {
      return {
        expectedName: col.name,
        expectedArrow: col.arrowType,
        expectedStata: col.stataType,
        inferredArrow: profile.inferredArrow,
        nullCount: profile.nullCount,
        nullPct,
        numericStats: profile.numericStats,
        status: 'mismatch',
        guidance:
          profile.inferredArrow === 'string' && col.arrowType.startsWith('int')
            ? `Encode string IDs to ${col.arrowType} lookup key to avoid Stata str16 drift.`
            : `Cast ${profile.inferredArrow} → ${col.arrowType} before Arrow serialization.`,
      };
    }

    if (!col.nullable && profile.nullCount > 0) {
      return {
        expectedName: col.name,
        expectedArrow: col.arrowType,
        expectedStata: col.stataType,
        inferredArrow: profile.inferredArrow,
        nullCount: profile.nullCount,
        nullPct,
        numericStats: profile.numericStats,
        status: 'mismatch',
        guidance: `Non-nullable key has ${profile.nullCount} missing values (${nullPct}%) across ${totalRows} rows.`,
      };
    }

    return {
      expectedName: col.name,
      expectedArrow: col.arrowType,
      expectedStata: col.stataType,
      inferredArrow: profile.inferredArrow,
      nullCount: profile.nullCount,
      nullPct,
      numericStats: profile.numericStats,
      status: 'matched',
      guidance: `Verified across all ${totalRows.toLocaleString()} rows (zero-copy compliant).`,
    };
  });

  const expectedSet = new Set(contractCols.map((c) => c.name));
  const mappedSourceSet = new Set(Object.values(mappedAliases).map((v) => v.trim().toLowerCase()));
  const extraColumns = parsed.headers.filter(
    (h) => !expectedSet.has(h) && !mappedSourceSet.has(h.trim().toLowerCase())
  );

  return {
    filename,
    rowCount: totalRows,
    columnCount: parsed.headers.length,
    delimiterLabel,
    rows: auditRows,
    extraColumns,
    mappedAliases,
  };
}

/**
 * Generates a schema-aligned sanitized CSV reordering columns to match the canonical contract.
 */
export function generateSanitizedCsv(rawText: string, contractCols: ParquetColumn[]): string {
  const parsed = parseDelimitedText(rawText);
  if (parsed.headers.length === 0) return '';
  const idxMap = new Map<string, number>();
  parsed.headers.forEach((h, i) => idxMap.set(h, i));

  const escapeCell = (val: string) => {
    if (val.includes(',') || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const outHeader = contractCols.map((c) => c.name).join(',');
  const outRows = parsed.rows.map((r) =>
    contractCols
      .map((c) => {
        const idx = idxMap.get(c.name);
        if (idx === undefined) return '';
        const raw = (r[idx] ?? '').trim();
        const low = raw.toLowerCase();
        if (raw === '' || low === 'na' || low === 'null' || low === '.') return '';
        return escapeCell(raw);
      })
      .join(',')
  );

  return [outHeader, ...outRows].join('\n');
}

/**
 * Parses uploaded Stata/R empirical impulse-response CSV or JSON into EmpiricalUploadState.
 */
export function parseEmpiricalIrfUpload(rawText: string, filename: string): EmpiricalUploadState {
  const trimmed = rawText.trim();
  const points: EventStudyPoint[] = [];
  let nObsStr = 'Empirical upload';

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsedJson = JSON.parse(trimmed);
    const arr: Record<string, unknown>[] = Array.isArray(parsedJson)
      ? parsedJson
      : Array.isArray(parsedJson.series)
        ? parsedJson.series
        : [];
    for (const item of arr) {
      const period = Number(item.period ?? item.horizon);
      const estimate = Number(item.estimate ?? item.coef);
      const se = Number(item.se ?? item.std_error);
      if (Number.isFinite(period) && Number.isFinite(estimate) && Number.isFinite(se)) {
        const ciLow = Number.isFinite(Number(item.ciLow ?? item.ci_low))
          ? Number(item.ciLow ?? item.ci_low)
          : Number((estimate - 1.96 * se).toFixed(3));
        const ciHigh = Number.isFinite(Number(item.ciHigh ?? item.ci_high))
          ? Number(item.ciHigh ?? item.ci_high)
          : Number((estimate + 1.96 * se).toFixed(3));
        points.push({ period, estimate, se, ciLow, ciHigh });
      }
      if (item.n_obs !== undefined) nObsStr = String(item.n_obs);
    }
  } else {
    const table = parseDelimitedText(rawText);
    const lowerHeaders = table.headers.map((h) => h.toLowerCase());
    const pIdx = lowerHeaders.findIndex((h) => h === 'period' || h === 'horizon' || h === 'h');
    const eIdx = lowerHeaders.findIndex((h) => h === 'estimate' || h === 'coef' || h === 'beta');
    const seIdx = lowerHeaders.findIndex((h) => h === 'se' || h === 'std_error');
    const lowIdx = lowerHeaders.findIndex((h) => h === 'ci_low' || h === 'cilow');
    const highIdx = lowerHeaders.findIndex((h) => h === 'ci_high' || h === 'cihigh');
    const nIdx = lowerHeaders.findIndex((h) => h === 'n_obs' || h === 'nobs');

    if (pIdx === -1 || eIdx === -1 || seIdx === -1) {
      throw new Error('IRF upload requires columns: horizon (or period), coef (or estimate), and se.');
    }

    for (const row of table.rows) {
      const period = Number(row[pIdx]);
      const estimate = Number(row[eIdx]);
      const se = Number(row[seIdx]);
      if (!Number.isFinite(period) || !Number.isFinite(estimate) || !Number.isFinite(se)) continue;
      const ciLow =
        lowIdx !== -1 && Number.isFinite(Number(row[lowIdx]))
          ? Number(row[lowIdx])
          : Number((estimate - 1.96 * se).toFixed(3));
      const ciHigh =
        highIdx !== -1 && Number.isFinite(Number(row[highIdx]))
          ? Number(row[highIdx])
          : Number((estimate + 1.96 * se).toFixed(3));
      points.push({ period, estimate, se, ciLow, ciHigh });
      if (nIdx !== -1 && row[nIdx]) nObsStr = Number(row[nIdx]).toLocaleString();
    }
  }

  if (points.length < 3) {
    throw new Error('Parsed fewer than 3 valid horizon rows from uploaded IRF file.');
  }

  points.sort((a, b) => a.period - b.period);
  const postPts = points.filter((p) => p.period >= 0);
  const poolPts = postPts.length > 0 ? postPts : points;
  const att = Number((poolPts.reduce((s, p) => s + p.estimate, 0) / poolPts.length).toFixed(3));
  const se = Number((poolPts.reduce((s, p) => s + p.se, 0) / poolPts.length).toFixed(3));

  return {
    source: 'empirical',
    filename,
    uploadedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    nObs: nObsStr,
    seriesOverride: points,
    attOverride: { att, se, nObs: nObsStr },
  };
}
