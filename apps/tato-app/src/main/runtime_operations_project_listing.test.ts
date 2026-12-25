import { afterEach, expect, test } from "vitest";
import type { CompLocation } from "../shared/tatolab_backend_contract.js";
import { controlOperationResponseOfTheRecordedToolResponse } from "./fake_local_api_server.js";
import { compsOfAnImportFromTheListCompsToolResult, listedCompsOfTheProject, listedProjectsFromTheListOpenProjectsToolResult, theProjectListedAsItsOwnEntry, type ListedProject } from "./listed_comps_on_the_wire.js";
import { answerOf, cleanUpWhatTheTestStarted, controlOperationCallsReceivedBy, failureOf, fakeLocalApiServerAnswering, listedComp, recordedResponseBody } from "./runtime_operations_test_support.js";
import { listComps } from "./runtime_operations.js";

afterEach(cleanUpWhatTheTestStarted);

const A_PROJECT = "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55";

const A_COMP = "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68";

function locationOf(projectDirectory: string, project = A_PROJECT, comp = A_COMP): CompLocation {
  return { project_directory: projectDirectory, project, comp_asset: comp };
}

/** `listedProjectsFromTheListOpenProjectsToolResult` of `toolResult`, each project listed as itself. */
function eachProjectListedAsItself(toolResult: unknown) {
  const listedProjects = listedProjectsFromTheListOpenProjectsToolResult(toolResult);
  return listedProjects.ok ? { ok: true as const, value: listedProjects.value.map(theProjectListedAsItsOwnEntry) } : listedProjects;
}

const BACK_DOOR_IMPORT_FAILURE =
  "cannot describe `nodes.back_door_lock:BackDoorLock`: the stream's interpreter `/home/jonathan-fontanez/scratch/app176/projects/doorways/.venv/bin/python` refused it: its module `nodes.back_door_lock` did not import:\nTraceback (most recent call last):\n  File \"/home/jonathan-fontanez/scratch/app176/tatolab-app/build/streamlib/target/tatolab-runtime/lib/tatolab/lend/tatolab/runtime/_processor_interpreter_bootstrap.py\", line 899, in describe_one_processor_class\n    importlib.import_module(module_name)\n  File \"/home/jonathan-fontanez/.local/share/uv/python/cpython-3.12.13-linux-x86_64-gnu/lib/python3.12/importlib/__init__.py\", line 90, in import_module\n    return _bootstrap._gcd_import(name[level:], package, level)\n           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^\n  File \"<frozen importlib._bootstrap>\", line 1387, in _gcd_import\n  File \"<frozen importlib._bootstrap>\", line 1360, in _find_and_load\n  File \"<frozen importlib._bootstrap>\", line 1331, in _find_and_load_unlocked\n  File \"<frozen importlib._bootstrap>\", line 935, in _load_unlocked\n  File \"<frozen importlib._bootstrap_external>\", line 999, in exec_module\n  File \"<frozen importlib._bootstrap>\", line 488, in _call_with_frames_removed\n  File \"/home/jonathan-fontanez/scratch/app176/projects/doorways/nodes/back_door_lock.py\", line 11, in <module>\n    BACK_DOOR_KEY = BACK_DOOR_KEY_FILE.read_bytes()\n                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^\n  File \"/home/jonathan-fontanez/.local/share/uv/python/cpython-3.12.13-linux-x86_64-gnu/lib/python3.12/pathlib.py\", line 1019, in read_bytes\n    with self.open(mode='rb') as f:\n         ^^^^^^^^^^^^^^^^^^^^\n  File \"/home/jonathan-fontanez/.local/share/uv/python/cpython-3.12.13-linux-x86_64-gnu/lib/python3.12/pathlib.py\", line 1013, in open\n    return io.open(self, mode, buffering, encoding, errors, newline)\n           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^\nFileNotFoundError: [Errno 2] No such file or directory: '/home/jonathan-fontanez/scratch/app176/projects/doorways/keys/back_door.key'";

const RECORDED_DOORWAYS = "/home/jonathan-fontanez/scratch/app176/projects/doorways";

const RECORDED_DOORWAYS_PROJECT = "4be1ae19-0c7f-4cff-a959-d596c611e05b";

const RECORDED_DOORWAYS_ID = "doorways-project-a38bd7";

