import path from "node:path";
import { externalControlsChangeSchema, keyOfAKeyboardSchema, nodeFileStartingPointSchema, pendingChangeSettlingSchema, portViewerTargetThroughADisplayViewSchema, projectTransactionAuthorSchema, remoteEventsAskedSchema } from "@tatolab/tato-app-view-sdk/studio_host/studio_reading_schemas";
import { Data, Effect, Schema, type ManagedRuntime } from "effect";
import type { BeatAsAPresenterFindsIt, JsonValue, KeyOfAKeyboard, OpenProjectReading, PoppedOutView, ProjectTransactionAuthor } from "../shared/tatolab_backend_contract.js";
import { isAJsonObject, isAJsonValue } from "./json_on_the_wire.js";
import { failedWith, succeeded, type Result } from "./result.js";
import type { TatolabAppSharedState } from "./tatolab_app_shared_state.js";
import { studioViewsOfTheOpenProject } from "./open_project_views.js";
import { checkTheOpenProjectsFile, createANodeFileInTheOpenProject, listTheOpenProjectsFiles, readTheOpenProjectsFile, saveTheOpenProjectsFile } from "./open_project_files.js";
import { importTheFilesThePersonChooses } from "./project_assets_imported_from_chosen_files.js";
import { changeExternalControls, learnExternalControl, listExternalControls, reportAKey, setRemoteEvents } from "./external_control_operations.js";
import { deleteAsset, listColorSpaces, readAssetPreview, relocateAsset, reloadProject, setNodeTypeGroup, setProjectOcio, setProjectTimeHeld, settleThePendingChange, undoOrRedo } from "./runtime_operations.js";
import { chooseOcioFileOfTheProject } from "./project_ocio_file.js";
import { aProjectOfTheProjectIsLoaded, loadedProjectsWhoseTimeIsNot } from "../shared/project_as_listed.js";
import { projectFolderOfTheCompAWindowNames } from "./comp_of_one_project.js";
import { ListedComps, PersonEditingInStudio, StudioWindows, thenAStatusRound, type StudioServices } from "./studio_runtime.js";
import { CommandRefused, windowCommand } from "./window_command.js";
import { fromResult } from "./result_as_effect.js";
import { type TatolabCommandFromWindow, NO_PROJECT_IN_THE_PROJECTS_WINDOW_REFUSAL, studioWindowTheCommandCameFrom, oneTextArgumentFrom, type TatolabWindowCommandHandlers, commandAnswerFrom, commandAnswerOfNothingFrom } from "./tatolab_command_answers.js";
import { showTheProjectBeforeAChange, stopShowingTheProjectBeforeAChange } from "./projects_before_a_change.js";

/** The asking window's project's folder handed to `ofTheFolder`; refused in the Projects window. */
function ofTheWindowsProject<Answer, Failure, Services>(
  commandFromWindow: TatolabCommandFromWindow,
  ofTheFolder: (projectFolder: string) => Effect.Effect<Answer, Failure, Services>,
): Effect.Effect<Answer, Failure | CommandRefused, Services | StudioWindows> {
  return StudioWindows.use((studioWindows) => studioWindows.projectFolderOfTheWindow(commandFromWindow)).pipe(Effect.flatMap(ofTheFolder));
}

/** The asking window's project's folder and the person editing in Studio handed to `byThePerson`, answering nothing; refused in the Projects window. */
function byThePersonEditingInTheWindowsProject<Answer, Failure, Services>(
  commandFromWindow: TatolabCommandFromWindow,
  byThePerson: (projectFolder: string, author: ProjectTransactionAuthor) => Effect.Effect<Answer, Failure, Services>,
): Effect.Effect<null, Failure | CommandRefused, Services | StudioWindows | PersonEditingInStudio> {
  return ofTheWindowsProject(commandFromWindow, (projectFolder) => PersonEditingInStudio.use(({ author }) => byThePerson(projectFolder, author))).pipe(Effect.as(null));
}

