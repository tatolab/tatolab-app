// A comp's `condition` as `list_open_projects` answers it: its load and health, each read
// into this app's set with a value newer than it read as that set's fallback, and each diagnostic
// with its kind, place, words and recovery.

import type {
  ProjectCondition,
  CompDiagnostic,
  CompDiagnosticKind,
  CompDiagnosticPlace,
  CompDiagnosticRecovery,
  CompHealth,
  CompLoad,
} from "../shared/tatolab_backend_contract.js";
import { everyOneRead, jsonObject, type JsonObjectOnTheWire, requiredArray, requiredObject, requiredText } from "./json_on_the_wire.js";
import { succeeded, type Result } from "./result.js";

// Each set as a record of its values, so a value the contract adds and this app's type names fails to compile until it is here.
const COMP_LOADS: Readonly<Record<CompLoad, true>> = { loading: true, loaded: true, unloading: true, not_loaded: true };
const COMP_HEALTHS: Readonly<Record<CompHealth, true>> = { healthy: true, degraded: true, failed: true };
const COMP_DIAGNOSTIC_KINDS: Readonly<Record<CompDiagnosticKind, true>> = {
  project_venv_not_made: true,
  load_refused: true,
  node_type_not_described: true,
  link_refused: true,
  keeps_crashing_the_runtime: true,
  recorded_by_an_earlier_runtime: true,
  node_raising: true,
  node_not_ready: true,
  link_not_wired: true,
  link_pin_types_differ: true,
  computed_value_not_yet_built: true,
  computed_value_build_failed: true,
  computed_value_build_panicked: true,
  computed_value_comparison_panicked: true,
  node_panicked: true,
  project_clock_not_runnable: true,
  node_start_failed: true,
  node_failed_itself: true,
  helper_process_stopped_answering: true,
  helper_process_keeps_dying: true,
  helper_process_not_restarted: true,
  node_paces_itself_in_a_stepped_clock: true,
  node_setup_refused: true,
  capture_device_access_never_asked_for: true,
  device_stream_format_never_settled: true,
  node_isolation_tier_untrusted: true,
  graph_edits_held_open: true,
  gpu_context_not_made: true,
  project_clock_board_not_made: true,
  graph_compile_failed: true,
  step_coordinator_not_started: true,
  shader_node_in_a_cycle: true,
  project_shutting_down: true,
  device_missing: true,
  device_busy: true,
  device_not_permitted: true,
  device_list_not_read: true,
  device_stream_ended_by_the_runtime: true,
  gpu_lost: true,
  other: true,
};
const COMP_DIAGNOSTIC_RECOVERIES: Readonly<Record<CompDiagnosticRecovery, true>> = {
  fix_the_code: true,
  fix_the_dependencies: true,
  fix_the_link: true,
  remove_the_project: true,
  wait_for_the_node: true,
  change_an_input_the_build_read: true,
  change_an_input: true,
  wait_while_the_runtime_retries: true,
  close_and_open_the_project: true,
  restart_the_runtime: true,
  retry_the_load: true,
  wait_for_the_start: true,
};

/** Whether `spelled` is one of `values`. */
function isOneOf<Value extends string>(values: Readonly<Record<Value, true>>, spelled: string): spelled is Value {
  return Object.hasOwn(values, spelled);
}

/** The text at `key` read into `values`, a value newer than this app read as `fallback`. */
function setValueOnTheWire<Value extends string>(onTheWire: JsonObjectOnTheWire, key: string, values: Readonly<Record<Value, true>>, fallback: Value): Result<Value, string> {
  const spelled = requiredText(onTheWire, key);
  if (!spelled.ok) return spelled;
  return succeeded(isOneOf(values, spelled.value) ? spelled.value : fallback);
}

/** A project's condition as `list_open_projects` renders it under `condition`. */
export function projectConditionOnTheWire(conditionOnTheWire: JsonObjectOnTheWire): Result<ProjectCondition, string> {
  const load = setValueOnTheWire(conditionOnTheWire, "load", COMP_LOADS, "not_loaded");
  if (!load.ok) return load;
  const health = setValueOnTheWire(conditionOnTheWire, "health", COMP_HEALTHS, "failed");
  if (!health.ok) return health;
  const diagnosticsOnTheWire = requiredArray(conditionOnTheWire, "diagnostics");
  if (!diagnosticsOnTheWire.ok) return diagnosticsOnTheWire;
  const diagnostics = everyOneRead(diagnosticsOnTheWire.value, compDiagnosticOnTheWire);
  if (!diagnostics.ok) return diagnostics;
  return succeeded({ load: load.value, health: health.value, diagnostics: diagnostics.value });
}

/** One diagnostic as the condition lists it: its kind, place, words and recovery. */
function compDiagnosticOnTheWire(diagnosticOnTheWire: unknown): Result<CompDiagnostic, string> {
  const diagnostic = jsonObject(diagnosticOnTheWire, "a diagnostic");
  if (!diagnostic.ok) return diagnostic;
  const kind = setValueOnTheWire(diagnostic.value, "kind", COMP_DIAGNOSTIC_KINDS, "other");
  if (!kind.ok) return kind;
  const placeOnTheWire = requiredObject(diagnostic.value, "place");
  if (!placeOnTheWire.ok) return placeOnTheWire;
  const place = compDiagnosticPlaceOnTheWire(placeOnTheWire.value);
  if (!place.ok) return place;
  const words = requiredText(diagnostic.value, "words");
  if (!words.ok) return words;
  const recovery = setValueOnTheWire(diagnostic.value, "recovery", COMP_DIAGNOSTIC_RECOVERIES, "retry_the_load");
  if (!recovery.ok) return recovery;
  return succeeded({ kind: kind.value, place: place.value, words: words.value, recovery: recovery.value });
}

/** Where a diagnostic applies; a place newer than this app reads as the project as a whole. */
function compDiagnosticPlaceOnTheWire(place: JsonObjectOnTheWire): Result<CompDiagnosticPlace, string> {
  const on = requiredText(place, "on");
  if (!on.ok) return on;
  switch (on.value) {
    case "node": {
      const nodeId = requiredText(place, "node_id");
      if (!nodeId.ok) return nodeId;
      const nodeName = requiredText(place, "node_name");
      if (!nodeName.ok) return nodeName;
      return succeeded({ on: "node", node_id: nodeId.value, node_name: nodeName.value });
    }
    case "link": {
      const fromNode = requiredText(place, "from_node");
      if (!fromNode.ok) return fromNode;
      const fromPort = requiredText(place, "from_port");
      if (!fromPort.ok) return fromPort;
      const toNode = requiredText(place, "to_node");
      if (!toNode.ok) return toNode;
      const toPort = requiredText(place, "to_port");
      if (!toPort.ok) return toPort;
      return succeeded({ on: "link", from_node: fromNode.value, from_port: fromPort.value, to_node: toNode.value, to_port: toPort.value });
    }
    default:
      return succeeded({ on: "project" });
  }
}