/** Each comp of the recorded doorways project, listed failed: its back door's node type did not import, which fails the whole project. */
const RECORDED_DOORWAYS_COMPS = [
  listedComp("b0da5496-c9c2-486d-9d17-f5cdc63cb534", "back_door", locationOf(RECORDED_DOORWAYS, RECORDED_DOORWAYS_PROJECT, "b0da5496-c9c2-486d-9d17-f5cdc63cb534"), "failed", null, BACK_DOOR_IMPORT_FAILURE, null, RECORDED_DOORWAYS_ID),
  listedComp("04eda0c2-bea3-4534-abe2-6e120edb7267", "front_door", locationOf(RECORDED_DOORWAYS, RECORDED_DOORWAYS_PROJECT, "04eda0c2-bea3-4534-abe2-6e120edb7267"), "failed", null, BACK_DOOR_IMPORT_FAILURE, null, RECORDED_DOORWAYS_ID),
];

const RECORDED_PATTERN_MAIN = "7194d1f9-721a-41e5-9cc9-7db50336a1ed";

const RECORDED_PATTERN_LOCATION = locationOf("/home/jonathan-fontanez/scratch/app176/projects/pattern", "b1f6f250-de7d-4446-aa1c-492451d9e6bd", RECORDED_PATTERN_MAIN);

const RECORDED_PATTERN_ID = "pattern-project-9960f6";

/** The recorded `list_comps` answers of the doorways and pattern projects, in the order a listing of both asks for them. */
async function theRecordedCompsOfDoorwaysAndPattern(): Promise<Buffer[]> {
  return [
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-comps-tool-result-of-doorways-holding-back-door-and-front-door.json")),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-comps-tool-result-of-pattern-holding-main.json")),
  ];
}

test("a_real_listing_lists_each_comp_of_a_failed_and_a_closed_project_under_the_project_that_runs_it", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-of-a-running-a-closed-and-a-failed-comp.json")),
    ...(await theRecordedCompsOfDoorwaysAndPattern()),
  ]);

  expect(answerOf(await server.run(listComps()))).toEqual([
    ...RECORDED_DOORWAYS_COMPS,
    listedComp(RECORDED_PATTERN_MAIN, "pattern", RECORDED_PATTERN_LOCATION, "closed", null, null, null, RECORDED_PATTERN_ID),
  ]);
  expect(controlOperationCallsReceivedBy(server)).toEqual([
    ["list_open_projects", {}],
    ["list_comps", { project_directory: RECORDED_DOORWAYS }],
    ["list_comps", { project_directory: "/home/jonathan-fontanez/scratch/app176/projects/pattern" }],
  ]);
});

test("a_real_listing_after_the_runtime_restarted_lists_each_comp_in_the_state_of_its_project", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-after-the-runtime-restarted.json")),
    ...(await theRecordedCompsOfDoorwaysAndPattern()),
  ]);

  const listedComps = answerOf(await server.run(listComps()));
  expect(listedComps.map((listed) => [listed.comp, listed.project_id, listed.state, listed.node_count])).toEqual([
    ["b0da5496-c9c2-486d-9d17-f5cdc63cb534", RECORDED_DOORWAYS_ID, "failed", null],
    ["04eda0c2-bea3-4534-abe2-6e120edb7267", RECORDED_DOORWAYS_ID, "failed", null],
    [RECORDED_PATTERN_MAIN, RECORDED_PATTERN_ID, "closed", null],
  ]);
});

test("a_real_listing_names_the_action_and_step_of_a_project_preparing_or_closing_on_each_of_its_comps", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-of-the-stream-pattern-main-preparing-on-its-starting-step.json")),
    ...(await theRecordedCompsOfDoorwaysAndPattern()),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-of-the-comp-pattern-main-closing.json")),
    ...(await theRecordedCompsOfDoorwaysAndPattern()),
  ]);

  expect(answerOf(await server.run(listComps()))).toEqual([
    ...RECORDED_DOORWAYS_COMPS,
    listedComp(RECORDED_PATTERN_MAIN, "pattern", RECORDED_PATTERN_LOCATION, "preparing", null, null, { action: "Ruvjtaprxhhworo0axqwt6ffb-2", step: "starting" }, RECORDED_PATTERN_ID),
  ]);
  expect(answerOf(await server.run(listComps()))).toEqual([
    ...RECORDED_DOORWAYS_COMPS,
    listedComp(RECORDED_PATTERN_MAIN, "pattern", RECORDED_PATTERN_LOCATION, "closing", 3, null, { action: "Ruvjtaprxhhworo0axqwt6ffb-3", step: "unloading" }, RECORDED_PATTERN_ID),
  ]);
});

test("a_project_whose_comps_the_runtime_would_not_list_is_listed_as_itself", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-of-hallways-running.json")),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-assets-refusal-for-a-folder-that-is-not-a-project.json")),
  ]);

  expect(answerOf(await server.run(listComps())).map((listed) => [listed.comp, listed.project_id, listed.location?.comp_asset, listed.state])).toEqual([
    ["hallways-project-26aa44", "hallways-project-26aa44", "ab4b415c-debc-454f-8514-c9b6993459d7", "running"],
  ]);
});

