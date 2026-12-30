// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { OpenProjectReading, PerformanceRecordingsReading, SavedRecordingOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PerformanceView } from "./performance_view";
import { picturesMadeUp, recordingMadeUp } from "./timeline/recording_made_up_test_support";

afterEach(cleanup);

const SAVED: SavedRecordingOnTheWire = {
  recording_id: "r1",
  name: "Virtual set, 16:10",
  is_kept: false,
  project_id: "virtual-set",
  project_name: "Virtual set",
  comp_name: "Virtual set",
  runtime_version: "0.45.0",
  began_at_unix_ms: 1_000,
  path: "/recordings/r1.pftrace",
  bytes: 19_000_000,
  ended: { recorded_for_ms: 10_000, events: { recorded: 30_000, lost: 0 }, because: "stopped" },
};

const { ended: _ended, ...BEGUN } = SAVED;
const UNDER_WAY: SavedRecordingOnTheWire = { ...BEGUN, recording_id: "r2", name: "Virtual set, 16:20", bytes: 13_000_000, so_far: { recorded_for_ms: 7_200, events: { recorded: 21_000, lost: 0 } } };

function listed(...recordings: SavedRecordingOnTheWire[]): PerformanceRecordingsReading {
  return { kind: "listed", listing: { recordings, limits: { most_bytes_in_all: 10_000_000_000, longest_seconds: 300, least_free_bytes: 1_000_000_000 } } };
}

