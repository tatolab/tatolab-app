import { mkdir, mkdtemp, readdir, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import { controlOperationFailedResponse, controlOperationResultResponse, FakeLocalApiServer } from "./fake_local_api_server.js";
import { letGoOfTheDuplicatesLeftBehind, showTheProjectBeforeAChange, stopShowingTheProjectBeforeAChange, stopShowingTheWindowProjectsBeforeAChange } from "./projects_before_a_change.js";
import { isInTheFolderOfProjectsBeforeAChange, PROJECTS_BEFORE_A_CHANGE_FOLDER, ProjectsBeforeAChangeShown } from "./projects_before_a_change_shown.js";
import { cleanUpTheFakesTheLastTestMade, cleanUps, studioServicesLayerForTest } from "./tatolab_commands_test_support.js";

afterEach(cleanUpTheFakesTheLastTestMade);

const PATTERN = "/home/sam/projects/pattern";
const PROJECT_BEFORE = "5f0d3a7e-1c2b-4d6e-8f90-a1b2c3d4e5f6";
const MAIN_BEFORE = "0b9d1c52-6f0a-4c1e-9a53-2f0f7f0d1a01";
const ADDED = "0b9d1c52-6f0a-4c1e-9a53-2f0f7f0d1a02";
const MAIN = "0b9d1c52-6f0a-4c1e-9a53-2f0f7f0d1a03";
const [WINDOW, POPPED_OUT_VIEW] = [2, 3];

/** A runtime that writes each duplicate's folder, holds each project it opens until it is removed, and refuses the change `gone`; with the calls it was made and the folder the duplicates go in. */
async function aRuntimeDuplicatingProjects(leftBehind: readonly string[] = []) {
  const appFolder = await realpath(await mkdtemp(path.join(os.tmpdir(), "tatolab-before-a-change-")));
  cleanUps.push(() => rm(appFolder, { recursive: true, force: true }));
  const folderOfThemAll = path.join(appFolder, PROJECTS_BEFORE_A_CHANGE_FOLDER);
  const held = leftBehind.map((name) => path.join(folderOfThemAll, name));
  for (const folder of held) await mkdir(folder, { recursive: true });
  const calls: string[] = [];
  const server = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    const text = (name: string) => String(params[name] ?? "");
    const folder = text("project_directory");
    switch (method) {
      case "duplicate_project_before_change": {
        calls.push(`duplicate before ${text("change")}`);
        // Refused as the runtime refuses it, after it began the copy.
        await mkdir(text("into"), { recursive: true });
        if (text("change") === "gone") return controlOperationFailedResponse("duplicate_project_before_change failed: no pending change gone");
        await writeFile(path.join(text("into"), "tatolab-project.json"), "{}");
        return controlOperationResultResponse({ project_directory: text("into"), project: PROJECT_BEFORE, project_name: "pattern before", commit: "c1" });
      }
      case "list_comps": {
        const isBefore = isInTheFolderOfProjectsBeforeAChange(folder);
        const comp = (name: string, asset: string) => ({ asset, name, display_name: name, path: `comps/${name}.comp.json`, top_level: true });
        return controlOperationResultResponse({ project_directory: folder, project: PROJECT_BEFORE, comps: isBefore ? [comp("main", MAIN_BEFORE)] : [comp("added", ADDED), comp("main", MAIN)] });
      }
      case "open_project":
        calls.push("open");
        held.push(folder);
        return controlOperationResultResponse({ action: "open-1", project_directory: folder });
      case "list_open_projects":
        return controlOperationResultResponse({ projects: held.map((each) => ({
              project_id: path.basename(each),
              display_name: "pattern before",
              location: { project_directory: each, project: PROJECT_BEFORE },
              state: "running",
              node_count: 1,
              failed_because: null,
              capture_devices_whose_access_was_never_asked_for: [],
              time_held: false,
              action: null,
              step: null,
            })) });
      case "remove_project":
        calls.push("remove");
        held.splice(held.indexOf(folder), 1);
        return controlOperationResultResponse({ action: "remove-1", project_directory: folder });
      case "describe_project_action":
        return controlOperationResultResponse({ action: "remove-1", project_directory: folder, kind: "remove", state: "done", step: null, projects: [], failed_because: null });
      default:
        return controlOperationFailedResponse(`the fake runtime answers no ${method}`);
    }
  });
  cleanUps.push(() => server.close());
  const shown = new ProjectsBeforeAChangeShown(folderOfThemAll);
  const studioRuntime = ManagedRuntime.make(studioServicesLayerForTest({ localApiSocketPath: server.localApiSocketPath, projectsBeforeAChangeShown: shown }));
  cleanUps.push(() => studioRuntime.dispose());
  const foldersLeft = () => readdir(folderOfThemAll);
  return { studioRuntime, calls, shown, foldersLeft };
}

test("two views of a change share one duplicate, let go of and its folder removed once neither shows it", async () => {
  const { studioRuntime, calls, shown, foldersLeft } = await aRuntimeDuplicatingProjects();
  const shownTwice = await studioRuntime.runPromise(
    Effect.all([showTheProjectBeforeAChange(PATTERN, "warmer", WINDOW), showTheProjectBeforeAChange(PATTERN, "warmer", POPPED_OUT_VIEW)], { concurrency: "unbounded" }),
  );
  // `added` came with the change, so it has no comp before it.
  expect(shownTwice).toEqual([{ comps: [{ comp: MAIN, before: MAIN_BEFORE }] }, { comps: [{ comp: MAIN, before: MAIN_BEFORE }] }]);
  expect(calls).toEqual(["duplicate before warmer", "open"]);
  expect(shown.foldersShownTo(WINDOW)).toHaveLength(1);

  await studioRuntime.runPromise(stopShowingTheProjectBeforeAChange(PATTERN, "warmer", WINDOW));
  expect(shown.foldersShownTo(WINDOW)).toEqual([]);
  expect(await foldersLeft()).toHaveLength(1);
  await studioRuntime.runPromise(stopShowingTheWindowProjectsBeforeAChange(POPPED_OUT_VIEW));
  expect(calls).toEqual(["duplicate before warmer", "open", "remove"]);
  expect(await foldersLeft()).toEqual([]);
});

test("a change the runtime refuses to undo is refused in its words with no folder left, and asked for again the next time", async () => {
  const { studioRuntime, calls, shown, foldersLeft } = await aRuntimeDuplicatingProjects();
  const refused = await studioRuntime.runPromise(Effect.flip(showTheProjectBeforeAChange(PATTERN, "gone", WINDOW)));
  expect(refused.words).toBe("duplicate_project_before_change failed: no pending change gone");
  expect(await foldersLeft()).toEqual([]);
  expect(shown.foldersShown().size).toBe(0);
  await studioRuntime.runPromise(Effect.flip(showTheProjectBeforeAChange(PATTERN, "gone", WINDOW)));
  expect(calls).toEqual(["duplicate before gone", "duplicate before gone"]);
});

test("duplicates an earlier run of the app left behind are let go of, and one a window shows is not", async () => {
  const { studioRuntime, calls, shown, foldersLeft } = await aRuntimeDuplicatingProjects(["left-behind"]);
  await studioRuntime.runPromise(showTheProjectBeforeAChange(PATTERN, "warmer", WINDOW));
  await studioRuntime.runPromise(letGoOfTheDuplicatesLeftBehind);
  expect(calls).toEqual(["duplicate before warmer", "open", "remove"]);
  expect(await foldersLeft()).toEqual(shown.foldersShownTo(WINDOW).map((folder) => path.basename(folder)));
});