test("each_comp_a_list_comps_result_lists_takes_its_display_name_or_else_its_name_and_a_location_naming_it", () => {
  const listedProject: ListedProject = {
    project_id: "lobby-project-9a3477",
    display_name: "lobby",
    location: { project_directory: "/tmp/lobby", project: A_PROJECT },
    state: "running",
    node_count: 1,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [],
    condition: null,
    action: null,
    step: null,
    time_held: true,
  };
  const comps = [
    { asset: "7da81bde-6d44-4dd8-8e63-2d4ab670eb84", name: "main", display_name: "Lobby", path: "comps/main.comp.json", top_level: true },
    { asset: "38766917-e6ed-443f-bad5-6d70eff6efac", name: "preview", path: "comps/preview.comp.json", top_level: false, a_field_from_later: 1 },
  ];

  expect(answerOf(listedCompsOfTheProject(listedProject, { project_directory: "/tmp/lobby", project: A_PROJECT, comps }))).toEqual([
    { ...listedComp("7da81bde-6d44-4dd8-8e63-2d4ab670eb84", "Lobby", locationOf("/tmp/lobby", A_PROJECT, "7da81bde-6d44-4dd8-8e63-2d4ab670eb84"), "running", 1, null, null, "lobby-project-9a3477"), time_held: true },
    { ...listedComp("38766917-e6ed-443f-bad5-6d70eff6efac", "preview", locationOf("/tmp/lobby", A_PROJECT, "38766917-e6ed-443f-bad5-6d70eff6efac"), "running", 1, null, null, "lobby-project-9a3477"), time_held: true },
  ]);
  expect(failureOf(listedCompsOfTheProject(listedProject, { comps: [{ name: "main" }] }))).toBe("missing field `asset`");
  expect(failureOf(listedCompsOfTheProject(listedProject, { comps: "main" }))).toBe("the runtime's list_comps result could not be read: `comps` is not an array");
});

test("the_comps_an_import_brings_are_those_its_list_comps_result_lists_that_read", () => {
  const comps = [
    { asset: "7da81bde-6d44-4dd8-8e63-2d4ab670eb84", name: "finished_scene", display_name: "Finished scene", path: "comps/finished_scene.comp.json", top_level: true, does_not_read_because: null },
    { asset: "38766917-e6ed-443f-bad5-6d70eff6efac", name: "broken", display_name: "Broken", path: "comps/broken.comp.json", top_level: true, does_not_read_because: "it is not JSON" },
  ];
  expect(answerOf(compsOfAnImportFromTheListCompsToolResult({ comps }))).toEqual([{ comp_asset: "7da81bde-6d44-4dd8-8e63-2d4ab670eb84", name: "finished_scene", display_name: "Finished scene" }]);
  expect(failureOf(compsOfAnImportFromTheListCompsToolResult({ comps: [{ name: "main" }] }))).toBe("missing field `asset`");
});

test("a_project_waiting_in_its_queue_is_listed_with_its_action_and_no_step", () => {
  const toolResult = {
    projects: [
      {
        project_id: "pattern-project-d76f70",
        display_name: "pattern",
        location: { project_directory: "/tmp/p", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55" },
        state: "closing",
        node_count: 4,
        failed_because: null,
        action: "Rabc-4",
        step: null,
      },
    ],
  };

  expect(answerOf(eachProjectListedAsItself(toolResult))).toEqual([
    listedComp("pattern-project-d76f70", "pattern", locationOf("/tmp/p", A_PROJECT, A_PROJECT), "closing", 4, null, { action: "Rabc-4", step: null }),
  ]);
});

test("a_project_in_a_state_or_with_fields_this_app_does_not_know_is_still_listed", () => {
  const toolResult = {
    projects: [
      {
        project_id: "newer-project-1a2b3c",
        display_name: "newer",
        location: { project_directory: "/Users/me/newer", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", a_field_from_later: 1 },
        state: "migrating",
        node_count: 1,
        failed_because: null,
        a_field_from_later: true,
      },
    ],
    a_top_level_field_from_later: [1, 2],
  };

  expect(answerOf(eachProjectListedAsItself(toolResult))).toEqual([listedComp("newer-project-1a2b3c", "newer", locationOf("/Users/me/newer", A_PROJECT, A_PROJECT), "migrating", 1, null)]);
});

test("a_project_waiting_for_capture_device_access_lists_each_device_as_spelled", () => {
  const toolResult = {
    projects: [
      {
        project_id: "camera-project-018da9",
        display_name: "camera",
        location: { project_directory: "/Users/me/camera", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55" },
        state: "running",
        node_count: 4,
        failed_because: null,
        capture_devices_whose_access_was_never_asked_for: ["camera", "a_device_from_later"],
        action: null,
        step: null,
      },
    ],
  };

  expect(answerOf(eachProjectListedAsItself(toolResult))).toEqual([
    { ...listedComp("camera-project-018da9", "camera", locationOf("/Users/me/camera", A_PROJECT, A_PROJECT), "running", 4, null), capture_devices_whose_access_was_never_asked_for: ["camera", "a_device_from_later"] },
  ]);
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [{ ...toolResult.projects[0], capture_devices_whose_access_was_never_asked_for: [1] }] }))).toBe(
    "the runtime's list_open_projects result could not be read: `capture_devices_whose_access_was_never_asked_for` holds a value that is not a string",
  );
});

