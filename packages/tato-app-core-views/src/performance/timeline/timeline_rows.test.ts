import { expect, test } from "vitest";
import { stretchByLane } from "./recorded_lanes";
import { recordingMadeUp } from "./recording_made_up_test_support";
import { timelineRowsOf } from "./timeline_rows";

test("the graphics card's group is under every node's, wherever its row is in the recording", () => {
  const recording = recordingMadeUp();
  const rows = recording.rows.map((row) => (row.kind === "node" ? { ...row, kind: "graphics_card" as const } : row.kind === "graphics_card" ? { ...row, name: "Compositor", kind: "node" as const } : row));
  const groups = timelineRowsOf(stretchByLane({ ...recording, rows }), null, new Set()).filter((row) => row.kind === "group");
  expect(groups.map((group) => group.label)).toEqual(["Project", "Compositor", "Graphics card"]);
});
