import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import type { ListedComp } from "../shared/tatolab_backend_contract.js";
import { controlOperationFailedResponse, controlOperationResultResponse, FakeLocalApiServer } from "./fake_local_api_server.js";
import { PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { cleanUpTheFakesTheLastTestMade, cleanUps, commandHandlersOver, FROM_THE_PROJECTS_WINDOW, listedCompOfTheProject, sharedStateOverFakes, STUDIO_WINDOW_UNDER_TEST, studioServicesLayerForTest } from "./tatolab_commands_test_support.js";
import { openProjectCommandHandlersOf } from "./tatolab_open_project_commands.js";

afterEach(cleanUpTheFakesTheLastTestMade);

const CONTROLS_LISTED = { midi_devices: [{ name: "nanoKONTROL2", sends: true, takes: true }], osc: { listening: false, port: 9000, from_other_machines: false }, bindings: [] };
const A_KNOB = { kind: "midi", device: "nanoKONTROL2", channel: 1, message: "control_change", number: 7 };
const A_BINDING = { control: A_KNOB, target: { kind: "input", node: "8d0b1f7e-3c2a-4d7e-9a51-6f0c2b8d1e73", input: "exposure" }, behavior: "follow", low: 0, high: 2 };

const FROM_THE_STUDIO_WINDOW = { windowContentsId: STUDIO_WINDOW_UNDER_TEST.windowContentsId };

/** The open project's commands over a runtime answering each operation as `answer` does, its comps `comps`, and the operations it was asked. */
async function openProjectHandlersOver(answer: (method: string, params: Record<string, unknown>) => ReturnType<typeof controlOperationResultResponse> | null, comps: ListedComp[]) {
  const calls: [string, unknown][] = [];
  const localApiServer = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    calls.push([method, params]);
    return answer(method, params);
  });
  cleanUps.push(() => localApiServer.close());
  const studioRuntime = ManagedRuntime.make(studioServicesLayerForTest({ localApiSocketPath: localApiServer.localApiSocketPath, compsOfTheProject: () => comps }));
  cleanUps.push(() => studioRuntime.dispose());
  return { calls, commandHandlers: openProjectCommandHandlersOf(await sharedStateOverFakes([], "linux"), studioRuntime) };
}

test("the open project's controls are listed, learned and changed through the runtime's own operations, by the person editing, and only from a studio window", async () => {
  const portTaken = "set_osc_listening failed: port 9000 is taken";
  const saved = { binding: { binding: "0b9e4f61-3c2a-4d7e-9a51-6f0c2b8d1e73", ...A_BINDING, control_is_heard: true }, transaction: "1b9e4f61-3c2a-4d7e-9a51-6f0c2b8d1e73", commit: "5d2f0e1c9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d" };
  const learned = { control: A_KNOB, acted_as_a_button: false };
  const sharedState = await sharedStateOverFakes(
    [controlOperationResultResponse(CONTROLS_LISTED), controlOperationResultResponse(learned), controlOperationResultResponse(saved), controlOperationResultResponse(saved), controlOperationFailedResponse(portTaken)],
    "linux",
  );
  const projectFolder = await mkdtemp(path.join(os.tmpdir(), "harbor-lights-"));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  await sharedState.appWindows.openTheProjectInItsStudioWindow(projectFolder);
  const fromTheStudioWindow = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 };
  const commandHandlers = commandHandlersOver(sharedState);
  const change = (asked: unknown) => commandHandlers.change_the_external_controls_of_the_open_project(asked, fromTheStudioWindow);

  expect(await commandHandlers.list_external_controls_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: CONTROLS_LISTED });
  expect(await commandHandlers.learn_an_external_control(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: learned });
  expect(await change({ kind: "set_binding", binding: A_BINDING })).toEqual({ ok: true, value: null });
  expect(await change({ kind: "remove_binding", binding: saved.binding.binding })).toMatchObject({ ok: true });
  expect(await change({ kind: "set_osc_listening", listening: true, port: 9000, from_other_machines: false })).toEqual({ ok: false, refusal: portTaken });
  expect(await change({ kind: "set_binding" })).toMatchObject({ ok: false });
  expect(await commandHandlers.learn_an_external_control(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "No project is open in this window." });

  const author = { kind: sharedState.thePersonEditingInStudio.kind, name: sharedState.thePersonEditingInStudio.name };
  expect(sharedState.localApiControlOperationCallsReceived().filter(([method]) => method.includes("external_control") || method === "set_osc_listening")).toEqual([
    ["list_external_controls", { project_directory: projectFolder }],
    ["learn_external_control", { project_directory: projectFolder }],
    ["set_external_control_binding", { project_directory: projectFolder, ...A_BINDING, author }],
    ["remove_external_control_binding", { project_directory: projectFolder, binding: saved.binding.binding, author }],
    ["set_osc_listening", { listening: true, port: 9000, from_other_machines: false }],
  ]);
});

test("the events other programs send the open project are taken with the token the runtime answers", async () => {
  const taken = { remote_events: { taking: true, port: 9010, from_other_machines: false }, token: "5b0f8a1c2d3e4f50" };
  const { calls, commandHandlers } = await openProjectHandlersOver((method) => (method === "set_remote_events" ? controlOperationResultResponse(taken) : null), []);
  expect(await commandHandlers.set_remote_events_of_the_open_project({ taking: true, replace_token: true }, FROM_THE_STUDIO_WINDOW)).toEqual({ ok: true, value: taken });
  expect(calls).toEqual([["set_remote_events", { project_directory: STUDIO_WINDOW_UNDER_TEST.projectFolder, taking: true, replace_token: true }]]);
});

test("a key pressed and let go in a window is told to its open project once, however many comps it has, and refused while it is not loaded", async () => {
  const projectFolder = STUDIO_WINDOW_UNDER_TEST.projectFolder;
  const comps = [listedCompOfTheProject(projectFolder, "running", "main"), listedCompOfTheProject(projectFolder, "running", "lobby")];
  const { calls, commandHandlers } = await openProjectHandlersOver((_method, params) => controlOperationResultResponse({ project_id: params["project_id"] }), comps);
  const shiftW = { kind: "key", code: "KeyW", shift: true };
  for (const position of [1, 0]) expect(await commandHandlers.report_a_key_to_the_open_project({ key: shiftW, position }, FROM_THE_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  expect(calls).toEqual([1, 0].map((position) => ["report_external_control_move", { project_id: comps[0]?.project_id, control: shiftW, position }]));

  comps.splice(0);
  expect(await commandHandlers.report_a_key_to_the_open_project({ key: shiftW, position: 1 }, FROM_THE_STUDIO_WINDOW)).toEqual({ ok: false, refusal: "The project is not loaded yet, so no key reaches it." });
  expect(await commandHandlers.report_a_key_to_the_open_project({ key: shiftW, position: 2 }, FROM_THE_STUDIO_WINDOW)).toMatchObject({ ok: false });
  expect(calls).toHaveLength(2);
});
