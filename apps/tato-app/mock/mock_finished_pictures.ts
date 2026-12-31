// The mock runtime's finished pictures: every node followed finishes one on each of 60 ticks a second, now and
// then missing some, or on a graphics card that gives no times.

import type { FinishedPicturesReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";

const TICK_MS = 1000 / 60;
const TELLS_EACH_MS = 250;

/** The ticks missed out of each so many: the first `missed` of them. */
const MISSED: readonly { outOf: number; missed: number }[] = [
  { outOf: 211, missed: 1 },
  { outOf: 997, missed: 3 },
  { outOf: 1_801, missed: 8 },
];

const isMissed = (tick: number): boolean => MISSED.some(({ outOf, missed }) => ((tick % outOf) + outOf) % outOf < missed);

/** How many ticks the picture of `tick` came after the one before it. */
export function ticksThePictureCameAfter(tick: number): number {
  let before = tick - 1;
  while (isMissed(before)) before -= 1;
  return tick - before;
}

const finishedAtMs = (tick: number): number => tick * TICK_MS + 9 + ((tick * 7) % 11) * 0.12;

/** Those of `node` finished from `fromMs` up to `toMs` of the machine's clock. */
function finishedBetween(node: string, fromMs: number, toMs: number, startsOver: boolean, hasTimes: boolean): FinishedPicturesReading {
  const first = Math.floor(fromMs / TICK_MS) - 1;
  const ticks = Array.from({ length: Math.ceil((toMs - fromMs) / TICK_MS) + 2 }, (_, at) => first + at).filter((tick) => !isMissed(tick) && finishedAtMs(tick) >= fromMs && finishedAtMs(tick) < toMs);
  const told = hasTimes ? ticks : [];
  return {
    kind: "finished",
    finished: {
      project_id: "mock-project",
      node,
      starts_over: startsOver,
      tick_ms: TICK_MS,
      pictures: { finished_at_us: told.map((tick) => Math.round(finishedAtMs(tick) * 1000)), tick: told, beat_epoch: told.map(() => 0), while_held: told.map(() => false) },
      untimed: ticks.length - told.length,
    },
  };
}

/** The commands that follow a node's finished pictures; `whyNot` says why none are told, `null` where they are. */
export function mockFinishedPicturesBackendOf(whyNot: string | null, hasTimes: boolean): Pick<TatolabBackend, "followFinishedPictures" | "stopFollowingFinishedPictures" | "onPicturesFinished"> {
  const listeners = new Set<(projectDirectory: string, node: string, reading: FinishedPicturesReading) => void>();
  const stopByNode = new Map<string, () => void>();
  const keyOf = (projectDirectory: string, node: string) => JSON.stringify([projectDirectory, node]);
  return {
    followFinishedPictures: async (projectDirectory, node) => {
      const key = keyOf(projectDirectory, node);
      if (stopByNode.has(key)) return;
      const tell = (reading: FinishedPicturesReading) => {
        for (const listener of [...listeners]) listener(projectDirectory, node, reading);
      };
      if (whyNot !== null) return tell({ kind: "not_told", because: whyNot });
      let toldUpToMs = performance.now();
      tell(finishedBetween(node, toldUpToMs - 60_000, toldUpToMs, true, hasTimes));
      const timer = window.setInterval(() => {
        const nowMs = performance.now();
        tell(finishedBetween(node, toldUpToMs, nowMs, false, hasTimes));
        toldUpToMs = nowMs;
      }, TELLS_EACH_MS);
      stopByNode.set(key, () => window.clearInterval(timer));
    },
    stopFollowingFinishedPictures: async (projectDirectory, node) => {
      const key = keyOf(projectDirectory, node);
      stopByNode.get(key)?.();
      stopByNode.delete(key);
    },
    onPicturesFinished: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
