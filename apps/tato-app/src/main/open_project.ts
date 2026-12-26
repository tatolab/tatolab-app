// Opening projects, each in its own studio window: a folder that is itself a project, chosen in the
// app's own dialog, from the Projects window's recent projects, or made new, and remembered among
// the recent projects. A studio window's project is named by the runtime's `list_assets`, its
// imports listed by its `list_dependencies` and each copy under `imports/` named by `list_assets`,
// and read again whenever one of those folders changes or the runtime starts answering.

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Clock, Effect, Result } from "effect";
import { newProjectFolderNameRefusal, newProjectFolderNameSuggestedBy, projectNameNumbered, UNTITLED_PROJECT_NAME } from "../shared/new_project_folder_name.js";
import { projectAsListed, compsOfTheProjectIn } from "../shared/project_as_listed.js";
import type {
  CompOfAnImportedProject,
  ChosenProjectFolder,
  ImportedProject,
  NewProjectDefaults,
  OpenProjectReading,
  ProjectArchiveChosenToImport,
  RecentProject,
  ProjectFolderChosenFor,
  ProjectTheRuntimeNames,
  ProjectUpdateOnOpen,
} from "../shared/tatolab_backend_contract.js";
import { realFolderOf, realPathOrAsGiven, somethingIsAt } from "./file_system_entries_on_this_machine.js";
import type { ListedProjectDependency } from "./project_dependencies_on_the_wire.js";
import {
  closeProject,
  createProject,
  deleteProject,
  describeRuntime,
  loadTheProjectAsListed,
  describeProjectAction,
  duplicateProject,
  importAsset,
  importProject,
  listDependencies,
  listComps,
  openProject,
  readProjectFile,
  reloadProject,
  removeProject,
  renameProject,
  setProjectCover,
  setProjectDescription,
  summarizeTheProject,
  updateDependency,
} from "./runtime_operations.js";
import { ProjectDialogs, RecentProjects, StudioWindows, thenAStatusRound, ThisMachinesFolders } from "./studio_runtime.js";
import { catalogForTheRuntime, catalogsDownloadToUpdateTo } from "./catalog_for_the_runtime.js";
import { isAMarketplaceDownload } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import type { RuntimeControl } from "./tatolab_runtime_control_operation_call.js";
import { importFolderInsideTheWorkspace, PROJECT_IMPORTS_FOLDER } from "./workspace_dependencies.js";
import { projectFolderOfTheOpenProject } from "./open_project_files.js";
import { describeCaughtFailure, type Result as PlainResult } from "./result.js";
import { noRuntimeAnsweredYet } from "./runtime_control_failures.js";
import { CommandRefused } from "./window_command.js";

/** How long the folders must stay quiet after a change before they are read again, so one save that touches a file several times reads once. */
export const OPEN_PROJECT_REREAD_QUIET_MS = 150;

/** What the app's project folder dialog is opened for: an existing project, or the folder a new project goes in. */
export type ProjectFolderDialogPurpose = ProjectFolderChosenFor | "new_project_location";

/** Asks the person for a folder in the desktop's dialog, opened at `defaultFolder`. `null` when they cancel. */
export type ProjectFolderDialog = (purpose: ProjectFolderDialogPurpose, defaultFolder: string) => Promise<PlainResult<string | null, string>>;

/** The folder new projects go in, inside the platform's Documents folder. */
export const NEW_PROJECTS_FOLDER_INSIDE_DOCUMENTS = "Tato Studio";

/** How many numbered names are tried for a new, imported or duplicated project's folder before the plain one is offered and the runtime or the sheet refuses it. */
const NUMBERED_NAMES_TRIED = 1_000;

/** How often a removal, a deletion or an update the runtime queued is asked about while the Projects window waits for it. */
export const PROJECT_REMOVAL_FOLLOW_INTERVAL_MS = 250;
/** How long, on the monotonic clock, the Projects window waits at most for a removal or deletion to end. */
export const PROJECT_REMOVAL_LONGEST_WAIT_MS = 60_000;
/** How long, on the monotonic clock, the Projects window waits at most for a project's update to end: uv may download every package the project needs. */
export const PROJECT_UPDATE_LONGEST_WAIT_MS = 30 * 60_000;

/** The words a duplicate's folder name takes after the original's: `pattern copy`, then `pattern copy 2`, …. */
const DUPLICATE_FOLDER_NAME_SUFFIX = "copy";

/** The name an imported project is suggested when its `.zip`'s name cannot be a folder name. */
const IMPORTED_PROJECT_NAME = "Imported project";

/** Calls `onChange` whenever an entry directly in `folder` changes; the answer stops watching, and is `null` for a folder that cannot be watched. */
export type FolderEntriesWatch = (folder: string, onChange: () => void) => (() => void) | null;

/** A project folder opened before, and when, in milliseconds since the epoch on the wall clock, for display. */
export interface RecentProjectFolderOpened {
  folder: string;
  opened_at_wall_clock_ms: number;
}

