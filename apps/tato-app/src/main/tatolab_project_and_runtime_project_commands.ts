import { finishedPicturesSubjectOf } from "./finished_pictures_followed_for_the_windows.js";
import { inWordsWhereTheRuntimeIsTooOldToMeasure, livePerformanceSubjectOf, THE_PROJECT_IS_NOT_OPEN } from "./live_performance_followed_for_the_windows.js";
import { compGraphSubjectOf, isTheCompFollowedUnder } from "./comp_graph_changes_followed_for_the_windows.js";
import { projectFolderOfTheCompAWindowNames, theNameTheRuntimeTakesForTheCompAWindowNames } from "./comp_of_one_project.js";
import { chooseACompProjectFolder, createACompProject, openACompProject } from "./comp_project_adding.js";
import { openTheCompsProjectFolder, type CompProjectFolderOpening } from "./comp_project_folder_opening.js";
import { newCompDocumentPathNoFileHolds, PROJECT_COMPS_FOLDER } from "./new_comp_document_path.js";
import { pastHourAskedSchema, projectTickAskedSchema } from "@tatolab/tato-app-view-sdk/studio_host/studio_reading_schemas";
import { Effect, Schema, type ManagedRuntime } from "effect";
import {
  cancelProjectAction,
  createComp,
  deleteComp,
  describeNodeTypes,
  describeProjectAction,
  describeCompGraph,
  listAudioCaptureDevices,
  listVideoCaptureDevices,
  listProjectAssets,
  listProjectFiles,
  listNodeTypes,
  loadTheProjectAsListed,
  readAProjectTick,
  readNodeContents,
  readThePastHour,
  readProjectLogRecords,
  removeProject,
  setCompDisplayName,
} from "./runtime_operations.js";
import { ListedComps, LivePerformanceFollowed, FinishedPicturesFollowed, PersonEditingInStudio, ProjectLogsFollowed, CompGraphsFollowed, StudioWindows, thenAStatusRound, type StudioServices } from "./studio_runtime.js";
import { whenAWindowFollowsTheRuntime, windowFollowingTheRuntime } from "./window_following_the_runtime.js";
import { CommandRefused, windowCommand } from "./window_command.js";
import type { TatolabCommandFromWindow, TatolabWindowCommandHandlers } from "./tatolab_command_answers.js";

/** What Tato Studio calls each project edit in a refusal, as it asks and once done. */
const COMP_EDIT_WORDS = { rename: "renamed", delete: "deleted" } as const;

/** Where the runtime last listed the comp the window a command came from means by `compId`, its project folder and comp asset; refused naming why Tato Studio cannot `edit` it. */
const projectLocationTheRuntimeLastListedFor = Effect.fn("projectLocationTheRuntimeLastListedFor")(function* (compId: string, edit: keyof typeof COMP_EDIT_WORDS, commandFromWindow: TatolabCommandFromWindow) {
  const listedComp = (yield* ListedComps).listedComp(compId, yield* projectFolderOfTheCompAWindowNames(compId, commandFromWindow));
  if (listedComp === null) return yield* new CommandRefused({ words: `The runtime does not list ${compId}, so Tato Studio has no comp to ${edit}.` });
  if (listedComp.location === null) return yield* new CommandRefused({ words: `The runtime lists no project for ${listedComp.display_name}, so it cannot be ${COMP_EDIT_WORDS[edit]}.` });
  return listedComp.location;
});

/** `projectDirectory` when the runtime last listed a comp from it, so a command naming a folder acts only on a project the runtime holds; refused naming it otherwise. */
const projectFolderTheRuntimeLastListed = Effect.fn("projectFolderTheRuntimeLastListed")(function* (projectDirectory: string) {
  if ((yield* ListedComps).aCompIsListedFrom(projectDirectory)) return projectDirectory;
  return yield* new CommandRefused({ words: `The runtime lists no project from ${projectDirectory}.` });
});

/** The arguments of `rename_comp`: the project's id and the display name to show it under. */
const RenameCompArguments = Schema.Struct({ comp: Schema.String, display_name: Schema.String });

/** The arguments of `create_comp_in_the_open_project`: the display name to show the new project under. */
const CreateCompArguments = Schema.Struct({ display_name: Schema.String });

