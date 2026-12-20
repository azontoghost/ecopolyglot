import { useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Download, Image as ImageIcon } from 'lucide-react';
import { CMIP6_TRIAGE_BIOMES } from '../data/reproducibilityExtras';
import {
  clamp,
  classifyEetArRegime,
  computeTailSummary,
  integrateFoodWeb,
} from '../engine/eetArOdeCore';
import { EDITORIAL_PALETTE, EditorialFigureMeta } from '../utils/editorialTheme';
import {
  exportRegimeSummaryCard,
  exportSvgAsHighResPng,
  exportSvgElement,
} from '../utils/figureExport';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { FieldSiteLookup } from './FieldSiteLookup';

interface BiomeTriageExplorerProps {
  schemaHash: string;
  onJumpToBiome?: (values: Record<string, number>) => void;
}

interface LeverCandidate {
  id: string;
  biomeIdx: number;
  biomeName: string;
  shortBiome: string;
  lever: 'Corridor Restoration' | 'Spatial Refugia' | 'Assisted Gene Flow';
  costM: number;
  baseRatio: number;
  newRatio: number;
  deltaRatio: number;
  roiPer10M: number;
  guildsDelta: number;
}

function evalBiomeRatio(
  evo: number,
  conn: number,
  sync: number,
  retYrs: number,
  rew: number
): { ratio: number; guilds: number } {
  const comp = integrateFoodWeb(evo, conn, sync, retYrs, rew, 'compound', 72);
  const ctrl = integrateFoodWeb(evo, conn, sync, retYrs, rew, 'none', 72);
  const summary = computeTailSummary(comp, ctrl);
  return {
    ratio: Number(clamp(summary.tailRatio, 0.01, 1.1).toFixed(3)),
    guilds: Math.round(summary.survivingGuildsFrac * 4),
  };
}