/** Where the projects opened are remembered between launches, recent first. */
export interface RecentProjectFolders {
  /** The folders remembered, recent first; none when none are. */
  readRecentFolders(): Promise<RecentProjectFolderOpened[]>;
  /** Put `folder` first, opened at `openedAtWallClockMs`; refused in words when it could not be written, though it stays open until the app quits. */
  rememberOpened(folder: string, openedAtWallClockMs: number): Promise<PlainResult<void, string>>;
  /** Forget `folder`; nothing changes when it is not remembered, and refused in words when the file could not be written. */
  forget(folder: string): Promise<PlainResult<void, string>>;
}

/** Asks the person for a project `.zip` in the desktop's open dialog, opened at `defaultFolder`. `null` when they cancel. */
export type ProjectArchiveDialog = (defaultFolder: string) => Promise<PlainResult<string | null, string>>;

/** Asks the person for an image to show a project by, in the desktop's open dialog, opened at `defaultFolder`. `null` when they cancel. */
export type ProjectCoverImageDialog = (defaultFolder: string) => Promise<PlainResult<string | null, string>>;

/** Asks the person for an OpenColorIO setup file, an `.ocio`, for a project to take its color from, in the desktop's open dialog, opened at `defaultFolder`. `null` when they cancel. */
export type OcioFileDialog = (defaultFolder: string) => Promise<PlainResult<string | null, string>>;

/** The image files a project cover can be chosen from, by extension, with the media type each is read back as. */
export const PROJECT_COVER_IMAGE_MEDIA_TYPES: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/** The media type a window shows the image at `imagePath` as, by its extension; `undefined` for a file no window shows as a cover. */
function projectCoverImageMediaTypeOf(imagePath: string): string | undefined {
  return PROJECT_COVER_IMAGE_MEDIA_TYPES[path.extname(imagePath).toLowerCase()];
}

/** The folder in a project a chosen cover image is imported into. */
const PROJECT_COVER_IMAGES_FOLDER = "media";

/** What a studio window's project reaches: a folder watch, a timer, its window, and the runtime that lists its imports. */
export interface OpenProjectOfAStudioWindowSources {
  watchFolderEntries: FolderEntriesWatch;
  /** Runs `work` once after `delayMs`; the answer cancels it. */
  runAfter: (delayMs: number, work: () => void) => () => void;
  sendTheWindowTheOpenProject: (reading: OpenProjectReading) => void;
  projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime;
}

/** What the runtime answers about the project in a folder, each refused in the runtime's words or that no runtime answered. */
export interface ProjectReadingsOfTheRuntime {
  /** Its UUID and name, from `list_assets`. */
  nameTheProject: (projectFolder: string) => Promise<PlainResult<ProjectTheRuntimeNames, string>>;
  /** Each project it imports, from `list_dependencies`. */
  listTheDependencies: (projectFolder: string) => Promise<PlainResult<ListedProjectDependency[], string>>;
  /** The comps the import in a folder brings, from `list_comps`. */
  listTheCompsOfAnImport: (importFolder: string) => Promise<PlainResult<CompOfAnImportedProject[], string>>;
}

/** The first of `name`, `name 2`, `name 3`, … that nothing in `location` holds as `<that name><extension>`; `name` itself when every one tried is taken, for the runtime or the sheet to refuse. */
function firstNumberedNameNothingHoldsIn(location: string, name: string, extension = ""): Effect.Effect<string> {
  return Effect.promise(async () => {
    for (let number = 1; number <= NUMBERED_NAMES_TRIED; number += 1) {
      const numberedName = projectNameNumbered(name, number);
      if (!(await somethingIsAt(path.join(location, `${numberedName}${extension}`)))) return numberedName;
    }
    return name;
  });
}

/** The name a project imported from `archive` suggests: the `.zip`'s file name without its extension, or `Imported project` for a name that is only the extension. */
function projectNameOfTheArchive(archive: string): string {
  return newProjectFolderNameSuggestedBy(path.basename(archive).replace(/\.zip$/i, "")) ?? IMPORTED_PROJECT_NAME;
}

/** Each import the runtime lists, its copy under `imports/` named by the runtime, with the comps it brings. */
async function importsOfTheOpenProject(
  projectFolder: string,
  listedDependencies: readonly ListedProjectDependency[],
  projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime,
): Promise<ImportedProject[]> {
  return Promise.all(
    listedDependencies.map(async ({ dependency }): Promise<ImportedProject> => {
      const listedAs = { project: dependency.project, name: dependency.folder, folder: dependency.folder, copied_from: dependency.source, comps: [] };
      const importFolder = importFolderInsideTheWorkspace(projectFolder, dependency.folder);
      if (importFolder === null) return { ...listedAs, source: { kind: "folder_unreadable", folder: projectFolder, refusal: `imports/${dependency.folder} is no folder name.` } };
      const importedProject = await projectReadingsOfTheRuntime.nameTheProject(importFolder);
      if (!importedProject.ok) return { ...listedAs, source: { kind: "folder_unreadable", folder: importFolder, refusal: importedProject.failure } };
      const comps = await projectReadingsOfTheRuntime.listTheCompsOfAnImport(importFolder);
      return { ...listedAs, name: importedProject.value.name, source: { kind: "folder", project: importedProject.value }, comps: comps.ok ? comps.value : [] };
    }),
  );
}

