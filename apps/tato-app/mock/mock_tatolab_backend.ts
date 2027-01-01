import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { MockTatolabOptions } from "./mock_tatolab_options";
import { createMockTatolabSimulation } from "./mock_tatolab_simulation";
import { mockStatusAndRuntimeBackendOf } from "./mock_status_and_runtime_backend";
import { mockProjectsAndCompsBackendOf } from "./mock_projects_and_comps_backend";
import { mockModulesBackendOf } from "./mock_modules_backend";
import { mockSettingsAndUpdatesBackendOf } from "./mock_settings_and_updates_backend";
import { mockNodeUiElementsBackendOf } from "./mock_node_ui_elements";
import { mockPerformanceRecordingsBackendOf } from "./mock_performance_recordings_backend";
import { mockLivePerformanceBackendOf } from "./mock_live_performance";
import { mockColorSpacesBackendOf } from "./mock_color_spaces_backend";
import { mockExternalControlsBackendOf } from "./mock_external_controls_backend";

/** A backend whose commands change its own state and whose projects log on their own, so the window works in a browser. */
export function createMockTatolabBackend(mockTatolabOptions: MockTatolabOptions): TatolabBackend {
  const simulation = createMockTatolabSimulation(mockTatolabOptions);
  const statusAndRuntime = mockStatusAndRuntimeBackendOf(simulation);
  const backend = {
    ...statusAndRuntime,
    ...mockProjectsAndCompsBackendOf(simulation),
    ...mockModulesBackendOf(simulation),
    ...mockSettingsAndUpdatesBackendOf(simulation),
    ...mockColorSpacesBackendOf(simulation),
    ...mockExternalControlsBackendOf(simulation),
    ...mockPerformanceRecordingsBackendOf(simulation, mockTatolabOptions.performanceRecordings),
    ...mockLivePerformanceBackendOf(mockTatolabOptions.livePerformance, (compId) => statusAndRuntime.describeCompGraph(compId)),
    ...mockNodeUiElementsBackendOf(mockTatolabOptions.nodeUiElementsListing, mockTatolabOptions.projectNodeBodies),
  } satisfies TatolabBackend;
  if (mockTatolabOptions.valueAShellSetsLive !== null) setTheKaleidoscopesSpinLiveFromAShell(backend, mockTatolabOptions.valueAShellSetsLive);
  return backend;
}

/** How long after the page opens the shell sets its value: once `main` is loaded and drawn. */
const A_SHELL_SETS_THE_VALUE_AFTER_MILLISECONDS = 4_000;

/** A shell outside the window sets the kaleidoscope's `spin` in `main` live to `value`, as an agent's `transact` does. */
function setTheKaleidoscopesSpinLiveFromAShell(backend: TatolabBackend, value: number): void {
  window.setTimeout(() => {
    void backend
      .getTatolabStatus()
      .then((status) => status.projects?.find((listed) => listed.display_name === "main")?.comp)
      .then((mainComp) => (mainComp === undefined ? undefined : backend.describeCompGraph(mainComp)))
      .then((graph) => {
        const kaleidoscope = graph?.nodes.find((node) => node.name === "kaleidoscope");
        if (graph === undefined || kaleidoscope === undefined || graph.asset === undefined || graph.asset === null) return undefined;
        return backend.transactInTheOpenProject([{ operation: "set_node_input_value", comp: graph.asset, node: kaleidoscope.id, input: "spin", value }], "live", null);
      });
  }, A_SHELL_SETS_THE_VALUE_AFTER_MILLISECONDS);
}