/** The window's `undo_in_the_open_project` or `redo_in_the_open_project` on `studioRuntime`: the runtime's `undo` or `redo` by the window's author on its project, answering the transaction it applied; refused in the Projects window, or in the runtime's own words. */
function undoOrRedoCommand(studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>, undoOrRedoTool: "undo" | "redo") {
  return windowCommand(studioRuntime, `${undoOrRedoTool}_in_the_open_project`, UndoOrRedoArguments, ({ author }, commandFromWindow) =>
    ofTheWindowsProject(commandFromWindow, (projectFolder) => undoOrRedo(undoOrRedoTool, projectFolder, author)),
  );
}

/** The arguments of `undo_in_the_open_project` and `redo_in_the_open_project`: the person or agent by the name history shows. */
const UndoOrRedoArguments = Schema.Struct({ author: projectTransactionAuthorSchema });

/** The arguments of `settle_the_pending_change_of_the_open_project`: the change by its request's id, and what the person settles about it. */
const SettleThePendingChangeArguments = Schema.Struct({ change: Schema.String, settling: pendingChangeSettlingSchema });

/** The arguments of `show_the_open_project_before_a_change` and of the command that stops showing it: the change by its request's id. */
const PendingChangeArguments = Schema.Struct({ change: Schema.String });

/** The arguments of `relocate_asset_in_the_open_project`: the UUID of an asset of the open project and its new path in the project. */
const RelocateAssetArguments = Schema.Struct({ asset: Schema.String, to_path: Schema.String });

/** The arguments of `set_node_type_group_in_the_open_project`: a node type the open project lists and the group to file it under, `null` to put it back where an import or its author files it. */
const SetNodeTypeGroupArguments = Schema.Struct({ node_type: Schema.String, group: Schema.NullOr(Schema.String) });

/** The arguments of `import_assets_into_the_open_project`: the `media_facts` members the dialog offers files of first, `null` for any. */
const ImportAssetsArguments = Schema.Struct({ media: Schema.NullOr(Schema.Array(Schema.String)) });

/** The arguments of `set_open_project_time_held`: whether the open project's time is to be held, or released. */
const SetOpenProjectTimeHeldArguments = Schema.Struct({ held: Schema.Boolean });

/**
 * The time of the project in `projectFolder` held or released as `held` says: `set_project_time_held` asked of the open project that runs
 * each comp of it the runtime last listed loaded whose time is not so already, every node running all the while, then a status round;
 * refused while it lists none loaded, or in the words of the runtime's first refusal.
 */
const setTheProjectsTimeHeld = Effect.fn("setTheProjectsTimeHeld")(function* (projectFolder: string, held: boolean) {
  const compsOfTheProject = (yield* ListedComps).compsOfTheProject(projectFolder);
  if (!aProjectOfTheProjectIsLoaded(compsOfTheProject)) {
    return yield* new CommandRefused({ words: `The project is not loaded yet, so there is no time to ${held ? "hold" : "release"}.` });
  }
  const [, refusals] = yield* thenAStatusRound(
    Effect.partition(new Set(loadedProjectsWhoseTimeIsNot(compsOfTheProject, held).map((listedComp) => listedComp.project_id)), (projectId) => setProjectTimeHeld(projectId, held), { concurrency: "unbounded" }),
  );
  const [firstRefusal] = refusals;
  if (firstRefusal !== undefined) return yield* Effect.fail(firstRefusal);
  return null;
});

/** The arguments of `report_a_key_to_the_open_project`: the key, and 1 as it is pressed or 0 as it is let go. */
const KeyReportedArguments = Schema.Struct({ key: keyOfAKeyboardSchema, position: Schema.Literals([0, 1]) });

/** `key` pressed or let go in the project in `projectFolder`, which hears it while it is open; refused while it is not. */
const reportAKeyToTheProject = Effect.fn("reportAKeyToTheProject")(function* (projectFolder: string, key: KeyOfAKeyboard, position: 0 | 1) {
  const projectId = (yield* ListedComps).compsOfTheProject(projectFolder)[0]?.project_id;
  if (projectId === undefined) return yield* new CommandRefused({ words: "The project is not loaded yet, so no key reaches it." });
  yield* reportAKey(projectId, key, position);
  return null;
});

/** The arguments of the commands on one asset of the open project: its UUID. */
const AssetArguments = Schema.Struct({ asset: Schema.String });