/** The project in `projectFolder` as the runtime names it, with each import the runtime lists. */
export async function readTheProjectIn(projectFolder: string, projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime): Promise<OpenProjectReading> {
  const named = await projectReadingsOfTheRuntime.nameTheProject(await realPathOrAsGiven(path.resolve(projectFolder)));
  if (!named.ok) return { kind: "unreadable", folder: projectFolder, refusal: named.failure };
  const project = named.value;
  const listed = await projectReadingsOfTheRuntime.listTheDependencies(project.folder);
  return {
    kind: "read",
    open_project: listed.ok
      ? { project, imports: await importsOfTheOpenProject(project.folder, listed.value, projectReadingsOfTheRuntime), imports_not_listed_because: null }
      : { project, imports: [], imports_not_listed_because: listed.failure },
  };
}

/** The folders whose entries decide what the project reads: its own, its `imports/`, and each import's folder. */
function foldersTheReadingDependsOn(projectFolder: string, reading: OpenProjectReading): string[] {
  // A folder not made yet, as a new project's before the runtime creates its project, appears in its parent.
  if (reading.kind !== "read") return [projectFolder, path.dirname(projectFolder)];
  const importFolders = reading.open_project.imports.map((importedProject) => (importedProject.source.kind === "folder" ? importedProject.source.project.folder : importedProject.source.folder));
  return [...new Set([reading.open_project.project.folder, path.join(reading.open_project.project.folder, PROJECT_IMPORTS_FOLDER), ...importFolders])];
}

/** `<Documents>/Tato Studio`, where new projects go. */
const defaultNewProjectLocation = ThisMachinesFolders.use(({ documentsDirectory }) => Effect.succeed(path.join(documentsDirectory, NEW_PROJECTS_FOLDER_INSIDE_DOCUMENTS)));

/** Nothing when `folder` is one of the recent projects; refused naming it otherwise. */
const oneOfTheRecentFolders = Effect.fn("oneOfTheRecentFolders")(function* (folder: string) {
  const recentFolders = yield* (yield* RecentProjects).readRecentFolders;
  if (!recentFolders.some((recentFolder) => recentFolder.folder === folder)) return yield* new CommandRefused({ words: `${folder} is not one of the recent projects.` });
});

/** `folder` put first among the recent projects, stamped with the wall clock now. */
const rememberAmongTheRecentProjects = Effect.fn("rememberAmongTheRecentProjects")(function* (folder: string) {
  const openedAtWallClockMs = yield* Clock.currentTimeMillis;
  yield* (yield* RecentProjects).rememberOpened(folder, openedAtWallClockMs);
});

/** `<location>/<name>` for a project the runtime makes there, `location` made when missing; refused for a name that is no folder name, a relative `location`, or a folder that exists. */
const newProjectDirectoryFor = Effect.fn("newProjectDirectoryFor")(function* (name: string, location: string) {
  const nameRefusal = newProjectFolderNameRefusal(name);
  if (nameRefusal !== null) return yield* new CommandRefused({ words: nameRefusal });
  if (!path.isAbsolute(location)) return yield* new CommandRefused({ words: `${location} is not a full path to a folder.` });
  const projectDirectory = path.join(location, name.trim());
  if (yield* Effect.promise(() => somethingIsAt(projectDirectory))) return yield* new CommandRefused({ words: `${projectDirectory} already exists. Choose another name or location.` });
  yield* Effect.tryPromise({
    try: () => mkdir(location, { recursive: true }),
    catch: (mkdirFailure) => new CommandRefused({ words: `Tato Studio couldn't make the folder ${location}: ${describeCaughtFailure(mkdirFailure)}` }),
  });
  return projectDirectory;
});

/**
 * The project in `folder` brought up on the runtime from what is on disk, running, then a status round: opened when the runtime holds it closed; reloaded when it holds
 * it open with a failed project, since the runtime retries a failed project only on a reload; and one running with none failed left as it runs.
 */
export const openTheProjectFromDiskOnTheRuntime = Effect.fn("openTheProjectFromDiskOnTheRuntime")(function* (folder: string) {
  const { running, a_project_has_failed: aProjectHasFailed } = projectAsListed(yield* listComps(), folder);
  if (running === "closed") {
    yield* thenAStatusRound(openProject(folder));
    return;
  }
  if (aProjectHasFailed) yield* thenAStatusRound(reloadProject(folder));
});

/**
 * The project in `folder`, which a window shows, opened on a runtime that just started and holds it closed, as the app's runtime does every project at its start,
 * then a status round. One the runtime holds open is left as it runs, and one failed for crashing the runtime is left closed, so it cannot crash each runtime that starts.
 */
export const openTheProjectOnTheRuntimeThatStarted = Effect.fn("openTheProjectOnTheRuntimeThatStarted")(function* (folder: string) {
  const listedComps = yield* listComps();
  if (projectAsListed(listedComps, folder).running !== "closed") return;
  const keepsCrashingTheRuntime = compsOfTheProjectIn(listedComps, folder).some((listedComp) => listedComp.condition?.diagnostics.some((diagnostic) => diagnostic.kind === "keeps_crashing_the_runtime") ?? false);
  if (!keepsCrashingTheRuntime) yield* thenAStatusRound(openProject(folder));
});

