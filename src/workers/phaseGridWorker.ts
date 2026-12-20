/// <reference lib="webworker" />
import {
  classifyEetArRegime,
  computeExactPhaseSlice,
  computeHysteresisSweep,
  computeLocalSensitivity,
  computeTailSummary,
  integrateFoodWeb,
} from '../engine/eetArOdeCore';

export type PhaseWorkerRequest =
  | {
      type?: 'phase_and_hysteresis';
      requestId: number;
      evoSpeed: number;
      connIndex: number;
      shockSynchrony: number;
      distReturnYrs: number;
      rewiringStrength: number;
    }
  | {
      type: 'custom_sweep';
      requestId: number;
      xParam: 'evoSpeed' | 'connIndex' | 'shockSynchrony' | 'distReturnYrs' | 'rewiringStrength';
      yParam: 'evoSpeed' | 'connIndex' | 'shockSynchrony' | 'distReturnYrs' | 'rewiringStrength';
      xValues: number[];
      yValues: number[];
      baseParams: Record<string, number>;
    };

self.onmessage = (event: MessageEvent<PhaseWorkerRequest>) => {
  const msg = event.data;
  const t0 = performance.now();

  if (msg.type === 'custom_sweep') {
    const rows: {
      xVal: number;
      yVal: number;
      biomassRatio: number;
      survivingGuildsFrac: number;
      meanTraitShift: number;
      regime: string;
    }[] = [];

    for (const yv of msg.yValues) {
      for (const xv of msg.xValues) {
        const p = {
          ...msg.baseParams,
          [msg.xParam]: xv,
          [msg.yParam]: yv,
        };
        const evo = p.evoSpeed ?? 0.22;
        const conn = p.connIndex ?? 0.55;
        const sync = p.shockSynchrony ?? 0.25;
        const ret = p.distReturnYrs ?? 11;
        const rew = p.rewiringStrength ?? 0.45;

        const comp = integrateFoodWeb(evo, conn, sync, ret, rew, 'compound', 60);
        const ctrl = integrateFoodWeb(evo, conn, sync, ret, rew, 'none', 60);
        const summary = computeTailSummary(comp, ctrl);
        const { regimeCode } = classifyEetArRegime(
          summary.survivingGuildsFrac,
          summary.tailRatio,
          summary.meanTraitShift
        );
        rows.push({
          xVal: Number(xv.toFixed(3)),
          yVal: Number(yv.toFixed(3)),
          biomassRatio: Number(summary.tailRatio.toFixed(3)),
          survivingGuildsFrac: Number(summary.survivingGuildsFrac.toFixed(2)),
          meanTraitShift: Number(summary.meanTraitShift.toFixed(3)),
          regime: regimeCode,
        });
      }
    }

    self.postMessage({
      type: 'custom_sweep',
      requestId: msg.requestId,
      rows,
      elapsedMs: Math.round(performance.now() - t0),
    });
    return;
  }

  const { requestId, evoSpeed, connIndex, shockSynchrony, distReturnYrs, rewiringStrength } = msg;
  const phaseLowSync = computeExactPhaseSlice(0.2, distReturnYrs, rewiringStrength);
  const phaseHighSync = computeExactPhaseSlice(0.85, distReturnYrs, rewiringStrength);
  const hysteresis = computeHysteresisSweep(evoSpeed, connIndex, shockSynchrony, rewiringStrength);
  const sensitivity = computeLocalSensitivity({
    evoSpeed,
    connIndex,
    shockSynchrony,
    distReturnYrs,
    rewiringStrength,
  });

  self.postMessage({
    type: 'phase_and_hysteresis',
    requestId,
    phaseLowSync,
    phaseHighSync,
    hysteresis,
    sensitivity,
    elapsedMs: Math.round(performance.now() - t0),
  });
};
