// What a view says of a project's condition as the runtime lists it: each diagnostic where it applies, in
// the runtime's words, led by the window's own words for what failed where its kind has them, with what
// recovers from it.

import type { ProjectCompsRecovery, ProjectCondition, CompDiagnostic, CompDiagnosticKind, CompDiagnosticPlace, CompDiagnosticRecovery, CompGraphLink } from "@tatolab/tato-app-view-sdk/studio_readings";

/** A link as a diagnostic names it: the nodes at its ends by name, and their ports. */
export type CompDiagnosticLink = Extract<CompDiagnosticPlace, { on: "link" }>;

/** What recovers from a diagnostic: an ask Studio runs on the project, the link it names disconnected, or nothing Studio can do. */
export type ProjectDiagnosticAction =
  | { kind: "ask_studio"; recovery: ProjectCompsRecovery; label: string }
  | { kind: "disconnect_the_link"; label: string; link: CompDiagnosticLink }
  | { kind: "none" };

/** One diagnostic as a view lists it. */
export interface CompDiagnosticLine {
  tone: "failure" | "warning";
  /** Its identity among the project's diagnostics: its kind and place, which a reordered list keeps. */
  key: string;
  /** Where it applies, and what failed in the window's words where its kind has them, as the view leads its words with it. */
  lead: string;
  /** The runtime's words, exactly as it gave them. */
  words: string;
  /** Whether the runtime's words wait behind Details, the lead saying what is wrong in the window's own words. */
  wordsBehindDetails: boolean;
  /** What the person does about it, in the view's words. */
  whatRecoversFromIt: string;
  action: ProjectDiagnosticAction;
  diagnostic: CompDiagnostic;
}

/** The diagnostics that leave a project running as it was: the rest keep it, or a part of it, from running. */
const DIAGNOSTICS_THAT_WARN: ReadonlySet<CompDiagnosticKind> = new Set(["node_not_ready", "computed_value_not_yet_built", "recorded_by_an_earlier_runtime"]);

const RELOAD_THE_PROJECT: ProjectDiagnosticAction = { kind: "ask_studio", recovery: "reload_the_project", label: "Reload project" };

const RESTART_THE_RUNTIME: ProjectDiagnosticAction = { kind: "ask_studio", recovery: "restart_the_runtime", label: "Restart runtime" };

const NO_ACTION: ProjectDiagnosticAction = { kind: "none" };

/** The recoveries the runtime makes by itself, trying again while the rest of the project runs, whose diagnostic clears once the node or the project runs. */
const RECOVERIES_THE_RUNTIME_RETRIES: ReadonlySet<CompDiagnosticRecovery> = new Set(["wait_while_the_runtime_retries", "wait_for_the_start"]);

const RETRY_THE_LOAD = { words: "Reload the project to try again.", actionAt: () => RELOAD_THE_PROJECT };

/** What the person does about a diagnostic whose recovery is `recovery`, in words, and the action that does it at `place`: a link is disconnected only where the place is one. */
const RECOVERY_WORDS_AND_ACTION: Readonly<Record<CompDiagnosticRecovery, { words: string; actionAt: (place: CompDiagnosticPlace) => ProjectDiagnosticAction }>> = {
  fix_the_code: { words: "Fix the code, then reload the project.", actionAt: () => RELOAD_THE_PROJECT },
  fix_the_dependencies: { words: "Fix the project's Python packages, then reload the project.", actionAt: () => RELOAD_THE_PROJECT },
  fix_the_link: { words: "Disconnect the link, or wire it to ports that take each other.", actionAt: (place) => (place.on === "link" ? { kind: "disconnect_the_link", label: "Disconnect link", link: place } : NO_ACTION) },
  remove_the_project: { words: "Remove the project from the project, or fix what it names.", actionAt: () => NO_ACTION },
  wait_for_the_node: { words: "It clears once the node is ready.", actionAt: () => NO_ACTION },
  change_an_input_the_build_read: { words: "Change an input the build read, or fix the code it names. It builds again from the new value.", actionAt: () => NO_ACTION },
  change_an_input: { words: "Change an input or a link of the node, or fix its code. The node is made anew while the rest of the project runs.", actionAt: () => NO_ACTION },
  wait_while_the_runtime_retries: { words: "Being retried: the runtime makes it anew by itself, waiting longer after each failure, while the rest of the project runs.", actionAt: () => NO_ACTION },
  close_and_open_the_project: { words: "Close the project and open it again, which asks for the device's access.", actionAt: () => NO_ACTION },
  restart_the_runtime: { words: "Restart the runtime. Each open project loads again; changing or reloading this one does nothing.", actionAt: () => RESTART_THE_RUNTIME },
  retry_the_load: RETRY_THE_LOAD,
  wait_for_the_start: { words: "Being retried: it starts again by itself, and at once when you edit the comp.", actionAt: () => NO_ACTION },
};

