import { expect, test } from "vitest";
import { hostServicesForAProjectsView } from "./host_services_for_a_projects_view";
import { recordingHostServices } from "./tatolab_view_bridge_test_support";

test("a_view_a_project_brings_records_its_project_but_changes_and_exports_no_recording", async () => {
  const served = hostServicesForAProjectsView(recordingHostServices().hostServices);
  expect(await served.startAPerformanceRecordingOfTheProject("/set")).toEqual({ kind: "changed" });
  expect((await served.changeAPerformanceRecording("r1", { kind: "rename", name: "Before the bloom" })).kind).toBe("not_changed");
  expect((await served.exportAPerformanceRecording("r1", "Before the bloom")).kind).toBe("not_exported");
});