test("a_projects_time_held_reads_as_listed_and_as_not_held_from_a_runtime_that_lists_none", () => {
  const projectListingTimeHeld = (timeHeld: unknown) => ({
    project_id: "camera-project-018da9",
    display_name: "camera",
    location: { project_directory: "/Users/me/camera", project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55" },
    state: "running",
    node_count: 4,
    failed_because: null,
    ...(timeHeld === undefined ? {} : { time_held: timeHeld }),
  });
  const heldAsRead = (timeHeld: unknown) => answerOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [projectListingTimeHeld(timeHeld)] }))[0]?.time_held;

  expect(heldAsRead(true)).toBe(true);
  expect(heldAsRead(false)).toBe(false);
  expect(heldAsRead(undefined)).toBe(false);
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [projectListingTimeHeld("yes")] }))).toBe("the runtime's list_open_projects result could not be read: `time_held` is not true or false");
});

test("a_location_naming_no_project_is_refused_naming_the_missing_field", () => {
  const toolResult = {
    projects: [{ project_id: "pattern-project-d76f70", display_name: "pattern", location: { project_directory: "/tmp/p", comp_function: "comp:main" }, state: "running", node_count: 4, failed_because: null }],
  };

  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult(toolResult))).toBe("the runtime's list_open_projects result could not be read: missing field `project`");
});

test("a_record_an_earlier_runtime_wrote_is_listed_as_itself_without_a_location", () => {
  const toolResult = {
    projects: [{ project_id: "camera", display_name: "camera", location: null, state: "failed", node_count: null, failed_because: "recorded by an earlier runtime; run it again" }],
  };

  expect(answerOf(eachProjectListedAsItself(toolResult))).toEqual([listedComp("camera", "camera", null, "failed", null, "recorded by an earlier runtime; run it again")]);
});

test("a_list_open_projects_result_naming_no_project_id_or_display_name_is_refused", () => {
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [{ display_name: "main", location: null, state: "running" }] }))).toBe(
    "the runtime's list_open_projects result could not be read: missing field `project_id`",
  );
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [{ project_id: "a-project-1a2b3c", location: null, state: "running" }] }))).toBe(
    "the runtime's list_open_projects result could not be read: missing field `display_name`",
  );
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [{ project_id: "a-project-1a2b3c", display_name: "main", location: "/a", state: "running" }] }))).toBe(
    "the runtime's list_open_projects result could not be read: `location` is not an object",
  );
});

test("the_listing_reads_a_closed_projects_comps_closed_and_unloaded_beside_a_running_and_a_failed_ones", async () => {
  const server = await fakeLocalApiServerAnswering([
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-open-projects-tool-result-of-a-running-a-failed-and-a-closed-project.json")),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-comps-tool-result-of-hallways-holding-main.json")),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-comps-tool-result-of-lobby-holding-main.json")),
    controlOperationResponseOfTheRecordedToolResponse(await recordedResponseBody("local-api-list-comps-tool-result-of-the-proof-pattern-holding-main.json")),
  ]);

  expect(answerOf(await server.run(listComps())).map((listedComp) => [listedComp.project_id, listedComp.state, listedComp.node_count === null])).toEqual([
    ["hallways-project-80cbae", "running", false],
    ["lobby-project-298da3", "closed", true],
    ["pattern-project-32fee2", "failed", false],
  ]);
});

