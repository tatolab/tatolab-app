// What Properties' Timings section draws for a node: each timing it reports, in milliseconds, and
// whether it alone is longer than a frame at 60 fps.

import { timingsTheNodeReports, type StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The time one frame has at 60 fps, which a timing over it has already lost by itself. */
export const FRAME_BUDGET_AT_60_FPS_MS = 1000 / 60;

/** One timing as its row shows it. */
export interface NodeTimingShown {
  name: string;
  /** The average in milliseconds, to two places, as `11.15 ms`. */
  words: string;
  isOverTheFrameBudget: boolean;
}

/** Each timing `node` reports, in the order it first reported each; empty for a node that reports none, which shows no Timings section. */
export function nodeTimingsShown(node: Pick<StreamGraphNode, "components">): NodeTimingShown[] {
  return timingsTheNodeReports(node).map(({ name, average_ms }) => ({
    name,
    words: `${average_ms.toFixed(2)} ms`,
    isOverTheFrameBudget: average_ms > FRAME_BUDGET_AT_60_FPS_MS,
  }));
}