/** The view on a connection listing `firstReading`, answering each ask with `answer`, with what it asked. */
function performanceDrawn(firstReading: PerformanceRecordingsReading, answer: unknown = { kind: "done" }) {
  const asked: unknown[][] = [];
  let publish: (reading: PerformanceRecordingsReading) => void = () => undefined;
  const openProject = new Proxy(Object.create(null), { get: (_target, property) => (property === "kind" ? "read" : { project: { folder: "/projects/virtual-set" } }) });
  const recordingTheAsk = (name: string) => async (...askedWith: unknown[]) => (asked.push([name, ...askedWith]), answer);
  const answers: Record<string, unknown> = {
    watchOpenProject: (listener: (reading: OpenProjectReading) => void) => (listener(openProject), () => undefined),
    watchListedComps: (listener: (reading: unknown) => void) => (
      listener({ kind: "listed", comps: [{ project_id: "virtual-set", location: { project_directory: "/projects/virtual-set" } }] }), () => undefined
    ),
    watchPerformanceRecordings: (listener: (reading: PerformanceRecordingsReading) => void) => {
      publish = listener;
      listener(firstReading);
      return () => undefined;
    },
    startAPerformanceRecordingOfTheProject: recordingTheAsk("start"),
    changeAPerformanceRecording: recordingTheAsk("change"),
    exportAPerformanceRecording: recordingTheAsk("export"),
    readAStretchOfAPerformanceRecording: async () => ({ kind: "read", read: recordingMadeUp() }),
    readThePicturesOfAPerformanceRecording: async () => ({ kind: "read", read: picturesMadeUp() }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  render(<PerformanceView connection={connection} />);
  return { asked, publish: (reading: PerformanceRecordingsReading) => act(() => publish(reading)) };
}

const wordsShown = () => document.body.textContent;

/** Open the menu of the recording `name` and choose `item` in it. */
async function chooseInTheMenuOf(name: string, item: string) {
  fireEvent.click(screen.getByRole("button", { name: `More for ${name}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

test("an empty list offers Record, which starts recording the open project, and a refusal says why in the runtime's words", async () => {
  const { asked } = performanceDrawn(listed(), { kind: "refused", because: "the disk has 640 MB free, and recordings leave 1 GB free" });
  expect(wordsShown()).toContain("No recordings yet");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record" })));
  expect(asked).toEqual([["start", "/projects/virtual-set"]]);
  expect(screen.getByRole("alert").textContent).toContain("Recording didn't start: the disk has 640 MB free, and recordings leave 1 GB free");
});

test("a recording under way shows its time, size and events lost beside Stop, and Record is back once it has ended", async () => {
  const { asked, publish } = performanceDrawn(listed(UNDER_WAY, SAVED));
  expect(document.querySelector("[data-performance-recording-under-way]")?.textContent).toBe("0:0713 MB, 0 events lostMarkerStop");
  expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop recording Virtual set, 16:20" })));
  expect(asked).toEqual([["change", "r2", { kind: "stop" }]]);

  publish(listed({ ...UNDER_WAY, ended: { recorded_for_ms: 8_000, because: "stopped" } }, SAVED));
  expect(screen.getByRole("button", { name: "Record" })).toBeTruthy();
  expect(document.querySelector("[data-performance-notice]")).toBeNull();
  expect(document.querySelector("[data-record-table-row]")?.getAttribute("data-record-table-row")).toBe("r2");
});

test("each press of Marker adds one, numbered, to the recording under way", async () => {
  const { asked } = performanceDrawn(listed(UNDER_WAY, SAVED));
  const addAMarker = () => act(async () => fireEvent.click(screen.getByRole("button", { name: `Add a marker to ${UNDER_WAY.name}` })));
  await addAMarker();
  await addAMarker();
  expect(asked).toEqual([
    ["change", "r2", { kind: "add_marker", name: "Marker 1" }],
    ["change", "r2", { kind: "add_marker", name: "Marker 2" }],
  ]);
  expect(document.querySelector("[data-performance-recording-under-way]")?.textContent).toContain("0 events lost, 2 markers");
});

test("another project's recording under way leaves Record for the open project", () => {
  performanceDrawn(listed({ ...UNDER_WAY, project_id: "lobby-camera" }));
  expect(screen.getByRole("button", { name: /^Stop recording/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Record" })).toBeTruthy();
});

test("a recording that reaches its limit while it is watched says so and what it is saved as", () => {
  const { publish } = performanceDrawn(listed(UNDER_WAY));
  publish(listed({ ...UNDER_WAY, bytes: 565_000_000, ended: { recorded_for_ms: 300_000, because: "reached_its_limit" } }));
  expect(screen.getByRole("status").textContent).toContain("Recording stopped at 5 min, the longest a recording lasts. It is saved as “Virtual set, 16:20”, 565 MB.");
});

test("a recording's menu keeps, renames, exports and deletes it, the last only once confirmed", async () => {
  const { asked } = performanceDrawn(listed(SAVED));
  await chooseInTheMenuOf(SAVED.name, "Keep");
  expect(asked).toEqual([["change", "r1", { kind: "keep", is_kept: true }]]);

  await chooseInTheMenuOf(SAVED.name, "Export for Perfetto…");
  expect(asked.at(-1)).toEqual(["export", "r1", SAVED.name]);

  await chooseInTheMenuOf(SAVED.name, "Rename…");
  fireEvent.change(await screen.findByRole("textbox", { name: "Name" }), { target: { value: " Before the bloom " } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Rename" })));
  expect(asked.at(-1)).toEqual(["change", "r1", { kind: "rename", name: "Before the bloom" }]);

  await chooseInTheMenuOf(SAVED.name, "Delete…");
  expect(asked).toHaveLength(3);
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Delete" })));
  expect(asked.at(-1)).toEqual(["change", "r1", { kind: "delete" }]);
});

test("a runtime that lists no recordings, as one too old to record, says why and offers no Record", () => {
  performanceDrawn({ kind: "not_listed", because: "The Tatolab runtime that is running is too old to record performance." });
  expect(wordsShown()).toContain("too old to record performance");
  expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
});

test("a recording opens from its name, goes back to the list, and leaves it once it is deleted", async () => {
  const { publish } = performanceDrawn(listed(SAVED));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  expect(document.activeElement).toBe(screen.getByRole("application", { name: "Timeline" }));
  expect(document.querySelector("[data-performance-open-recording]")?.textContent).toContain("0 events lost");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recordings" })));
  expect(screen.getByRole("grid", { name: "Performance recordings" })).toBeTruthy();
  expect(document.activeElement?.textContent).toBe(SAVED.name);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  publish(listed({ ...SAVED, recording_id: "r3", name: "Another" }));
  expect(screen.getByRole("grid", { name: "Performance recordings" })).toBeTruthy();
});

test("a recording under way does not open, and can be stopped while another is open", async () => {
  performanceDrawn(listed(UNDER_WAY, SAVED));
  expect(screen.queryByRole("button", { name: UNDER_WAY.name })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  expect(screen.getByRole("button", { name: `Stop recording ${UNDER_WAY.name}` })).toBeTruthy();
});