/**
 * What is wrong, in the window's own words, for each kind of problem the runtime names apart; `null` only for `other`, which the
 * runtime's words say alone. Each is one short sentence, so a card's two lines show it ahead of the runtime's words, which the
 * card's hover text holds whole.
 */
const WHAT_IS_WRONG_OF_EACH_KIND: Readonly<Record<Exclude<CompDiagnosticKind, "other">, string> & { other: null }> = {
  node_start_failed: "Its start failed.",
  node_failed_itself: "It reported that it failed.",
  helper_process_stopped_answering: "Its helper process stopped answering.",
  helper_process_keeps_dying: "Its helper process keeps dying.",
  helper_process_not_restarted: "Its helper process did not start again.",
  node_paces_itself_in_a_stepped_clock: "It paces itself, and the project's clock steps.",
  node_setup_refused: "Its setup failed.",
  capture_device_access_never_asked_for: "Its device's access was never asked for.",
  device_stream_format_never_settled: "Its device's format never settled.",
  node_isolation_tier_untrusted: "Its isolation tier gives it no full access.",
  shader_node_in_a_cycle: "It reads its own output through a shader cycle.",
  node_panicked: "It crashed.",
  device_missing: "Its device is not attached.",
  device_busy: "Its device is in use elsewhere.",
  device_not_permitted: "It is not allowed to open its device.",
  device_list_not_read: "The system could not list its devices.",
  device_stream_ended_by_the_runtime: "The runtime ended its device's stream.",
  gpu_lost: "The GPU was lost.",
  project_shutting_down: "Its start was refused: the project was shutting down.",
  graph_edits_held_open: "Its start was refused: edits of its graph were held open.",
  gpu_context_not_made: "Its start was refused: no GPU context could be made for it.",
  project_clock_not_runnable: "Its start was refused: its clock is not one this runtime runs.",
  project_clock_board_not_made: "Its start was refused: its clock could not be shared with its helpers.",
  graph_compile_failed: "Its start was refused: its graph did not compile.",
  step_coordinator_not_started: "Its start was refused: its clock's stepping did not start.",
  project_venv_not_made: "The project's Python environment could not be made.",
  load_refused: "The project did not load.",
  node_type_not_described: "Its node type is not in the project's code.",
  link_refused: "Refused when the graph was checked.",
  keeps_crashing_the_runtime: "It crashed the runtime too often in a row.",
  recorded_by_an_earlier_runtime: "Recorded in a form this runtime cannot load.",
  node_raising: "Its code keeps raising an error.",
  node_not_ready: "It is not ready yet.",
  link_not_wired: "Could not be wired.",
  link_pin_types_differ: "Its ends' types no longer connect.",
  computed_value_not_yet_built: "A value it computes is still building.",
  computed_value_build_failed: "A value it computes failed to build.",
  computed_value_build_panicked: "A value it computes crashed while building.",
  computed_value_comparison_panicked: "Checking a new value it computed crashed.",
  other: null,
};

