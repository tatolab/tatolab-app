import { expect, test } from "vitest";
import type { StreamCondition, StreamDiagnostic } from "@tatolab/tato-app-view-sdk/studio_readings";
import { diagnosticCardWords, diagnosticPlaceWords, streamDiagnosticLines } from "./stream_condition_words";

const CAMERA = { on: "node", node_id: "C1", node_name: "camera" } as const;

const CONDITION: StreamCondition = {
  load: "not_loaded",
  health: "failed",
  diagnostics: [
    { kind: "project_venv_not_made", place: { on: "stream" }, words: "`uv sync` did not make /w/studio/.venv.", recovery: "fix_the_dependencies" },
    { kind: "link_refused", place: { on: "link", from_node: "camera", from_port: "video", to_node: "display", to_port: "video" }, words: "The ports take different frames.", recovery: "fix_the_link" },
    { kind: "node_not_ready", place: { on: "node", node_id: "C1", node_name: "camera" }, words: "Waiting for the camera", recovery: "wait_for_the_node" },
  ],
};

test("each_diagnostic_leads_with_where_it_applies_and_carries_the_action_that_recovers_it", () => {
  expect(streamDiagnosticLines(CONDITION, "Lobby Wall").map(({ tone, lead, words, whatRecoversFromIt, action }) => ({ tone, lead, words, whatRecoversFromIt, action }))).toEqual([
    { tone: "failure", lead: "Lobby Wall: The project's Python environment could not be made.", words: "`uv sync` did not make /w/studio/.venv.", whatRecoversFromIt: "Fix the project's Python packages, then reload the project.", action: { kind: "ask_studio", recovery: "reload_the_project", label: "Reload project" } },
    { tone: "failure", lead: "camera.video → display.video: Refused when the graph was checked, so it is never wired.", words: "The ports take different frames.", whatRecoversFromIt: "Disconnect the link, or wire it to ports that take each other.", action: { kind: "disconnect_the_link", label: "Disconnect link", link: { on: "link", from_node: "camera", from_port: "video", to_node: "display", to_port: "video" } } },
    { tone: "warning", lead: "camera: It is not ready yet.", words: "Waiting for the camera", whatRecoversFromIt: "It clears once the node is ready.", action: { kind: "none" } },
  ]);
});

test("a_stream_the_runtime_lists_no_condition_for_has_no_diagnostics", () => {
  expect(streamDiagnosticLines(null, "Lobby Wall")).toEqual([]);
});

test("a_link_is_disconnected_only_where_the_diagnostic_names_one_and_each_line_is_keyed_by_its_kind_and_place", () => {
  const condition: StreamCondition = { ...CONDITION, diagnostics: [{ kind: "other", place: { on: "stream" }, words: "A newer place.", recovery: "fix_the_link" }, ...CONDITION.diagnostics] };
  const lines = streamDiagnosticLines(condition, "Lobby Wall");
  expect(lines[0]?.action).toEqual({ kind: "none" });
  expect(lines.map((line) => line.key)).toEqual(["other@stream", "project_venv_not_made@stream", "link_refused@link:camera.video->display.video", "node_not_ready@node:C1"]);
});

test("a_computed_value_still_building_warns_and_a_failed_build_fails_saying_to_change_an_input_it_read", () => {
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "computed_value_not_yet_built", place: { on: "node", node_id: "B1", node_name: "blur" }, words: "its computed value kernel is building its first value", recovery: "wait_for_the_node" },
      { kind: "computed_value_build_failed", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "the build of its computed value kernel failed", recovery: "change_an_input_the_build_read" },
      { kind: "computed_value_build_panicked", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "the build of its computed value lut panicked", recovery: "fix_the_code" },
    ],
  };
  expect(streamDiagnosticLines(condition, "Lobby Wall").map(({ tone, lead, whatRecoversFromIt, action }) => ({ tone, lead, whatRecoversFromIt, action }))).toEqual([
    { tone: "warning", lead: "blur: A value it computes is still building. It runs no frame until it has one.", whatRecoversFromIt: "It clears once the node is ready.", action: { kind: "none" } },
    { tone: "failure", lead: "tint: A value it computes failed to build. It runs on the previous value, or no frame without one.", whatRecoversFromIt: "Change an input the build read, or fix the code it names. It builds again from the new value.", action: { kind: "none" } },
    { tone: "failure", lead: "tint: A value it computes crashed while building. It runs on the previous value, or no frame without one.", whatRecoversFromIt: "Fix the code, then reload the project.", action: { kind: "ask_studio", recovery: "reload_the_project", label: "Reload project" } },
  ]);
});

