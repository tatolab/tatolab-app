import { Effect } from "effect";
import { expect, test } from "vitest";
import { projectFolderOfTheCompAWindowNames, theCompListedIn, theNameTheRuntimeTakes, theNameTheRuntimeTakesForTheCompAWindowNames } from "./comp_of_one_project.js";
import { PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { ProjectsBeforeAChangeShown } from "./projects_before_a_change_shown.js";
import { listedComp } from "./runtime_operations_test_support.js";
import { studioServicesLayerForTest } from "./tatolab_commands_test_support.js";

const HALLWAYS = "/home/sam/projects/hallways";
const THE_COPY = "/home/sam/projects/hallways copy";
const ALONE = "/home/sam/projects/alone";
const COMP = "ab38b36d-ea2a-4948-bc01-f231ca4fa043";
const COMP_ALONE = "6f5c1a53-0a77-4b0e-8d35-3c5a6de2a7f1";
const STUDIO_WINDOW = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1 };

function listedIn(projectFolder: string, projectId: string, comp: string) {
  return listedComp(comp, "main", { project_directory: projectFolder, project: `${projectId}-asset`, comp_asset: comp }, "running", 1, null, null, projectId);
}

const HALLWAYS_MAIN = listedIn(HALLWAYS, "hallways-1", COMP);
const COPY_MAIN = listedIn(THE_COPY, "copy-1", COMP);
const ALONE_MAIN = listedIn(ALONE, "alone-1", COMP_ALONE);

test("a comp two open copies of a project hold is named with its project's id, and any other by itself", () => {
  const listed = [HALLWAYS_MAIN, COPY_MAIN, ALONE_MAIN];

  expect(theCompListedIn(listed, COMP, THE_COPY)).toBe(COPY_MAIN);
  expect(theCompListedIn(listed, COMP, null)).toBe(HALLWAYS_MAIN);
  expect(theCompListedIn(listed, "hallways-1", HALLWAYS)).toBeNull();
  expect(theNameTheRuntimeTakes(listed, COMP, THE_COPY)).toBe(`copy-1/${COMP}`);
  expect(theNameTheRuntimeTakes(listed, COMP, HALLWAYS)).toBe(`hallways-1/${COMP}`);
  expect(theNameTheRuntimeTakes(listed, COMP_ALONE, ALONE)).toBe(COMP_ALONE);
  expect(theNameTheRuntimeTakes([HALLWAYS_MAIN, ALONE_MAIN], COMP, HALLWAYS)).toBe(COMP);
  expect(theNameTheRuntimeTakes(listed, "hallways-1", HALLWAYS)).toBe("hallways-1");
});

test("a window means the comp of its own project, also before the runtime lists it, and any window the only project holding one", async () => {
  const askedBy = async (everyCompListed: readonly ReturnType<typeof listedIn>[], comp: string, windowContentsId: number) => {
    const listedFrom = (projectFolder: string) => everyCompListed.filter((each) => each.location?.project_directory === projectFolder);
    return Effect.runPromise(
      Effect.all([projectFolderOfTheCompAWindowNames(comp, { windowContentsId }), theNameTheRuntimeTakesForTheCompAWindowNames(comp, { windowContentsId })]).pipe(
        Effect.provide(
          studioServicesLayerForTest({
            localApiSocketPath: "/nowhere.sock",
            studioWindow: { windowContentsId: STUDIO_WINDOW.windowContentsId, projectFolder: THE_COPY },
            everyCompListed,
            namesACompOfTheProject: (projectFolder, named) => listedFrom(projectFolder).some((each) => each.comp === named),
            aCompIsListedFrom: (projectFolder) => listedFrom(projectFolder).length > 0,
            projectsBeforeAChangeShown: new ProjectsBeforeAChangeShown("/nowhere"),
          }),
        ),
      ),
    );
  };

  expect(await askedBy([HALLWAYS_MAIN, COPY_MAIN], COMP, STUDIO_WINDOW.windowContentsId)).toEqual([THE_COPY, `copy-1/${COMP}`]);
  expect((await askedBy([HALLWAYS_MAIN], COMP, STUDIO_WINDOW.windowContentsId))[0]).toBe(THE_COPY);
  expect(await askedBy([HALLWAYS_MAIN, COPY_MAIN, ALONE_MAIN], COMP_ALONE, STUDIO_WINDOW.windowContentsId)).toEqual([ALONE, COMP_ALONE]);
  expect(await askedBy([ALONE_MAIN], COMP_ALONE, PROJECTS_WINDOW_CONTENTS_ID)).toEqual([ALONE, COMP_ALONE]);
});