/**
 * What a node or link does meanwhile, for the kinds the runtime's contract says it of, said after what is wrong where there is room:
 * on a bar and a link's hover text, not on a card. A computed value that failed leaves the node on its previous value, or running no
 * frame while it has none; the runtime says which only in its words.
 */
const WHAT_IT_DOES_MEANWHILE_OF_EACH_KIND: Readonly<Partial<Record<CompDiagnosticKind, string>>> = {
  node_type_not_described: "It runs nothing.",
  link_refused: "It is never wired.",
  link_not_wired: "Nothing flows through it.",
  link_pin_types_differ: "It carries nothing.",
  computed_value_not_yet_built: "It runs no frame until it has one.",
  computed_value_build_failed: "It runs on the previous value, or no frame without one.",
  computed_value_build_panicked: "It runs on the previous value, or no frame without one.",
  computed_value_comparison_panicked: "It runs on the previous value, or no frame without one.",
};

/** The kinds that say why a node itself failed, whose words a failed node's card shows ahead of the node's own error. */
const KINDS_THAT_SAY_WHY_THE_NODE_FAILED: ReadonlySet<CompDiagnosticKind> = new Set([
  "node_start_failed", "node_failed_itself", "helper_process_stopped_answering", "helper_process_keeps_dying", "helper_process_not_restarted", "node_paces_itself_in_a_stepped_clock",
  "node_setup_refused", "capture_device_access_never_asked_for", "device_stream_format_never_settled", "node_isolation_tier_untrusted", "shader_node_in_a_cycle", "node_panicked",
  "device_missing", "device_busy", "device_not_permitted", "device_list_not_read", "device_stream_ended_by_the_runtime", "gpu_lost", "project_shutting_down", "graph_edits_held_open",
  "gpu_context_not_made", "project_clock_not_runnable", "project_clock_board_not_made", "graph_compile_failed", "step_coordinator_not_started",
]);

/** Whether a diagnostic of `kind` says why its node itself failed, so a failed node's card shows it in place of the node's own error. */
export function doesTheDiagnosticSayWhyTheNodeFailed(kind: CompDiagnosticKind): boolean {
  return KINDS_THAT_SAY_WHY_THE_NODE_FAILED.has(kind);
}

/** What is wrong with a diagnostic of `kind` in the window's own words, with what it does meanwhile where the runtime's contract says; `null` for one the runtime's words say alone. */
export function whatTheWindowSaysIsWrong(kind: CompDiagnosticKind): string | null {
  const whatIsWrong = WHAT_IS_WRONG_OF_EACH_KIND[kind];
  if (whatIsWrong === null) return null;
  const meanwhile = WHAT_IT_DOES_MEANWHILE_OF_EACH_KIND[kind];
  return meanwhile === undefined ? whatIsWrong : `${whatIsWrong} ${meanwhile}`;
}

/** A diagnostic in words on the card of what it names: what is wrong in the window's short words, that the runtime is retrying it, then the runtime's words. */
export function diagnosticCardWords(diagnostic: CompDiagnostic): string {
  const retried = RECOVERIES_THE_RUNTIME_RETRIES.has(diagnostic.recovery) ? "Being retried." : null;
  return [WHAT_IS_WRONG_OF_EACH_KIND[diagnostic.kind], retried, diagnostic.words].filter((words) => words !== null).join(" ");
}

/** Where `place` is, in words, the project as a whole named `compWords`. */
export function diagnosticPlaceWords(place: CompDiagnosticPlace, compWords: string): string {
  switch (place.on) {
    case "project":
      return compWords;
    case "node":
      return place.node_name;
    case "link":
      return `${place.from_node}.${place.from_port} → ${place.to_node}.${place.to_port}`;
  }
}