test("each_projects_condition_reads_with_its_diagnostics_a_value_newer_than_this_app_as_its_sets_fallback_and_none_from_a_runtime_that_lists_none", () => {
  const listing = { project_id: "lobby-project-298da3", display_name: "lobby", location: { project_directory: "/Users/me/lobby", project: A_PROJECT }, state: "failed", node_count: null, failed_because: "the link was refused" };
  const condition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "link_refused", place: { on: "link", from_node: "camera", from_port: "video", to_node: "display", to_port: "video" }, words: "the link was refused", recovery: "fix_the_link" },
      { kind: "node_failed", place: { on: "node", node_id: "D1", node_name: "display" }, words: "the node failed", recovery: "restart_the_playback" },
      { kind: "a_kind_from_later", place: { on: "a_place_from_later" }, words: "something newer", recovery: "a_recovery_from_later" },
    ],
  };
  // node_failed and restart_the_playback are contract 5's, which contract 6 dropped: they read as any value this app does not know.

  const [listedWithACondition, listedWithNone] = answerOf(eachProjectListedAsItself({ projects: [{ ...listing, condition }, listing] }));

  expect(listedWithACondition?.condition).toEqual({
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "link_refused", place: { on: "link", from_node: "camera", from_port: "video", to_node: "display", to_port: "video" }, words: "the link was refused", recovery: "fix_the_link" },
      { kind: "other", place: { on: "node", node_id: "D1", node_name: "display" }, words: "the node failed", recovery: "retry_the_load" },
      { kind: "other", place: { on: "project" }, words: "something newer", recovery: "retry_the_load" },
    ],
  });
  expect(listedWithNone?.condition).toBeNull();
  expect(failureOf(listedProjectsFromTheListOpenProjectsToolResult({ projects: [{ ...listing, condition: { ...condition, diagnostics: [{ kind: "node_start_failed", place: { on: "node", node_id: "D1" }, words: "it failed", recovery: "change_an_input" }] } }] }))).toMatch(
    /^the runtime's list_open_projects result could not be read: .*node_name/,
  );
});

test("each_build_of_a_computed_value_and_each_link_not_wired_reads_as_its_own_kind_with_its_own_recovery", () => {
  const listing = { project_id: "lobby-project-298da3", display_name: "lobby", location: { project_directory: "/Users/me/lobby", project: A_PROJECT }, state: "running", node_count: 3, failed_because: null };
  const diagnostics = [
    { kind: "computed_value_build_failed", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "the build of its computed value kernel failed", recovery: "change_an_input_the_build_read" },
    { kind: "computed_value_not_yet_built", place: { on: "node", node_id: "B1", node_name: "blur" }, words: "its computed value kernel is building its first value", recovery: "wait_for_the_node" },
    { kind: "computed_value_build_panicked", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "the build of its computed value lut panicked", recovery: "fix_the_code" },
    { kind: "computed_value_comparison_panicked", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "comparing a new build of its computed value lut panicked", recovery: "fix_the_code" },
    { kind: "link_pin_types_differ", place: { on: "link", from_node: "convert", from_port: "audio_out", to_node: "meter", to_port: "audio_in" }, words: "its output carries audio and its input reads texture", recovery: "fix_the_link" },
    { kind: "link_not_wired", place: { on: "link", from_node: "camera", from_port: "video", to_node: "meter", to_port: "video_in" }, words: "the helper refused its side", recovery: "fix_the_link" },
  ];

  const [listed] = answerOf(eachProjectListedAsItself({ projects: [{ ...listing, condition: { load: "loaded", health: "degraded", diagnostics } }] }));

  expect(listed?.condition?.diagnostics).toEqual(diagnostics);
});

test("a_failed_node_reads_with_the_recovery_its_kind_takes_changing_an_input_waiting_while_the_runtime_retries_or_closing_and_opening_the_project", () => {
  const listing = { project_id: "lobby-project-298da3", display_name: "lobby", location: { project_directory: "/Users/me/lobby", project: A_PROJECT }, state: "running", node_count: 3, failed_because: null };
  const diagnostics = [
    { kind: "node_setup_refused", place: { on: "node", node_id: "T1", node_name: "tint" }, words: "setup() failed: the strength must be positive", recovery: "change_an_input" },
    { kind: "device_busy", place: { on: "node", node_id: "C1", node_name: "camera" }, words: "/dev/video0 is held by another program", recovery: "wait_while_the_runtime_retries" },
    { kind: "capture_device_access_never_asked_for", place: { on: "node", node_id: "M1", node_name: "microphone" }, words: "nobody was asked for the microphone's access", recovery: "close_and_open_the_project" },
  ];

  const [listed] = answerOf(eachProjectListedAsItself({ projects: [{ ...listing, condition: { load: "loaded", health: "degraded", diagnostics } }] }));

  expect(listed?.condition?.diagnostics).toEqual(diagnostics);
});
