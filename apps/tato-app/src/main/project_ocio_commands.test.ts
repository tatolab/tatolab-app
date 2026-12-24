import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { controlOperationFailedResponse, controlOperationResultResponse } from "./fake_local_api_server.js";
import { PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { ocioFilePathInTheProject } from "./project_ocio_file.js";
import { failedWith, succeeded } from "./result.js";
import { cleanUpTheFakesTheLastTestMade, cleanUps, commandHandlersOver, FROM_THE_PROJECTS_WINDOW, sharedStateOverFakes } from "./tatolab_commands_test_support.js";

afterEach(cleanUpTheFakesTheLastTestMade);

/** What the runtime's `list_color_spaces` answers for a project naming no setup, cut to one name of each kind. */
const STUDIO_SETUP_LISTED = {
  ocio: "ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6",
  default_display: "sRGB - Display",
  default_view: "ACES 2.0 - SDR 100 nits (Rec.709)",
  color_spaces: [{ name: "ACEScg", category: "ACES", encoding: "scene-linear", aliases: ["acescg"] }],
  displays: [{ name: "sRGB - Display", views: ["ACES 2.0 - SDR 100 nits (Rec.709)"] }],
  looks: [{ name: "ACES 1.3 Reference Gamut Compression", process_space: "ACES2065-1" }],
};

/** How people see the project after `set_project_ocio` names `ocio`. */
const projectAfterNaming = (ocio: string | null) =>
  controlOperationResultResponse({ project: "8d0b1f7e-3c2a-4d7e-9a51-6f0c2b8d1e73", project_name: "Harbor Lights", project_ocio: ocio, transaction: "0b9e4f61-3c2a-4d7e-9a51-6f0c2b8d1e73", commit: "5d2f0e1c9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d" });

/** A studio window open on a new project folder over a local API answering `responses`, and its command handlers. */
async function aStudioWindowOverTheRuntimeAnswering(responses: readonly Buffer[]) {
  const sharedState = await sharedStateOverFakes(responses, "linux");
  const projectFolder = await mkdtemp(path.join(os.tmpdir(), "harbor-lights-"));
  cleanUps.push(() => rm(projectFolder, { recursive: true, force: true }));
  await sharedState.appWindows.openTheProjectInItsStudioWindow(projectFolder);
  return { sharedState, projectFolder, fromTheStudioWindow: { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 }, commandHandlers: commandHandlersOver(sharedState) };
}

test("a file inside the project is named by its /-separated path in it, and one outside it is refused", () => {
  expect(ocioFilePathInTheProject("/shows/harbor", "/shows/harbor/color/studio.ocio")).toEqual(succeeded("color/studio.ocio"));
  expect(ocioFilePathInTheProject("/shows/harbor", "/shows/other/studio.ocio")).toEqual(
    failedWith("studio.ocio is not inside the project. Put the OCIO config, and the LUTs it reads, in the project folder, then choose it there."),
  );
  expect(ocioFilePathInTheProject("/shows/harbor", "/shows/harbor")).toMatchObject({ ok: false });
  expect(ocioFilePathInTheProject("/shows/harbor", "/shows/harbor/..grade.ocio")).toEqual(succeeded("..grade.ocio"));
});

test("the open project's color spaces are the runtime's list_color_spaces of its folder, or its refusal in its own words, and only a studio window may ask", async () => {
  const doesNotOpen = "list_color_spaces failed: the OCIO setup color/broken.ocio does not open: it is not an OCIO config";
  const { sharedState, projectFolder, fromTheStudioWindow, commandHandlers } = await aStudioWindowOverTheRuntimeAnswering([controlOperationResultResponse(STUDIO_SETUP_LISTED), controlOperationFailedResponse(doesNotOpen)]);

  expect(await commandHandlers.list_color_spaces_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: STUDIO_SETUP_LISTED });
  expect(await commandHandlers.list_color_spaces_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: false, refusal: doesNotOpen });
  expect(await commandHandlers.list_color_spaces_of_the_open_project(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "No project is open in this window." });
  expect(sharedState.localApiControlOperationCallsReceived().filter(([method]) => method === "list_color_spaces")).toEqual([
    ["list_color_spaces", { project_directory: projectFolder }],
    ["list_color_spaces", { project_directory: projectFolder }],
  ]);
});