/** The arguments of `set_ocio_of_the_open_project`: the OpenColorIO setup the open project takes its color from, `null` for OCIO's ACES studio setup. */
const SetOcioArguments = Schema.Struct({ ocio: Schema.NullOr(Schema.String) });

/** After a save of `savedFile`, a `.py` file of `projectDirectory`, the open project read again as `tatolab dev` does on a save, then a status round; a closed one is left alone, and a refusal is logged in the runtime's own words. */
export const reloadTheOpenProjectAfterASaveOfItsPythonFile = Effect.fn("reloadTheOpenProjectAfterASaveOfItsPythonFile")(function* (projectDirectory: string, savedFile: string) {
  if (path.extname(savedFile) !== ".py" || !(yield* ListedComps).theProjectIsListedOpen(projectDirectory)) return;
  yield* thenAStatusRound(reloadProject(projectDirectory)).pipe(
    Effect.matchEffect({
      onSuccess: (queued) => Effect.logInfo("reloaded the project after a save of its Python file").pipe(Effect.annotateLogs({ action: queued.action })),
      onFailure: (refused) => Effect.logWarning("the runtime refused to reload the project after a save of its Python file").pipe(Effect.annotateLogs({ refusal: refused.words })),
    }),
    Effect.annotateLogs({ project_folder: projectDirectory, file: savedFile }),
  );
});

/** `save_project_file`: `text` saved to `file` of the open project `reading` holds when it still has `based_on_version`, then the project reloaded for a saved Python file it plays. */
const saveTheOpenProjectFileThenReload = Effect.fn("saveTheOpenProjectFileThenReload")(function* (reading: OpenProjectReading, file: string, text: string, basedOnVersion: string | null) {
  const saved = yield* saveTheOpenProjectsFile(reading, file, text, basedOnVersion);
  if (reading.kind === "read") yield* reloadTheOpenProjectAfterASaveOfItsPythonFile(reading.open_project.project.folder, file);
  return saved;
});

/** The asking window's open project as read now handed to `ofTheReading`; refused in the Projects window. */
function ofTheWindowsOpenProject<Answer, Failure, Services>(
  commandFromWindow: TatolabCommandFromWindow,
  ofTheReading: (reading: OpenProjectReading) => Effect.Effect<Answer, Failure, Services>,
): Effect.Effect<Answer, Failure | CommandRefused, Services | StudioWindows> {
  return StudioWindows.use((studioWindows) => studioWindows.openProjectReadingOfTheWindow(commandFromWindow)).pipe(Effect.flatMap(ofTheReading));
}

/** The arguments of `read_project_file` and `check_project_file`: an absolute path in the open project. */
const ProjectFileArguments = Schema.Struct({ file: Schema.String });

/** The arguments of `create_node_file`: an absolute path in the open project, and the runtime's template the new file is made from. */
const CreateNodeFileArguments = Schema.Struct({ file: Schema.String, starting_point: nodeFileStartingPointSchema });

/** The arguments of `save_project_file`: an absolute path in the open project, its whole text, and the version it was read at, `null` for a new file. */
const SaveProjectFileArguments = Schema.Struct({ file: Schema.String, text: Schema.String, based_on_version: Schema.NullOr(Schema.String) });

/** The arguments of `list_project_files`: the folder of the open project or of one of its imports. */
const ListProjectFilesArguments = Schema.Struct({ project_folder: Schema.String });

/** `pop_out_view`'s arguments as the window sends them, or why they are not. */
function popOutViewArgumentsFrom(commandArguments: unknown): Result<PoppedOutView, string> {
  const pinnedTo = isAJsonObject(commandArguments) ? commandArguments["pinned_to"] : undefined;
  if (
    !isAJsonObject(commandArguments) ||
    typeof commandArguments["view_type_id"] !== "string" ||
    typeof commandArguments["window_title"] !== "string" ||
    pinnedTo === undefined ||
    !isAJsonValue(pinnedTo)
  ) {
    return failedWith("pop_out_view needs `view_type_id`, the view type to pop out, `window_title`, the words its window is titled with, and `pinned_to`, a JSON value the window reads back");
  }
  return succeeded({ view_type_id: commandArguments["view_type_id"], window_title: commandArguments["window_title"], pinned_to: pinnedTo });
}

