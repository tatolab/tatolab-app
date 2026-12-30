// What Properties' Timings and Graphics time sections draw for a node: each timing it reports, and each pass the graphics card ran for it, in milliseconds, and
// whether it alone is longer than a frame at 60 fps, with its length against the longest, so the pass that took a lost frame stands out.

import { graphicsTimeOfTheNode, timingsTheNodeReports, type CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The time one frame has at 60 fps, which a timing over it has already lost by itself. */
export const FRAME_BUDGET_AT_60_FPS_MS = 1000 / 60;

/** One timing as its row shows it. */
export interface NodeTimingShown {
  name: string;
  /** The average in milliseconds, to two places, as `11.15 ms`. */
  words: string;
  isOverTheFrameBudget: boolean;
  /** Its average as a share of the node's longest, from 0 to 1, which its row draws as a bar. */
  shareOfTheLongest: number;
}

/** Each timing `node` reports, in the order it first reported each; empty for a node that reports none, which shows no Timings section. */
export function nodeTimingsShown(node: Pick<CompGraphNode, "components">): NodeTimingShown[] {
  return timingsShown(timingsTheNodeReports(node));
}

/** What the row of a node's whole frame on the graphics card is called. */
const WHOLE_FRAME = "whole frame";

/** The time the graphics card took over `node`'s whole frame, then over each pass, in the order the node first ran each; empty for a node the runtime measured none of. */
export function graphicsTimesShown(node: Pick<CompGraphNode, "components">): NodeTimingShown[] {
  const measured = graphicsTimeOfTheNode(node);
  if (measured === null) return [];
  return timingsShown([{ name: WHOLE_FRAME, average_ms: measured.each_frame.average_ms }, ...measured.passes.map(({ name, times }) => ({ name, average_ms: times.average_ms }))]);
}

function timingsShown(timings: readonly { name: string; average_ms: number }[]): NodeTimingShown[] {
  const longestMs = Math.max(0, ...timings.map(({ average_ms }) => average_ms));
  return timings.map(({ name, average_ms }) => ({
    name,
    words: `${average_ms.toFixed(2)} ms`,
    isOverTheFrameBudget: average_ms > FRAME_BUDGET_AT_60_FPS_MS,
    shareOfTheLongest: longestMs > 0 ? Math.max(0, average_ms) / longestMs : 0,
  }));
}
