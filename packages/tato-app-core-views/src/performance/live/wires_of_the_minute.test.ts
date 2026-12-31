import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceMeasured, LivePerformanceOfOneSecond, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";
import { kindsCarried, rateOf, wiresInOrder, wiresOfTheMinute, wiresPicked } from "./wires_of_the_minute";

const LAST = SECONDS_OF_THE_MINUTE - 1;

const wire = (from: string, to: string, made = 1, carries: MeasuredWire["carries"] = { type: "texture" }): MeasuredWire => ({ link: `${from}-${to}`, made, carries, source: { node_id: from, node: from, comp: "main", port: "out" }, target: { node_id: to, node: to, port: "in" } });

/** The totals of each wire of list `list` at `second`, each as `[sent, read, passed over, dropped]`. */
function secondAt(second: number, list: number, totals: readonly (readonly [number, number, number, number])[]): LivePerformanceOfOneSecond {
  const column = (at: 0 | 1 | 2 | 3) => totals.map((counts) => counts[at]);
  const none: [] = [];
  return {
    measured_at_us: second * 1e6,
    wires: { wire_list: list, sent: column(0), read: column(1), passed_over: column(2), dropped: column(3) },
    nodes: { node_list: 1, runs: none, median_ms: none, ninety_ninth_percentile_ms: none, longest_ms: none, processor_ms: none, ticks_skipped: none, graphics_ms: none },
    steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
    ticks_skipped_for_the_graphics_card: 0,
  };
}

function measured(lists: readonly { list: number; counted: MeasuredWire[]; workedOut?: MeasuredWire[] }[], seconds: LivePerformanceOfOneSecond[], startsOver = true): LivePerformanceMeasured {
  return { project_id: "p", starts_over: startsOver, wire_lists: lists.map(({ list, counted, workedOut = [] }) => ({ wire_list: list, counted, worked_out_at_each_read: workedOut })), node_lists: [], step_and_value_lists: [], seconds };
}

const heldOf = (...sent: LivePerformanceMeasured[]) => sent.reduce(livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD);

test("a rate is the difference of two totals over the time between them, and a second never sent has the rate around it", () => {
  const camera = wire("Camera", "Compositor");
  const [row] = wiresOfTheMinute(heldOf(measured([{ list: 1, counted: [camera] }], [secondAt(10, 1, [[600, 500, 90, 10]]), secondAt(12, 1, [[720, 560, 140, 20]])]), measured([], [secondAt(13, 1, [[780, 620, 140, 20]])], false)));
  const figures = row?.figures ?? null;
  expect([rateOf(figures, "sent"), rateOf(figures, "read"), rateOf(figures, "passed_over"), rateOf(figures, "dropped")]).toEqual([60, 60, 0, 0]);
  expect([rateOf(figures, "read", LAST - 1), rateOf(figures, "read", LAST - 2), rateOf(figures, "passed_over", LAST - 2), rateOf(figures, "read", LAST - 3)]).toEqual([30, 30, 25, null]);
  expect([figures?.droppedInTheMinute, figures?.totals.dropped]).toEqual([10, 20]);
});

test("a wire made again, or whose totals started over, has a gap there and no count from before", () => {
  const before = secondAt(1, 1, [[900, 900, 0, 50], [100, 100, 0, 9]]);
  const [madeAgain, startedOver] = wiresOfTheMinute(
    heldOf(measured([{ list: 1, counted: [wire("A", "B"), wire("B", "C")] }], [before]), measured([{ list: 2, counted: [wire("B", "C"), wire("A", "B", 2)] }], [secondAt(2, 2, [[20, 20, 0, 0], [950, 950, 0, 60]]), secondAt(3, 2, [[80, 80, 0, 0], [1_010, 1_009, 0, 61]])], false)),
  ).slice().reverse();
  expect([rateOf(madeAgain?.figures ?? null, "sent", LAST - 1), rateOf(madeAgain?.figures ?? null, "sent"), madeAgain?.figures?.droppedInTheMinute]).toEqual([null, 60, 1]);
  expect([rateOf(startedOver?.figures ?? null, "sent", LAST - 1), rateOf(startedOver?.figures ?? null, "sent")]).toEqual([null, 60]);
});

test("one link into a comp that carries to two nodes in it is two wires", () => {
  const [first, second] = [wire("Camera", "Blur"), wire("Camera", "Bloom")].map((each) => ({ ...each, link: "into-the-comp" }));
  if (first === undefined || second === undefined) throw new Error("two wires were made");
  const rows = wiresOfTheMinute(heldOf(measured([{ list: 1, counted: [first, second] }], [secondAt(1, 1, [[0, 0, 0, 0], [0, 0, 0, 0]]), secondAt(2, 1, [[60, 60, 0, 0], [60, 22, 38, 0]])])));
  expect(new Set(rows.map(({ id }) => id)).size).toBe(2);
  expect(rows.map(({ figures }) => rateOf(figures, "read"))).toEqual([60, 22]);
});

test("only the last minute is held, and the list of wires only older seconds were in the order of is let go of", () => {
  const seconds = Array.from({ length: 70 }, (_, at) => secondAt(at, at < 5 ? 1 : 2, [[at * 60, at * 60, 0, at]]));
  const held = heldOf(measured([{ list: 1, counted: [wire("A", "B")] }, { list: 2, counted: [wire("A", "B")] }], seconds.slice(0, 40)), measured([], seconds.slice(40), false));
  expect([held.seconds.length, [...held.wireLists.keys()]]).toEqual([61, [2]]);
  expect(wiresOfTheMinute(held)[0]?.figures?.droppedInTheMinute).toBe(60);
  expect(rateOf(wiresOfTheMinute(held)[0]?.figures ?? null, "sent", 0)).toBe(60);
});

test("the wires that dropped most come first, those alike as listed, and one worked out at each read last whichever way", () => {
  const workedOut = wire("Level", "Follow", 9, { type: "float", exact_size: "float32" });
  const rows = wiresOfTheMinute(
    heldOf(measured([{ list: 1, counted: [wire("Camera 10", "A"), wire("Camera 2", "B"), wire("Mask", "C", 1, { type: "tensor" })], workedOut: [workedOut] }], [secondAt(1, 1, [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), secondAt(2, 1, [[60, 60, 0, 0], [60, 53, 0, 7], [60, 60, 0, 0]])])),
  );
  const named = (wires: readonly { wire: MeasuredWire }[]) => wires.map((row) => row.wire.source.node);
  expect(named(wiresInOrder(rows, "dropped_in_the_minute", true))).toEqual(["Camera 2", "Camera 10", "Mask", "Level"]);
  expect(named(wiresInOrder(rows, "dropped_in_the_minute", false))).toEqual(["Camera 10", "Mask", "Camera 2", "Level"]);
  expect(named(wiresInOrder(rows, "from", false))).toEqual(["Camera 2", "Camera 10", "Level", "Mask"]);
  expect(named(wiresPicked(rows, { kind: "dropping" }, ""))).toEqual(["Camera 2"]);
  expect(named(wiresPicked(rows, { kind: "carries", carries: "Texture" }, "main 10"))).toEqual(["Camera 10"]);
  expect(named(wiresPicked(rows, { kind: "all" }, "nothing"))).toEqual([]);
  expect(kindsCarried(rows)).toEqual([{ carries: "Texture", count: 2 }, { carries: "Float", count: 1 }, { carries: "Tensor", count: 1 }]);
});
