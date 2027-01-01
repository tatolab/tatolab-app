import { expect, test } from "vitest";
import { hostServicesForAProjectsView } from "./host_services_for_a_projects_view";
import { recordingHostServices } from "./tatolab_view_bridge_test_support";

test("a_view_a_project_brings_records_its_project_but_changes_and_exports_no_recording", async () => {
  const served = hostServicesForAProjectsView(recordingHostServices().hostServices);
  expect(await served.startAPerformanceRecordingOfTheProject("/set", {})).toEqual({ kind: "changed" });
  expect((await served.changeAPerformanceRecording("r1", { kind: "rename", name: "Before the bloom" })).kind).toBe("not_changed");
  expect((await served.exportAPerformanceRecording("r1", "Before the bloom")).kind).toBe("not_exported");
  expect((await served.readAStretchOfAPerformanceRecording("r1", { from_ns: 0, to_ns: null, pixels: 800 })).kind).toBe("not_read");
  expect((await served.readThePicturesOfAPerformanceRecording("r1", null)).kind).toBe("not_read");
  expect((await served.readABlockOfAPerformanceRecording("r1", { row: 1, depth: 0, from_ns: 0, to_ns: 0 })).kind).toBe("not_read");
  expect((await served.readTheTotalsOfAPerformanceRecording("r1", { from_ns: 0, to_ns: 9 })).kind).toBe("not_read");
  expect((await served.readTheLogLinesOfAPerformanceRecording("r1", { from_ns: 0, to_ns: 9 })).kind).toBe("not_read");
  expect((await served.readTheMeshesOfAPerformanceRecording("r1")).kind).toBe("not_read");
  expect((await served.readTheShaderNumbersOfAPerformanceRecording("r1")).kind).toBe("not_read");
  expect((await served.readTheLatePicturesOfAPerformanceRecording("r1", null)).kind).toBe("not_read");
  expect((await served.findABlockOfAPerformanceRecording("r1", { words: "render", number: null, from_ns: 0 })).kind).toBe("not_read");
  expect((await served.compareTwoPerformanceRecordings("r1", "r2")).kind).toBe("not_read");
  expect((await served.exportATableComparingPerformanceRecordings("Node", "r1 and r2")).kind).toBe("not_exported");
});

test("a_view_a_project_brings_lists_its_projects_controls_but_learns_and_changes_none", async () => {
  const served = hostServicesForAProjectsView(recordingHostServices().hostServices);
  expect((await served.listExternalControlsInTheProject("/set")).kind).toBe("listed");
  expect((await served.learnAnExternalControl(new AbortController().signal)).kind).toBe("not_learned");
  expect((await served.changeTheExternalControlsOfTheProject("/set", { kind: "remove_binding", binding: "a-uuid" })).kind).toBe("not_changed");
  expect((await served.setRemoteEventsOfTheProject("/set", { taking: true })).kind).toBe("not_set");
});
