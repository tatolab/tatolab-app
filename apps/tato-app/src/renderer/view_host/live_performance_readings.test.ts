import { expect, test } from "vitest";
import type { LivePerformanceMeasured, LivePerformanceReading } from "../../shared/tatolab_backend_contract";
import { LivePerformanceReadings } from "./live_performance_readings";

const PROJECT = "/projects/virtual-set";

function measuredAt(second: number, startsOver: boolean): LivePerformanceReading {
  const wires = { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] };
  const nodes = { node_list: 1, runs: [], median_ms: [], ninety_ninth_percentile_ms: [], longest_ms: [], processor_ms: [], ticks_skipped: [], graphics_ms: [] };
  const steps_and_values = { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] };
  const measured: LivePerformanceMeasured = {
    project_id: "p",
    starts_over: startsOver,
    wire_lists: startsOver ? [{ wire_list: 1, counted: [], worked_out_at_each_read: [] }] : [],
    node_lists: startsOver ? [{ node_list: 1, nodes: [] }] : [],
    step_and_value_lists: startsOver ? [{ step_and_value_list: 1, steps: [], values: [], graphics_passes: [] }] : [],
    seconds: [{ measured_at_us: second * 1e6, wires, nodes, steps_and_values, ticks_skipped_for_the_graphics_card: 0 }],
  };
  return { kind: "measured", measured };
}

function readingsOverAFakeBackend(follow: () => Promise<void> = async () => undefined) {
  const asked: string[] = [];
  let push: (projectDirectory: string, reading: LivePerformanceReading) => void = () => undefined;
  const readings = new LivePerformanceReadings({
    followLivePerformance: (projectDirectory) => (asked.push(`follow ${projectDirectory}`), follow()),
    stopFollowingLivePerformance: async (projectDirectory) => void asked.push(`stop ${projectDirectory}`),
    onLivePerformanceMeasured: (listener) => ((push = listener), () => undefined),
  });
  return { asked, readings, push: (reading: LivePerformanceReading) => push(PROJECT, reading) };
}

test("a project is followed once for all the views that watch it, and one that watches later begins with all that was sent", () => {
  const { asked, readings, push } = readingsOverAFakeBackend();
  const [first, second]: [LivePerformanceReading[], LivePerformanceReading[]] = [[], []];
  const stopTheFirst = readings.watchLivePerformance(PROJECT, (reading) => first.push(reading));
  push(measuredAt(1, true));
  push(measuredAt(2, false));
  const stopTheSecond = readings.watchLivePerformance(PROJECT, (reading) => second.push(reading));
  push(measuredAt(3, false));

  expect(first).toHaveLength(3);
  expect(second.map((reading) => (reading.kind === "measured" ? [reading.measured.starts_over, reading.measured.wire_lists.length, reading.measured.seconds.length] : reading))).toEqual([
    [true, 1, 2],
    [false, 0, 1],
  ]);
  stopTheFirst();
  expect(asked).toEqual([`follow ${PROJECT}`]);
  stopTheSecond();
  expect(asked).toEqual([`follow ${PROJECT}`, `stop ${PROJECT}`]);
});

test("nothing is followed while the window is hidden, and what was held before is let go of", () => {
  const { asked, readings, push } = readingsOverAFakeBackend();
  const given: LivePerformanceReading[] = [];
  readings.watchLivePerformance(PROJECT, (reading) => given.push(reading));
  push(measuredAt(1, true));
  readings.setReadingAllowed(false);
  push(measuredAt(2, false));
  expect(given).toHaveLength(1);
  readings.setReadingAllowed(true);
  expect(asked).toEqual([`follow ${PROJECT}`, `stop ${PROJECT}`, `follow ${PROJECT}`]);
  const later: LivePerformanceReading[] = [];
  readings.watchLivePerformance(PROJECT, (reading) => later.push(reading));
  expect(later).toEqual([]);
});

test("why a project is not measured reaches every view, a later one too", async () => {
  const { readings } = readingsOverAFakeBackend(() => Promise.reject(new Error("no runtime answers")));
  const given: LivePerformanceReading[] = [];
  readings.watchLivePerformance(PROJECT, (reading) => given.push(reading));
  await expect.poll(() => given).toEqual([{ kind: "not_measured", because: "no runtime answers" }]);
  readings.watchLivePerformance(PROJECT, (reading) => given.push(reading));
  expect(given).toHaveLength(2);
});
