// What a project did in each second of the last minute, held together from what the runtime sends
// of it: each second once, and each list of wires, of nodes and of their steps and values once, before the first second in its order.

import type { LivePerformanceMeasured, LivePerformanceOfOneSecond, MeasuredNodes, MeasuredStepsAndValues, MeasuredWires } from "./studio_readings.js";

/** How many seconds are held: a minute's differences, and the second before the first of them. */
export const LIVE_PERFORMANCE_SECONDS_HELD = 61;

/** The seconds held, the oldest first, and the lists they are in the order of, each by the number a second names it by. */
export interface LivePerformanceHeld {
  readonly seconds: readonly LivePerformanceOfOneSecond[];
  readonly wireLists: ReadonlyMap<number, MeasuredWires>;
  readonly nodeLists: ReadonlyMap<number, MeasuredNodes>;
  readonly stepAndValueLists: ReadonlyMap<number, MeasuredStepsAndValues>;
}

export const NO_LIVE_PERFORMANCE_HELD: LivePerformanceHeld = { seconds: [], wireLists: new Map(), nodeLists: new Map(), stepAndValueLists: new Map() };

/** The lists of `before` that `isStillNamed`, and every one of `sent`. */
function listsHeld<List>(before: ReadonlyMap<number, List>, isStillNamed: (list: number) => boolean, sent: readonly (readonly [number, List])[]): ReadonlyMap<number, List> {
  return new Map([...[...before].filter(([list]) => isStillNamed(list)), ...sent]);
}

/** `held` with what the runtime sent next: in place of it all where that starts over, else after it, letting go of the seconds before the last minute and the lists only they are in the order of. */
export function livePerformanceHeldWith(held: LivePerformanceHeld, measured: LivePerformanceMeasured): LivePerformanceHeld {
  const before = measured.starts_over ? NO_LIVE_PERFORMANCE_HELD : held;
  const seconds = [...before.seconds, ...measured.seconds].slice(-LIVE_PERFORMANCE_SECONDS_HELD);
  const wireListsNamed = new Set(seconds.map((second) => Number(second.wires.wire_list)));
  const nodeListsNamed = new Set(seconds.map((second) => Number(second.nodes.node_list)));
  const stepAndValueListsNamed = new Set(seconds.map((second) => Number(second.steps_and_values.step_and_value_list)));
  return {
    seconds,
    wireLists: listsHeld(before.wireLists, (list) => wireListsNamed.has(list), measured.wire_lists.map((list) => [Number(list.wire_list), list])),
    nodeLists: listsHeld(before.nodeLists, (list) => nodeListsNamed.has(list), measured.node_lists.map((list) => [Number(list.node_list), list])),
    stepAndValueLists: listsHeld(before.stepAndValueLists, (list) => stepAndValueListsNamed.has(list), measured.step_and_value_lists.map((list) => [Number(list.step_and_value_list), list])),
  };
}

/** All that is held of the project `projectId`, as the runtime sends the last minute to whoever starts to follow it. */
export function allThatIsHeldOf(projectId: string, held: LivePerformanceHeld): LivePerformanceMeasured {
  return { project_id: projectId, starts_over: true, wire_lists: [...held.wireLists.values()], node_lists: [...held.nodeLists.values()], step_and_value_lists: [...held.stepAndValueLists.values()], seconds: [...held.seconds] };
}
