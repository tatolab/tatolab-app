import path from "node:path";
import { expect, test } from "vitest";
import type { ListedComp } from "../shared/tatolab_backend_contract.js";
import { Effect, Layer } from "effect";
import { failedWith, succeeded, type Result } from "./result.js";
import { openTheCompsProjectFolder, type CompProjectFolderOpening } from "./comp_project_folder_opening.js";
import { FileManager, ListedComps, Terminal } from "./studio_runtime.js";
import { CommandRefused } from "./window_command.js";

function listedComp(displayName: string, projectDirectory: string | null): ListedComp {
  return {
    comp: `${displayName}-main-7a03be`,
    project_id: `${displayName}-project-7a03be`,
    display_name: displayName,
    location: projectDirectory === null ? null : { project_directory: projectDirectory, project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", comp_asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" },
    state: "running",
    node_count: 3,
    failed_because: null, capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null, action: null, step: null,
  };
}

/** The comp folders opened against `listedComps`, with `existingFolders` on this machine and the terminal answering `terminalAnswer`; with every folder shown and every terminal opened. */
function openingOverFakes(existingFolders: readonly string[], terminalRefusal: string | null = null) {
  const foldersShownInTheFileManager: string[] = [];
  const terminalOpenedInFolders: string[] = [];
  const openedWhenAnExistingFolder = (folder: string, refusalWhenMissing: string, opened: string[]) =>
    existingFolders.includes(folder) ? Effect.sync(() => void opened.push(folder)) : Effect.fail(new CommandRefused({ words: refusalWhenMissing }));
  const servicesOfTheOpening = Layer.mergeAll(
    Layer.succeed(ListedComps, {
      compAssetsOfTheProject: () => new Set(),
      namesACompOfTheProject: () => false,
      aCompIsListedFrom: () => true,
      theProjectIsListedOpen: () => true,
      listedComp: (compId) => LISTED_COMPS.find((listedComp) => listedComp.comp === compId) ?? null,
      nameTheRuntimeTakes: (compId) => compId,
      compsOfTheProject: () => LISTED_COMPS,
    }),
    Layer.succeed(FileManager, { showAnExistingFolder: (folder, refusalWhenMissing) => openedWhenAnExistingFolder(folder, refusalWhenMissing, foldersShownInTheFileManager) }),
    Layer.succeed(Terminal, {
      openInAnExistingFolder: (folder, refusalWhenMissing) =>
        terminalRefusal === null ? openedWhenAnExistingFolder(folder, refusalWhenMissing, terminalOpenedInFolders) : Effect.fail(new CommandRefused({ words: terminalRefusal })),
    }),
  );
  const open = (comp: string, opening: CompProjectFolderOpening): Promise<Result<void, string>> =>
    Effect.runPromise(
      openTheCompsProjectFolder(comp, null, opening).pipe(
        Effect.match({ onSuccess: () => succeeded(undefined), onFailure: (refused) => failedWith(refused.words) }),
        Effect.provide(servicesOfTheOpening),
      ),
    );
  return { open, foldersShownInTheFileManager, terminalOpenedInFolders };
}

const FRONT_DOOR_LOG_FOLDER = path.join("/Users/jonathanf/projects/front-door", ".streamlib", "logs");
const LISTED_COMPS = [listedComp("front-door", "/Users/jonathanf/projects/front-door"), listedComp("nowhere", null)];

test("the_listed_project_folder_of_the_comp_opens_in_the_file_manager_or_a_terminal", async () => {
  const { open, foldersShownInTheFileManager, terminalOpenedInFolders } = openingOverFakes(["/Users/jonathanf/projects/front-door"]);

  expect(await open("front-door-main-7a03be", "file_manager")).toEqual(succeeded(undefined));
  expect(await open("front-door-main-7a03be", "terminal")).toEqual(succeeded(undefined));

  expect(foldersShownInTheFileManager).toEqual(["/Users/jonathanf/projects/front-door"]);
  expect(terminalOpenedInFolders).toEqual(["/Users/jonathanf/projects/front-door"]);
});

test("a_comp_the_runtime_does_not_list_or_names_no_folder_for_or_whose_folder_is_gone_opens_nothing", async () => {
  const { open, foldersShownInTheFileManager, terminalOpenedInFolders } = openingOverFakes([]);

  expect(await open("gone", "terminal")).toEqual(
    failedWith("The runtime does not list gone, so Tato Studio has no project folder to open."),
  );
  expect(await open("nowhere-main-7a03be", "file_manager")).toEqual(
    failedWith("The runtime lists no project folder for nowhere."),
  );
  expect(await open("front-door-main-7a03be", "terminal")).toEqual(
    failedWith("/Users/jonathanf/projects/front-door is no longer a folder on this machine."),
  );
  expect(foldersShownInTheFileManager).toEqual([]);
  expect(terminalOpenedInFolders).toEqual([]);
});

test("the_log_folder_under_the_listed_project_folder_opens_in_the_file_manager", async () => {
  const { open, foldersShownInTheFileManager } = openingOverFakes(["/Users/jonathanf/projects/front-door", FRONT_DOOR_LOG_FOLDER]);

  expect(await open("front-door-main-7a03be", "log_folder_in_the_file_manager")).toEqual(succeeded(undefined));

  expect(foldersShownInTheFileManager).toEqual([FRONT_DOOR_LOG_FOLDER]);
});

test("a_log_folder_not_written_yet_opens_nothing_and_says_so", async () => {
  const { open, foldersShownInTheFileManager } = openingOverFakes(["/Users/jonathanf/projects/front-door"]);

  expect(await open("front-door-main-7a03be", "log_folder_in_the_file_manager")).toEqual(
    failedWith(`front-door has no log folder yet: ${FRONT_DOOR_LOG_FOLDER} is not on this machine.`),
  );
  expect(await open("nowhere-main-7a03be", "log_folder_in_the_file_manager")).toEqual(
    failedWith("The runtime lists no project folder for nowhere."),
  );
  expect(foldersShownInTheFileManager).toEqual([]);
});

test("the_terminals_refusal_reaches_the_window_in_its_own_words", async () => {
  const { open } = openingOverFakes(["/Users/jonathanf/projects/front-door"], "Terminal did not open on /Users/jonathanf/projects/front-door (exit status: 1)");

  expect(await open("front-door-main-7a03be", "terminal")).toEqual(failedWith("Terminal did not open on /Users/jonathanf/projects/front-door (exit status: 1)"));
});