/** The arguments of a command on one project: its id. */
const CompArguments = Schema.Struct({ comp: Schema.String });

/** The arguments of a command on one project: its folder. */
const ProjectDirectoryArguments = Schema.Struct({ project_directory: Schema.String });

/** The arguments of `reload_project`: the project, and whether the runtime brings it to itself from scratch first. */
const ReloadProjectArguments = Schema.Struct({ project_directory: Schema.String, from_scratch: Schema.Boolean });

/** The arguments of `follow_finished_pictures` and `stop_following_finished_pictures`: the project's folder and the node by its id in its graph. */
const FinishedPicturesArguments = Schema.Struct({ project_directory: Schema.String, node: Schema.String });

/** `read_a_project_tick`'s arguments: the project's folder and the tick. */
const ReadAProjectTickArguments = Schema.Struct({ project_directory: Schema.String, tick: projectTickAskedSchema });

/** `read_node_contents`' arguments: the project's id and the node's, as the graph names them. */
const ReadNodeContentsArguments = Schema.Struct({ project_id: Schema.String, node: Schema.String });

/** `read_the_past_hour`'s arguments: the project's folder, and the nodes and wires asked for. */
const ReadThePastHourArguments = Schema.Struct({ project_directory: Schema.String, asked: pastHourAskedSchema });

/** `describe_node_types`' arguments: the project's folder and the node types to describe, each as `list_node_types` names it. */
const DescribeNodeTypesArguments = Schema.Struct({ project_directory: Schema.String, node_types: Schema.Array(Schema.String) });

/** The arguments of a command on one project action: its id. */
const ProjectActionArguments = Schema.Struct({ action: Schema.String });

/** `read_project_log_records`'s arguments: the project's folder, the project and project action to narrow to, and the cursors of the page before and of where the read stops, each `null` for none. */
const ReadProjectLogRecordsArguments = Schema.Struct({
  project_directory: Schema.String,
  project_id: Schema.NullOr(Schema.String),
  action: Schema.NullOr(Schema.String),
  after: Schema.NullOr(Schema.String),
  until: Schema.NullOr(Schema.String),
});

/**
 * `projectDirectory` when the window a command came from may ask the runtime about it: the folder of the window's own project or of
 * one of its imports, which the studio reads the log and node types of before its first run, or a project the runtime last listed a
 * project from; refused naming it otherwise.
 */
const projectFolderTheWindowMayAskTheRuntimeAbout = Effect.fn("projectFolderTheWindowMayAskTheRuntimeAbout")(function* (projectDirectory: string, commandFromWindow: TatolabCommandFromWindow) {
  const studioWindows = yield* StudioWindows;
  const folderOfTheWindowsOpenProject = studioWindows.folderOfTheWindowsOpenProject(commandFromWindow, projectDirectory);
  if (folderOfTheWindowsOpenProject !== null) return folderOfTheWindowsOpenProject;
  return yield* projectFolderTheRuntimeLastListed(projectDirectory);
});

/** The project in `projectDirectory`, where a command from `commandFromWindow` may ask the runtime about it and the runtime has it open: its folder, and the id the runtime lists it with. */
const openProjectTheWindowMayAskAbout = Effect.fn("openProjectTheWindowMayAskAbout")(function* (projectDirectory: string, commandFromWindow: TatolabCommandFromWindow) {
  const projectFolder = yield* projectFolderTheWindowMayAskTheRuntimeAbout(projectDirectory, commandFromWindow);
  const projectId = (yield* ListedComps).compsOfTheProject(projectFolder)[0]?.project_id;
  if (projectId === undefined) return yield* new CommandRefused({ words: THE_PROJECT_IS_NOT_OPEN });
  return { projectFolder, projectId };
});

/** The arguments of `choose_comp_project_folder`: what the folder is chosen for. */
const ChooseCompProjectFolderArguments = Schema.Struct({ chosen_for: Schema.Literals(["project_to_open", "new_project_directory"]) });

/** The arguments of `create_comp_project`: a folder chosen in the window, or `null` for one the runtime draws under `~/projects`. */
const CreateCompProjectArguments = Schema.Struct({ folder: Schema.NullOr(Schema.String) });