/**
 * `folder` opened in its studio window and remembered among the recent projects; a project no studio window holds is first brought up on the runtime from disk
 * as `openTheProjectFromDiskOnTheRuntime` does, whose status round, asked for as the open is queued, lists it loading by the time its new window has read it, and one whose window is open or opening is
 * left as the person left it. Refused, once its window shows it, saying what did not happen.
 */
const openAndRememberTheFolder = Effect.fn("openAndRememberTheFolder")(function* (
  folder: string,
  howTheRuntimeOpensTheProject: "open_it_from_disk" | "the_runtime_opens_the_new_project_itself" = "open_it_from_disk",
) {
  const studioWindows = yield* StudioWindows;
  const opened =
    howTheRuntimeOpensTheProject === "open_it_from_disk" && !studioWindows.aStudioWindowIsOpenOrOpeningFor(folder)
      ? yield* Effect.result(openTheProjectFromDiskOnTheRuntime(folder))
      : Result.succeed(undefined);
  yield* studioWindows.openTheProjectInItsStudioWindow(folder);
  const remembered = yield* Effect.result(rememberAmongTheRecentProjects(folder));
  const failuresAfterTheWindowOpened = [
    ...(Result.isFailure(opened) ? [`the runtime did not open it: ${opened.failure.words}`] : []),
    ...(Result.isFailure(remembered) ? [`Tato Studio could not remember it for next time: ${remembered.failure.words}`] : []),
  ];
  if (failuresAfterTheWindowOpened.length > 0) return yield* new CommandRefused({ words: `${folder} is open, but ${failuresAfterTheWindowOpened.join("; and ")}` });
});

/** The folder the person chooses in the project folder dialog, opened beside `openProjectFolder` (the asking window's project) or at home, opened in its studio window; `null` when they cancel. */
export const chooseProjectFolder = Effect.fn("chooseProjectFolder")(function* (chosenFor: ProjectFolderChosenFor, openProjectFolder: string | null) {
  const { homeDirectory } = yield* ThisMachinesFolders;
  const chosenFolder = yield* (yield* ProjectDialogs).chooseAProjectFolder(chosenFor, openProjectFolder === null ? homeDirectory : path.dirname(openProjectFolder));
  if (chosenFolder === null) return null;
  const folder = yield* realFolderOf(chosenFolder);
  yield* openAndRememberTheFolder(folder);
  return { folder, project_creation: null } satisfies ChosenProjectFolder;
});

/** `<Documents>/Tato Studio`, and the first of `Untitled project`, `Untitled project 2`, … that nothing there holds. */
export const readNewProjectDefaults: Effect.Effect<NewProjectDefaults, never, ThisMachinesFolders> = Effect.gen(function* () {
  const location = yield* defaultNewProjectLocation;
  return { location, name: yield* firstNumberedNameNothingHoldsIn(location, UNTITLED_PROJECT_NAME) };
});

/** The project `.zip` the person chooses in the dialog opened at home, with where the Import project sheet starts for it; `null` when they cancel. */
export const chooseProjectArchiveToImport: Effect.Effect<ProjectArchiveChosenToImport | null, CommandRefused, ThisMachinesFolders | ProjectDialogs> = Effect.gen(function* () {
  const { homeDirectory } = yield* ThisMachinesFolders;
  const chosenArchive = yield* (yield* ProjectDialogs).chooseAProjectArchive(homeDirectory);
  if (chosenArchive === null) return null;
  const location = yield* defaultNewProjectLocation;
  const archive = path.resolve(chosenArchive);
  return { archive, location, name: yield* firstNumberedNameNothingHoldsIn(location, projectNameOfTheArchive(archive)) };
});

/**
 * The project `name` made in `location` from the `.zip` `archive` by the runtime's `import_project`, `location` made when missing, and opened. Refused with
 * nothing made for a name that is no folder name or that something in `location` already holds; the runtime's refusal in its own words.
 */
export const importProjectArchive = Effect.fn("importProjectArchive")(function* (archive: string, name: string, location: string) {
  if (!path.isAbsolute(archive)) return yield* new CommandRefused({ words: `${archive} is not a full path to a .zip.` });
  const projectDirectory = yield* newProjectDirectoryFor(name, location);
  const imported = yield* importProject(archive, projectDirectory);
  const folder = yield* realFolderOf(imported.folder);
  yield* openAndRememberTheFolder(folder);
  return { folder, project_creation: null } satisfies ChosenProjectFolder;
});

/** A new project made from the `.zip` `archive` in `<Documents>/Tato Studio`, under the first of `name`, `name 2`, … that nothing there holds, and opened, as `importProjectArchive` does. */
export const makeAProjectOfItsOwnFromTheArchive = Effect.fn("makeAProjectOfItsOwnFromTheArchive")(function* (archive: string, name: string) {
  const location = yield* defaultNewProjectLocation;
  return yield* importProjectArchive(archive, yield* firstNumberedNameNothingHoldsIn(location, newProjectFolderNameSuggestedBy(name) ?? IMPORTED_PROJECT_NAME), location);
});

