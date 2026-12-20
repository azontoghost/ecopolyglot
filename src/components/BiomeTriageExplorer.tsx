import { useMemo, useState } from 'react';
import { ArrowUpRight, Image as ImageIcon } from 'lucide-react';
import { CMIP6_TRIAGE_BIOMES } from '../data/reproducibilityExtras';
import {
  clamp,
  classifyEetArRegime,
  computeTailSummary,
  integrateFoodWeb,
} from '../engine/eetArOdeCore';
import { exportRegimeSummaryCard } from '../utils/figureExport';
import { FieldSiteLookup } from './FieldSiteLookup';

interface BiomeTriageExplorerProps {
  schemaHash: string;
  onJumpToBiome?: (values: Record<string, number>) => void;
}

export function BiomeTriageExplorer({ schemaHash, onJumpToBiome }: BiomeTriageExplorerProps) {
  const [selectedIdx, setSelectedIdx] = useState<number>(1);
  const [ssp, setSsp] = useState<'ssp245' | 'ssp585'>('ssp585');
  const [corridors, setCorridors] = useState<boolean>(false);
  const [refugia, setRefugia] = useState<boolean>(false);
  const [geneFlow, setGeneFlow] = useState<boolean>(false);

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
    };
  }, [biome, ssp, corridors, refugia, geneFlow]);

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
        { label: 'Trait Shift', value: `${liveProjection.traitShift.toFixed(2)} SD` },
      ],
      paramLine: `Δt=${liveProjection.baseReturn.toFixed(1)}yr · ρ=${liveProjection.effSync.toFixed(2)} · C_i=${liveProjection.effConn.toFixed(2)} · Levers: ${activeLevers || 'Baseline (None)'}`,
      shareUrl: typeof window !== 'undefined' ? window.location.href : 'https://ecopolyglot.org',
      miniPlotSeries: liveProjection.miniPlotSeries,
      filename: `biome_verdict_${biome.biome.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28)}_${ssp}.png`,
    });
  };

  return (
    <div className="bg-slate-50/70 border border-slate-200 rounded-md p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <p className="text-[11px] font-mono text-teal-800 font-semibold">
            INTERACTIVE CONSERVATION TRIAGE · LIVE RK4 PROJECTION
          </p>
          <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
            Test Your Biome: Management Levers Under CMIP6 Mid-Century Extremes
          </h3>
        </div>
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-md self-start">
          {(['ssp245', 'ssp585'] as const).map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setSsp(sc)}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded cursor-pointer ${
                ssp === sc ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sc === 'ssp245' ? 'SSP2-4.5' : 'SSP5-8.5'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-between">
          <div>
            <label htmlFor="biome-select" className="block text-xs font-medium text-slate-700 mb-1">
              Select Biome / Monitoring Network
            </label>
            <select
              id="biome-select"
              value={selectedIdx}
              onChange={(e) => setSelectedIdx(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded font-medium text-slate-900"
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
              className={`flex items-start gap-2 p-3 rounded border text-xs cursor-pointer transition-colors ${
                corridors ? 'bg-teal-50/70 border-teal-600 text-teal-950' : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <input
                type="checkbox"
                checked={corridors}
                onChange={(e) => setCorridors(e.target.checked)}
                className="mt-0.5 accent-teal-700"
              />
              <div>
                <span className="font-semibold block">Corridor Restoration</span>
                <span className="text-[11px] text-slate-500">+0.25 C_i &amp; +0.15 ω_rew</span>
              </div>
            </label>

            <label
              className={`flex items-start gap-2 p-3 rounded border text-xs cursor-pointer transition-colors ${
                refugia ? 'bg-teal-50/70 border-teal-600 text-teal-950' : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <input
                type="checkbox"
                checked={refugia}
                onChange={(e) => setRefugia(e.target.checked)}
                className="mt-0.5 accent-teal-700"
              />
              <div>
                <span className="font-semibold block">Spatial Refugia</span>
                <span className="text-[11px] text-slate-500">−0.34 shock synchrony</span>
              </div>
            </label>

            <label
              className={`flex items-start gap-2 p-3 rounded border text-xs cursor-pointer transition-colors ${
                geneFlow ? 'bg-teal-50/70 border-teal-600 text-teal-950' : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <input
                type="checkbox"
                checked={geneFlow}
                onChange={(e) => setGeneFlow(e.target.checked)}
                className="mt-0.5 accent-teal-700"
              />
              <div>
                <span className="font-semibold block">Assisted Gene Flow</span>
                <span className="text-[11px] text-slate-500">+0.14 trait variance</span>
              </div>
            </label>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">{biome.rationale}</p>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded p-4 space-y-3 flex flex-col justify-between h-full">
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] font-mono text-slate-500">LIVE RK4 TRIAGE VERDICT</span>
            <span
              className={`text-xs font-semibold ${
                liveProjection.regimeState === 'Trophic Collapse'
                  ? 'text-rose-700'
                  : liveProjection.regimeState === 'Transient Hysteresis'
                    ? 'text-amber-700'
                    : 'text-teal-800'
              }`}
            >
              ● {liveProjection.regimeState}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 py-2.5 font-mono tabular-nums">
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Biomass Ratio</span>
              <span className="text-base font-semibold text-slate-900">{liveProjection.ratio.toFixed(2)}</span>
            </div>
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Guilds Alive</span>
              <span className="text-base font-semibold text-slate-900">{liveProjection.survivingGuilds} / 4</span>
            </div>
            <div>
              <span className="block text-[10px] font-sans text-slate-500">Return Δt</span>
              <span className="text-base font-semibold text-slate-900">{liveProjection.baseReturn.toFixed(1)} yr</span>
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
                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded cursor-pointer"
              >
                Open in Full Simulator
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadVerdictCard}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Share Verdict Card
            </button>
          </div>
        </div>
      </div>

      <FieldSiteLookup schemaHash={schemaHash} />
    </div>
  );
}