/** The arguments of `open_comp_project`: a folder chosen in the window. */
const OpenCompProjectArguments = Schema.Struct({ folder: Schema.String });

/** The window's `commandName { project }` on `studioRuntime`: the project folder the runtime last listed for the project, or its log folder, opened as `opening` asks, answering nothing. */
function compProjectFolderCommand(
  studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>,
  commandName: "open_comp_project_folder" | "open_terminal_at_comp_project" | "open_project_log_folder",
  opening: CompProjectFolderOpening,
) {
  return windowCommand(studioRuntime, commandName, CompArguments, ({ comp: compId }, commandFromWindow) =>
    projectFolderOfTheCompAWindowNames(compId, commandFromWindow).pipe(
      Effect.flatMap((projectFolder) => openTheCompsProjectFolder(compId, projectFolder, opening)),
      Effect.as(null),
    ),
  );
}

type CompAndRuntimeProjectCommandName =
  | "read_project_log_records"
  | "describe_comp_graph"
  | "read_node_contents"
  | "list_node_types"
  | "list_audio_capture_devices"
  | "list_video_capture_devices"
  | "describe_node_types"
  | "list_project_assets"
  | "remove_project"
  | "rename_comp"
  | "delete_comp"
  | "create_comp_in_the_open_project"
  | "open_comp_project_folder"
  | "open_terminal_at_comp_project"
  | "open_project_log_folder"
  | "choose_comp_project_folder"
  | "create_comp_project"
  | "open_comp_project"
  | "reload_project"
  | "describe_project_action"
  | "cancel_project_action"
  | "follow_comp_graph_changes"
  | "stop_following_comp_graph_changes"
  | "follow_project_log_records"
  | "stop_following_project_log_records"
  | "follow_live_performance"
  | "stop_following_live_performance"
  | "follow_finished_pictures"
  | "stop_following_finished_pictures"
  | "read_a_project_tick"
  | "read_the_past_hour";