test("an OCIO config file chosen in the dialog opened at the project folder is answered by its path inside the project, refused outside it, and nothing when canceled", async () => {
  const { sharedState, projectFolder, fromTheStudioWindow, commandHandlers } = await aStudioWindowOverTheRuntimeAnswering([]);
  const dialogsOpenedAt: string[] = [];
  const dialogAnswering = (answer: string | null) => {
    sharedState.ocioFileDialog = async (defaultFolder) => {
      dialogsOpenedAt.push(defaultFolder);
      return succeeded(answer);
    };
  };

  dialogAnswering(path.join(projectFolder, "color", "studio.ocio"));
  expect(await commandHandlers.choose_ocio_file_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: "color/studio.ocio" });
  dialogAnswering(path.join(os.tmpdir(), "elsewhere.ocio"));
  expect(await commandHandlers.choose_ocio_file_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({
    ok: false,
    refusal: "elsewhere.ocio is not inside the project. Put the OCIO config, and the LUTs it reads, in the project folder, then choose it there.",
  });
  dialogAnswering(null);
  expect(await commandHandlers.choose_ocio_file_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: null });
  const linkToTheProject = `${projectFolder}-link`;
  await symlink(projectFolder, linkToTheProject, "junction");
  cleanUps.push(() => rm(linkToTheProject, { force: true }));
  await mkdir(path.join(projectFolder, "color"));
  await writeFile(path.join(projectFolder, "color", "studio.ocio"), "ocio_profile_version: 2\n");
  dialogAnswering(path.join(linkToTheProject, "color", "studio.ocio"));
  expect(await commandHandlers.choose_ocio_file_of_the_open_project(undefined, fromTheStudioWindow)).toEqual({ ok: true, value: "color/studio.ocio" });
  expect(dialogsOpenedAt).toEqual([projectFolder, projectFolder, projectFolder, projectFolder]);
  expect(await commandHandlers.choose_ocio_file_of_the_open_project(undefined, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "No project is open in this window." });
});

test("naming the open project's OCIO config, and going back to OCIO's ACES studio config, reach the runtime's set_project_ocio by the person editing, or its refusal in its own words", async () => {
  const noFile = "set_project_ocio failed: there is no OpenColorIO file at `color/missing.ocio` in the project";
  const { sharedState, projectFolder, fromTheStudioWindow, commandHandlers } = await aStudioWindowOverTheRuntimeAnswering([
    projectAfterNaming("color/studio.ocio"),
    controlOperationFailedResponse(noFile),
    projectAfterNaming(null),
  ]);

  expect(await commandHandlers.set_ocio_of_the_open_project({ ocio: "color/studio.ocio" }, fromTheStudioWindow)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.set_ocio_of_the_open_project({ ocio: "color/missing.ocio" }, fromTheStudioWindow)).toEqual({ ok: false, refusal: noFile });
  expect(await commandHandlers.set_ocio_of_the_open_project({ ocio: null }, fromTheStudioWindow)).toEqual({ ok: true, value: null });
  expect(await commandHandlers.set_ocio_of_the_open_project({}, fromTheStudioWindow)).toEqual({ ok: false, refusal: expect.stringMatching(/^set_ocio_of_the_open_project: Missing key/) });
  expect(await commandHandlers.set_ocio_of_the_open_project({ ocio: null }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "No project is open in this window." });
  const author = { kind: sharedState.thePersonEditingInStudio.kind, name: sharedState.thePersonEditingInStudio.name };
  expect(sharedState.localApiControlOperationCallsReceived().filter(([method]) => method === "set_project_ocio")).toEqual([
    ["set_project_ocio", { project_directory: projectFolder, ocio: "color/studio.ocio", author }],
    ["set_project_ocio", { project_directory: projectFolder, ocio: "color/missing.ocio", author }],
    ["set_project_ocio", { project_directory: projectFolder, ocio: null, author }],
  ]);
});