/** `pop_out_view`: a view pinned to `target` popped out of the asking studio window; refused from any other window. */
function popOutView(sharedState: TatolabAppSharedState, target: PoppedOutView, commandFromWindow: TatolabCommandFromWindow): Result<void, string> {
  const studioWindow = sharedState.appWindows.studioWindowWithContents(commandFromWindow.windowContentsId);
  if (studioWindow === null) return failedWith("Only a project's studio window can pop out one of its views.");
  sharedState.appWindows.popOutTheViewOf(studioWindow, target);
  return succeeded(undefined);
}

/** `send_to_python_language_server`'s arguments as the window sends them, or why they are not. */
function sendToPythonLanguageServerArgumentsFrom(commandArguments: unknown): Result<{ session: string; message: JsonValue }, string> {
  const message = isAJsonObject(commandArguments) ? commandArguments["message"] : undefined;
  const session = isAJsonObject(commandArguments) ? commandArguments["session"] : undefined;
  if (typeof session !== "string" || !isAJsonObject(message) || !isAJsonValue(message)) {
    return failedWith("send_to_python_language_server needs `session`, a language server's session, and `message`, one JSON-RPC message");
  }
  return succeeded({ session, message });
}

/** The port viewer the window asked for did not open, in the runtime's or the viewer addon's words. */
class PortViewerNotOpened extends Data.TaggedError("PortViewerNotOpened")<{ readonly words: string }> {}

/** The runtime did not take a window's report of its display's refresh, or the window holds no such port viewer open. */
class PortViewerPresentationNotReported extends Data.TaggedError("PortViewerPresentationNotReported")<{ readonly words: string }> {}

/** `port_viewers_window_on_screen`'s arguments. */
const PortViewersWindowOnScreenArguments = Schema.Struct({ is_on_screen: Schema.Boolean });

/** `report_port_viewer_presentation`'s arguments. */
const PortViewerPresentationArguments = Schema.Struct({ port_viewer: Schema.String, sequence: Schema.Int, presented_at_ns: Schema.Int, sent_at_ns: Schema.Int });

type OpenProjectCommandName =
  | "pop_out_view"
  | "read_popped_out_view"
  | "read_project_file"
  | "save_project_file"
  | "create_node_file"
  | "check_project_file"
  | "list_project_files"
  | "list_studio_views_of_the_open_project"
  | "read_open_project_transactions"
  | "undo_in_the_open_project"
  | "import_assets_into_the_open_project"
  | "relocate_asset_in_the_open_project"
  | "read_asset_preview_of_the_open_project"
  | "delete_asset_from_the_open_project"
  | "set_node_type_group_in_the_open_project"
  | "set_open_project_time_held"
  | "list_color_spaces_of_the_open_project"
  | "list_external_controls_of_the_open_project"
  | "learn_an_external_control"
  | "change_the_external_controls_of_the_open_project"
  | "report_a_key_to_the_open_project"
  | "set_remote_events_of_the_open_project"
  | "choose_ocio_file_of_the_open_project"
  | "set_ocio_of_the_open_project"
  | "read_the_person_editing_in_studio"
  | "redo_in_the_open_project"
  | "settle_the_pending_change_of_the_open_project"
  | "show_the_open_project_before_a_change"
  | "stop_showing_the_open_project_before_a_change"
  | "start_python_language_server"
  | "send_to_python_language_server"
  | "stop_python_language_server"
  | "open_port_viewer"
  | "close_port_viewer"
  | "port_viewer_picture_pixels_taken"
  | "port_viewers_window_on_screen"
  | "report_port_viewer_presentation";