/** The handlers of the window's commands on the projects and comps the runtime lists, their logs, graphs and comp actions, run on `studioRuntime`. */
export function projectAndRuntimeProjectCommandHandlersOf(
  studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>,
): Pick<TatolabWindowCommandHandlers, CompAndRuntimeProjectCommandName> {
  return {
    read_project_log_records: windowCommand(studioRuntime, "read_project_log_records", ReadProjectLogRecordsArguments, (reading, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(reading.project_directory, commandFromWindow).pipe(
        Effect.flatMap((projectFolder) => readProjectLogRecords(projectFolder, { project_id: reading.project_id, action: reading.action }, reading.after, reading.until)),
      ),
    ),
    describe_comp_graph: windowCommand(studioRuntime, "describe_comp_graph", CompArguments, ({ comp: compId }, commandFromWindow) =>
      theNameTheRuntimeTakesForTheCompAWindowNames(compId, commandFromWindow).pipe(Effect.flatMap(describeCompGraph)),
    ),
    read_node_contents: windowCommand(studioRuntime, "read_node_contents", ReadNodeContentsArguments, ({ project_id, node }) => readNodeContents(project_id, node)),
    list_node_types: windowCommand(studioRuntime, "list_node_types", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(Effect.flatMap(listNodeTypes)),
    ),
    list_audio_capture_devices: windowCommand(studioRuntime, "list_audio_capture_devices", Schema.Undefined, () => listAudioCaptureDevices()),
    list_video_capture_devices: windowCommand(studioRuntime, "list_video_capture_devices", Schema.Undefined, () => listVideoCaptureDevices()),
    describe_node_types: windowCommand(studioRuntime, "describe_node_types", DescribeNodeTypesArguments, ({ project_directory, node_types }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(Effect.flatMap((projectFolder) => describeNodeTypes(projectFolder, node_types))),
    ),
    list_project_assets: windowCommand(studioRuntime, "list_project_assets", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(Effect.flatMap(listProjectAssets)),
    ),
    cancel_project_action: windowCommand(studioRuntime, "cancel_project_action", ProjectActionArguments, ({ action }) => thenAStatusRound(cancelProjectAction(action))),
    remove_project: windowCommand(studioRuntime, "remove_project", ProjectDirectoryArguments, ({ project_directory }) =>
      projectFolderTheRuntimeLastListed(project_directory).pipe(Effect.flatMap((projectFolder) => thenAStatusRound(removeProject(projectFolder))), Effect.as(null)),
    ),
    rename_comp: windowCommand(studioRuntime, "rename_comp", RenameCompArguments, ({ comp: compId, display_name }, commandFromWindow) =>
      Effect.gen(function* () {
        const location = yield* projectLocationTheRuntimeLastListedFor(compId, "rename", commandFromWindow);
        const { author } = yield* PersonEditingInStudio;
        yield* thenAStatusRound(setCompDisplayName(location.project_directory, location.comp_asset, display_name, author));
        return null;
      }),
    ),
    delete_comp: windowCommand(studioRuntime, "delete_comp", CompArguments, ({ comp: compId }, commandFromWindow) =>
      Effect.gen(function* () {
        const location = yield* projectLocationTheRuntimeLastListedFor(compId, "delete", commandFromWindow);
        const { author } = yield* PersonEditingInStudio;
        yield* thenAStatusRound(deleteComp(location.project_directory, location.comp_asset, author));
        return null;
      }),
    ),
    create_comp_in_the_open_project: windowCommand(studioRuntime, "create_comp_in_the_open_project", CreateCompArguments, ({ display_name }, commandFromWindow) =>
      Effect.gen(function* () {
        const projectFolder = yield* (yield* StudioWindows).projectFolderOfTheWindow(commandFromWindow);
        const filesUnderTheCompsFolder = yield* listProjectFiles(projectFolder, PROJECT_COMPS_FOLDER);
        const { author } = yield* PersonEditingInStudio;
        const created = yield* thenAStatusRound(createComp(projectFolder, newCompDocumentPathNoFileHolds(display_name, filesUnderTheCompsFolder), display_name, author));
        return { comp_asset: created.comp_asset };
      }),
    ),
    reload_project: windowCommand(studioRuntime, "reload_project", ReloadProjectArguments, ({ project_directory, from_scratch }) =>
      Effect.gen(function* () {
        const projectFolder = yield* projectFolderTheRuntimeLastListed(project_directory);
        const listedOpen = (yield* ListedComps).theProjectIsListedOpen(projectFolder);
        const fromScratch = from_scratch ? { removeUnrecordedImportFolders: false } : null;
        return yield* thenAStatusRound(loadTheProjectAsListed(projectFolder, listedOpen, fromScratch));
      }),
    ),
    describe_project_action: windowCommand(studioRuntime, "describe_project_action", ProjectActionArguments, ({ action }) => describeProjectAction(action)),
    open_comp_project_folder: compProjectFolderCommand(studioRuntime, "open_comp_project_folder", "file_manager"),
    open_terminal_at_comp_project: compProjectFolderCommand(studioRuntime, "open_terminal_at_comp_project", "terminal"),
    open_project_log_folder: compProjectFolderCommand(studioRuntime, "open_project_log_folder", "log_folder_in_the_file_manager"),
    choose_comp_project_folder: windowCommand(studioRuntime, "choose_comp_project_folder", ChooseCompProjectFolderArguments, ({ chosen_for }) => chooseACompProjectFolder(chosen_for)),
    create_comp_project: windowCommand(studioRuntime, "create_comp_project", CreateCompProjectArguments, ({ folder }) => createACompProject(folder)),
    open_comp_project: windowCommand(studioRuntime, "open_comp_project", OpenCompProjectArguments, ({ folder }) => openACompProject(folder)),
    follow_comp_graph_changes: windowCommand(studioRuntime, "follow_comp_graph_changes", CompArguments, ({ comp: compId }, commandFromWindow) =>
      windowFollowingTheRuntime(commandFromWindow, "Only a studio window or a popped-out view follows a comp's graph.").pipe(
        Effect.flatMap((windowFollowing) =>
          Effect.gen(function* () {
            const projectFolder = yield* projectFolderOfTheCompAWindowNames(compId, commandFromWindow);
            yield* (yield* CompGraphsFollowed).follow(compGraphSubjectOf({ comp: compId, projectFolder }), windowFollowing);
          }),
        ),
        Effect.as(null),
      ),
    ),
    stop_following_comp_graph_changes: windowCommand(studioRuntime, "stop_following_comp_graph_changes", CompArguments, ({ comp: compId }, commandFromWindow) =>
      whenAWindowFollowsTheRuntime(commandFromWindow, (windowFollowing) => CompGraphsFollowed.use((followed) => followed.stopFollowingEverySubjectOf(windowFollowing, isTheCompFollowedUnder(compId)))),
    ),
    follow_project_log_records: windowCommand(studioRuntime, "follow_project_log_records", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(
        Effect.andThen(windowFollowingTheRuntime(commandFromWindow, "Only a studio window or a popped-out view follows a project's log.")),
        Effect.flatMap((windowFollowing) => ProjectLogsFollowed.use((followed) => followed.follow(project_directory, windowFollowing))),
        Effect.as(null),
      ),
    ),
    stop_following_project_log_records: windowCommand(studioRuntime, "stop_following_project_log_records", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      whenAWindowFollowsTheRuntime(commandFromWindow, (windowFollowing) => ProjectLogsFollowed.use((followed) => followed.stopFollowing(project_directory, windowFollowing))),
    ),
    follow_live_performance: windowCommand(studioRuntime, "follow_live_performance", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(
        Effect.andThen(windowFollowingTheRuntime(commandFromWindow, "Only a studio window or a popped-out view follows a project's live performance.")),
        Effect.flatMap((windowFollowing) => LivePerformanceFollowed.use((followed) => followed.follow(livePerformanceSubjectOf(commandFromWindow.windowContentsId, project_directory), windowFollowing))),
        Effect.as(null),
      ),
    ),
    stop_following_live_performance: windowCommand(studioRuntime, "stop_following_live_performance", ProjectDirectoryArguments, ({ project_directory }, commandFromWindow) =>
      whenAWindowFollowsTheRuntime(commandFromWindow, (windowFollowing) =>
        LivePerformanceFollowed.use((followed) => followed.stopFollowing(livePerformanceSubjectOf(commandFromWindow.windowContentsId, project_directory), windowFollowing)),
      ),
    ),
    follow_finished_pictures: windowCommand(studioRuntime, "follow_finished_pictures", FinishedPicturesArguments, ({ project_directory, node }, commandFromWindow) =>
      projectFolderTheWindowMayAskTheRuntimeAbout(project_directory, commandFromWindow).pipe(
        Effect.andThen(windowFollowingTheRuntime(commandFromWindow, "Only a studio window or a popped-out view follows a node's finished pictures.")),
        Effect.flatMap((windowFollowing) => FinishedPicturesFollowed.use((followed) => followed.follow(finishedPicturesSubjectOf(commandFromWindow.windowContentsId, project_directory, node), windowFollowing))),
        Effect.as(null),
      ),
    ),
    stop_following_finished_pictures: windowCommand(studioRuntime, "stop_following_finished_pictures", FinishedPicturesArguments, ({ project_directory, node }, commandFromWindow) =>
      whenAWindowFollowsTheRuntime(commandFromWindow, (windowFollowing) =>
        FinishedPicturesFollowed.use((followed) => followed.stopFollowing(finishedPicturesSubjectOf(commandFromWindow.windowContentsId, project_directory, node), windowFollowing)),
      ),
    ),
    read_a_project_tick: windowCommand(studioRuntime, "read_a_project_tick", ReadAProjectTickArguments, ({ project_directory, tick }, commandFromWindow) =>
      Effect.gen(function* () {
        const { projectId } = yield* openProjectTheWindowMayAskAbout(project_directory, commandFromWindow);
        return yield* readAProjectTick(projectId, tick).pipe(Effect.mapError(inWordsWhereTheRuntimeIsTooOldToMeasure));
      }),
    ),
    read_the_past_hour: windowCommand(studioRuntime, "read_the_past_hour", ReadThePastHourArguments, ({ project_directory, asked }, commandFromWindow) =>
      Effect.gen(function* () {
        const { projectFolder, projectId } = yield* openProjectTheWindowMayAskAbout(project_directory, commandFromWindow);
        return yield* readThePastHour(projectId, projectFolder, asked).pipe(Effect.mapError(inWordsWhereTheRuntimeIsTooOldToMeasure));
      }),
    ),
  };
}