export function BiomeTriageExplorer({ schemaHash, onJumpToBiome }: BiomeTriageExplorerProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(1);
  const [ssp, setSsp] = useState<'ssp245' | 'ssp585'>('ssp585');
  const [corridors, setCorridors] = useState<boolean>(false);
  const [refugia, setRefugia] = useState<boolean>(false);
  const [geneFlow, setGeneFlow] = useState<boolean>(false);
  const [budgetM, setBudgetM] = useState<number>(60);
  const roiSvgRef = useRef<SVGSVGElement | null>(null);

  const biome = CMIP6_TRIAGE_BIOMES[selectedIdx] ?? CMIP6_TRIAGE_BIOMES[0];

  const liveProjection = useMemo(() => {
    const baseReturn = ssp === 'ssp245' ? biome.ssp245ReturnYrs : biome.ssp585ReturnYrs;
    const baseSync = biome.shockSynchrony;
    const baseEvo = biome.standingTraitVar;
    const baseConn = 0.65;

    const effEvo = clamp(baseEvo + (geneFlow ? 0.14 : 0), 0.02, 0.4);
    const effSync = clamp(baseSync - (refugia ? 0.34 : 0), 0.1, 0.95);
    const effConn = clamp(baseConn + (corridors ? 0.25 : 0), 0.05, 0.95);
    const effRew = 0.45 + (corridors ? 0.15 : 0);

    const comp = integrateFoodWeb(effEvo, effConn, effSync, baseReturn, effRew, 'compound', 72);
    const ctrl = integrateFoodWeb(effEvo, effConn, effSync, baseReturn, effRew, 'none', 72);
    const summary = computeTailSummary(comp, ctrl);
    const ratio = Number(clamp(summary.tailRatio, 0.01, 1.1).toFixed(3));
    const { regimeState } = classifyEetArRegime(
      summary.survivingGuildsFrac,
      ratio,
      summary.meanTraitShift
    );

    const miniPlotSeries = comp.biomassSeries.map((frame, t) => ({
      t,
      primary: frame.reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0),
      reference: ctrl.biomassSeries[t].reduce((s, p) => s + p[0] + p[1] + p[2] + p[3], 0),
    }));

    const selectedCostM =
      (corridors ? biome.corridorCostM : 0) +
      (refugia ? biome.refugiaCostM : 0) +
      (geneFlow ? biome.geneFlowCostM : 0);

    return {
      effEvo,
      effSync,
      effConn,
      effRew,
      baseReturn,
      ratio,
      survivingGuilds: Math.round(summary.survivingGuildsFrac * 4),
      traitShift: summary.meanTraitShift,
      regimeState,
      miniPlotSeries,
      selectedCostM,
    };
  }, [biome, ssp, corridors, refugia, geneFlow]);

  // Multi-biome Conservation Cost & ROI Frontier (cached per SSP scenario)
  const portfolioRoi = useMemo(() => {
    const baselines = CMIP6_TRIAGE_BIOMES.map((b) => {
      const ret = ssp === 'ssp245' ? b.ssp245ReturnYrs : b.ssp585ReturnYrs;
      return evalBiomeRatio(b.standingTraitVar, 0.65, b.shockSynchrony, ret, 0.45);
    });
    const baseMeanRatio =
      baselines.reduce((s, x) => s + x.ratio, 0) / Math.max(1, baselines.length);

    const candidates: LeverCandidate[] = [];
    CMIP6_TRIAGE_BIOMES.forEach((b, idx) => {
      const ret = ssp === 'ssp245' ? b.ssp245ReturnYrs : b.ssp585ReturnYrs;
      const base = baselines[idx];
      const shortBiome = b.biome.split('(')[0].trim();

      const leverSpecs: {
        lever: LeverCandidate['lever'];
        costM: number;
        evo: number;
        conn: number;
        sync: number;
        rew: number;
      }[] = [
        {
          lever: 'Corridor Restoration',
          costM: b.corridorCostM,
          evo: b.standingTraitVar,
          conn: clamp(0.65 + 0.25, 0.05, 0.95),
          sync: b.shockSynchrony,
          rew: 0.6,
        },
        {
          lever: 'Spatial Refugia',
          costM: b.refugiaCostM,
          evo: b.standingTraitVar,
          conn: 0.65,
          sync: clamp(b.shockSynchrony - 0.34, 0.1, 0.95),
          rew: 0.45,
        },
        {
          lever: 'Assisted Gene Flow',
          costM: b.geneFlowCostM,
          evo: clamp(b.standingTraitVar + 0.14, 0.02, 0.4),
          conn: 0.65,
          sync: b.shockSynchrony,
          rew: 0.45,
        },
      ];

      leverSpecs.forEach((ls) => {
        const res = evalBiomeRatio(ls.evo, ls.conn, ls.sync, ret, ls.rew);
        const deltaRatio = Number((res.ratio - base.ratio).toFixed(3));
        const roiPer10M = Number(((deltaRatio / Math.max(ls.costM, 1)) * 10).toFixed(3));
        candidates.push({
          id: `${idx}-${ls.lever}`,
          biomeIdx: idx,
          biomeName: b.biome,
          shortBiome,
          lever: ls.lever,
          costM: ls.costM,
          baseRatio: base.ratio,
          newRatio: res.ratio,
          deltaRatio,
          roiPer10M,
          guildsDelta: res.guilds - base.guilds,
        });
      });
    });

    // Best single lever per biome for clean non-overlapping greedy frontier + ranked list
    const rankedPositive = [...candidates]
      .filter((c) => c.deltaRatio > 0)
      .sort((a, b) => b.roiPer10M - a.roiPer10M);

    // Build Pareto frontier (greedy top ROI picking best marginal actions, avoiding duplicate biome-lever)
    const smartFrontier: { costM: number; meanRatio: number; label: string }[] = [
      { costM: 0, meanRatio: baseMeanRatio, label: 'No Action' },
    ];
    let cumCost = 0;
    const biomeBestGain = new Array(CMIP6_TRIAGE_BIOMES.length).fill(0);
    for (const c of rankedPositive) {
      if (biomeBestGain[c.biomeIdx] > 0) continue; // pick highest-ROI lever per biome first
      cumCost += c.costM;
      biomeBestGain[c.biomeIdx] = c.deltaRatio;
      const meanR =
        baseMeanRatio +
        biomeBestGain.reduce((s, v) => s + v, 0) / CMIP6_TRIAGE_BIOMES.length;
      smartFrontier.push({
        costM: cumCost,
        meanRatio: Number(meanR.toFixed(3)),
        label: `${c.shortBiome}: ${c.lever}`,
      });
    }
    // Second pass: stack complementary second levers
    for (const c of rankedPositive) {
      const alreadyPrimary = smartFrontier.some(
        (pt) => pt.label === `${c.shortBiome}: ${c.lever}`
      );
      if (alreadyPrimary) continue;
      cumCost += c.costM;
      // Diminishing marginal synergy factor 0.65 for second lever on same biome
      biomeBestGain[c.biomeIdx] = Math.min(
        1.05 - baselines[c.biomeIdx].ratio,
        biomeBestGain[c.biomeIdx] + c.deltaRatio * 0.65
      );
      const meanR =
        baseMeanRatio +
        biomeBestGain.reduce((s, v) => s + v, 0) / CMIP6_TRIAGE_BIOMES.length;
      smartFrontier.push({
        costM: cumCost,
        meanRatio: Number(meanR.toFixed(3)),
        label: `${c.shortBiome}: +${c.lever}`,
      });
      if (cumCost >= 165) break;
    }

    // Naive baseline: Uniform Corridor Restoration across all biomes regardless of shock synchrony
    const corridorOnly = candidates
      .filter((c) => c.lever === 'Corridor Restoration')
      .sort((a, b) => a.costM - b.costM);
    const uniformFrontier: { costM: number; meanRatio: number }[] = [
      { costM: 0, meanRatio: baseMeanRatio },
    ];
    let uCost = 0;
    let uGain = 0;
    for (const c of corridorOnly) {
      uCost += c.costM;
      uGain += c.deltaRatio;
      uniformFrontier.push({
        costM: uCost,
        meanRatio: Number(
          clamp(baseMeanRatio + uGain / CMIP6_TRIAGE_BIOMES.length, 0.05, 1.05).toFixed(3)
        ),
      });
    }

    return {
      baseMeanRatio: Number(baseMeanRatio.toFixed(3)),
      candidates: [...candidates].sort((a, b) => b.roiPer10M - a.roiPer10M),
      smartFrontier,
      uniformFrontier,
    };
  }, [ssp]);

  const activePortfolio = useMemo(() => {
    let spent = 0;
    const fundedIds = new Set<string>();
    const usedBiomes = new Set<number>();
    let totalGain = 0;
    let totalGuildsSaved = 0;

    // Pass 1: highest ROI lever per biome within budget
    for (const c of portfolioRoi.candidates) {
      if (c.deltaRatio <= 0 || usedBiomes.has(c.biomeIdx)) continue;
      if (spent + c.costM <= budgetM) {
        spent += c.costM;
        fundedIds.add(c.id);
        usedBiomes.add(c.biomeIdx);
        totalGain += c.deltaRatio;
        totalGuildsSaved += Math.max(0, c.guildsDelta);
      }
    }
    // Pass 2: secondary levers with remaining budget
    for (const c of portfolioRoi.candidates) {
      if (c.deltaRatio <= 0 || fundedIds.has(c.id)) continue;
      if (spent + c.costM <= budgetM) {
        spent += c.costM;
        fundedIds.add(c.id);
        totalGain += c.deltaRatio * 0.65;
        totalGuildsSaved += Math.max(0, c.guildsDelta);
      }
    }

    const projectedMeanRatio = Number(
      clamp(
        portfolioRoi.baseMeanRatio + totalGain / CMIP6_TRIAGE_BIOMES.length,
        0.05,
        1.05
      ).toFixed(3)
    );

    return {
      spent,
      fundedIds,
      fundedCount: fundedIds.size,
      projectedMeanRatio,
      portfolioGain: Number((projectedMeanRatio - portfolioRoi.baseMeanRatio).toFixed(3)),
      totalGuildsSaved,
    };
  }, [portfolioRoi, budgetM]);

  const handleDownloadVerdictCard = () => {
    const activeLevers = [
      corridors ? 'Corridors' : null,
      refugia ? 'Refugia' : null,
      geneFlow ? 'Assisted Gene Flow' : null,
    ]
      .filter(Boolean)
      .join(' + ');

    exportRegimeSummaryCard({
      modelTitle: `Biome Triage: ${biome.biome} (${ssp.toUpperCase()})`,
      regimeState: liveProjection.regimeState,
      schemaHash,
      metrics: [
        { label: 'Biomass Ratio', value: liveProjection.ratio.toFixed(2) },
        { label: 'Surviving Guilds', value: `${liveProjection.survivingGuilds} / 4` },
        { label: 'Annual Cost', value: `$${liveProjection.selectedCostM}M/yr` },
      ],
      paramLine: `Δt=${liveProjection.baseReturn.toFixed(1)}yr · ρ=${liveProjection.effSync.toFixed(2)} · C_i=${liveProjection.effConn.toFixed(2)} · Levers: ${activeLevers || 'Baseline (None)'}`,
      shareUrl: typeof window !== 'undefined' ? window.location.href : 'https://ecopolyglot.org',
      miniPlotSeries: liveProjection.miniPlotSeries,
      filename: `biome_verdict_${biome.biome.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28)}_${ssp}.png`,
    });
  };

  const verdictColor =
    liveProjection.regimeState === 'Trophic Collapse'
      ? EDITORIAL_PALETTE.claret
      : liveProjection.regimeState === 'Transient Hysteresis'
        ? EDITORIAL_PALETTE.gold
        : EDITORIAL_PALETTE.teal;

  // ROI Pareto SVG Geometry
  const roiW = 540;
  const roiH = 260;
  const rPadL = 52;
  const rPadR = 24;
  const rPadT = 24;
  const rPadB = 42;
  const rPlotW = roiW - rPadL - rPadR;
  const rPlotH = roiH - rPadT - rPadB;
  const maxCost = Math.max(150, ...portfolioRoi.smartFrontier.map((p) => p.costM));
  const minR = Math.max(0, Math.floor((portfolioRoi.baseMeanRatio - 0.08) * 10) / 10);
  const maxR = Math.min(
    1.05,
    Math.ceil(
      (Math.max(
        portfolioRoi.baseMeanRatio + 0.25,
        ...portfolioRoi.smartFrontier.map((p) => p.meanRatio)
      ) +
        0.04) *
        10
    ) / 10
  );
  const xCost = (c: number) => rPadL + (Math.min(maxCost, c) / maxCost) * rPlotW;
  const yRatio = (r: number) =>
    rPadT + rPlotH - ((clamp(r, minR, maxR) - minR) / Math.max(0.1, maxR - minR)) * rPlotH;

  const roiExportMeta: EditorialFigureMeta = {
    kicker: 'ECOPOLYGLOT  ·  CONSERVATION COST-EFFECTIVENESS ROI',
    title: `Multi-Biome Pareto Frontier (${ssp === 'ssp245' ? 'SSP2-4.5' : 'SSP5-8.5'})`,
    subtitle: `Optimal marginal ROI allocation across 6 biome networks vs. uniform corridor spending (Active budget cap = $${budgetM}M/yr).`,
    source: 'Source: Live 9-patch RK4 ODE conservation counterfactuals & biome intervention cost schedules.',
    methodNote: `Baseline mean ratio = ${portfolioRoi.baseMeanRatio.toFixed(2)} · Smart triage @ $${budgetM}M = ${activePortfolio.projectedMeanRatio.toFixed(2)}`,
  };

  return (
    <div className="bg-[#f9f8f4] border border-[#d6d3cb] rounded-md p-5 space-y-6 text-[#0f172a]">
      {/* Section 1: Single-Biome Interactive Triage */}
      <div className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#d6d3cb]">
          <div className="min-w-0">
            <p
              className="text-[11px] font-sans font-bold uppercase tracking-[0.14em]"
              style={{ color: EDITORIAL_PALETTE.kickerGold }}
            >
              INTERACTIVE CONSERVATION TRIAGE · LIVE RK4 PROJECTION
            </p>
            <h3 className="font-display text-base font-semibold text-[#0f172a] mt-0.5">
              Test Your Biome: Management Levers Under CMIP6 Mid-Century Extremes
            </h3>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#d6d3cb] rounded-md self-start md:self-center shrink-0">
            {(['ssp245', 'ssp585'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setSsp(sc)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded cursor-pointer whitespace-nowrap transition-colors ${
                  ssp === sc ? 'bg-[#0f172a] text-white font-semibold' : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                {sc === 'ssp245' ? 'SSP2-4.5' : 'SSP5-8.5'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 min-w-0 flex flex-col justify-between gap-4">
            <div>
              <label htmlFor="biome-select" className="block text-xs font-medium text-[#475569] mb-1.5">
                Select Biome / Monitoring Network
              </label>
              <select
                id="biome-select"
                value={selectedIdx}
                onChange={(e) => setSelectedIdx(Number(e.target.value))}
                className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-[#d6d3cb] rounded font-medium text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#1d4e89]/20 focus:border-[#1d4e89]"
              >
                {CMIP6_TRIAGE_BIOMES.map((b, idx) => (
                  <option key={b.biome} value={idx}>
                    {b.biome} ({b.region})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label
                className={`flex items-start gap-2.5 p-3 rounded border text-xs cursor-pointer transition-colors min-w-0 h-full ${
                  corridors
                    ? 'bg-white border-[#1d4e89] text-[#0f172a] shadow-xs'
                    : 'bg-white border-[#d6d3cb] text-[#475569] hover:border-[#94a3b8]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={corridors}
                  onChange={(e) => setCorridors(e.target.checked)}
                  className="mt-0.5 shrink-0 accent-[#1d4e89]"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-[#0f172a] block leading-snug">Corridor Restoration</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748b] block mt-0.5">
                    +0.25 C_i · ${biome.corridorCostM}M/yr
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded border text-xs cursor-pointer transition-colors min-w-0 h-full ${
                  refugia
                    ? 'bg-white border-[#1d4e89] text-[#0f172a] shadow-xs'
                    : 'bg-white border-[#d6d3cb] text-[#475569] hover:border-[#94a3b8]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={refugia}
                  onChange={(e) => setRefugia(e.target.checked)}
                  className="mt-0.5 shrink-0 accent-[#1d4e89]"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-[#0f172a] block leading-snug">Spatial Refugia</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748b] block mt-0.5">
                    −0.34 ρ_sync · ${biome.refugiaCostM}M/yr
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded border text-xs cursor-pointer transition-colors min-w-0 h-full ${
                  geneFlow
                    ? 'bg-white border-[#1d4e89] text-[#0f172a] shadow-xs'
                    : 'bg-white border-[#d6d3cb] text-[#475569] hover:border-[#94a3b8]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={geneFlow}
                  onChange={(e) => setGeneFlow(e.target.checked)}
                  className="mt-0.5 shrink-0 accent-[#1d4e89]"
                />
                <div className="min-w-0">
                  <span className="font-semibold text-[#0f172a] block leading-snug">Assisted Gene Flow</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748b] block mt-0.5">
                    +0.14 h²σ²_z · ${biome.geneFlowCostM}M/yr
                  </span>
                </div>
              </label>
            </div>

            <p className="text-[11px] text-[#475569] leading-relaxed">{biome.rationale}</p>
          </div>

          <div className="lg:col-span-5 min-w-0 bg-white border border-[#d6d3cb] rounded-md p-4 flex flex-col justify-between gap-4 h-full">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="text-[11px] font-mono font-semibold text-[#64748b] whitespace-nowrap">
                LIVE RK4 TRIAGE VERDICT
              </span>
              <span className="text-xs font-semibold whitespace-nowrap" style={{ color: verdictColor }}>
                ● {liveProjection.regimeState}
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#e2e8f0] text-center border-y border-[#e2e8f0] py-3 font-mono tabular-nums">
              <div className="px-2 min-w-0">
                <span className="block text-[10px] font-sans text-[#64748b] truncate">Biomass Ratio</span>
                <span className="block text-base font-semibold text-[#0f172a] mt-0.5 whitespace-nowrap">
                  {liveProjection.ratio.toFixed(2)}
                </span>
              </div>
              <div className="px-2 min-w-0">
                <span className="block text-[10px] font-sans text-[#64748b] truncate">Guilds Alive</span>
                <span className="block text-base font-semibold text-[#0f172a] mt-0.5 whitespace-nowrap">
                  {liveProjection.survivingGuilds} / 4
                </span>
              </div>
              <div className="px-2 min-w-0">
                <span className="block text-[10px] font-sans text-[#64748b] truncate">Est. Cost</span>
                <span className="block text-base font-semibold text-[#0f172a] mt-0.5 whitespace-nowrap">
                  ${liveProjection.selectedCostM}M/yr
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onJumpToBiome && (
                <button
                  type="button"
                  onClick={() =>
                    onJumpToBiome({
                      distReturnYrs: Math.max(4, Math.min(24, Math.round(liveProjection.baseReturn))),
                      shockSynchrony: Number(liveProjection.effSync.toFixed(2)),
                      evoSpeed: Number(liveProjection.effEvo.toFixed(2)),
                      connIndex: Number(liveProjection.effConn.toFixed(2)),
                      rewiringStrength: Number(liveProjection.effRew.toFixed(2)),
                    })
                  }
                  className="flex-1 min-w-[168px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap transition-colors"
                >
                  Open in Full Simulator
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadVerdictCard}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                Share Verdict Card
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Multi-Biome Conservation Budget & Cost-Effectiveness ROI Analyzer */}
      <EditorialFigureFrame
        kicker={roiExportMeta.kicker}
        title={roiExportMeta.title}
        subtitle={roiExportMeta.subtitle}
        source={roiExportMeta.source}
        methodNote={roiExportMeta.methodNote}
        controls={
          <>
            <button
              type="button"
              onClick={() => exportSvgElement(roiSvgRef.current, `cmip6_roi_frontier_${ssp}.svg`, 180, roiExportMeta)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0f172a] bg-white border border-[#d6d3cb] hover:bg-[#f9f8f4] rounded cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              SVG
            </button>
            <button
              type="button"
              onClick={() =>
                exportSvgAsHighResPng(roiSvgRef.current, `cmip6_roi_frontier_${ssp}_300dpi.png`, 180, roiExportMeta)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1d4e89] hover:bg-[#163d6b] rounded cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              300 DPI
            </button>
          </>
        }
      >
        {/* Interactive Budget Allocator Control Strip */}
        <div className="mb-4 p-3.5 rounded bg-[#f9f8f4] border border-[#d6d3cb] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-baseline justify-between text-xs">
              <label htmlFor="conservation-budget" className="font-semibold text-[#0f172a]">
                Annual Multi-Biome Conservation Budget Cap
              </label>
              <span className="font-mono font-semibold text-[#1d4e89] tabular-nums">
                ${budgetM}M / yr (Allocated: ${activePortfolio.spent}M)
              </span>
            </div>
            <input
              id="conservation-budget"
              type="range"
              min={15}
              max={150}
              step={5}
              value={budgetM}
              onChange={(e) => setBudgetM(Number(e.target.value))}
              className="sci-slider"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 text-center font-mono tabular-nums shrink-0">
            <div className="px-3 py-1.5 bg-white border border-[#d6d3cb] rounded">
              <span className="block text-[10px] font-sans text-[#64748b]">Portfolio Ratio</span>
              <span className="text-sm font-semibold text-[#1d4e89]">
                {activePortfolio.projectedMeanRatio.toFixed(3)}
              </span>
            </div>
            <div className="px-3 py-1.5 bg-white border border-[#d6d3cb] rounded">
              <span className="block text-[10px] font-sans text-[#64748b]">Net Gain vs Base</span>
              <span className="text-sm font-semibold text-[#0f766e]">
                +{activePortfolio.portfolioGain.toFixed(3)}
              </span>
            </div>
            <div className="px-3 py-1.5 bg-white border border-[#d6d3cb] rounded">
              <span className="block text-[10px] font-sans text-[#64748b]">Actions Funded</span>
              <span className="text-sm font-semibold text-[#0f172a]">
                {activePortfolio.fundedCount} · +{activePortfolio.totalGuildsSaved} guilds
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          {/* Panel A: Pareto ROI Frontier SVG */}
          <div className="xl:col-span-6 space-y-2">
            <div className="inline-flex flex-wrap items-center gap-4 text-[11px] px-2.5 py-1.5 bg-white border border-[#d6d3cb] rounded">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0f172a]">
                <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: EDITORIAL_PALETTE.prussian }} />
                Smart ROI Triage Allocation
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#475569]">
                <span className="w-4 h-0.5 border-t-2 border-dashed inline-block" style={{ borderColor: EDITORIAL_PALETTE.terracotta }} />
                Uniform Corridor Spending
              </span>
            </div>

            <svg ref={roiSvgRef} viewBox={`0 0 ${roiW} ${roiH}`} className="w-full h-auto bg-white">
              <text x={rPadL} y={14} fill={EDITORIAL_PALETTE.ink} fontSize={11} fontWeight={700} className="editorial-serif">
                A. Pareto Cost-Effectiveness Frontier (6-Biome Portfolio)
              </text>

              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const val = minR + (maxR - minR) * f;
                return (
                  <g key={f}>
                    <line
                      x1={rPadL}
                      y1={yRatio(val)}
                      x2={roiW - rPadR}
                      y2={yRatio(val)}
                      stroke={EDITORIAL_PALETTE.gridLight}
                      strokeWidth={0.7}
                    />
                    <text
                      x={rPadL - 8}
                      y={yRatio(val) + 3}
                      textAnchor="end"
                      fill={EDITORIAL_PALETTE.footer}
                      fontSize={9}
                      fontFamily="monospace"
                    >
                      {val.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Left & Bottom Spines */}
              <line x1={rPadL} y1={rPadT} x2={rPadL} y2={rPadT + rPlotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />
              <line x1={rPadL} y1={rPadT + rPlotH} x2={roiW - rPadR} y2={rPadT + rPlotH} stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth={0.85} />

              {/* Baseline dotted reference */}
              <line
                x1={rPadL}
                y1={yRatio(portfolioRoi.baseMeanRatio)}
                x2={roiW - rPadR}
                y2={yRatio(portfolioRoi.baseMeanRatio)}
                stroke={EDITORIAL_PALETTE.spineSlate}
                strokeDasharray="2 3"
                strokeWidth={0.9}
              />

              {/* Uniform corridor spending curve */}
              <path
                d={portfolioRoi.uniformFrontier
                  .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xCost(pt.costM).toFixed(1)} ${yRatio(pt.meanRatio).toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke={EDITORIAL_PALETTE.terracotta}
                strokeWidth={1.8}
                strokeDasharray="5 3"
              />

              {/* Smart ROI Pareto Frontier */}
              <path
                d={portfolioRoi.smartFrontier
                  .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xCost(pt.costM).toFixed(1)} ${yRatio(pt.meanRatio).toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke={EDITORIAL_PALETTE.prussian}
                strokeWidth={2.3}
              />
              {portfolioRoi.smartFrontier.map((pt, idx) => (
                <circle
                  key={`sf-${idx}`}
                  cx={xCost(pt.costM)}
                  cy={yRatio(pt.meanRatio)}
                  r={3.2}
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.prussian}
                  strokeWidth={1.5}
                />
              ))}

              {/* Active Budget Cap line & callout pill */}
              <line
                x1={xCost(budgetM)}
                y1={rPadT}
                x2={xCost(budgetM)}
                y2={rPadT + rPlotH}
                stroke={EDITORIAL_PALETTE.ruleGold}
                strokeWidth={1.3}
                strokeDasharray="3 2"
              />
              <rect
                x={Math.min(roiW - rPadR - 118, Math.max(rPadL + 4, xCost(budgetM) - 56))}
                y={rPadT + 3}
                width={114}
                height={18}
                rx={3}
                fill="#ffffff"
                stroke={EDITORIAL_PALETTE.ruleGold}
                strokeWidth={0.85}
              />
              <text
                x={Math.min(roiW - rPadR - 61, Math.max(rPadL + 61, xCost(budgetM) + 1))}
                y={rPadT + 15}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.ink}
                fontSize={8.8}
                fontFamily="monospace"
                fontWeight={600}
              >
                Budget: ${budgetM}M/yr
              </text>

              {[0, 30, 60, 90, 120, 150].map((c) => (
                <text
                  key={c}
                  x={xCost(c)}
                  y={rPadT + rPlotH + 15}
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.footer}
                  fontSize={9}
                  fontFamily="monospace"
                >
                  ${c}M
                </text>
              ))}
              <text
                x={rPadL + rPlotW / 2}
                y={roiH - 6}
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.subtitle}
                fontSize={9.5}
              >
                Cumulative Annual Conservation Expenditure ($M / yr)
              </text>
            </svg>
          </div>

          {/* Panel B: Ranked Marginal ROI Allocation Table */}
          <div className="xl:col-span-6 space-y-2">
            <p className="font-display font-semibold text-xs text-[#0f172a]">
              B. Ranked Marginal Cost-Effectiveness Schedule (Top Interventions)
            </p>
            <div className="max-h-[252px] overflow-y-auto border border-[#d6d3cb] rounded">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[#f9f8f4] border-b border-[#94a3b8] text-[#475569]">
                  <tr>
                    <th className="py-1.5 px-2.5 font-semibold">Biome · Lever</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Cost</th>
                    <th className="py-1.5 px-2 font-semibold text-right">ΔRatio</th>
                    <th className="py-1.5 px-2 font-semibold text-right">ROI / $10M</th>
                    <th className="py-1.5 px-2.5 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] font-mono tabular-nums text-[#0f172a]">
                  {portfolioRoi.candidates.slice(0, 10).map((c) => {
                    const funded = activePortfolio.fundedIds.has(c.id);
                    const harmful = c.deltaRatio < 0;
                    return (
                      <tr key={c.id} className={funded ? 'bg-[#f9f8f4]/80' : 'bg-white'}>
                        <td className="py-1.5 px-2.5 font-sans">
                          <span className="font-semibold text-[#0f172a] block leading-tight">{c.shortBiome}</span>
                          <span className="text-[10px] text-[#64748b]">{c.lever}</span>
                        </td>
                        <td className="py-1.5 px-2 text-right">${c.costM}M</td>
                        <td
                          className="py-1.5 px-2 text-right font-semibold"
                          style={{
                            color: harmful
                              ? EDITORIAL_PALETTE.claret
                              : c.deltaRatio > 0.05
                                ? EDITORIAL_PALETTE.teal
                                : '#475569',
                          }}
                        >
                          {c.deltaRatio >= 0 ? '+' : ''}
                          {c.deltaRatio.toFixed(3)}
                        </td>
                        <td className="py-1.5 px-2 text-right">{c.roiPer10M.toFixed(3)}</td>
                        <td className="py-1.5 px-2.5 text-right font-sans">
                          {funded ? (
                            <span className="font-semibold" style={{ color: EDITORIAL_PALETTE.teal }}>
                              ● Funded
                            </span>
                          ) : harmful ? (
                            <span className="font-semibold" style={{ color: EDITORIAL_PALETTE.claret }}>
                              ▲ Avoid (H3)
                            </span>
                          ) : (
                            <span className="text-[#64748b]">Deferred</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </EditorialFigureFrame>

      <FieldSiteLookup schemaHash={schemaHash} />
    </div>
  );
}
