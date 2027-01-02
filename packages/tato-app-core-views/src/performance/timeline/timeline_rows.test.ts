import { expect, test } from "vitest";
import { stretchByLane } from "./recorded_lanes";
import { recordingMadeUp } from "./recording_made_up_test_support";
import { timelineRowsOf } from "./timeline_rows";

test("a thread's row is named after its node, and a process heads its figures, under every node", () => {
  const drawn = timelineRowsOf(stretchByLane(recordingMadeUp()), null, new Set());
  const machine = drawn.slice(drawn.findIndex((row) => row.label === "Processor cores"));
  expect(machine.map((row) => (row.kind === "numbers" ? `${row.label}: ${row.rangeRead}` : row.label))).toEqual([
    "Processor cores",
    "Scene Render",
    "Process: runtime, every project",
    "Memory: 1.2 to 1.5 GB",
    "Graphics card",
    "Clock: 1,905 MHz",
  ]);
});

test("a recording of Windows, which names what a process moves without the disk and tells of no thread, has its figures", () => {
  const recording = recordingMadeUp();
  const rows = recording.rows.map((row) => (row.kind === "figure_of_a_process" ? { ...row, name: "written, MB/s" } : row));
  const withNoThreads = { ...recording, rows: rows.map((row) => (row.kind === "thread_on_its_cores" ? { ...row, kind: "other" as const } : row)) };
  const labels = timelineRowsOf(stretchByLane(withNoThreads), null, new Set()).map((row) => (row.kind === "numbers" ? `${row.label}: ${row.rangeRead}` : row.label));
  expect(labels).toEqual(expect.arrayContaining(["Process: runtime, every project", "Written: 1.2 to 1.5 MB/s"]));
  expect(labels).not.toContain("Processor cores");
});

test("the graphics card's group is under every node's, wherever its row is in the recording", () => {
  const recording = recordingMadeUp();
  const rows = recording.rows.map((row) => (row.kind === "node" ? { ...row, kind: "graphics_card" as const } : row.kind === "graphics_card" ? { ...row, name: "Compositor", kind: "node" as const } : row));
  const groups = timelineRowsOf(stretchByLane({ ...recording, rows }), null, new Set()).filter((row) => row.kind === "group");
  expect(groups.map((group) => group.label)).toEqual(["Project", "Compositor", "Processor cores", "Process: runtime, every project", "Graphics card"]);
});

test.each([
  { kind: "requests_handled" as const, label: "Requests handled" },
  { kind: "waits_for_locks" as const, label: "Waits for locks" },
])("a row of $kind is drawn under its node as $label", ({ kind, label }) => {
  const recording = recordingMadeUp();
  const rows = recording.rows.map((row) => (row.kind === "blocks" ? { ...row, kind } : row));
  const drawn = timelineRowsOf(stretchByLane({ ...recording, rows }), null, new Set());
  expect(drawn.find((row) => row.label === label)).toMatchObject({ kind: "blocks", group: "Scene Render" });
});
