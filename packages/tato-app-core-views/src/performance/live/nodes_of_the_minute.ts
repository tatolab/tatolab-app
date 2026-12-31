// Each node of a project and what it did in each second of the last minute. The runtime gives a
// second's own figures: how long its runs took one by one, and what the processor and the graphics
// card spent on all of them, which is shared out over the runs here.

import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { MeasuredNode, MeasuredNodes } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { GraphicsPassOfANode } from "./graphics_passes_of_the_graphs";
import { secondOfTheMinute, SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";
import type { StepOfTheMinute } from "./steps_of_the_minute";

/** What each second of the last minute came to, the oldest first, in milliseconds; `NaN` in a second with nothing measured. */
export interface MinuteOfANode {
  readonly median: Float64Array;
  readonly longest: Float64Array;
  /** The graphics card's time over the node's work, a run. */
  readonly graphics: Float64Array;
}

/** A node's figures of the last minute; each is `null` where nothing measured it. */
export interface FiguresOfANode {
  /** The median of its seconds' medians, each counted once for every run of its second, in milliseconds a run. */
  readonly medianMs: number | null;
  readonly longestMs: number | null;
  readonly processorMs: number | null;
  readonly graphicsMs: number | null;
  /** The runs that finished in the last second. */
  readonly runsASecond: number | null;
  readonly ticksSkipped: number | null;
  readonly minute: MinuteOfANode;
}

/** One node as the list shows it. */
export interface NodeOfTheMinute {
  readonly id: string;
  readonly node: MeasuredNode;
  /** The comp it runs in, `""` for a node of none. */
  readonly comp: string;
  /** The nodes in whose runs it runs, for one with no runs of its own. */
  readonly runsIn: readonly string[];
  readonly figures: FiguresOfANode;
}

/** What tells a node from every other: a comp placed twice runs each of its nodes twice. */
const idOfANode = ({ comp, node_id, node }: MeasuredNode): string => JSON.stringify([comp ?? "", node_id, node]);

/** The nodes the project has now, as the runtime lists them; `undefined` before the first second. */
export const nodesListedNow = (held: LivePerformanceHeld): readonly MeasuredNode[] | undefined => held.nodeLists.get(Number(held.seconds.at(-1)?.nodes.node_list))?.nodes;

/** The node `nodeId` as the list shows it, by its id there and its comp; `null` where the project has it no more, or not yet. */
export function nodeInTheList(held: LivePerformanceHeld, nodeId: string): Pick<NodeOfTheMinute, "id" | "comp"> | null {
  const node = nodesListedNow(held)?.find(({ node_id }) => node_id === nodeId);
  return node === undefined ? null : { id: idOfANode(node), comp: node.comp ?? "" };
}

/** The middle of the runs of `seconds`, each run taken as its second's median, the lower of the two for an even count; `null` for none. */
export function medianOfTheRuns(seconds: readonly { medianMs: number; runs: number }[]): number | null {
  const inOrder = [...seconds].sort((one, other) => one.medianMs - other.medianMs);
  const middle = seconds.reduce((sum, { runs }) => sum + runs, 0) / 2;
  let runsUpTo = 0;
  return inOrder.find(({ runs }) => (runsUpTo += runs) >= middle)?.medianMs ?? null;
}

/** The nodes each function node's value is read by, through the function nodes between them, by the ids of the nodes. */
function nodesEachRunsIn(held: LivePerformanceHeld, wireList: number, nodes: readonly MeasuredNode[]): (node: MeasuredNode) => readonly string[] {
  const readersOf = new Map<string, Set<string>>();
  for (const { source, target } of held.wireLists.get(wireList)?.worked_out_at_each_read ?? []) readersOf.set(source.node_id, (readersOf.get(source.node_id) ?? new Set()).add(target.node_id));
  const nodeOf = new Map(nodes.map((node) => [node.node_id, node]));
  return (node) => {
    if (node.runs !== "inside_the_runs_of_others") return [];
    const reached = new Set([node.node_id]);
    const names = new Set<string>();
    for (const at of reached) {
      for (const reader of readersOf.get(at) ?? []) {
        const readBy = nodeOf.get(reader);
        if (readBy?.runs === "inside_the_runs_of_others") reached.add(reader);
        else if (readBy !== undefined) names.add(readBy.node);
      }
    }
    return [...names];
  };
}

/** Every node the project has now, in the order the runtime lists them, with its last minute. */
export function nodesOfTheMinute(held: LivePerformanceHeld): readonly NodeOfTheMinute[] {
  const newest = held.seconds.at(-1);
  const nodes = nodesListedNow(held);
  if (newest === undefined || nodes === undefined) return [];
  const ids = nodes.map(idOfANode);
  const placesInEachList = new Map([...held.nodeLists].map(([list, listed]) => [list, placesIn(listed, ids)]));
  const runsIn = nodesEachRunsIn(held, Number(newest.wires.wire_list), nodes);
  const secondsInTheMinute = held.seconds.map((measured) => ({ measured, second: secondOfTheMinute(measured, newest), places: placesInEachList.get(Number(measured.nodes.node_list)) })).filter(({ second }) => second >= 0);

  return nodes.map((node, index) => {
    const minuteOf = () => new Float64Array(SECONDS_OF_THE_MINUTE).fill(Number.NaN);
    const minute: MinuteOfANode = { median: minuteOf(), longest: minuteOf(), graphics: minuteOf() };
    const mediansOfTheSeconds: { medianMs: number; runs: number }[] = [];
    const processor = { ms: 0, runs: 0 };
    let runsInTheMinute = 0;
    let graphicsMs: number | null = null;
    let longestMs: number | null = null;
    let ticksSkipped: number | null = null;
    for (const { measured, second, places } of secondsInTheMinute) {
      const place = places?.[index] ?? -1;
      if (place === -1) continue;
      const did = measured.nodes;
      const runs = Number(did.runs[place] ?? 0);
      const longest = did.longest_ms[place] ?? null;
      const medianMs = did.median_ms[place] ?? null;
      minute.median[second] = medianMs ?? Number.NaN;
      if (medianMs !== null) mediansOfTheSeconds.push({ medianMs, runs });
      minute.longest[second] = longest ?? Number.NaN;
      if (longest !== null) longestMs = Math.max(longestMs ?? 0, longest);
      const skipped = did.ticks_skipped[place] ?? null;
      if (skipped !== null) ticksSkipped = (ticksSkipped ?? 0) + Number(skipped);
      const processorMs = did.processor_ms[place] ?? null;
      if (processorMs !== null) Object.assign(processor, { ms: processor.ms + processorMs, runs: processor.runs + runs });
      runsInTheMinute += runs;
      // The card can finish a run's work in the second after the run's own.
      const graphicsMsOfTheSecond = did.graphics_ms[place] ?? null;
      if (graphicsMsOfTheSecond === null) continue;
      graphicsMs = (graphicsMs ?? 0) + graphicsMsOfTheSecond;
      if (runs > 0) minute.graphics[second] = graphicsMsOfTheSecond / runs;
    }
    const aRun = (ms: number | null, runs: number) => (ms === null || runs === 0 ? null : ms / runs);
    const runsNow = newest.nodes.runs[index] ?? null;
    return {
      id: ids[index] ?? "",
      node,
      comp: node.comp ?? "",
      runsIn: runsIn(node),
      figures: { medianMs: medianOfTheRuns(mediansOfTheSeconds), longestMs, processorMs: aRun(processor.ms, processor.runs), graphicsMs: aRun(graphicsMs, runsInTheMinute), runsASecond: runsNow === null ? null : Number(runsNow), ticksSkipped, minute },
    };
  });
}

/** Where each node of `ids` is in `listed`, -1 where it is not. */
function placesIn(listed: MeasuredNodes, ids: readonly string[]): Int32Array {
  const placeOf = new Map(listed.nodes.map((node, place) => [idOfANode(node), place]));
  return Int32Array.from(ids, (id) => placeOf.get(id) ?? -1);
}

/** The columns the list of nodes can be put in the order of. */
export type NodeColumnId = "node" | "time" | "longest" | "processor" | "graphics" | "runs" | "ticks_skipped" | "minute";

const inWordsOrder = new Intl.Collator("en-US", { numeric: true });

function sortedOn(figures: FiguresOfANode, column: Exclude<NodeColumnId, "node">): number | null {
  switch (column) {
    case "time":
      return figures.medianMs;
    case "longest":
    case "minute":
      return figures.longestMs;
    case "processor":
      return figures.processorMs;
    case "graphics":
      return figures.graphicsMs;
    case "runs":
      return figures.runsASecond;
    case "ticks_skipped":
      return figures.ticksSkipped;
  }
}

/** `shown` in the order of `column`, those alike in it by name and those with nothing in it last whichever way it goes. */
export function inTheOrderOf<Shown, ColumnId extends string>(shown: readonly Shown[], nameOf: (one: Shown) => string, figureOf: (one: Shown, column: ColumnId) => number | null, column: ColumnId | "node", isDescending: boolean): readonly Shown[] {
  const direction = isDescending ? -1 : 1;
  const byName = (one: Shown, other: Shown) => inWordsOrder.compare(nameOf(one), nameOf(other));
  if (column === "node") return [...shown].sort((one, other) => direction * byName(one, other));
  return shown
    .map((one) => ({ one, on: figureOf(one, column) }))
    .sort((first, second) => {
      if (first.on === null || second.on === null) return Number(first.on === null) - Number(second.on === null) || byName(first.one, second.one);
      return direction * (first.on - second.on) || byName(first.one, second.one);
    })
    .map(({ one }) => one);
}

/** `nodes` in the order of `column`. */
export function nodesInOrder(nodes: readonly NodeOfTheMinute[], column: NodeColumnId, isDescending: boolean): readonly NodeOfTheMinute[] {
  return inTheOrderOf(nodes, ({ node }) => node.node, ({ figures }, by) => sortedOn(figures, by), column, isDescending);
}

/** `nodes` with every word of `search` in the name of the node or its comp. */
export function nodesFound(nodes: readonly NodeOfTheMinute[], search: string): readonly NodeOfTheMinute[] {
  const words = search.toLowerCase().split(/\s+/).filter((word) => word !== "");
  if (words.length === 0) return nodes;
  return nodes.filter(({ node, comp }) => words.every((word) => `${node.node} ${comp}`.toLowerCase().includes(word)));
}

/** A row of the list: a comp over its nodes, a node, or a step it times or a pass the graphics card runs for it under it. */
export type RowOfTheNodes = { id: string; position: number; setSize: number } & (
  | { kind: "comp"; comp: string; nodeCount: number; isFolded: boolean }
  | { kind: "node"; node: NodeOfTheMinute }
  | { kind: "step"; node: NodeOfTheMinute; step: StepOfTheMinute }
  | { kind: "pass"; node: NodeOfTheMinute; pass: GraphicsPassOfANode }
);

/** The rows under `node` once it is open: its `steps`, then its `passes`, each in the order of `column`. */
export function rowsInsideANode(node: NodeOfTheMinute, steps: readonly StepOfTheMinute[], passes: readonly GraphicsPassOfANode[], column: NodeColumnId, isDescending: boolean): readonly RowOfTheNodes[] {
  const setSize = steps.length + passes.length;
  const stepsInOrder = inTheOrderOf(steps, ({ name }) => name, ({ figures }, by) => sortedOn(figures, by), column, isDescending);
  const passesInOrder = inTheOrderOf(passes, ({ name }) => name, ({ averageMs }, by) => (by === "graphics" ? averageMs : null), column, isDescending);
  return [
    ...stepsInOrder.map((step, index): RowOfTheNodes => ({ kind: "step", id: JSON.stringify([node.id, "step", step.name]), node, step, position: index + 1, setSize })),
    ...passesInOrder.map((pass, index): RowOfTheNodes => ({ kind: "pass", id: JSON.stringify([node.id, "pass", pass.name]), node, pass, position: steps.length + index + 1, setSize })),
  ];
}

/** `nodes` in one list, in the order they are given. */
export const rowsInOneList = (nodes: readonly NodeOfTheMinute[]): readonly RowOfTheNodes[] => nodes.map((node, index) => ({ kind: "node", id: node.id, node, position: index + 1, setSize: nodes.length }));

/** `nodes`, some of `all` in the order to show them, under the comp each runs in, the comps as the runtime lists them, each with how many of `all` it holds; those of a comp in `folded` left out. */
export function rowsUnderTheirComps(nodes: readonly NodeOfTheMinute[], all: readonly NodeOfTheMinute[], folded: ReadonlySet<string>): readonly RowOfTheNodes[] {
  const comps = new Map<string, { shown: NodeOfTheMinute[]; nodeCount: number }>();
  for (const { comp } of all) comps.set(comp, { shown: [], nodeCount: (comps.get(comp)?.nodeCount ?? 0) + 1 });
  for (const node of nodes) comps.get(node.comp)?.shown.push(node);
  const compsShown = [...comps].filter(([, { shown }]) => shown.length > 0);
  return compsShown.flatMap(([comp, { shown, nodeCount }], index) => {
    if (comp === "") return rowsInOneList(shown);
    const isFolded = folded.has(comp);
    return [{ kind: "comp", id: `comp ${comp}`, comp, nodeCount, isFolded, position: index + 1, setSize: compsShown.length } satisfies RowOfTheNodes, ...(isFolded ? [] : rowsInOneList(shown))];
  });
}