test("a_link_whose_pin_types_differ_fails_and_is_disconnected_from_its_line", () => {
  const link = { on: "link", from_node: "convert", from_port: "audio_out", to_node: "meter", to_port: "audio_in" } as const;
  const condition: StreamCondition = { load: "loaded", health: "degraded", diagnostics: [{ kind: "link_pin_types_differ", place: link, words: "its output carries audio with 1 channel and its input reads audio with 2 channels", recovery: "fix_the_link" }] };
  expect(streamDiagnosticLines(condition, "Lobby Wall")).toMatchObject([{ tone: "failure", lead: "convert.audio_out → meter.audio_in: Its ends no longer carry types that connect, so it carries nothing.", action: { kind: "disconnect_the_link", label: "Disconnect link", link } }]);
});

test("two_diagnostics_of_one_kind_at_one_place_are_keyed_apart", () => {
  const place = { on: "node", node_id: "T1", node_name: "tint" } as const;
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "computed_value_build_failed", place, words: "the build of its computed value kernel failed", recovery: "change_an_input_the_build_read" },
      { kind: "computed_value_build_failed", place, words: "the build of its computed value lut failed", recovery: "change_an_input_the_build_read" },
    ],
  };
  expect(streamDiagnosticLines(condition, "Lobby Wall").map((line) => line.key)).toEqual(["computed_value_build_failed@node:T1", "computed_value_build_failed@node:T1#2"]);
});

test("a_start_the_runtime_retries_by_itself_fails_saying_what_refused_it_and_that_it_is_being_retried_and_offers_no_action", () => {
  const condition: StreamCondition = {
    load: "loaded",
    health: "failed",
    diagnostics: [{ kind: "gpu_context_not_made", place: { on: "stream" }, words: "no GPU answered", recovery: "wait_for_the_start" }],
  };
  expect(streamDiagnosticLines(condition, "Lobby Wall").map(({ tone, lead, words, whatRecoversFromIt, action }) => ({ tone, lead, words, whatRecoversFromIt, action }))).toEqual([
    {
      tone: "failure",
      lead: "Lobby Wall: Its start was refused: no GPU context could be made for it.",
      words: "no GPU answered",
      whatRecoversFromIt: "Being retried: it starts again by itself, and at once when you edit the stream.",
      action: { kind: "none" },
    },
  ]);
});

/** Each kind of node failure and refused start the runtime names apart, at the place it names, with the recovery the runtime gives it. */
const EACH_NEW_KIND: readonly StreamDiagnostic[] = [
  { kind: "node_start_failed", place: CAMERA, words: "start() failed", recovery: "change_an_input" },
  { kind: "node_failed_itself", place: CAMERA, words: "the lens cap is on", recovery: "change_an_input" },
  { kind: "helper_process_stopped_answering", place: CAMERA, words: "no answer in 5 s", recovery: "wait_while_the_runtime_retries" },
  { kind: "helper_process_keeps_dying", place: CAMERA, words: "died 5 times", recovery: "fix_the_code" },
  { kind: "helper_process_not_restarted", place: CAMERA, words: "spawn refused", recovery: "wait_while_the_runtime_retries" },
  { kind: "node_paces_itself_in_a_stepped_clock", place: CAMERA, words: "it paces itself", recovery: "fix_the_code" },
  { kind: "node_setup_refused", place: CAMERA, words: "setup() failed", recovery: "change_an_input" },
  { kind: "capture_device_access_never_asked_for", place: CAMERA, words: "camera", recovery: "close_and_open_the_project" },
  { kind: "device_stream_format_never_settled", place: CAMERA, words: "port video", recovery: "change_an_input" },
  { kind: "node_isolation_tier_untrusted", place: CAMERA, words: "tier untrusted", recovery: "fix_the_code" },
  { kind: "shader_node_in_a_cycle", place: CAMERA, words: "cycle", recovery: "fix_the_link" },
  { kind: "node_panicked", place: CAMERA, words: "index out of bounds", recovery: "fix_the_code" },
  { kind: "device_missing", place: CAMERA, words: "/dev/video0", recovery: "wait_while_the_runtime_retries" },
  { kind: "device_busy", place: CAMERA, words: "/dev/video0", recovery: "wait_while_the_runtime_retries" },
  { kind: "device_not_permitted", place: CAMERA, words: "/dev/video0", recovery: "wait_while_the_runtime_retries" },
  { kind: "device_list_not_read", place: CAMERA, words: "CoreAudio", recovery: "wait_while_the_runtime_retries" },
  { kind: "device_stream_ended_by_the_runtime", place: CAMERA, words: "the capture's converter failed", recovery: "wait_while_the_runtime_retries" },
  { kind: "stream_shutting_down", place: { on: "stream" }, words: "shutting down", recovery: "retry_the_load" },
  { kind: "graph_edits_held_open", place: { on: "stream" }, words: "edits held", recovery: "wait_for_the_start" },
  { kind: "gpu_context_not_made", place: { on: "stream" }, words: "no GPU", recovery: "wait_for_the_start" },
  { kind: "stream_clock_not_runnable", place: { on: "stream" }, words: "clock", recovery: "fix_the_code" },
  { kind: "stream_clock_board_not_made", place: { on: "stream" }, words: "board", recovery: "wait_for_the_start" },
  { kind: "graph_compile_failed", place: { on: "stream" }, words: "compile", recovery: "wait_for_the_start" },
  { kind: "step_coordinator_not_started", place: { on: "stream" }, words: "coordinator", recovery: "wait_for_the_start" },
];