/** The project in `folder`, one of the recent projects, named `name` through the runtime; its folder keeps its name. Refused for a blank name or any other folder, and in the runtime's own words. */
export const renameRecentProject = Effect.fn("renameRecentProject")(function* (folder: string, name: string) {
  yield* oneOfTheRecentFolders(folder);
  if (name.trim() === "") return yield* new CommandRefused({ words: "Give the project a name." });
  yield* renameProject(folder, name.trim());
});

/**
 * The project in `folder`, one of the recent projects, duplicated with its history into the first of `<folder> copy`, `<folder> copy 2`, … that nothing holds,
 * and the duplicate put first among the recent projects; it does not open. Answers the duplicate's folder; refused for any other folder, and in the runtime's own words.
 */
export const duplicateRecentProject = Effect.fn("duplicateRecentProject")(function* (folder: string) {
  yield* oneOfTheRecentFolders(folder);
  const duplicateFolderName = yield* firstNumberedNameNothingHoldsIn(path.dirname(folder), `${path.basename(folder)} ${DUPLICATE_FOLDER_NAME_SUFFIX}`);
  const duplicated = yield* duplicateProject(folder, path.join(path.dirname(folder), duplicateFolderName));
  const duplicateFolder = yield* realFolderOf(duplicated.folder);
  yield* rememberAmongTheRecentProjects(duplicateFolder).pipe(
    Effect.mapError(({ words }) => new CommandRefused({ words: `The duplicate is in ${duplicateFolder}, but Tato Studio could not remember it for next time: ${words}` })),
  );
  return duplicateFolder;
});

/** The cover of the project in `folder`, one of the recent projects, as a `data:` URL of its image; `null` when it has none or one that is no image a window shows. Refused for any other folder, and in the runtime's own words. */
export const readRecentProjectCover = Effect.fn("readRecentProjectCover")(function* (folder: string) {
  yield* oneOfTheRecentFolders(folder);
  const { cover_path: coverPath } = yield* summarizeTheProject(folder);
  if (coverPath === null) return null;
  const mediaType = projectCoverImageMediaTypeOf(coverPath);
  if (mediaType === undefined) return null;
  const coverBytes = yield* readProjectFile(folder, coverPath);
  return `data:${mediaType};base64,${coverBytes.toString("base64")}`;
});

/** The project in `folder`, one of the recent projects, described as `description` through the runtime; a blank one clears it. Refused for any other folder, and in the runtime's own words. */
export const setRecentProjectDescription = Effect.fn("setRecentProjectDescription")(function* (folder: string, description: string) {
  yield* oneOfTheRecentFolders(folder);
  yield* setProjectDescription(folder, description.trim() === "" ? null : description.trim());
});

/** The image the person chooses to show a project by, in the dialog opened at home; `null` when they cancel. */
export const chooseProjectCoverImage: Effect.Effect<string | null, CommandRefused, ThisMachinesFolders | ProjectDialogs> = Effect.gen(function* () {
  const { homeDirectory } = yield* ThisMachinesFolders;
  const chosenImage = yield* (yield* ProjectDialogs).chooseAProjectCoverImage(homeDirectory);
  return chosenImage === null ? null : path.resolve(chosenImage);
});

/**
 * The project in `folder`, one of the recent projects, shown by `image`, an image file on this machine, which the runtime imports into its `media/` under the
 * image's own name, numbered past one already there; `null` shows it by its plain cover again. Refused for any other folder, an image of a kind a window
 * cannot show, and in the runtime's own words.
 */
export const setRecentProjectCover = Effect.fn("setRecentProjectCover")(function* (folder: string, image: string | null) {
  yield* oneOfTheRecentFolders(folder);
  if (image === null) {
    yield* setProjectCover(folder, null);
    return;
  }
  if (!path.isAbsolute(image)) return yield* new CommandRefused({ words: `${image} is not a full path to an image.` });
  if (projectCoverImageMediaTypeOf(image) === undefined) return yield* new CommandRefused({ words: `${path.basename(image)} is not a PNG, JPEG, WebP or GIF image.` });
  const extension = path.extname(image);
  const imageFileName = `${yield* firstNumberedNameNothingHoldsIn(path.join(folder, PROJECT_COVER_IMAGES_FOLDER), path.basename(image, extension), extension)}${extension}`;
  const imported = yield* importAsset(folder, image, `${PROJECT_COVER_IMAGES_FOLDER}/${imageFileName}`, null);
  yield* setProjectCover(folder, imported.asset);
});

/** How a removal, a deletion or an update of a project is told when it does not end done. */
interface ProjectActionEndWords {
  readonly failed: string;
  readonly canceled: string;
  readonly stillRunning: string;
}

/**
 * The removal, deletion or update `action` of a project, asked about until it ends: done, or refused with why it failed, was canceled, is no longer held, or is
 * still running past `longestWaitMs`, as `words` tell each when the runtime gives no words of its own.
 */
