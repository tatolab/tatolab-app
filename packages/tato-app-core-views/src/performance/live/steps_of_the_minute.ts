// The steps a node times in its own code, the graphics card's passes of it, and the values it reports, over the last minute: the
// runtime gives them for every node in one list, each by its node's id and its name.

import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { MeasuredStepsAndValues, NameANodeGave } from "@tatolab/tato-app-view-sdk/studio_readings";
import { medianOfTheRuns, type FiguresOfANode, type MinuteOfANode } from "./nodes_of_the_minute";
import { secondOfTheMinute, SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";

/** One step of a node, and what it came to in the last minute. */
export interface StepOfTheMinute {
  readonly name: string;
  readonly figures: FiguresOfANode;
  /** What of the time spent in it was not in other steps inside it, from 0 to 1; `null` where none was spent. */
  readonly ownShare: number | null;
}

/** A value a node reports, as it reported it last. */
export interface ValueReportedLast {
  readonly name: string;
  readonly value: number;
}

/** One pass the graphics card runs for a node, by the average over the last second it ran in. */
export interface GraphicsPassOfANode {
  readonly name: string;
  readonly averageMs: number;
}

/** The names `nodeId` gave among `given`, each with its place there. */
const namesOfTheNode = (given: readonly NameANodeGave[], nodeId: string): readonly { name: string; place: number }[] => given.flatMap(({ node_id, name }, place) => (node_id === nodeId ? [{ name, place }] : []));

function listOfTheNewestSecond(held: LivePerformanceHeld): MeasuredStepsAndValues | undefined {
  const newest = held.seconds.at(-1);
  return newest === undefined ? undefined : held.stepAndValueLists.get(Number(newest.steps_and_values.step_and_value_list));
}

/** The ids of the nodes that time a step. */
export const idsOfTheNodesWithSteps = (held: LivePerformanceHeld): ReadonlySet<string> => new Set(listOfTheNewestSecond(held)?.steps.map(({ node_id }) => node_id));

/** The figure in `column` of each name `nodeId` gave among `given`, whose order both are in. */
const figuresOfTheNode = (given: readonly NameANodeGave[] = [], column: readonly number[] = [], nodeId: string): readonly { name: string; figure: number }[] =>
  namesOfTheNode(given, nodeId).flatMap(({ name, place }) => {
    const figure = column[place];
    return figure === undefined ? [] : [{ name, figure }];
  });

/** The last of each value the node `nodeId` reports, in the order it first reported each. */
export function valuesReportedLast(held: LivePerformanceHeld, nodeId: string): readonly ValueReportedLast[] {
  return figuresOfTheNode(listOfTheNewestSecond(held)?.values, held.seconds.at(-1)?.steps_and_values.last_value, nodeId).map(({ name, figure }) => ({ name, value: figure }));
}

/** The passes the graphics card ran for the node `nodeId` lately, in the order it first ran each. */
export function graphicsPassesRunLately(held: LivePerformanceHeld, nodeId: string): readonly GraphicsPassOfANode[] {
  return figuresOfTheNode(listOfTheNewestSecond(held)?.graphics_passes, held.seconds.at(-1)?.steps_and_values.graphics_pass_average_ms, nodeId).map(({ name, figure }) => ({ name, averageMs: figure }));
}

/** The steps the node `nodeId` times, in the order it first timed each. */
export function stepsOfTheMinute(held: LivePerformanceHeld, nodeId: string): readonly StepOfTheMinute[] {
  const newest = held.seconds.at(-1);
  if (newest === undefined) return [];
  const placesInEachList = new Map([...held.stepAndValueLists].map(([list, { steps }]) => [list, new Map(namesOfTheNode(steps, nodeId).map(({ name, place }) => [name, place]))]));
  const secondsInTheMinute = held.seconds
    .map((measured) => ({ came: measured.steps_and_values, second: secondOfTheMinute(measured, newest), places: placesInEachList.get(Number(measured.steps_and_values.step_and_value_list)) }))
    .filter(({ second }) => second >= 0);

  return namesOfTheNode(listOfTheNewestSecond(held)?.steps ?? [], nodeId).map(({ name, place: placeNow }) => {
    const minuteOf = () => new Float64Array(SECONDS_OF_THE_MINUTE).fill(Number.NaN);
    const minute: MinuteOfANode = { median: minuteOf(), longest: minuteOf(), graphics: minuteOf() };
    const mediansOfTheSeconds: { medianMs: number; runs: number }[] = [];
    let longestMs: number | null = null;
    let totalMs = 0;
    let ownMs = 0;
    for (const { came, second, places } of secondsInTheMinute) {
      const place = places?.get(name);
      if (place === undefined) continue;
      const medianMs = came.median_ms[place] ?? null;
      const longest = came.longest_ms[place] ?? null;
      minute.median[second] = medianMs ?? Number.NaN;
      minute.longest[second] = longest ?? Number.NaN;
      if (medianMs !== null) mediansOfTheSeconds.push({ medianMs, runs: Number(came.times[place] ?? 0) });
      if (longest !== null) longestMs = Math.max(longestMs ?? 0, longest);
      totalMs += came.total_ms[place] ?? 0;
      ownMs += came.own_ms[place] ?? 0;
    }
    return {
      name,
      ownShare: totalMs > 0 ? ownMs / totalMs : null,
      figures: { medianMs: medianOfTheRuns(mediansOfTheSeconds), longestMs, processorMs: null, graphicsMs: null, runsASecond: Number(newest.steps_and_values.times[placeNow] ?? 0), ticksSkipped: null, minute },
    };
  });
}