/** The handlers of a studio window's commands on its open project: its files, transactions, assets, its time, views, pop-outs, language servers and port viewers, over `sharedState`, the converted ones run on `studioRuntime`. */
export function openProjectCommandHandlersOf(
  sharedState: TatolabAppSharedState,
  studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>,
): Pick<TatolabWindowCommandHandlers, OpenProjectCommandName> {
  return {
    pop_out_view: async (commandArguments, commandFromWindow) => {
      const target = popOutViewArgumentsFrom(commandArguments);
      if (!target.ok) return { ok: false, refusal: target.failure };
      return commandAnswerOfNothingFrom(popOutView(sharedState, target.value, commandFromWindow));
    },
    read_popped_out_view: async (_commandArguments, commandFromWindow) => ({
      ok: true,
      value: sharedState.appWindows.poppedOutViewOfTheWindowWithContents(commandFromWindow.windowContentsId),
    }),
    read_project_file: windowCommand(studioRuntime, "read_project_file", ProjectFileArguments, ({ file }, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, (reading) => readTheOpenProjectsFile(reading, file)),
    ),
    save_project_file: windowCommand(studioRuntime, "save_project_file", SaveProjectFileArguments, ({ file, text, based_on_version }, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, (reading) => saveTheOpenProjectFileThenReload(reading, file, text, based_on_version)),
    ),
    create_node_file: windowCommand(studioRuntime, "create_node_file", CreateNodeFileArguments, ({ file, starting_point }, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, (reading) => createANodeFileInTheOpenProject(reading, file, starting_point)),
    ),
    check_project_file: windowCommand(studioRuntime, "check_project_file", ProjectFileArguments, ({ file }, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, (reading) => checkTheOpenProjectsFile(reading, file)),
    ),
    list_project_files: windowCommand(studioRuntime, "list_project_files", ListProjectFilesArguments, ({ project_folder }, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, (reading) => listTheOpenProjectsFiles(reading, project_folder)),
    ),
    list_studio_views_of_the_open_project: windowCommand(studioRuntime, "list_studio_views_of_the_open_project", Schema.Undefined, (_nothing, commandFromWindow) =>
      ofTheWindowsOpenProject(commandFromWindow, studioViewsOfTheOpenProject),
    ),
    read_open_project_transactions: async (_commandArguments, commandFromWindow) => {
      const studioWindow = studioWindowTheCommandCameFrom(sharedState, commandFromWindow);
      return studioWindow.ok ? { ok: true, value: studioWindow.value.projectTransactionsFeed.readProjectTransactions() } : { ok: false, refusal: studioWindow.failure };
    },
    undo_in_the_open_project: undoOrRedoCommand(studioRuntime, "undo"),
    import_assets_into_the_open_project: windowCommand(studioRuntime, "import_assets_into_the_open_project", ImportAssetsArguments, ({ media }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => PersonEditingInStudio.use(({ author }) => importTheFilesThePersonChooses(projectFolder, media, author))),
    ),
    relocate_asset_in_the_open_project: windowCommand(studioRuntime, "relocate_asset_in_the_open_project", RelocateAssetArguments, ({ asset, to_path }, commandFromWindow) =>
      byThePersonEditingInTheWindowsProject(commandFromWindow, (projectFolder, author) => relocateAsset(projectFolder, asset, to_path, author)),
    ),
    read_asset_preview_of_the_open_project: windowCommand(studioRuntime, "read_asset_preview_of_the_open_project", AssetArguments, ({ asset }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => readAssetPreview(projectFolder, asset)).pipe(
        Effect.map(({ media_type, picture_bytes, pixel_width, pixel_height }) => ({ picture_url: `data:${media_type};base64,${picture_bytes.toString("base64")}`, pixel_width, pixel_height })),
      ),
    ),
    delete_asset_from_the_open_project: windowCommand(studioRuntime, "delete_asset_from_the_open_project", AssetArguments, ({ asset }, commandFromWindow) =>
      byThePersonEditingInTheWindowsProject(commandFromWindow, (projectFolder, author) => deleteAsset(projectFolder, asset, author)),
    ),
    set_node_type_group_in_the_open_project: windowCommand(studioRuntime, "set_node_type_group_in_the_open_project", SetNodeTypeGroupArguments, ({ node_type, group }, commandFromWindow) =>
      byThePersonEditingInTheWindowsProject(commandFromWindow, (projectFolder, author) => setNodeTypeGroup(projectFolder, node_type, group, author)),
    ),
    set_open_project_time_held: windowCommand(studioRuntime, "set_open_project_time_held", SetOpenProjectTimeHeldArguments, ({ held }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => setTheProjectsTimeHeld(projectFolder, held)),
    ),
    list_color_spaces_of_the_open_project: windowCommand(studioRuntime, "list_color_spaces_of_the_open_project", Schema.Undefined, (_commandArguments, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, listColorSpaces),
    ),
    list_external_controls_of_the_open_project: windowCommand(studioRuntime, "list_external_controls_of_the_open_project", Schema.Undefined, (_commandArguments, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, listExternalControls),
    ),
    learn_an_external_control: windowCommand(studioRuntime, "learn_an_external_control", Schema.Undefined, (_commandArguments, commandFromWindow) => ofTheWindowsProject(commandFromWindow, learnExternalControl)),
    change_the_external_controls_of_the_open_project: windowCommand(studioRuntime, "change_the_external_controls_of_the_open_project", externalControlsChangeSchema, (change, commandFromWindow) =>
      byThePersonEditingInTheWindowsProject(commandFromWindow, (projectFolder, author) => changeExternalControls(projectFolder, change, author)),
    ),
    report_a_key_to_the_open_project: windowCommand(studioRuntime, "report_a_key_to_the_open_project", KeyReportedArguments, ({ key, position }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => reportAKeyToTheProject(projectFolder, key, position)),
    ),
    set_remote_events_of_the_open_project: windowCommand(studioRuntime, "set_remote_events_of_the_open_project", remoteEventsAskedSchema, (asked, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => setRemoteEvents(projectFolder, asked)),
    ),
    choose_ocio_file_of_the_open_project: windowCommand(studioRuntime, "choose_ocio_file_of_the_open_project", Schema.Undefined, (_commandArguments, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, chooseOcioFileOfTheProject),
    ),
    set_ocio_of_the_open_project: windowCommand(studioRuntime, "set_ocio_of_the_open_project", SetOcioArguments, ({ ocio }, commandFromWindow) =>
      byThePersonEditingInTheWindowsProject(commandFromWindow, (projectFolder, author) => setProjectOcio(projectFolder, ocio, author)),
    ),
    read_the_person_editing_in_studio: async () => ({ ok: true, value: sharedState.thePersonEditingInStudio }),
    redo_in_the_open_project: undoOrRedoCommand(studioRuntime, "redo"),
    settle_the_pending_change_of_the_open_project: windowCommand(studioRuntime, "settle_the_pending_change_of_the_open_project", SettleThePendingChangeArguments, ({ change, settling }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => PersonEditingInStudio.use(({ author }) => settleThePendingChange(projectFolder, change, settling, author))),
    ),
    show_the_open_project_before_a_change: windowCommand(studioRuntime, "show_the_open_project_before_a_change", PendingChangeArguments, ({ change }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => showTheProjectBeforeAChange(projectFolder, change, commandFromWindow.windowContentsId)),
    ),
    stop_showing_the_open_project_before_a_change: windowCommand(studioRuntime, "stop_showing_the_open_project_before_a_change", PendingChangeArguments, ({ change }, commandFromWindow) =>
      ofTheWindowsProject(commandFromWindow, (projectFolder) => stopShowingTheProjectBeforeAChange(projectFolder, change, commandFromWindow.windowContentsId)).pipe(Effect.as(null)),
    ),
    start_python_language_server: async (commandArguments, commandFromWindow) => {
      const projectFolder = oneTextArgumentFrom("start_python_language_server", commandArguments, "project_folder", "the folder of the open project or of one of its imports");
      if (!projectFolder.ok) return { ok: false, refusal: projectFolder.failure };
      const languageServerOfTheWindow = sharedState.appWindows.languageServerOfTheWindowWithContents(commandFromWindow.windowContentsId);
      if (languageServerOfTheWindow === null) return { ok: false, refusal: NO_PROJECT_IN_THE_PROJECTS_WINDOW_REFUSAL };
      return commandAnswerFrom(sharedState.pythonLanguageServers.startALanguageServer(projectFolder.value, languageServerOfTheWindow));
    },
    send_to_python_language_server: async (commandArguments) => {
      const sendArguments = sendToPythonLanguageServerArgumentsFrom(commandArguments);
      if (!sendArguments.ok) return { ok: false, refusal: sendArguments.failure };
      return commandAnswerOfNothingFrom(sharedState.pythonLanguageServers.sendToALanguageServer(sendArguments.value.session, sendArguments.value.message));
    },
    stop_python_language_server: async (commandArguments) => {
      const session = oneTextArgumentFrom("stop_python_language_server", commandArguments, "session", "a language server's session");
      if (!session.ok) return { ok: false, refusal: session.failure };
      sharedState.pythonLanguageServers.stopALanguageServer(session.value);
      return { ok: true, value: null };
    },
    open_port_viewer: windowCommand(studioRuntime, "open_port_viewer", portViewerTargetThroughADisplayViewSchema, (target, commandFromWindow) =>
      Effect.suspend((): Effect.Effect<{ port_viewer: string }, CommandRefused | PortViewerNotOpened, StudioServices> => {
        const windowShowingPortViewers = sharedState.appWindows.windowShowingPortViewersWithContents(commandFromWindow.windowContentsId);
        if (windowShowingPortViewers === null) return Effect.fail(new CommandRefused({ words: "Only a studio window or a popped-out view shows a port." }));
        return projectFolderOfTheCompAWindowNames(target.comp, commandFromWindow).pipe(
          Effect.flatMap((projectFolder) => Effect.promise(() => sharedState.runtimePortViewers.openAPortViewer(target, windowShowingPortViewers, projectFolder))),
          Effect.flatMap((opened) => fromResult(opened, (words) => new PortViewerNotOpened({ words }))),
        );
      }),
    ),
    close_port_viewer: async (commandArguments, commandFromWindow) => {
      const portViewer = oneTextArgumentFrom("close_port_viewer", commandArguments, "port_viewer", "a port viewer the window opened");
      if (!portViewer.ok) return { ok: false, refusal: portViewer.failure };
      const windowShowingPortViewers = sharedState.appWindows.windowShowingPortViewersWithContents(commandFromWindow.windowContentsId);
      if (windowShowingPortViewers !== null) sharedState.runtimePortViewers.closeAPortViewer(portViewer.value, windowShowingPortViewers);
      return { ok: true, value: null };
    },
    port_viewer_picture_pixels_taken: async (commandArguments, commandFromWindow) => {
      const portViewer = oneTextArgumentFrom("port_viewer_picture_pixels_taken", commandArguments, "port_viewer", "a port viewer the window opened");
      if (!portViewer.ok) return { ok: false, refusal: portViewer.failure };
      const windowShowingPortViewers = sharedState.appWindows.windowShowingPortViewersWithContents(commandFromWindow.windowContentsId);
      if (windowShowingPortViewers !== null) sharedState.runtimePortViewers.noticePicturePixelsTaken(portViewer.value, windowShowingPortViewers);
      return { ok: true, value: null };
    },
    port_viewers_window_on_screen: windowCommand(studioRuntime, "port_viewers_window_on_screen", PortViewersWindowOnScreenArguments, ({ is_on_screen: isOnScreen }, commandFromWindow) =>
      Effect.sync(() => {
        const windowShowingPortViewers = sharedState.appWindows.windowShowingPortViewersWithContents(commandFromWindow.windowContentsId);
        if (windowShowingPortViewers !== null) sharedState.runtimePortViewers.noticeAWindowIsOnScreen(windowShowingPortViewers, isOnScreen);
        return null;
      }),
    ),
    report_port_viewer_presentation: windowCommand(studioRuntime, "report_port_viewer_presentation", PortViewerPresentationArguments, (presentation, commandFromWindow) =>
      Effect.suspend((): Effect.Effect<{ beat: BeatAsAPresenterFindsIt }, CommandRefused | PortViewerPresentationNotReported> => {
        const { windowContentsId } = commandFromWindow;
        const windowShowingPortViewers = sharedState.appWindows.windowShowingPortViewersWithContents(windowContentsId);
        if (windowShowingPortViewers === null) return Effect.fail(new CommandRefused({ words: "Only a studio window or a popped-out view shows a port." }));
        return Effect.promise(() => sharedState.runtimePortViewers.reportAPresentation(presentation, windowShowingPortViewers, windowContentsId)).pipe(
          Effect.flatMap((reported) => fromResult(reported, (words) => new PortViewerPresentationNotReported({ words }))),
          Effect.map((beat) => ({ beat })),
        );
      }),
    ),
  };
}
