import type { ListedComp, ProjectCondition, CompDiagnosticKind, CompDiagnosticRecovery } from "../src/shared/tatolab_backend_contract";
import { MOCK_UV_SYNC_REFUSAL } from "./mock_tatolab_simulation_constants";

/** The recovery the runtime gives a diagnostic of each kind. */
const RECOVERY_OF_EACH_KIND: Record<CompDiagnosticKind, CompDiagnosticRecovery> = {
  project_venv_not_made: "fix_the_dependencies",
  load_refused: "fix_the_code",
  node_type_not_described: "fix_the_code",
  node_raising: "fix_the_code",
  computed_value_build_panicked: "fix_the_code",
  computed_value_comparison_panicked: "fix_the_code",
  link_not_wired: "fix_the_link",
  link_refused: "fix_the_link",
  link_pin_types_differ: "fix_the_link",
  keeps_crashing_the_runtime: "retry_the_load",
  other: "retry_the_load",
  recorded_by_an_earlier_runtime: "remove_the_project",
  node_not_ready: "wait_for_the_node",
  computed_value_not_yet_built: "wait_for_the_node",
  computed_value_build_failed: "change_an_input_the_build_read",
  node_panicked: "fix_the_code",
  project_clock_not_runnable: "fix_the_code",
  node_start_failed: "change_an_input",
  node_failed_itself: "change_an_input",
  helper_process_stopped_answering: "wait_while_the_runtime_retries",
  helper_process_keeps_dying: "fix_the_code",
  helper_process_not_restarted: "wait_while_the_runtime_retries",
  node_paces_itself_in_a_stepped_clock: "fix_the_code",
  node_setup_refused: "change_an_input",
  capture_device_access_never_asked_for: "close_and_open_the_project",
  device_stream_format_never_settled: "change_an_input",
  node_isolation_tier_untrusted: "fix_the_code",
  graph_edits_held_open: "wait_for_the_start",
  gpu_context_not_made: "wait_for_the_start",
  project_clock_board_not_made: "wait_for_the_start",
  graph_compile_failed: "wait_for_the_start",
  step_coordinator_not_started: "wait_for_the_start",
  shader_node_in_a_cycle: "fix_the_link",
  project_shutting_down: "retry_the_load",
  device_missing: "wait_while_the_runtime_retries",
  device_busy: "wait_while_the_runtime_retries",
  device_not_permitted: "wait_while_the_runtime_retries",
  device_list_not_read: "wait_while_the_runtime_retries",
  device_stream_ended_by_the_runtime: "wait_while_the_runtime_retries",
  gpu_lost: "restart_the_runtime",
};

/** What kept a failed comp from running, as the runtime names it: no venv, a record of an earlier runtime, its load refused while it is not loaded, its graph's compile refusing its start while it is. */
function failureKindOf(listing: ListedComp, isLoaded: boolean): CompDiagnosticKind {
  if (listing.failed_because?.includes(MOCK_UV_SYNC_REFUSAL) === true) return "project_venv_not_made";
  if (listing.location === null) return "recorded_by_an_earlier_runtime";
  return isLoaded ? "graph_compile_failed" : "load_refused";
}

/** `listing`'s condition as the mock runtime lists it, from its state and whether the runtime holds it loaded. */
export function mockConditionOf(listing: ListedComp, isLoaded: boolean): ProjectCondition {
  switch (listing.state) {
    case "running":
      return { load: "loaded", health: "healthy", diagnostics: [] };
    case "preparing":
      return { load: "loading", health: "healthy", diagnostics: [] };
    case "closing":
      return { load: "unloading", health: "healthy", diagnostics: [] };
    case "failed": {
      const kind = failureKindOf(listing, isLoaded);
      return {
        load: isLoaded ? "loaded" : "not_loaded",
        health: "failed",
        diagnostics: [{ kind, place: { on: "project" }, words: listing.failed_because ?? "The runtime gives no reason.", recovery: RECOVERY_OF_EACH_KIND[kind] }],
      };
    }
    default:
      return { load: isLoaded ? "loaded" : "not_loaded", health: "healthy", diagnostics: [] };
  }
}