const followTheProjectActionToItsEnd = Effect.fn("followTheProjectActionToItsEnd")(function* (action: string, words: ProjectActionEndWords, longestWaitMs: number = PROJECT_REMOVAL_LONGEST_WAIT_MS) {
  const followedSinceNanos = yield* Clock.monotonicTimeNanos;
  const longestWaitNanos = BigInt(longestWaitMs) * 1_000_000n;
  while ((yield* Clock.monotonicTimeNanos) - followedSinceNanos <= longestWaitNanos) {
    const followed = yield* describeProjectAction(action);
    if (followed.kind === "not_held") return yield* new CommandRefused({ words: followed.words });
    const { state, failed_because: failedBecause } = followed.description;
    if (state === "done") return;
    if (state === "failed") return yield* new CommandRefused({ words: failedBecause ?? words.failed });
    if (state === "canceled") return yield* new CommandRefused({ words: words.canceled });
    yield* Effect.sleep(PROJECT_REMOVAL_FOLLOW_INTERVAL_MS);
  }
  return yield* new CommandRefused({ words: words.stillRunning });
});

/** The project in `folder`'s studio window closed and the project forgotten among the recent projects, `whatHappened` leading the words when it cannot be. */
const closeAndForgetTheProject = Effect.fn("closeAndForgetTheProject")(function* (folder: string, whatHappened: string) {
  yield* (yield* StudioWindows).closeTheStudioWindowOf(folder);
  yield* (yield* RecentProjects).forget(folder).pipe(Effect.mapError(({ words }) => new CommandRefused({ words: `${whatHappened}, but Tato Studio could not forget it: ${words}` })));
});

/**
 * The project in `folder`, one of the recent projects, taken off them, its files left where they are: the runtime stops and forgets each of its comps it
 * holds, deleting no file, so the next open or import of the folder loads it from disk afresh; answers once it has, its studio window closed and the project
 * forgotten here. Refused for any other folder, in the runtime's words when it failed, and when the runtime has not finished within
 * `PROJECT_REMOVAL_LONGEST_WAIT_MS`.
 */
export const removeRecentProject = Effect.fn("removeRecentProject")(function* (folder: string) {
  yield* oneOfTheRecentFolders(folder);
  if (compsOfTheProjectIn(yield* listComps(), folder).length > 0) {
    const action = yield* removeProject(folder);
    yield* followTheProjectActionToItsEnd(action, {
      failed: `The runtime could not remove ${folder}.`,
      canceled: `Removing ${folder} was canceled; the project is still here.`,
      stillRunning: `The runtime is still removing ${folder}. Its card stays here until it has.`,
    });
  }
  yield* closeAndForgetTheProject(folder, "The runtime let go of the project");
});

/**
 * The project in `folder`, one of the recent projects, deleted through the runtime, which stops and forgets its comps and moves its folder to the Trash;
 * answers once it has, its studio window closed and the project forgotten here. Refused for any other folder, in the runtime's words when it failed, and
 * when the runtime has not finished within `PROJECT_REMOVAL_LONGEST_WAIT_MS`.
 */
export const deleteRecentProject = Effect.fn("deleteRecentProject")(function* (folder: string) {
  yield* oneOfTheRecentFolders(folder);
  const action = yield* deleteProject(folder);
  yield* followTheProjectActionToItsEnd(action, {
    failed: `The runtime could not delete ${folder}.`,
    canceled: `Deleting ${folder} was canceled; the project is where it was.`,
    stillRunning: `The runtime is still deleting ${folder}. Its card stays here, and reads as gone from disk once the deletion finishes.`,
  });
  yield* closeAndForgetTheProject(folder, "The runtime deleted the project");
});

/**
 * The open project in `folder` closed through the runtime, which ends and unloads every project of it; answers once it has, refused in the runtime's words
 * when it failed, and when the runtime has not finished within `PROJECT_REMOVAL_LONGEST_WAIT_MS`.
 */
export const closeTheProjectToItsEnd = Effect.fn("closeTheProjectToItsEnd")(function* (folder: string) {
  const action = yield* thenAStatusRound(closeProject(folder));
  yield* thenAStatusRound(
    followTheProjectActionToItsEnd(action, {
      failed: `The runtime could not close ${folder}.`,
      canceled: `Closing ${folder} was canceled; the project is still open.`,
      stillRunning: `The runtime is still closing ${folder}, so its window stays open.`,
    }),
  );
});

/** The folder the person chooses for a new project, the dialog opened at `startingAt`, or at the default location when that is not absolute; `null` when they cancel. */
export const chooseNewProjectLocation = Effect.fn("chooseNewProjectLocation")(function* (startingAt: string) {
  const defaultFolder = path.isAbsolute(startingAt) ? startingAt : yield* defaultNewProjectLocation;
  return yield* (yield* ProjectDialogs).chooseAProjectFolder("new_project_location", defaultFolder);
});

/**
 * The project `name` created in `location` by the runtime's `create_project`, `location` made when missing, and opened. Refused with nothing created for a
 * name that is no folder name or that something in `location` already holds; the runtime's refusal in its own words.
 */
export const createNewProject = Effect.fn("createNewProject")(function* (name: string, location: string) {
  const projectDirectory = yield* newProjectDirectoryFor(name, location);
  const queued = yield* thenAStatusRound(createProject(projectDirectory));
  const folder = yield* realFolderOf(queued.project_directory);
  yield* openAndRememberTheFolder(folder, "the_runtime_opens_the_new_project_itself");
  return { folder, project_creation: queued } satisfies ChosenProjectFolder;
});

