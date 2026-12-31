import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceMeasured, MeasuredNode, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { topOfTheScale } from "./node_minute_painting";
import { nodesFound, nodesInOrder, nodesOfTheMinute, rowsUnderTheirComps, type NodeColumnId } from "./nodes_of_the_minute";

const node = (name: string, comp: string, runs: MeasuredNode["runs"] = "on_each_tick_or_message"): MeasuredNode => ({ node_id: name, node: name, comp, runs });
const wire = (from: string, to: string): MeasuredWire => ({ link: `${from}-${to}`, made: 1, source: { node_id: from, node: from, port: "out" }, target: { node_id: to, node: to, port: "in" } });

const NODES = [node("Render", "main"), node("Camera 1", "main", "on_its_own"), node("Steady", "sound"), node("Follow", "main", "inside_the_runs_of_others"), node("Ease", "main", "inside_the_runs_of_others")];

/** One second's figures of the node at the place each is given in. */
type FiguresOfASecond = { runs: number | null; median?: number; longest?: number; processor?: number; graphics?: number; skipped?: number };

const NONE: FiguresOfASecond = { runs: null };

const secondOf = (at: number, list: number, did: readonly FiguresOfASecond[]): LivePerformanceMeasured["seconds"][number] => ({
  measured_at_us: at * 1e6,
  wires: { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] },
  nodes: {
    node_list: list,
    runs: did.map(({ runs }) => runs),
    median_ms: did.map(({ median }) => median ?? null),
    ninety_ninth_percentile_ms: did.map(() => null),
    longest_ms: did.map(({ longest }) => longest ?? null),
    processor_ms: did.map(({ processor }) => processor ?? null),
    ticks_skipped: did.map(({ skipped }) => skipped ?? null),
    graphics_ms: did.map(({ graphics }) => graphics ?? null),
  },
  steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
  ticks_skipped_for_the_graphics_card: 0,
});

const steady: FiguresOfASecond = { runs: 60, median: 5, longest: 6, processor: 240, skipped: 0 };

const nodesOf = (nodeLists: LivePerformanceMeasured["node_lists"], seconds: LivePerformanceMeasured["seconds"]) =>
  nodesOfTheMinute(livePerformanceHeldWith(NO_LIVE_PERFORMANCE_HELD, { project_id: "p", starts_over: true, wire_lists: [{ wire_list: 1, counted: [], worked_out_at_each_read: [wire("Ease", "Follow"), wire("Follow", "Render"), wire("Follow", "Steady")] }], node_lists: nodeLists, step_and_value_lists: [], seconds }));

const threeSeconds = () =>
  nodesOf(
    [{ node_list: 1, nodes: NODES }],
    [
      secondOf(1, 1, [{ runs: 60, median: 2, longest: 28, processor: 120, graphics: 480, skipped: 1 }, NONE, steady, NONE, NONE]),
      secondOf(2, 1, [{ runs: 30, median: 4, longest: 5, processor: 60, graphics: 240, skipped: 30 }, NONE, steady, NONE, NONE]),
      secondOf(3, 1, [{ runs: 60, median: 3, longest: 4, processor: 180, graphics: 630, skipped: 0 }, NONE, steady, NONE, NONE]),
    ],
  );

test("a node's figures are of the last minute, the processor's and the graphics card's shared out over its runs", () => {
  const [render, camera] = threeSeconds();
  expect(render?.figures).toMatchObject({ medianMs: 3, longestMs: 28, processorMs: 360 / 150, graphicsMs: 9, runsASecond: 60, ticksSkipped: 31 });
  expect([...(render?.figures.minute.longest.slice(56) ?? [])]).toEqual([Number.NaN, 28, 5, 4]);
  expect([...(render?.figures.minute.graphics.slice(57) ?? [])]).toEqual([8, 8, 10.5]);
  expect(camera?.figures).toMatchObject({ medianMs: null, longestMs: null, processorMs: null, graphicsMs: null, runsASecond: null, ticksSkipped: null });
});

test("time is the middle of the runs, and graphics work the card finished in a later second counts to the runs it was for", () => {
  const [often] = nodesOf([{ node_list: 1, nodes: [node("Often", "main")] }], [secondOf(1, 1, [{ runs: 1, median: 2 }]), secondOf(2, 1, [{ runs: 1, median: 2 }]), secondOf(3, 1, [{ runs: 60, median: 10 }]), secondOf(4, 1, [{ runs: 0, graphics: 124 }])]);
  expect(often?.figures).toMatchObject({ medianMs: 10, graphicsMs: 2 });
});

test("a function node says which nodes it runs in, through the function nodes that read it", () => {
  expect(threeSeconds().map(({ node: { node: name }, runsIn }) => [name, runsIn])).toEqual([
    ["Render", []],
    ["Camera 1", []],
    ["Steady", []],
    ["Follow", ["Render", "Steady"]],
    ["Ease", ["Render", "Steady"]],
  ]);
});

test("a node keeps its minute as others are added before it", () => {
  const [, render] = nodesOf(
    [
      { node_list: 1, nodes: [node("Render", "main")] },
      { node_list: 2, nodes: [node("New", "main"), node("Render", "main")] },
    ],
    [secondOf(1, 1, [{ runs: 60, median: 2, longest: 9 }]), secondOf(2, 2, [{ runs: 1, median: 1, longest: 1 }, { runs: 60, median: 2, longest: 3 }])],
  );
  expect(render?.figures.longestMs).toBe(9);
});

test("every column sorts both ways, with those that have nothing in it last", () => {
  const nodes = threeSeconds();
  const inOrder = (column: NodeColumnId, isDescending: boolean) => nodesInOrder(nodes, column, isDescending).map((shown) => shown.node.node);
  const without = ["Camera 1", "Ease", "Follow"];
  expect(inOrder("time", true)).toEqual(["Steady", "Render", ...without]);
  expect(inOrder("longest", true)).toEqual(["Render", "Steady", ...without]);
  expect(inOrder("longest", false)).toEqual(["Steady", "Render", ...without]);
  expect(inOrder("processor", true)).toEqual(["Steady", "Render", ...without]);
  expect(inOrder("graphics", false)).toEqual(["Render", ...without, "Steady"]);
  expect(inOrder("ticks_skipped", true)).toEqual(["Render", "Steady", ...without]);
  expect(inOrder("runs", true)).toEqual(["Render", "Steady", ...without]);
  expect(inOrder("minute", true)).toEqual(["Render", "Steady", ...without]);
  expect(inOrder("node", false)).toEqual(["Camera 1", "Ease", "Follow", "Render", "Steady"]);
});

test("the nodes found are under their comps, which say how many and fold", () => {
  const rows = (search: string, folded: string[]) => rowsUnderTheirComps(nodesFound(threeSeconds(), search), threeSeconds(), new Set(folded)).map((row) => (row.kind === "comp" ? `${row.comp} ${row.nodeCount}` : row.node.node.node));
  expect(rows("", ["main"])).toEqual(["main 4", "sound 1", "Steady"]);
  expect(rows("render", [])).toEqual(["main 4", "Render"]);
});

test("a scale ends at a figure that is read at a glance", () => {
  expect([0, 0.04, 0.28, 1, 4.7, 28.4, 51, 100].map(topOfTheScale)).toEqual([1, 0.05, 0.3, 1, 5, 30, 100, 100]);
});
