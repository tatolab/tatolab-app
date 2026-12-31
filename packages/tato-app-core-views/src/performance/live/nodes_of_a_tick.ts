// What each node of a project did in one tick, beside what it mostly does in the last minute.

import type { NodeOfOneTick } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { NodeOfTheMinute } from "./nodes_of_the_minute";
import type { StepOfTheMinute } from "./steps_of_the_minute";

/** One node that ran in a tick. */
export interface NodeOfTheTick {
  readonly id: string;
  readonly nodeId: string;
  readonly name: string;
  readonly runs: number;
  /** How long its runs of the tick took together. */
  readonly tookMs: number;
  /** The median time of a run in the last minute; `null` where nothing measured it. */
  readonly medianMs: number | null;
  /** How much longer it took than so many runs mostly do. */
  readonly overMs: number | null;
  readonly processorMs: number | null;
  readonly graphicsMs: number | null;
  /** The node as it was measured over the minute. */
  readonly ofTheMinute: NodeOfTheMinute | null;
}

/** The node of the minute that `ran`: a comp placed twice runs each of its nodes twice, and the path of names tells which. */
function nodeOfTheMinuteThat(ran: NodeOfOneTick, minute: readonly NodeOfTheMinute[]): NodeOfTheMinute | null {
  const ofItsId = minute.filter(({ node }) => node.node_id === ran.node_id);
  return ofItsId.find(({ comp }) => ofItsId.length === 1 || ran.node.split("/").includes(comp)) ?? null;
}

/** The nodes that `ran` in a tick, by what each did over `minute`. */
export function nodesOfTheTick(ran: readonly NodeOfOneTick[], minute: readonly NodeOfTheMinute[]): readonly NodeOfTheTick[] {
  return ran.map((did) => {
    const ofTheMinute = nodeOfTheMinuteThat(did, minute);
    const medianMs = ofTheMinute?.figures.medianMs ?? null;
    return {
      id: JSON.stringify([did.node_id, did.node]),
      nodeId: did.node_id,
      name: ofTheMinute?.node.node ?? did.node,
      runs: did.runs,
      tookMs: did.took_ms,
      medianMs,
      overMs: medianMs === null ? null : did.took_ms - medianMs * did.runs,
      processorMs: did.processor_ms ?? null,
      graphicsMs: did.graphics_ms ?? null,
      ofTheMinute,
    };
  });
}

/** The columns the nodes of a tick can be put in the order of. */
export type TickColumnId = "node" | "time" | "median" | "over" | "processor" | "graphics";

const inWordsOrder = new Intl.Collator("en-US", { numeric: true });

const FIGURE_OF: Record<Exclude<TickColumnId, "node">, (node: NodeOfTheTick) => number | null> = {
  time: ({ tookMs }) => tookMs,
  median: ({ medianMs }) => medianMs,
  over: ({ overMs }) => overMs,
  processor: ({ processorMs }) => processorMs,
  graphics: ({ graphicsMs }) => graphicsMs,
};

/** `nodes` in the order of `column`, those with nothing in it last whichever way it goes. */
export function nodesOfTheTickInOrder(nodes: readonly NodeOfTheTick[], column: TickColumnId, isDescending: boolean): readonly NodeOfTheTick[] {
  const direction = isDescending ? -1 : 1;
  const byName = (one: NodeOfTheTick, other: NodeOfTheTick) => inWordsOrder.compare(one.name, other.name);
  if (column === "node") return [...nodes].sort((one, other) => direction * byName(one, other));
  const figureOf = FIGURE_OF[column];
  return [...nodes].sort((one, other) => {
    const [first, second] = [figureOf(one), figureOf(other)];
    if (first === null || second === null) return Number(first === null) - Number(second === null) || byName(one, other);
    return direction * (first - second) || byName(one, other);
  });
}

/** A step of a node in one second of the last minute, beside what it mostly takes. */
export interface StepOfASecond {
  readonly name: string;
  readonly longestMs: number;
  readonly medianMs: number | null;
}

/** Those of `steps` that finished in the second `second` of the minute, the one furthest over its median first. */
export function stepsOfTheSecond(steps: readonly StepOfTheMinute[], second: number): readonly StepOfASecond[] {
  const over = ({ longestMs, medianMs }: StepOfASecond) => longestMs - (medianMs ?? longestMs);
  return steps
    .flatMap(({ name, figures }) => {
      const longestMs = figures.minute.longest[second] ?? Number.NaN;
      return Number.isNaN(longestMs) ? [] : [{ name, longestMs, medianMs: figures.medianMs }];
    })
    .sort((one, other) => over(other) - over(one));
}
