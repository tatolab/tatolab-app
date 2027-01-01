import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { controlOperationFailedResponse, controlOperationResultResponse } from "./fake_local_api_server.js";
import { PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { cleanUpTheFakesTheLastTestMade, cleanUps, commandHandlersOver, FROM_THE_PROJECTS_WINDOW, sharedStateOverFakes } from "./tatolab_commands_test_support.js";

afterEach(cleanUpTheFakesTheLastTestMade);

const CONTROLS_LISTED = { midi_devices: [{ name: "nanoKONTROL2", sends: true, takes: true }], osc: { listening: false, port: 9000, from_other_machines: false }, bindings: [] };
const A_KNOB = { kind: "midi", device: "nanoKONTROL2", channel: 1, message: "control_change", number: 7 };
const A_BINDING = { control: A_KNOB, target: { kind: "input", node: "8d0b1f7e-3c2a-4d7e-9a51-6f0c2b8d1e73", input: "exposure" }, behavior: "follow", low: 0, high: 2 };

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
    ["learn_external_control", {}],
    ["set_external_control_binding", { project_directory: projectFolder, ...A_BINDING, author }],
    ["remove_external_control_binding", { project_directory: projectFolder, binding: saved.binding.binding, author }],
    ["set_osc_listening", { listening: true, port: 9000, from_other_machines: false }],
  ]);
});