/** `folder`, one of the recent projects, opened and put first among them; refused for any other folder, and in words when it could not be remembered, though it opens. */
export const openRecentProject = Effect.fn("openRecentProject")(function* (folder: string) {
  yield* oneOfTheRecentFolders(folder);
  yield* openAndRememberTheFolder(folder);
});

/**
 * Each import of the project in `folder` downloaded from the Marketplace at a release the catalog has moved on from, copied again from the catalog's current
 * download, which the runtime answering runs; copying it again from scratch would copy the same old download. An import with files edited since its copy is
 * left as it is, as the copy from scratch leaves it, and so is one whose current release needs a newer runtime. A catalog that does not read, or a download or
 * copy refused, is logged and leaves that import to the copy from scratch.
 */
const marketplaceImportsBroughtToTheCatalogsRelease = Effect.fn("marketplaceImportsBroughtToTheCatalogsRelease")(function* (folder: string) {
  const marketplaceImports = (yield* listDependencies(folder, false)).filter((listed) => isAMarketplaceDownload(listed.dependency.source));
  if (marketplaceImports.length === 0) return;
  const catalog = yield* catalogForTheRuntime();
  if (catalog.kind === "not_read") {
    yield* Effect.logWarning("left the project's Marketplace imports at their releases; the catalog did not read").pipe(Effect.annotateLogs({ project_folder: folder, because: catalog.because }));
    return;
  }
  for (const listed of marketplaceImports) {
    if (listed.edited_files.length > 0) {
      yield* Effect.logInfo("left a Marketplace import edited since its copy at its release").pipe(Effect.annotateLogs({ project: listed.dependency.project, source: listed.dependency.source, project_folder: folder }));
      continue;
    }
    yield* catalogsDownloadToUpdateTo(catalog, listed).pipe(
      Effect.flatMap((download) =>
        download === null
          ? Effect.void
          : updateDependency(folder, listed.dependency.project, false, download.source).pipe(
              Effect.flatMap((update) =>
                update.kind === "updated"
                  ? Effect.logInfo("brought a Marketplace import to the catalog's release before updating its project").pipe(Effect.annotateLogs({ name: download.entry.name, version: download.entry.version, project_folder: folder }))
                  : Effect.logInfo("left a Marketplace import edited since its copy at its release").pipe(Effect.annotateLogs({ project: listed.dependency.project, source: listed.dependency.source, project_folder: folder })),
              ),
            ),
      ),
      Effect.catchTag("ModuleNeedsANewerRuntime", (needed) => Effect.logDebug("left a Marketplace import at its release").pipe(Effect.annotateLogs({ project: listed.dependency.project, project_folder: folder, because: needed.words }))),
      Effect.catch((failure) => Effect.logWarning("left a Marketplace import at its release; the project's update copies it again as it was").pipe(Effect.annotateLogs({ project: listed.dependency.project, project_folder: folder, because: failure.words }))),
    );
  }
});

/**
 * `folder`, one of the recent projects, brought to the runtime answering from scratch, then opened as `openRecentProject` opens it: its Marketplace imports not
 * edited since their copy brought to the catalog's current release first, its imports copied again, its first-party packages moved to the runtime's version, its
 * `.venv` made again, and, when `removeUnrecordedImportFolders`, each folder under `imports/` its file records no import in moved to the Trash. Refused with no
 * window opened in the runtime's words when the update or a project of the project failed.
 */
export const updateAndOpenRecentProject = Effect.fn("updateAndOpenRecentProject")(function* (folder: string, removeUnrecordedImportFolders: boolean) {
  yield* oneOfTheRecentFolders(folder);
  yield* marketplaceImportsBroughtToTheCatalogsRelease(folder).pipe(
    Effect.catch((failure) => Effect.logWarning("did not read the project's Marketplace imports before updating it").pipe(Effect.annotateLogs({ project_folder: folder, because: failure.words }))),
  );
  const fromScratch = { removeUnrecordedImportFolders };
  const { running } = projectAsListed(yield* listComps(), folder);
  const queued = yield* thenAStatusRound(loadTheProjectAsListed(folder, running !== "closed", fromScratch));
  yield* followTheProjectActionToItsEnd(
    queued.action,
    {
      failed: `The runtime could not update ${folder}.`,
      canceled: `Updating ${folder} was canceled.`,
      stillRunning: `The runtime is still updating ${folder}. Open it once it has finished.`,
    },
    PROJECT_UPDATE_LONGEST_WAIT_MS,
  );
  const failedProject = compsOfTheProjectIn(yield* listComps(), folder).find((listedComp) => listedComp.state === "failed");
  if (failedProject !== undefined) return yield* new CommandRefused({ words: failedProject.failed_because ?? `A project of ${folder} failed once it was updated.` });
  yield* openAndRememberTheFolder(folder);
});

