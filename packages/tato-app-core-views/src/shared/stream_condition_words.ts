// What a view says of a stream's condition as the runtime lists it: each diagnostic where it applies, in
// the runtime's words, with what recovers from it.

import type { ProjectStreamsRecovery, StreamCondition, StreamDiagnostic, StreamDiagnosticKind, StreamDiagnosticPlace, StreamDiagnosticRecovery, StreamGraphLink } from "@tatolab/tato-app-view-sdk/studio_readings";

/** A link as a diagnostic names it: the nodes at its ends by name, and their ports. */
export type StreamDiagnosticLink = Extract<StreamDiagnosticPlace, { on: "link" }>;

/** What recovers from a diagnostic: an ask Studio runs on the project, the link it names disconnected, or nothing Studio can do. */
export type StreamDiagnosticAction =
  | { kind: "ask_studio"; recovery: ProjectStreamsRecovery; label: string }
  | { kind: "disconnect_the_link"; label: string; link: StreamDiagnosticLink }
  | { kind: "none" };

/** One diagnostic as a view lists it. */
export interface StreamDiagnosticLine {
  tone: "failure" | "warning";
  /** Its identity among the stream's diagnostics: its kind and place, which a reordered list keeps. */
  key: string;
  /** Where it applies, as the view leads its words with it. */
  lead: string;
  /** The runtime's words, exactly as it gave them. */
  words: string;
  /** What the person does about it, in the view's words. */
  whatRecoversFromIt: string;
  action: StreamDiagnosticAction;
  diagnostic: StreamDiagnostic;
}

/** The diagnostics that leave a stream running as it was: the rest keep it, or a part of it, from running. */
const DIAGNOSTICS_THAT_WARN: ReadonlySet<StreamDiagnosticKind> = new Set(["node_not_ready", "computed_value_not_yet_built", "recorded_by_an_earlier_runtime"]);

const RESTART_THE_PLAYBACK: StreamDiagnosticAction = { kind: "ask_studio", recovery: "restart_the_playback", label: "Restart playback" };
const RELOAD_THE_PROJECT: StreamDiagnosticAction = { kind: "ask_studio", recovery: "reload_the_project", label: "Reload project" };

const NO_ACTION: StreamDiagnosticAction = { kind: "none" };

/** What the person does about a diagnostic whose recovery is `recovery`, in words, and the action that does it at `place`: a link is disconnected only where the place is one. */
const RECOVERY_WORDS_AND_ACTION: Record<StreamDiagnosticRecovery, { words: string; actionAt: (place: StreamDiagnosticPlace) => StreamDiagnosticAction }> = {
  fix_the_code: { words: "Fix the code, then reload the project.", actionAt: () => RELOAD_THE_PROJECT },
  fix_the_dependencies: { words: "Fix the project's Python packages, then reload the project.", actionAt: () => RELOAD_THE_PROJECT },
  fix_the_link: { words: "Disconnect the link, or wire it to ports that take each other.", actionAt: (place) => (place.on === "link" ? { kind: "disconnect_the_link", label: "Disconnect link", link: place } : NO_ACTION) },
  restart_the_playback: { words: "Restart the playback to make it live.", actionAt: () => RESTART_THE_PLAYBACK },
  remove_the_stream: { words: "Remove the stream from the project, or fix what it names.", actionAt: () => NO_ACTION },
  wait_for_the_node: { words: "It clears once the node is ready.", actionAt: () => NO_ACTION },
  change_an_input_the_build_read: { words: "Change an input the build read, or fix the code it names. It builds again from the new value.", actionAt: () => NO_ACTION },
  retry_the_load: { words: "Reload the project to try again.", actionAt: () => RELOAD_THE_PROJECT },
  wait_for_the_start: { words: "It starts again by itself, and at once when you edit the stream.", actionAt: () => NO_ACTION },
};

/** Where `place` is, in words, the stream as a whole named `streamWords`. */
export function diagnosticPlaceWords(place: StreamDiagnosticPlace, streamWords: string): string {
  switch (place.on) {
    case "stream":
      return streamWords;
    case "node":
      return place.node_name;
    case "link":
      return `${place.from_node}.${place.from_port} → ${place.to_node}.${place.to_port}`;
  }
}

/** A diagnostic in words on a row under its stream: the runtime's words, led by its link where it names one. */
export function diagnosticRowWords(diagnostic: StreamDiagnostic, streamWords: string): string {
  return diagnostic.place.on === "link" ? `${diagnosticPlaceWords(diagnostic.place, streamWords)}: ${diagnostic.words}` : diagnostic.words;
}

/** A diagnostic's identity among its stream's: its kind and where it applies. */
function diagnosticKey(diagnostic: StreamDiagnostic): string {
  const { place } = diagnostic;
  switch (place.on) {
    case "stream":
      return `${diagnostic.kind}@stream`;
    case "node":
      return `${diagnostic.kind}@node:${place.node_id}`;
    case "link":
      return `${diagnostic.kind}@link:${place.from_node}.${place.from_port}->${place.to_node}.${place.to_port}`;
  }
}

/** Each diagnostic of `condition` with its key among them: its `diagnosticKey`, and a second of one kind at one place, as two computed values of one node failing, keyed by its count among them. */
export function keyedDiagnostics(condition: StreamCondition | null): { key: string; diagnostic: StreamDiagnostic }[] {
  const countOfEachKey = new Map<string, number>();
  return (condition?.diagnostics ?? []).map((diagnostic) => {
    const key = diagnosticKey(diagnostic);
    const count = (countOfEachKey.get(key) ?? 0) + 1;
    countOfEachKey.set(key, count);
    return { key: count === 1 ? key : `${key}#${count}`, diagnostic };
  });
}

/** Each diagnostic of `condition` as a view lists it, the stream named `streamWords`; none while the runtime lists no condition. */
export function streamDiagnosticLines(condition: StreamCondition | null, streamWords: string): StreamDiagnosticLine[] {
  return keyedDiagnostics(condition).map(({ key, diagnostic }) => {
    const { words, actionAt } = RECOVERY_WORDS_AND_ACTION[diagnostic.recovery];
    return {
      key,
      tone: DIAGNOSTICS_THAT_WARN.has(diagnostic.kind) ? "warning" : "failure",
      lead: `${diagnosticPlaceWords(diagnostic.place, streamWords)}:`,
      words: diagnostic.words,
      whatRecoversFromIt: words,
      action: actionAt(diagnostic.place),
      diagnostic,
    };
  });
}

/** The diagnostic of `diagnostics` that says the most: the first that fails, else the first that warns; `undefined` for none. */
export function theDiagnosticShown(diagnostics: readonly StreamDiagnostic[]): StreamDiagnostic | undefined {
  return diagnostics.find(({ kind }) => !doesTheDiagnosticWarn(kind)) ?? diagnostics.at(0);
}

/** The diagnostics of `condition` at the node named `nodeName`. */
export function diagnosticsAtTheNode(condition: StreamCondition | null, nodeName: string): StreamDiagnostic[] {
  return (condition?.diagnostics ?? []).filter((diagnostic) => diagnostic.place.on === "node" && diagnostic.place.node_name === nodeName);
}

/** The diagnostics of `condition` at `link`, from its source node's port to its target node's. */
export function diagnosticsAtTheLink(condition: StreamCondition | null, link: Pick<StreamGraphLink, "source" | "target">): StreamDiagnostic[] {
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
export function doesTheDiagnosticWarn(kind: StreamDiagnosticKind): boolean {
  return DIAGNOSTICS_THAT_WARN.has(kind);
}
