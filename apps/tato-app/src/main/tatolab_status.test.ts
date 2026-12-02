import { expect, test } from "vitest";
import type { ListedStream, RuntimeState, StreamCondition, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { trayStatus } from "./tatolab_status.js";

/** The tray's lines for `status`: each open project's name and status, or the one line. */
function trayStatusLines(status: TatolabStatus): string[] {
  const shown = trayStatus(status);
  return shown.kind === "line" ? [shown.line] : shown.openProjects.map((openProject) => `${openProject.name} · ${openProject.status}`);
}

function aListedStream(projectFolder: string, state: string, load: StreamCondition["load"] | null): ListedStream {
  return {
    stream: `${state}-main-3d9f01`,
    display_name: "main",
    location: { project_directory: projectFolder, project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", stream_asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" },
    state,
    node_count: load === "not_loaded" ? null : 2,
    failed_because: state === "failed" ? "its venv was not made" : null,
    capture_devices_whose_access_was_never_asked_for: [],
    condition: load === null ? null : { load, playback: state === "running" ? "playing" : "stopped", health: state === "failed" ? "failed" : "healthy", diagnostics: [] },
    action: null,
    step: null,
  };
}

function statusWith(runtimeState: RuntimeState, streams: ListedStream[] | null): TatolabStatus {
  return {
    app_version: "0.45.0",
    app_build: null,
    platform: "macos",
    runtime_state: runtimeState,
    runtime_not_running_because: runtimeState === "not_running" ? "The runtime stopped: it exited with status 1. Tato Studio starts it again shortly." : null,
    runtime_of_another_age: null,
    machine_name: null,
    streams,
    streams_not_listed_because: null,
    command_line_tool_link: { kind: "linked", path: "/Users/someone/.local/bin/tatolab" },
    project_venv_syncs_under_way: [],
    project_venv_syncs_just_ended: [],
    project_stream_action_failures: [],
    app_update: { kind: "not_checked" },
    app_update_channel: "stable",
    app_update_announcement: null,
    local_api_socket: "/tmp/streamlib-501/local-api.sock",
    stream_failure_notifications: { enabled: true, shown_by_this_desktop: true },
    developer_mode: false,
    open_at_login: { kind: "off" },
    command_line_tool_version: { kind: "read", version: "0.55.2" },
    studio_warnings: [],
  };
}

test("the_tray_names_no_project_while_the_runtime_holds_only_closed_ones", () => {
  const closedOnes = [aListedStream("/projects/Camera check", "closed", "not_loaded"), aListedStream("/projects/Lower third", "closed", "not_loaded")];
  expect(trayStatusLines(statusWith("running", closedOnes))).toEqual(["No project open"]);
  expect(trayStatusLines(statusWith("running", []))).toEqual(["No project open"]);
  expect(trayStatusLines(statusWith("running", null))).toEqual(["No project open"]);
});

test("a_failed_stream_left_unloaded_reads_as_no_project_open", () => {
  expect(trayStatusLines(statusWith("running", [aListedStream("/projects/Camera display", "failed", "not_loaded")]))).toEqual(["No project open"]);
});

test("the_tray_reads_each_open_project_loading_running_or_failed_and_never_paused_or_stopped", () => {
  const streams = [
    aListedStream("/projects/Camera check", "running", "loaded"),
    aListedStream("/projects/Opening", "preparing", "loading"),
    aListedStream("/projects/Camera display", "failed", "loaded"),
    aListedStream("/projects/Lower third", "stopped", "loaded"),
    aListedStream("/projects/Held", "paused", "loaded"),
    aListedStream("/projects/Halftone", "closed", "not_loaded"),
  ];
  const lines = trayStatusLines(statusWith("running", streams));
  expect(lines).toEqual(["Camera check · Running", "Opening · Loading", "Camera display · Failed", "Lower third · Running", "Held · Running"]);
  expect(lines.join("\n")).not.toMatch(/Paused|Stopped|Playing|plays/);
});

test("a_runtime_that_lists_no_condition_holds_open_every_stream_not_closed", () => {
  const streams = [aListedStream("/projects/Camera check", "running", null), aListedStream("/projects/Halftone", "closed", null)];
  expect(trayStatusLines(statusWith("running", streams))).toEqual(["Camera check · Running"]);
});

test("the_tray_names_the_runtime_state_while_it_does_not_answer", () => {
  expect(trayStatusLines(statusWith("starting", null))).toEqual(["Starting…"]);
  expect(trayStatusLines(statusWith("not_running", null))).toEqual(["Runtime stopped"]);
});