/** A diagnostic in words on a row under its project: the runtime's words, led by its link where it names one. */
export function diagnosticRowWords(diagnostic: CompDiagnostic, compWords: string): string {
  return diagnostic.place.on === "link" ? `${diagnosticPlaceWords(diagnostic.place, compWords)}: ${diagnostic.words}` : diagnostic.words;
}

/** A diagnostic's identity among its project's: its kind and where it applies. */
function diagnosticKey(diagnostic: CompDiagnostic): string {
  const { place } = diagnostic;
  switch (place.on) {
    case "project":
      return `${diagnostic.kind}@project`;
    case "node":
      return `${diagnostic.kind}@node:${place.node_id}`;
    case "link":
      return `${diagnostic.kind}@link:${place.from_node}.${place.from_port}->${place.to_node}.${place.to_port}`;
  }
}

/** Each diagnostic of `condition` with its key among them: its `diagnosticKey`, and a second of one kind at one place, as two computed values of one node failing, keyed by its count among them. */
export function keyedDiagnostics(condition: ProjectCondition | null): { key: string; diagnostic: CompDiagnostic }[] {
  const countOfEachKey = new Map<string, number>();
  return (condition?.diagnostics ?? []).map((diagnostic) => {
    const key = diagnosticKey(diagnostic);
    const count = (countOfEachKey.get(key) ?? 0) + 1;
    countOfEachKey.set(key, count);
    return { key: count === 1 ? key : `${key}#${count}`, diagnostic };
  });
}

/** Each diagnostic of `condition` as a view lists it, the project named `compWords`; none while the runtime lists no condition. */
export function compDiagnosticLines(condition: ProjectCondition | null, compWords: string): CompDiagnosticLine[] {
  return keyedDiagnostics(condition).map(({ key, diagnostic }) => {
    const { words, actionAt } = RECOVERY_WORDS_AND_ACTION[diagnostic.recovery];
    return {
      key,
      tone: DIAGNOSTICS_THAT_WARN.has(diagnostic.kind) ? "warning" : "failure",
      lead: [`${diagnosticPlaceWords(diagnostic.place, compWords)}:`, whatTheWindowSaysIsWrong(diagnostic.kind)].filter((words) => words !== null).join(" "),
      words: diagnostic.words,
      wordsBehindDetails: whatTheWindowSaysIsWrong(diagnostic.kind) !== null,
      whatRecoversFromIt: words,
      action: actionAt(diagnostic.place),
      diagnostic,
    };
  });
}

/** The diagnostic of `diagnostics` that says the most: the first that fails, else the first that warns; `undefined` for none. */
export function theDiagnosticShown(diagnostics: readonly CompDiagnostic[]): CompDiagnostic | undefined {
  return diagnostics.find(({ kind }) => !doesTheDiagnosticWarn(kind)) ?? diagnostics.at(0);
}

/** The diagnostics of `condition` at the node named `nodeName`. */
export function diagnosticsAtTheNode(condition: ProjectCondition | null, nodeName: string): CompDiagnostic[] {
  return (condition?.diagnostics ?? []).filter((diagnostic) => diagnostic.place.on === "node" && diagnostic.place.node_name === nodeName);
}

/** The diagnostics of `condition` at `link`, from its source node's port to its target node's. */
export function diagnosticsAtTheLink(condition: ProjectCondition | null, link: Pick<CompGraphLink, "source" | "target">): CompDiagnostic[] {
  return (condition?.diagnostics ?? []).filter(
    (diagnostic) =>
      diagnostic.place.on === "link" &&
      diagnostic.place.from_node === link.source.node &&
      diagnostic.place.from_port === link.source.port &&
      diagnostic.place.to_node === link.target.node &&
      diagnostic.place.to_port === link.target.port,
  );
}

/** Whether a diagnostic of `kind` warns, leaving what it is at running as it was. */
export function doesTheDiagnosticWarn(kind: CompDiagnosticKind): boolean {
  return DIAGNOSTICS_THAT_WARN.has(kind);
}
