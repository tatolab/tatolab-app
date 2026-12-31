import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceOfOneSecond } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { valueWords } from "./live_words";
import { graphicsPassesRunLately, idsOfTheNodesWithSteps, stepsOfTheMinute, valuesReportedLast } from "./steps_of_the_minute";

type StepsAndValues = LivePerformanceOfOneSecond["steps_and_values"];

const secondOf = (at: number, stepsAndValues: Partial<StepsAndValues> & { step_and_value_list: number }): LivePerformanceOfOneSecond => ({
  measured_at_us: at * 1e6,
  wires: { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] },
  nodes: { node_list: 1, runs: [], median_ms: [], ninety_ninth_percentile_ms: [], longest_ms: [], processor_ms: [], ticks_skipped: [], graphics_ms: [] },
  steps_and_values: { times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [], ...stepsAndValues },
  ticks_skipped_for_the_graphics_card: 0,
});

const detect = { node_id: "find", name: "detect" };
const draw = { node_id: "draw", name: "detect" };

const held = livePerformanceHeldWith(NO_LIVE_PERFORMANCE_HELD, {
  project_id: "p",
  starts_over: true,
  wire_lists: [],
  node_lists: [],
  step_and_value_lists: [
    { step_and_value_list: 1, steps: [detect], values: [], graphics_passes: [] },
    { step_and_value_list: 2, steps: [draw, detect], values: [{ node_id: "find", name: "people" }], graphics_passes: [{ node_id: "draw", name: "color" }, { node_id: "find", name: "resize" }] },
  ],
  seconds: [
    secondOf(1, { step_and_value_list: 1, times: [60], median_ms: [2], longest_ms: [30], total_ms: [150], own_ms: [75] }),
    secondOf(2, { step_and_value_list: 1, times: [0], median_ms: [null], longest_ms: [null], total_ms: [0], own_ms: [0] }),
    secondOf(3, { step_and_value_list: 2, times: [5, 10], median_ms: [9, 4], longest_ms: [9, 5], total_ms: [45, 50], own_ms: [45, 25], last_value: [3], graphics_pass_average_ms: [4, 0.5] }),
  ],
});

test("a step keeps its minute as another node's of the same name comes before it", () => {
  const [step, ...others] = stepsOfTheMinute(held, "find");
  expect(others).toEqual([]);
  expect(step).toMatchObject({ name: "detect", ownShare: 0.5, figures: { medianMs: 2, longestMs: 30, runsASecond: 10 } });
  expect([...(step?.figures.minute.longest.slice(56) ?? [])]).toEqual([Number.NaN, 30, Number.NaN, 5]);
});

test("the nodes with steps and the last value of each name are those of the newest second", () => {
  expect([...idsOfTheNodesWithSteps(held)]).toEqual(["draw", "find"]);
  expect(valuesReportedLast(held, "find")).toEqual([{ name: "people", value: 3 }]);
  expect(valuesReportedLast(held, "draw")).toEqual([]);
});

test("the graphics passes of a node are those the newest second lists", () => {
  expect(graphicsPassesRunLately(held, "find")).toEqual([{ name: "resize", averageMs: 0.5 }]);
  expect(graphicsPassesRunLately(held, "nothing")).toEqual([]);
});

test("a value is said as it was reported, a small one to three figures", () => {
  expect([4_100_000, 27, 2.5, 1 / 3, -0.0123456, 0].map(valueWords)).toEqual(["4,100,000", "27", "2.5", "0.333", "-0.0123", "0"]);
});
