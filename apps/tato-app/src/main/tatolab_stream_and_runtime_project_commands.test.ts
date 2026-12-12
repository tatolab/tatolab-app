import { mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { controlOperationResponseOfTheRecordedToolResponse, httpResponse, controlOperationResultResponse, controlWebSocketUpgradeRefusedWithWords, runtimeDescribedResponse } from "./fake_local_api_server.js";
import { PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { cleanUpTheFakesTheLastTestMade, commandHandlersOver, FROM_THE_PROJECTS_WINDOW, cleanUps, recordedListingAnswers, recordedResponseBody, sharedStateOverFakes, RECORDED_PATTERN_PROJECT, RECORDED_PATTERN_RELOAD_ACTION, RECORDED_LOBBY_PROJECT, RECORDED_LOBBY_OPEN_ACTION, THE_RUNTIME_READS_EACH_PROJECT_AS_HALLWAYS } from "./tatolab_commands_test_support.js";

afterEach(cleanUpTheFakesTheLastTestMade);

test("removing a project queues on the runtime, then observes again whether it queued or was refused", async () => {
  const doorways = "/home/jonathan-fontanez/scratch/app176/projects/doorways";
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      ...(await recordedListingAnswers("local-api-list-open-projects-tool-result-of-a-running-a-closed-and-a-failed-stream.json")),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-remove-project-answer-for-the-project-doorways.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-remove-project-refusal-for-a-project-the-runtime-holds-no-stream-of.json")),
    ],
    "linux"
  );
  const commandHandlers = commandHandlersOver(sharedState);
  await sharedState.statusPublisher.refreshAndPublish();
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");

  expect(await commandHandlers.remove_project({ project_directory: doorways }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(refreshRequests).toHaveBeenCalledTimes(1);
  const refusal = await commandHandlers.remove_project({ project_directory: doorways }, FROM_THE_PROJECTS_WINDOW);
  expect(!refusal.ok && refusal.refusal).toContain("this runtime holds no stream of the project in /tmp/tatolab-proof-projects/doorways");
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(sharedState.localApiControlOperationCallsReceived().filter(([method]) => method === "remove_project")).toEqual([
    ["remove_project", { project_directory: doorways }],
    ["remove_project", { project_directory: doorways }],
  ]);
});

test("each queued action answers the window null, and a missing argument or a project the runtime does not list is refused in the command's words", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      ...(await recordedListingAnswers("local-api-list-open-projects-tool-result-of-a-running-a-closed-and-a-failed-stream.json")),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-remove-project-answer-for-the-project-doorways.json")),
    ],
    "linux"
  );
  const commandHandlers = commandHandlersOver(sharedState);
  expect(await commandHandlers.remove_project({ project_directory: "/home/jonathan-fontanez/scratch/app176/projects/doorways" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime lists no stream from /home/jonathan-fontanez/scratch/app176/projects/doorways.",
  });
  await sharedState.statusPublisher.refreshAndPublish();

  expect(await commandHandlers.remove_project({ project_directory: "/home/jonathan-fontanez/scratch/app176/projects/doorways" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.remove_project({ stream: "pattern-main-d76f70" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: 'remove_project: Missing key\n  at ["project_directory"]',
  });
  expect(await commandHandlers.remove_project({ project_directory: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "The runtime lists no stream from /etc." });
  expect(await commandHandlers.read_project_log_records({ project_directory: "/etc", project_id: null, action: null, after: null, until: null }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime lists no stream from /etc.",
  });
  expect(await commandHandlers.list_node_types({ project_directory: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "The runtime lists no stream from /etc." });
  expect(await commandHandlers.follow_project_log_records({ project_directory: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "The runtime lists no stream from /etc." });
  expect(await commandHandlers.follow_project_log_records({ project_directory: "/home/jonathan-fontanez/scratch/app176/projects/doorways" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "Only a studio window or a popped-out view follows a project's log.",
  });
  expect(await commandHandlers.list_node_types({}, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: 'list_node_types: Missing key\n  at ["project_directory"]' });
});

test("reloading a project the runtime lists open queues reload_project, one it lists closed open_project, from scratch when asked, each answering the action and observing again; one it does not list is refused", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      ...(await recordedListingAnswers("local-api-list-open-projects-tool-result-of-a-running-a-failed-and-a-closed-project.json")),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-reload-project-answer-for-the-open-project-pattern.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-open-project-answer-for-the-closed-project-lobby.json")),
    ],
    "linux"
  );
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");
  const commandHandlers = commandHandlersOver(sharedState);
  await sharedState.statusPublisher.refreshAndPublish();
  const projectLoadsQueued = () => sharedState.localApiControlOperationCallsReceived().filter(([method]) => method === "reload_project" || method === "open_project");

  expect(JSON.stringify(await commandHandlers.reload_project({ project_directory: RECORDED_PATTERN_PROJECT, from_scratch: false }, FROM_THE_PROJECTS_WINDOW))).toBe(
    `{"ok":true,"value":{"action":"${RECORDED_PATTERN_RELOAD_ACTION}","project_directory":"${RECORDED_PATTERN_PROJECT}"}}`,
  );
  expect(projectLoadsQueued()).toEqual([["reload_project", { project_directory: RECORDED_PATTERN_PROJECT }]]);
  expect(JSON.stringify(await commandHandlers.reload_project({ project_directory: RECORDED_LOBBY_PROJECT, from_scratch: true }, FROM_THE_PROJECTS_WINDOW))).toBe(
    `{"ok":true,"value":{"action":"${RECORDED_LOBBY_OPEN_ACTION}","project_directory":"${RECORDED_LOBBY_PROJECT}"}}`,
  );
  expect(projectLoadsQueued()).toEqual([
    ["reload_project", { project_directory: RECORDED_PATTERN_PROJECT }],
    ["open_project", { project_directory: RECORDED_LOBBY_PROJECT, from_scratch: true, remove_unrecorded_import_folders: false }],
  ]);
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(await commandHandlers.reload_project({ project_directory: "/etc", from_scratch: false }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "The runtime lists no stream from /etc." });
  expect(await commandHandlers.reload_project({ folder: "/tmp/tatolab-proof-projects/doorways", from_scratch: false }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: 'reload_project: Missing key\n  at ["project_directory"]',
  });
  expect(await commandHandlers.reload_project({ project_directory: RECORDED_PATTERN_PROJECT }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: 'reload_project: Missing key\n  at ["from_scratch"]',
  });
});

test("renaming a stream sets the display name of the stream asset the runtime lists for it, then observes again whether it renamed or refused", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      ...(await recordedListingAnswers("local-api-list-open-projects-tool-result-of-hallways-running.json")),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-set-comp-display-name-answer-for-the-main-stream-of-hallways-renamed-heat-map.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-set-comp-display-name-refusal-for-a-display-name-that-shows-nothing.json")),
    ],
    "macos"
  );
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");
  const commandHandlers = commandHandlersOver(sharedState);
  await sharedState.statusPublisher.refreshAndPublish();

  expect(JSON.stringify(await commandHandlers.rename_stream({ stream: "666895f1-e258-4587-8c62-ed07c0cc70db", display_name: "Heat map" }, FROM_THE_PROJECTS_WINDOW))).toBe('{"ok":true,"value":null}');
  expect(await commandHandlers.rename_stream({ stream: "666895f1-e258-4587-8c62-ed07c0cc70db", display_name: "   " }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: `set_comp_display_name failed: "   " cannot be a comp's display name: it shows nothing`,
  });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(sharedState.localApiControlOperationCallsReceived().filter(([toolName]) => toolName === "set_comp_display_name")).toEqual([
    ["set_comp_display_name", { project_directory: "/private/tmp/tatolab-proof-projects/hallways", comp: "666895f1-e258-4587-8c62-ed07c0cc70db", display_name: "Heat map", author: { kind: "person", name: "sam" } }],
    ["set_comp_display_name", { project_directory: "/private/tmp/tatolab-proof-projects/hallways", comp: "666895f1-e258-4587-8c62-ed07c0cc70db", display_name: "   ", author: { kind: "person", name: "sam" } }],
  ]);
  expect(await commandHandlers.rename_stream({ stream: "doorways-main-0b1c2d", display_name: "Heat map" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not list doorways-main-0b1c2d, so Tato Studio has no stream to rename.",
  });
  expect(await commandHandlers.rename_stream({ stream: "666895f1-e258-4587-8c62-ed07c0cc70db" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: 'rename_stream: Missing key\n  at ["display_name"]',
  });
});

test("opening_a_streams_project_opens_the_folder_the_runtime_last_listed_for_it_and_never_a_path_from_the_window", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      controlOperationResultResponse({
        projects: [
          {
            project_id: "main-project-9e44b1",
            display_name: "main",
            location: { project_directory: "/Users/jonathanf/streams/main", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55" },
            state: "running",
            node_count: 4,
            failed_because: null,
            capture_devices_whose_access_was_never_asked_for: [],
            time_held: false,
            action: null,
            step: null,
          },
        ],
      }),
      controlOperationResultResponse({
        project_directory: "/Users/jonathanf/streams/main",
        project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55",
        comps: [{ asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68", name: "main", display_name: "main", path: "comps/main.comp.json", top_level: true }],
      }),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1"),
    ],
    "macos",
    ["/Users/jonathanf/streams/main", "/Users/jonathanf/streams/main/.streamlib/logs"],
  );
  const commandHandlers = commandHandlersOver(sharedState);
  expect(await commandHandlers.open_stream_project_folder({ stream: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not list 7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68, so Tato Studio has no project folder to open.",
  });
  await sharedState.statusPublisher.refreshAndPublish();

  expect(await commandHandlers.open_stream_project_folder({ stream: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68", project_directory: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.open_stream_project_folder({ stream: "main" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not list main, so Tato Studio has no project folder to open.",
  });
  expect(await commandHandlers.open_terminal_at_stream_project({ stream: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.open_terminal_at_stream_project({ stream: "other" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not list other, so Tato Studio has no project folder to open.",
  });
  expect(await commandHandlers.open_terminal_at_stream_project({}, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: expect.stringMatching(/^open_terminal_at_stream_project: /),
  });

  expect(await commandHandlers.open_stream_log_folder({ stream: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.open_stream_log_folder({}, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: expect.stringMatching(/^open_stream_log_folder: /),
  });

  expect(sharedState.foldersShownInTheFileManager).toEqual(["/Users/jonathanf/streams/main", "/Users/jonathanf/streams/main/.streamlib/logs"]);
  expect(sharedState.terminal.openedInFolders).toEqual(["/Users/jonathanf/streams/main"]);
});

/** The window's `ProjectCreationQueued`, `ProjectStreamActionQueued` and `StreamActionFollowed` read exactly this JSON. */
test("adding a project answers the window in the contract's shape, from the chosen folder to the action queued and followed", async () => {
  const projectFolder = await realpath(await mkdtemp(path.join(os.tmpdir(), "tl-app-project-")));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  const sharedState = await sharedStateOverFakes(
    [
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-open-project-answer-for-the-closed-project-lobby.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-create-project-answer-with-no-folder-drawn-kind-butte.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-describe-project-action-of-the-create-of-kind-butte-starting.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-describe-project-action-refusal-for-an-action-not-held.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-control-refusal-for-an-operation-this-runtime-does-not-serve.json")),
      httpResponse("503 Service Unavailable", "text/plain", "starting"),
    ],
    "macos",
    [projectFolder],
    projectFolder,
  );
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");
  const commandHandlers = commandHandlersOver(sharedState);

  expect(JSON.stringify(await commandHandlers.choose_stream_project_folder({ chosen_for: "project_to_open" }, FROM_THE_PROJECTS_WINDOW))).toBe(`{"ok":true,"value":${JSON.stringify(projectFolder)}}`);
  expect(JSON.stringify(await commandHandlers.open_stream_project({ folder: projectFolder }, FROM_THE_PROJECTS_WINDOW))).toBe(
    '{"ok":true,"value":{"action":"Rhrb4oumhnnzujbb137ivd7ah-8","project_directory":"/tmp/tatolab-proof-projects/lobby"}}',
  );
  expect(JSON.stringify(await commandHandlers.create_stream_project({ folder: null }, FROM_THE_PROJECTS_WINDOW))).toBe(
    '{"ok":true,"value":{"action":"Rj12j3eujz3zn0dposliv79k9-7","project_id":"kind-butte-main-e51c2f","project_directory":"/tmp/tatolab-proof/streams/kind-butte"}}',
  );
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(await commandHandlers.describe_project_action({ action: "Rj12j3eujz3zn0dposliv79k9-7" }, FROM_THE_PROJECTS_WINDOW))).toBe(
    '{"ok":true,"value":{"kind":"described","description":{"action":"Rj12j3eujz3zn0dposliv79k9-7","project_directory":"/tmp/tatolab-proof/streams/kind-butte",' +
      '"kind":"load","state":"in_progress","step":"starting","projects":[{"project_id":"kind-butte-main-e51c2f","display_name":"main","state":null}],"failed_because":null,"venv_sync":null}}}',
  );
  expect(await commandHandlers.describe_project_action({ action: "Rj12j3eujz3zn0dposliv79k9-999" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: true,
    value: {
      kind: "not_held",
      words:
        "Invalid configuration: the stream action `Rj12j3eujz3zn0dposliv79k9-999` is not held: this runtime never queued it, or it is older than the last 64 finished actions of its project; its records stay in the project's log",
    },
  });
  expect(await commandHandlers.describe_project_action({ action: "Rj12j3eujz3zn0dposliv79k9-7" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "the runtime refused `describe_project_action`: the runtime serves no operation named `describe_runtime_of_a_later_runtime`",
  });
  const unanswered = await commandHandlers.describe_project_action({ action: "Rj12j3eujz3zn0dposliv79k9-7" }, FROM_THE_PROJECTS_WINDOW);
  expect(unanswered.ok).toBe(false);
  expect(sharedState.localApiControlOperationCallsReceived().filter(([method]) => method === "describe_project_action")).toEqual([
    ["describe_project_action", { action: "Rj12j3eujz3zn0dposliv79k9-7" }],
    ["describe_project_action", { action: "Rj12j3eujz3zn0dposliv79k9-999" }],
    ["describe_project_action", { action: "Rj12j3eujz3zn0dposliv79k9-7" }],
    ["describe_project_action", { action: "Rj12j3eujz3zn0dposliv79k9-7" }],
  ]);
});

/** The window's `StreamActionCancelAnswer` reads exactly this JSON. */
test("cancel_project_action answers the window in the contract's shape, asks for a status round, and carries a declined cancel in the runtime's words", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-cancel-project-action-answer-for-a-run-of-slowpoke-making-the-venv-in-progress.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-cancel-project-action-refusal-for-a-running-stop-of-doorways-front-door.json")),
    ],
    "linux",
  );
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");
  const commandHandlers = commandHandlersOver(sharedState);

  expect(JSON.stringify(await commandHandlers.cancel_project_action({ action: "Ra19ljkh20wimdvgya5udt9v1-9" }, FROM_THE_PROJECTS_WINDOW))).toBe(
    '{"ok":true,"value":{"action":"Ra19ljkh20wimdvgya5udt9v1-9","state":"in_progress"}}',
  );
  expect(await commandHandlers.cancel_project_action({ action: "Ra19ljkh20wimdvgya5udt9v1-13" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "Invalid configuration: the stream action `Ra19ljkh20wimdvgya5udt9v1-13` is a running stop, which has begun unloading its streams and cannot be cut short; it ends done",
  });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(await commandHandlers.cancel_project_action({}, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: 'cancel_project_action: Missing key\n  at ["action"]' });
});

test("the commands that add a project read their arguments as the window sends them, and refuse anything else", async () => {
  const commandHandlers = commandHandlersOver(await sharedStateOverFakes([], "linux"));
  expect(await commandHandlers.choose_stream_project_folder({ chosen_for: "anything" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: expect.stringMatching(/^choose_stream_project_folder: /),
  });
  expect(await commandHandlers.choose_stream_project_folder({ chosen_for: "project_to_open" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.create_stream_project({ folder: 7 }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: expect.stringMatching(/^create_stream_project: /),
  });
  expect(await commandHandlers.create_stream_project({ folder: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "Tato Studio acts only on a folder chosen in its window. Choose /etc again." });
  expect(await commandHandlers.open_stream_project({ folder: null }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: expect.stringMatching(/^open_stream_project: /) });
  expect(await commandHandlers.describe_project_action({}, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: 'describe_project_action: Missing key\n  at ["action"]' });
});

test("deleting_a_stream_deletes_the_stream_asset_the_runtime_last_listed_for_it_by_the_person_editing_and_a_refusal_is_the_runtimes_own_words", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      httpResponse("200 OK", "text/plain", "ok"),
      ...(await recordedListingAnswers("local-api-list-open-projects-tool-result-of-lobby-with-its-new-stream-preview.json")),
      controlWebSocketUpgradeRefusedWithWords(),
      runtimeDescribedResponse("0.69.84+test.1", { machine: "sams-laptop" }),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-delete-comp-answer-for-preview-of-lobby.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-delete-comp-refusal-for-a-stream-asset-the-project-no-longer-holds.json")),
    ],
    "linux",
  );
  const commandHandlers = commandHandlersOver(sharedState);
  await sharedState.statusPublisher.refreshAndPublish();
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");

  expect(await commandHandlers.delete_comp({ stream: "38766917-e6ed-443f-bad5-6d70eff6efac" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(refreshRequests).toHaveBeenCalledTimes(1);
  expect(await commandHandlers.delete_comp({ stream: "38766917-e6ed-443f-bad5-6d70eff6efac" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "delete_comp failed: the project holds no stream asset 38766917-e6ed-443f-bad5-6d70eff6efac",
  });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(sharedState.localApiControlOperationCallsReceived().filter(([toolName]) => toolName === "delete_comp")[0]).toEqual([
    "delete_comp",
    { project_directory: "/root/streams/lobby", comp: "38766917-e6ed-443f-bad5-6d70eff6efac", author: { kind: "person", name: "sam" } },
  ]);
  expect(await commandHandlers.delete_comp({ stream: "doorways-main-0b1c2d" }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not list doorways-main-0b1c2d, so Tato Studio has no stream to delete.",
  });
  expect(await commandHandlers.delete_comp({}, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: 'delete_comp: Missing key\n  at ["stream"]' });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
});

/** The window's `StreamAssetCreated` reads exactly this JSON. */
test("creating_a_stream_in_the_open_project_places_its_graph_document_in_streams_under_a_name_no_file_holds_by_the_person_editing_and_answers_its_stream_asset", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      controlOperationResultResponse({ files: [{ path: "comps/main.comp.json", byte_len: 287 }, { path: "comps/Preview.comp.json", byte_len: 64 }] }),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-create-comp-answer-for-preview-in-lobby-loading-it.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-project-files-tool-result-of-lobby-under-comps.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-create-comp-refusal-for-a-display-name-that-shows-nothing.json")),
    ],
    "linux",
  );
  const projectFolder = await mkdtemp(path.join(os.tmpdir(), "lobby-"));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  await sharedState.appWindows.openTheProjectInItsStudioWindow(projectFolder);
  const fromTheStudioWindow = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 };
  const refreshRequests = vi.spyOn(sharedState.statusPublisher, "requestRefresh");
  const commandHandlers = commandHandlersOver(sharedState);

  expect(JSON.stringify(await commandHandlers.create_stream_in_the_open_project({ display_name: "Preview" }, fromTheStudioWindow))).toBe(
    '{"ok":true,"value":{"stream_asset":"38766917-e6ed-443f-bad5-6d70eff6efac"}}',
  );
  expect(await commandHandlers.create_stream_in_the_open_project({ display_name: "   " }, fromTheStudioWindow)).toEqual({
    ok: false,
    refusal: `create_comp failed: "   " cannot be a comp's display name: it shows nothing`,
  });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
  expect(sharedState.localApiControlOperationCallsReceived().slice(0, 2)).toEqual([
    ["list_project_files", { project_directory: projectFolder, under: "comps" }],
    ["create_comp", { project_directory: projectFolder, path: "comps/preview-2.comp.json", display_name: "Preview", author: { kind: "person", name: "sam" } }],
  ]);
  expect(await commandHandlers.create_stream_in_the_open_project({ display_name: "Preview" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "No project is open in this window." });
  expect(await commandHandlers.create_stream_in_the_open_project({}, fromTheStudioWindow)).toEqual({
    ok: false,
    refusal: 'create_stream_in_the_open_project: Missing key\n  at ["display_name"]',
  });
  expect(refreshRequests).toHaveBeenCalledTimes(2);
});

test("a studio window reads the log and assets of its own project before the runtime lists a stream of it, the folder resolved as it holds it", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      controlOperationResultResponse({ project_directory: "/unused", records: [], next_after: "1:0", records_no_longer_held: false }),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-assets-tool-result-of-the-project-night-show.json")),
    ],
    "linux",
    [],
    null,
    THE_RUNTIME_READS_EACH_PROJECT_AS_HALLWAYS,
  );
  const projectFolder = await realpath(await mkdtemp(path.join(os.tmpdir(), "night-show-")));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  await sharedState.appWindows.openTheProjectInItsStudioWindow(projectFolder);
  const fromTheStudioWindow = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 };
  const commandHandlers = commandHandlersOver(sharedState);

  expect(await commandHandlers.read_project_log_records({ project_directory: projectFolder, project_id: null, action: null, after: null, until: null }, fromTheStudioWindow)).toMatchObject({
    ok: true,
    value: { records: [] },
  });
  expect(await commandHandlers.list_project_assets({ project_directory: projectFolder }, fromTheStudioWindow)).toMatchObject({ ok: true });
  expect(sharedState.localApiControlOperationCallsReceived()).toEqual([
    ["logs", { project_directory: projectFolder, count: 500 }],
    ["list_assets", { project_directory: projectFolder }],
  ]);
});

test("a studio window lists and describes the node types of its own project, the folder resolved as it holds it; a folder the runtime lists no stream from is never asked about", async () => {
  const sharedState = await sharedStateOverFakes(
    [
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-node-types-result-of-every-pin-kind.json")),
      controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-describe-node-types-result-of-every-pin-kind-describing-glow-and-channels-to-records.json")),
    ],
    "linux",
    [],
    null,
    THE_RUNTIME_READS_EACH_PROJECT_AS_HALLWAYS,
  );
  const projectFolder = await realpath(await mkdtemp(path.join(os.tmpdir(), "every-pin-kind-")));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  await sharedState.appWindows.openTheProjectInItsStudioWindow(projectFolder);
  const fromTheStudioWindow = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 };
  const commandHandlers = commandHandlersOver(sharedState);

  expect(await commandHandlers.list_node_types({ project_directory: "/etc" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "The runtime lists no stream from /etc." });
  expect(await commandHandlers.describe_node_types({ project_directory: "/etc", node_types: ["nodes.glow:Glow"] }, FROM_THE_PROJECTS_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime lists no stream from /etc.",
  });
  expect(await commandHandlers.describe_node_types({ project_directory: projectFolder }, fromTheStudioWindow)).toEqual({ ok: false, refusal: 'describe_node_types: Missing key\n  at ["node_types"]' });
  expect(await commandHandlers.list_node_types({ project_directory: projectFolder }, fromTheStudioWindow)).toMatchObject({ ok: true, value: { project_name: "Every pin kind" } });
  expect(await commandHandlers.describe_node_types({ project_directory: projectFolder, node_types: ["nodes.glow:Glow", "tatolab.sdk:ChannelsToRecords"] }, fromTheStudioWindow)).toMatchObject({
    ok: true,
    value: { node_types: [{ node_type: "nodes.glow:Glow" }, { node_type: "tatolab.sdk:ChannelsToRecords" }] },
  });
  expect(sharedState.localApiControlOperationCallsReceived()).toEqual([
    ["list_node_types", { project_directory: projectFolder }],
    ["describe_node_types", { project_directory: projectFolder, node_types: ["nodes.glow:Glow", "tatolab.sdk:ChannelsToRecords"] }],
  ]);
});