test("each_new_kind_of_node_failure_and_refused_start_leads_with_words_of_its_own_after_where_it_applies_and_keeps_the_runtimes", () => {
  const lines = streamDiagnosticLines({ load: "loaded", health: "degraded", diagnostics: [...EACH_NEW_KIND] }, "Lobby Wall");
  const whatFailed = lines.map(({ lead }) => lead.replace(/^(camera|Lobby Wall): /, ""));
  expect(new Set(whatFailed).size).toBe(EACH_NEW_KIND.length);
  expect(lines.every(({ lead, words, diagnostic }) => lead !== `${diagnosticPlaceWords(diagnostic.place, "Lobby Wall")}:` && words === diagnostic.words)).toBe(true);
  expect(Object.fromEntries(lines.map(({ diagnostic, lead }) => [diagnostic.kind, lead]))).toMatchObject({
    device_busy: "camera: Its device is in use elsewhere.",
    device_stream_ended_by_the_runtime: "camera: The runtime ended its device's stream.",
    node_setup_refused: "camera: Its setup failed.",
    graph_compile_failed: "Lobby Wall: Its start was refused: its graph did not compile.",
  });
});

test("only_a_kind_newer_than_the_window_leads_with_where_it_applies_alone_and_shows_the_runtimes_words_at_once", () => {
  const [line] = streamDiagnosticLines({ load: "loaded", health: "degraded", diagnostics: [{ kind: "other", place: { on: "stream" }, words: "A newer problem.", recovery: "retry_the_load" }] }, "Lobby Wall");
  expect(line).toMatchObject({ lead: "Lobby Wall:", words: "A newer problem.", wordsBehindDetails: false });
  expect(streamDiagnosticLines(CONDITION, "Lobby Wall").every((each) => each.wordsBehindDetails)).toBe(true);
});

test("a_failed_node_says_to_change_an_input_that_the_runtime_is_retrying_it_or_to_close_and_open_the_project", () => {
  const lines = streamDiagnosticLines({ load: "loaded", health: "degraded", diagnostics: [...EACH_NEW_KIND] }, "Lobby Wall");
  const recoveryOf = (kind: StreamDiagnostic["kind"]) => lines.find(({ diagnostic }) => diagnostic.kind === kind);
  expect(recoveryOf("node_setup_refused")).toMatchObject({ tone: "failure", whatRecoversFromIt: "Change an input or a link of the node, or fix its code. The node is made anew while the rest of the stream runs.", action: { kind: "none" } });
  expect(recoveryOf("device_busy")).toMatchObject({ tone: "failure", whatRecoversFromIt: "Being retried: the runtime makes it anew by itself, waiting longer after each failure, while the rest of the stream runs.", action: { kind: "none" } });
  expect(recoveryOf("capture_device_access_never_asked_for")).toMatchObject({ tone: "failure", whatRecoversFromIt: "Close the project and open it again, which asks for the device's access.", action: { kind: "none" } });
});

test("a_recovery_newer_than_this_app_read_as_retrying_the_load_offers_a_reload_of_the_project", () => {
  const [line] = streamDiagnosticLines({ load: "loaded", health: "failed", diagnostics: [{ kind: "other", place: { on: "stream" }, words: "refused", recovery: "retry_the_load" }] }, "Lobby Wall");
  expect(line).toMatchObject({ whatRecoversFromIt: "Reload the project to try again.", action: { kind: "ask_studio", recovery: "reload_the_project", label: "Reload project" } });
});

test("a_node_failure_on_its_card_names_what_failed_says_when_it_is_being_retried_and_keeps_the_runtimes_words", () => {
  const cardWordsOf = (kind: StreamDiagnostic["kind"]) => diagnosticCardWords(EACH_NEW_KIND.find((diagnostic) => diagnostic.kind === kind) ?? expect.unreachable(kind));
  expect(cardWordsOf("device_missing")).toBe("Its device is not attached. Being retried. /dev/video0");
  expect(cardWordsOf("helper_process_stopped_answering")).toBe("Its helper process stopped answering. Being retried. no answer in 5 s");
  expect(cardWordsOf("node_setup_refused")).toBe("Its setup failed. setup() failed");
  expect(diagnosticCardWords({ kind: "computed_value_build_failed", place: CAMERA, words: "the build of its computed value kernel failed", recovery: "change_an_input_the_build_read" })).toBe(
    "A value it computes failed to build. It runs on the previous value, or no frame without one. the build of its computed value kernel failed",
  );
  expect(diagnosticCardWords({ kind: "other", place: CAMERA, words: "a newer problem", recovery: "change_an_input" })).toBe("a newer problem");
});
