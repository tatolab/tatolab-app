import { expect, test } from "vitest";
import { stretchByLane } from "./recorded_lanes";
import { recordingMadeUp } from "./recording_made_up_test_support";
import { timelineRowsOf } from "./timeline_rows";

test("a thread's row is named after its node, and a process's figures say whose and in what, under every node", () => {
  const drawn = timelineRowsOf(stretchByLane(recordingMadeUp()), null, new Set());
  const machine = drawn.slice(drawn.findIndex((row) => row.label === "Processor cores"));
  expect(machine.map((row) => (row.kind === "numbers" ? `${row.label}: ${row.rangeRead}` : row.label))).toEqual([
    "Processor cores",
    "Scene Render",
    "Memory and disk",
    "Memory, runtime, every project: 1.2 to 1.5 GB",
    "Graphics card",
    "Clock: 1,905 MHz",
  ]);
});

test("the graphics card's group is under every node's, wherever its row is in the recording", () => {
  const recording = recordingMadeUp();
  const rows = recording.rows.map((row) => (row.kind === "node" ? { ...row, kind: "graphics_card" as const } : row.kind === "graphics_card" ? { ...row, name: "Compositor", kind: "node" as const } : row));
  const groups = timelineRowsOf(stretchByLane({ ...recording, rows }), null, new Set()).filter((row) => row.kind === "group");
  expect(groups.map((group) => group.label)).toEqual(["Project", "Compositor", "Processor cores", "Memory and disk", "Graphics card"]);
});