/** What opening the project `summarized` would update on a runtime of `runtimeVersion`; `null` when that runtime last updated it. The folders its file records no import in ride along with an update and never ask for one. */
function updateOnOpenOf(summarized: { runtime_version_last_updated_with: string | null; unrecorded_import_folders: string[] }, runtimeVersion: string): ProjectUpdateOnOpen | null {
  if (summarized.runtime_version_last_updated_with === runtimeVersion) return null;
  return {
    last_updated_with_runtime_version: summarized.runtime_version_last_updated_with,
    runtime_version: runtimeVersion,
    unrecorded_import_folders: summarized.unrecorded_import_folders,
  };
}

/**
 * The recent projects, recent first, each with its project's name, description and last edit as the runtime reads them now, `null` where it could not, and what
 * opening it would update; one no runtime answered about is still to be read.
 */
export const readRecentProjects: Effect.Effect<RecentProject[], never, RecentProjects | RuntimeControl> = Effect.gen(function* () {
  const recentFolders = yield* (yield* RecentProjects).readRecentFolders;
  const [runtimeDescribed, summaries] = yield* Effect.all(
    [Effect.result(describeRuntime()), Effect.forEach(recentFolders, ({ folder }) => Effect.result(summarizeTheProject(folder)), { concurrency: "unbounded" })],
    { concurrency: "unbounded" },
  );
  const runtimeVersion = Result.isSuccess(runtimeDescribed) ? runtimeDescribed.success.version : null;
  return recentFolders.flatMap(({ folder, opened_at_wall_clock_ms }, index): RecentProject[] => {
    const summary = summaries[index];
    if (summary === undefined) return [];
    const summarized = Result.isSuccess(summary) ? summary.success : null;
    return [
      {
        folder,
        is_not_read_yet: Result.isFailure(summary) && noRuntimeAnsweredYet(summary.failure),
        update_on_open: summarized === null || runtimeVersion === null ? null : updateOnOpenOf(summarized, runtimeVersion),
        project_name: summarized?.name ?? null,
        project_description: summarized?.description ?? null,
        last_edited_at_wall_clock_ms: summarized?.last_edited_at_wall_clock_ms ?? null,
        has_a_chosen_cover: summarized !== null && summarized.cover_path !== null && projectCoverImageMediaTypeOf(summarized.cover_path) !== undefined,
        last_opened_at_wall_clock_ms: opened_at_wall_clock_ms,
      },
    ];
  });
});

/** The project one studio window shows, read from its folder and read again whenever one of its folders changes. */
export class OpenProjectOfAStudioWindow {
  private lastReading: OpenProjectReading;
  private stopWatchingTheFolders: Array<() => void> = [];
  private cancelThePendingReread: (() => void) | null = null;
  private hasStopped = false;

  constructor(
    readonly projectFolder: string,
    private readonly sources: OpenProjectOfAStudioWindowSources,
  ) {
    this.lastReading = { kind: "unreadable", folder: projectFolder, refusal: "The project has not been read yet." };
  }

  /** The project as last read. */
  readOpenProject(): OpenProjectReading {
    return this.lastReading;
  }

  /** `folder` as the folder of the project as last read or of one of its imports, or why it is not one. */
  projectFolderOfTheOpenProject(folder: string): PlainResult<string, string> {
    return projectFolderOfTheOpenProject(this.lastReading, folder);
  }

  /** Read the project, send it to the window and watch its folders; answers once it is read. */
  readAndWatch(): Promise<void> {
    return this.readAgainAndSend();
  }

  /** Read the project again and send it to the window, as the runtime starts answering. */
  readAgain(): Promise<void> {
    if (this.hasStopped) return Promise.resolve();
    this.cancelThePendingReread?.();
    this.cancelThePendingReread = null;
    return this.readAgainAndSend();
  }

  /** Stop watching the project's folders, as its window closes or the app quits. */
  stopWatching(): void {
    this.hasStopped = true;
    this.stopWatchingWhatIsWatched();
  }

  private stopWatchingWhatIsWatched(): void {
    this.cancelThePendingReread?.();
    this.cancelThePendingReread = null;
    for (const stopWatching of this.stopWatchingTheFolders) stopWatching();
    this.stopWatchingTheFolders = [];
  }

  private async readAgainAndSend(): Promise<void> {
    const reading = await readTheProjectIn(this.projectFolder, this.sources.projectReadingsOfTheRuntime);
    if (this.hasStopped) return;
    this.lastReading = reading;
    this.watchTheFoldersOf(reading);
    this.sources.sendTheWindowTheOpenProject(reading);
  }

  private watchTheFoldersOf(reading: OpenProjectReading): void {
    this.stopWatchingWhatIsWatched();
    this.stopWatchingTheFolders = foldersTheReadingDependsOn(this.projectFolder, reading).flatMap((folder) => {
      const stopWatching = this.sources.watchFolderEntries(folder, () => this.readAgainOnceQuiet());
      return stopWatching === null ? [] : [stopWatching];
    });
  }

  private readAgainOnceQuiet(): void {
    this.cancelThePendingReread?.();
    this.cancelThePendingReread = this.sources.runAfter(OPEN_PROJECT_REREAD_QUIET_MS, () => {
      this.cancelThePendingReread = null;
      void this.readAgainAndSend();
    });
  }
}
