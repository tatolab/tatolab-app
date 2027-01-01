import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ListRecordingsToolResult, PerformanceRecordingsReading } from "../../shared/tatolab_backend_contract";
import { LISTED_AGAIN_AFTER_A_REFUSAL_MILLISECONDS, LISTED_AGAIN_WHILE_RECORDING_MILLISECONDS, PerformanceRecordingsReadings } from "./performance_recordings_readings";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function listingOf(bytes: number, isUnderWay: boolean): ListRecordingsToolResult {
  const recording = {
    recording_id: "r1",
    name: "Virtual set, 16:10",
    is_kept: false,
    project_id: "virtual-set",
    project_name: "Virtual set",
    comp_name: "Virtual set",
    runtime_version: "0.45.0",
    began_at_unix_ms: 1_000,
    path: "/recordings/r1.pftrace",
    bytes,
  };
  return {
    recordings: [isUnderWay ? recording : { ...recording, ended: { recorded_for_ms: 10_000, because: "stopped" } }],
    limits: { most_bytes_in_all: 10_000_000_000, longest_seconds: 300, least_free_bytes: 1_000_000_000 },
  };
}

/** Readings over a runtime answering each listing with `runtime.answer`, or refusing it with `runtime.refusal`. */
function readingsOverAFakeRuntime() {
  const runtime: { answer: ListRecordingsToolResult; refusal: string | null; listings: number; asked: string[] } = { answer: listingOf(19, false), refusal: null, listings: 0, asked: [] };
  let tellChanged = (): void => undefined;
  const readings = new PerformanceRecordingsReadings({
    listPerformanceRecordings: async () => {
      runtime.listings += 1;
      if (runtime.refusal !== null) throw runtime.refusal;
      return runtime.answer;
    },
    startAPerformanceRecordingOfTheOpenProject: async (counts) => {
      if (runtime.refusal !== null) throw runtime.refusal;
      runtime.asked.push(counts.counts_graphics_work === true ? "start and count" : "start");
    },
    changeAPerformanceRecording: async (recording, change) => void runtime.asked.push(`${change.kind} ${recording}`),
    exportAPerformanceRecording: async () => null,
    exportATableComparingPerformanceRecordings: async () => null,
    followPerformanceRecordings: async () => void runtime.asked.push("follow"),
    stopFollowingPerformanceRecordings: async () => void runtime.asked.push("stop following"),
    onPerformanceRecordingsChanged: (listener) => {
      tellChanged = listener;
      return () => undefined;
    },
  });
  const seen: PerformanceRecordingsReading[] = [];
  return { runtime, readings, seen, watch: () => readings.watchPerformanceRecordings((reading) => seen.push(reading)), tellChanged: () => tellChanged() };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

test("the_recordings_are_listed_once_watched_and_again_on_each_push_and_nothing_is_published_that_did_not_change", async () => {
  const { runtime, seen, watch, tellChanged } = readingsOverAFakeRuntime();
  const stopWatching = watch();
  await vi.advanceTimersByTimeAsync(60_000);
  expect([runtime.listings, seen.length, runtime.asked]).toEqual([2, 1, ["follow"]]);

  tellChanged();
  await settle();
  expect([runtime.listings, seen.length]).toEqual([3, 1]);

  runtime.answer = listingOf(38, false);
  tellChanged();
  tellChanged();
  await settle();
  expect(seen.at(-1)).toEqual({ kind: "listed", listing: listingOf(38, false) });

  stopWatching();
  const listingsWhileWatched = runtime.listings;
  tellChanged();
  await settle();
  expect([runtime.listings, runtime.asked]).toEqual([listingsWhileWatched, ["follow", "stop following"]]);
});

test("a_recording_under_way_is_listed_again_twice_a_second_until_it_ends_and_never_while_the_window_is_hidden", async () => {
  const { runtime, readings, watch } = readingsOverAFakeRuntime();
  runtime.answer = listingOf(1, true);
  watch();
  await vi.advanceTimersByTimeAsync(4 * LISTED_AGAIN_WHILE_RECORDING_MILLISECONDS);
  expect(runtime.listings).toBe(6);

  readings.setReadingAllowed(false);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(runtime.listings).toBe(6);

  runtime.answer = listingOf(1, false);
  readings.setReadingAllowed(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(runtime.listings).toBe(8);
});

test("recordings_a_runtime_does_not_list_are_asked_for_again_and_followed_only_once_it_lists_them", async () => {
  const { runtime, seen, watch } = readingsOverAFakeRuntime();
  runtime.refusal = "The runtime is too old to record.";
  watch();
  await settle();
  expect([seen, runtime.asked]).toEqual([[{ kind: "not_listed", because: "The runtime is too old to record." }], []]);

  runtime.refusal = null;
  await vi.advanceTimersByTimeAsync(LISTED_AGAIN_AFTER_A_REFUSAL_MILLISECONDS);
  expect([seen.at(-1)?.kind, runtime.asked]).toEqual(["listed", ["follow"]]);
});

test("a_change_lists_the_recordings_again_and_a_refused_one_says_the_runtimes_words", async () => {
  const { runtime, readings, seen, watch } = readingsOverAFakeRuntime();
  watch();
  await settle();
  expect(await readings.changeARecording("r1", { kind: "stop" })).toEqual({ kind: "changed" });
  await settle();
  expect([runtime.listings, runtime.asked]).toEqual([3, ["follow", "stop r1"]]);
  expect(await readings.exportARecording("r1", "Virtual set")).toEqual({ kind: "nothing_chosen" });

  expect(await readings.startARecordingOfTheOpenProject({ counts_graphics_work: true })).toEqual({ kind: "changed" });
  expect(runtime.asked.at(-1)).toBe("start and count");

  runtime.refusal = "the disk has 640 MB free";
  expect(await readings.startARecordingOfTheOpenProject({})).toEqual({ kind: "not_changed", because: "the disk has 640 MB free" });
  await settle();
  expect(seen.at(-1)).toEqual({ kind: "not_listed", because: "the disk has 640 MB free" });
});
