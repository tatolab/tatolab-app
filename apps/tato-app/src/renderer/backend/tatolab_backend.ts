import type {
  BeatAsAPresenterFindsIt,
  CheckLinkCandidatesRequest,
  LinkCandidatesCheckResult,
  ChosenProjectFolder,
  StudioWarningKind,
  JsonValue,
  ListedStudioView,
  MarketplaceImport,
  MarketplaceImportProgressed,
  PythonLanguageServerEvent,
  PortViewerEvent,
  PortViewerImageFrameFacts,
  PortViewerPresentation,
  PortViewerTargetThroughADisplayView,
  ProjectFileRead,
  ProjectFileSaved,
  NodeFileCreated,
  ProjectFileChecked,
  ProjectFiles,
  DescribeNodeTypesToolResult,
  ListNodeTypesToolResult,
  ReadNodeContentsToolResult,
  ListAudioCaptureDevicesToolResult,
  ListRecordingsToolResult,
  PerformanceRecordingChange,
  PerformanceRecordingExported,
  PerformanceRecordingBlock,
  PerformanceRecordingBlockAsked,
  FoundInAPerformanceRecording,
  PerformanceRecordingLatePictures,
  PerformanceRecordingLogLines,
  PerformanceRecordingMeshes,
  PerformanceRecordingShaderNumbers,
  WhatARecordingCounts,
  PerformanceRecordingPart,
  PerformanceRecordingSearch,
  PerformanceRecordingPictures,
  PerformanceRecordingStretch,
  PerformanceRecordingStretchAsked,
  PerformanceRecordingTotals,
  PerformanceRecordingsCompared,
  ListVideoCaptureDevicesToolResult,
  ExternalControlsChange,
  LearnExternalControlToolResult,
  ListColorSpacesToolResult,
  ListExternalControlsToolResult,
  KeyOfAKeyboard,
  RemoteEventsAsked,
  SetRemoteEventsToolResult,
  ProjectAssetListing,
  ProjectAssetsImported,
  AssetPreviewPicture,
  CompAssetCreated,
  OpenProjectReading,
  ProjectTransaction,
  PendingChangeSettling,
  ProjectBeforeAChange,
  ProjectTransactionAuthor,
  GraphEditMode,
  ProjectGraphTransactionTheRuntimeAnswered,
  CompGraphAction,
  ProjectTransactionsReading,
  PoppedOutView,
  PackageCatalogReading,
  DependencySourceKind,
  ProjectDependency,
  WorkspaceDependency,
  WorkspaceDependencyUpdate,
  RecentProject,
  ProjectLogNarrowing,
  ProjectLogRecordsPage,
  FinishedPicturesReading,
  LivePerformanceReading,
  PastHourAsked,
  ProjectPastHour,
  ProjectTick,
  ProjectTickAsked,
  ProjectLogRecordsPushed,
  RuntimeDescription,
  CompGraph,
  CompGraphInputValueChange,
  ProjectCreationQueued,
  ProjectActionQueued,
  ProjectActionCancelAnswer,
  ProjectActionFollowed,
  CompProjectFolderChosenFor,
  TatolabAppUpdateAnnouncementAnswer,
  TatolabAppUpdateAnnouncementKind,
  TatolabAppUpdateChannel,
  TatolabStatus,
  ProjectFolderChosenFor,
  ProjectArchiveChosenToImport,
  NewProjectDefaults,
  SystemMenuBarMenu,
} from "../../shared/tatolab_backend_contract";
import type { ListedNodeUiElement } from "@tatolab/tato-app-view-sdk/node_ui_host";
import { TATOLAB_WINDOW_PAGE_SCHEME, type ModuleManagerSectionAsked, type ProjectClosing, type TatolabElectronBridge } from "../../shared/tatolab_electron_bridge_contract";
import { jsonTextOf, type NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";

declare global {
  interface Window {
    /** Set by the app's preload; absent in a browser. */
    tatolabElectronBridge?: TatolabElectronBridge;
  }
}

/** How much of a project a reload makes again: what changed on disk, or everything, from scratch. */
export type ProjectReloadKind = "what_changed" | "from_scratch";

/** The app backend's commands and status event, real inside the packaged app or mocked in a browser. */
export interface TatolabBackend {
  getTatolabStatus(): Promise<TatolabStatus>;
  /** Link `~/.local/bin/tatolab` to the CLI the app carries, resolving once it is linked and rejecting in words when something else holds the name or the build offers none. */
  linkCommandLineTool(): Promise<void>;
  /** Quit the app, stopping its runtime with it. */
  quitTatolabApp(): Promise<void>;
  /** The page of `projectDirectory`'s log after the cursor `after`, from its first record when `null`, and before the cursor `until`, to its latest when `null`, narrowed as `narrowing` asks; rejects in the runtime's own words. */
  readProjectLogRecords(projectDirectory: string, narrowing: ProjectLogNarrowing, after: string | null, until: string | null): Promise<ProjectLogRecordsPage>;
  /** Follow the log of the project in `projectDirectory`, each write the runtime pushes arriving through `onProjectLogRecordsWritten`. */
  followProjectLogRecords(projectDirectory: string): Promise<void>;
  stopFollowingProjectLogRecords(projectDirectory: string): Promise<void>;
  /** Calls `listener` with the directory of each followed project whose log has new records and the records the runtime pushed, or `null` to read on from the cursor; the returned function stops it. */
  onProjectLogRecordsWritten(listener: (projectDirectory: string, pushed: ProjectLogRecordsPushed | null) => void): () => void;
  /** The graph of the comp `compId`, each node without the rows of what it holds, which `readNodeContents` reads; its `contents_held` names their revision. */
  describeCompGraph(compId: string): Promise<CompGraph>;
  /** What the node `node` holds inside it, by its id in the graph of the open project `projectId`; rejects in the runtime's own words. */
  readNodeContents(projectId: string, node: string): Promise<ReadNodeContentsToolResult>;
  /** Follow the graph of the project `compId`, each change the runtime pushes arriving through `onCompGraphChanged`; a project not loaded yet is followed once it is. */
  followCompGraphChanges(compId: string): Promise<void>;
  stopFollowingCompGraphChanges(compId: string): Promise<void>;
  /** Calls `listener` with the id of each followed project whose graph changed, and the change of what one of its inputs reads, or `null` to read that graph again; the returned function stops it. */
  onCompGraphChanged(listener: (compId: string, inputValueChange: CompGraphInputValueChange | null) => void): () => void;
  /** The node types the project in `projectDirectory` offers, by source: its own, its imports', its installed distributions' and the runtime's; rejects in the runtime's own words. */
  listNodeTypes(projectDirectory: string): Promise<ListNodeTypesToolResult>;
  /** Each of `nodeTypes`, as the project in `projectDirectory` lists them, described with its inputs and outputs, or with why the runtime could not; rejects in the runtime's own words. */
  describeNodeTypes(projectDirectory: string, nodeTypes: readonly string[]): Promise<DescribeNodeTypesToolResult>;
  /** Every asset of the project in `projectDirectory`, its graph documents among them; rejects in the runtime's own words. */
  listProjectAssets(projectDirectory: string): Promise<ProjectAssetListing>;
  /** Ask the person for files, offering first those of `media` (`null` for any), and import each into the window's project, where the runtime places it in its kind's folder, by the person editing; `null` when they choose nothing, rejecting in Studio's or the runtime's words. */
  importAssetsIntoTheOpenProject(media: readonly string[] | null): Promise<ProjectAssetsImported | null>;
  /** Put the asset `asset` of the window's project at `toPath`, renaming it, moving it or both, by the person editing; rejects in Studio's or the runtime's words. */
  relocateAssetInTheOpenProject(asset: string, toPath: string): Promise<void>;
  /** The preview picture of `asset` of this studio window's project, an image's own or a video's poster frame; rejected in the runtime's own words, as for an asset with none. */
  readAssetPreviewOfTheOpenProject(asset: string): Promise<AssetPreviewPicture>;
  /** Stop tracking the asset `asset` of the window's project, its file leaving the project, by the person editing; rejects in Studio's or the runtime's words. */
  deleteAssetFromTheOpenProject(asset: string): Promise<void>;
  /** Every performance recording the runtime holds, the latest first, as its `list_recordings` lists them; rejects in words for the person. */
  listPerformanceRecordings(): Promise<ListRecordingsToolResult>;
  /** Start recording the performance of the window's project, counting what `counts` says of what the graphics card does; rejects in the runtime's own words. */
  startAPerformanceRecordingOfTheOpenProject(counts: WhatARecordingCounts): Promise<void>;
  /** Stop, rename, keep or delete the performance recording `recording`, by its id; rejects in the runtime's own words. */
  changeAPerformanceRecording(recording: string, change: PerformanceRecordingChange): Promise<void>;
  /** Copy the performance recording `recording`, by its id, to a file the person chooses, the save dialog opened on `suggestedName`; `null` when they cancel. */
  exportAPerformanceRecording(recording: string, suggestedName: string): Promise<PerformanceRecordingExported | null>;
  /** What is on a stretch of the performance recording `recording`, by its id, at the detail it is drawn; rejects in the runtime's own words. */
  readAStretchOfAPerformanceRecording(recording: string, stretch: PerformanceRecordingStretchAsked): Promise<PerformanceRecordingStretch>;
  /** When the node of `row` in the performance recording `recording` finished each picture, the node that finishes last for `null`; rejects in the runtime's own words. */
  readThePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingPictures>;
  /** One block of the performance recording `recording`, by its id, beside every other of its name on its row, and what ran while it did; rejects in the runtime's own words. */
  readABlockOfAPerformanceRecording(recording: string, block: PerformanceRecordingBlockAsked): Promise<PerformanceRecordingBlock>;
  /** What the time of the part `part` of the performance recording `recording`, by its id, went to: each node's runs, the steps inside of them, its passes on the graphics card and its waits; rejects in the runtime's own words. */
  readTheTotalsOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingTotals>;
  /** The lines of the project's log written on the part `part` of the performance recording `recording`, by its id; rejects in the runtime's own words. */
  readTheLogLinesOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingLogLines>;
  /** The pictures the node of `row` in the performance recording `recording`, by its id, finished later after the one before than usual, the longest gap first, and what ran in each gap; the node that finishes last for `null`. */
  readTheLatePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingLatePictures>;
  /** The meshes of a performance recording that counted each, over all of it. */
  readTheMeshesOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingMeshes>;
  /** The numbers the shaders of a performance recording told, over all of it. */
  readTheShaderNumbersOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingShaderNumbers>;
  /** The block `search` asks for of those of the performance recording `recording`, by its id, whose name holds its words, and how many there are; rejects in the runtime's own words. */
  findABlockOfAPerformanceRecording(recording: string, search: PerformanceRecordingSearch): Promise<FoundInAPerformanceRecording>;
  /** The performance recordings `a` and `b` beside each other, by their ids; rejects in the runtime's own words. */
  compareTwoPerformanceRecordings(a: string, b: string): Promise<PerformanceRecordingsCompared>;
  /** Write `table`, comma-separated text of what two performance recordings compared came to, to a file the person chooses, the save dialog opened on `suggestedName`; `null` when they cancel. */
  exportATableComparingPerformanceRecordings(table: string, suggestedName: string): Promise<PerformanceRecordingExported | null>;
  /** Follow the performance recordings, each change of them arriving through `onPerformanceRecordingsChanged`. */
  followPerformanceRecordings(): Promise<void>;
  stopFollowingPerformanceRecordings(): Promise<void>;
  /** Calls `listener` each time the performance recordings the window follows changed; the returned function stops it. */
  onPerformanceRecordingsChanged(listener: () => void): () => void;
  /** Follow what the project in `projectDirectory` does in each second, the last minute first, through `onLivePerformanceMeasured`. */
  followLivePerformance(projectDirectory: string): Promise<void>;
  stopFollowingLivePerformance(projectDirectory: string): Promise<void>;
  /** Calls `listener` with the directory of each project the window follows, and what it did in the seconds not sent before, or why it is not measured; the returned function stops it. */
  onLivePerformanceMeasured(listener: (projectDirectory: string, reading: LivePerformanceReading) => void): () => void;
  /** Follow when the node `node`, by its id in its graph, of the project in `projectDirectory` finishes each picture, those of the last minute first, through `onPicturesFinished`. */
  followFinishedPictures(projectDirectory: string, node: string): Promise<void>;
  stopFollowingFinishedPictures(projectDirectory: string, node: string): Promise<void>;
  /** Calls `listener` with the directory of the project and the id of each node whose pictures the window follows, and those it finished that were not sent before, or why they are not told; the returned function stops it. */
  onPicturesFinished(listener: (projectDirectory: string, node: string, reading: FinishedPicturesReading) => void): () => void;
  /** What every node of the project in `projectDirectory` did in the tick `tick` of the last minute; rejects in the runtime's own words. */
  readAProjectTick(projectDirectory: string, tick: ProjectTickAsked): Promise<ProjectTick>;
  /** What some nodes and wires of the project in `projectDirectory` did over the past hour, and the edits made in it; rejects in the runtime's own words. */
  readThePastHour(projectDirectory: string, asked: PastHourAsked): Promise<ProjectPastHour>;
  /** The machine's audio inputs and the monitors of its outputs, the backend's default first, as the runtime's `list_audio_capture_devices` lists them; rejects in the runtime's own words. */
  listAudioCaptureDevices(): Promise<ListAudioCaptureDevicesToolResult>;
  /** The machine's cameras, the one an unset `device_id` opens first, as the runtime's `list_video_capture_devices` lists them; rejects in the runtime's own words. */
  listVideoCaptureDevices(): Promise<ListVideoCaptureDevicesToolResult>;
  /** File the node type `nodeType`, as the window's project lists it, under `group`, a `/`-separated path, or with `null` put it back where an import or its author files it, by the person editing; rejects in Studio's or the runtime's words. */
  setNodeTypeGroupInTheOpenProject(nodeType: string, group: string | null): Promise<void>;
  /** Hold the open project's time where it stands when `held`, or carry it on from where it stood when not, every node running and every edit applying all the while; resolving once each loaded project of it is so and rejecting in the runtime's own words. Its projects' `time_held` arrives as the next status. */
  setOpenProjectTimeHeld(held: boolean): Promise<void>;
  /** The color spaces, displays, views and looks of the OpenColorIO setup this studio window's project takes its color from, as the runtime's `list_color_spaces` lists them; rejects in the runtime's own words, as for a setup that does not open. */
  listColorSpacesOfTheOpenProject(): Promise<ListColorSpacesToolResult>;
  /** The MIDI devices connected, whether the runtime listens for OSC messages, and the bindings of this studio window's project, as the runtime's `list_external_controls` lists them; rejects in the runtime's own words. */
  listExternalControlsOfTheOpenProject(): Promise<ListExternalControlsToolResult>;
  /** The key a person presses, the control they move or the event another program sends next, as the runtime's `learn_external_control` answers it; rejects in the runtime's own words. */
  learnAnExternalControl(): Promise<LearnExternalControlToolResult>;
  /** Changes the controls of this studio window's project as `change` says, a binding by the person editing; rejects in the runtime's own words. */
  changeTheExternalControlsOfTheOpenProject(change: ExternalControlsChange): Promise<void>;
  /** Tells this window's project that `key` was pressed, `position` 1, or let go, 0; rejects in words while the project is not loaded. */
  reportAKeyToTheOpenProject(key: KeyOfAKeyboard, position: 0 | 1): Promise<void>;
  /** Takes or refuses the events other programs send this studio window's project as `asked`, answering the token they send with each; rejects in the runtime's own words, as for a port another program holds. */
  setRemoteEventsOfTheOpenProject(asked: RemoteEventsAsked): Promise<SetRemoteEventsToolResult>;
  /** Ask the person for an OpenColorIO setup file in the desktop's open dialog, opened at the window's project folder, answering it by its `/`-separated path inside the project; `null` when they cancel, rejecting in Studio's words for a file outside the project. */
  chooseOcioFileOfTheOpenProject(): Promise<string | null>;
  /** The window's project taking its color from the OpenColorIO setup `ocio` names, by the person editing, one edit Undo takes back; `null` takes OCIO's ACES studio setup again. Rejects in the runtime's own words. */
  setOcioOfTheOpenProject(ocio: string | null): Promise<void>;
  /** Check for a newer Tato Studio, downloading one that installs in place; how that goes arrives as the status's `app_update`. */
  checkForTatolabAppUpdates(): Promise<void>;
  /** Restart into a downloaded Tato Studio, download one a check found, or open a `.deb`'s download; how that goes arrives as the status's `app_update`. */
  takeTheNewerTatolabAppVersion(): Promise<void>;
  /** Answer the update dialog for the announcement of `kind` for `version`: Install Update or Release Notes for `take_its_action`, or closing it; the status's `app_update_announcement` moves on. */
  answerTheAppUpdateAnnouncement(kind: TatolabAppUpdateAnnouncementKind, version: string, answer: TatolabAppUpdateAnnouncementAnswer): Promise<void>;
  /** Remember that the dialog of the warning `kind` was shown, so no window shows it again; the status's `studio_warnings` moves on. */
  dismissTheStudioWarningDialog(kind: StudioWarningKind): Promise<void>;
  /** Open System Settings where the person allows Tato Studio Camera, rejecting with the desktop's refusal. */
  openWhereTatoStudioCameraIsAllowed(): Promise<void>;
  /** Queue the removal of every project the runtime holds from `projectDirectory`, resolving once it is queued and rejecting with its refusal; the projects closing, then gone, arrive as the next statuses. */
  removeProject(projectDirectory: string): Promise<void>;
  /** Show the project `compId` under `displayName`, resolving once the runtime has recorded it and rejecting with its refusal; the new name arrives as the next status. */
  renameComp(compId: string, displayName: string): Promise<void>;
  /** Make a new, empty project in the window's project shown under `displayName`, by the person editing, resolving with its comp asset's UUID, which the project the runtime lists carries; rejects in Studio's or the runtime's words. */
  createCompInTheOpenProject(displayName: string): Promise<CompAssetCreated>;
  /** Delete the project `compId` from its project, by the person editing, resolving once the runtime has deleted it and rejecting with its refusal; the project's leaving arrives as the next status. */
  deleteComp(compId: string): Promise<void>;
  /** Show the project folder the runtime lists for `compId` in the file manager, rejecting with why it could not. */
  openCompProjectFolder(compId: string): Promise<void>;
  /** Open a terminal in the project folder the runtime lists for `compId`, rejecting with why it could not. */
  openTerminalAtCompProject(compId: string): Promise<void>;
  /** Show the log folder under the project folder the runtime lists for `compId` in the file manager, rejecting with why it could not. */
  openProjectLogFolder(compId: string): Promise<void>;
  /** Ask the person for a folder in the app's dialog and resolve with it, its links resolved, or `null` when they cancel. A folder it answers is one the window may name. */
  chooseCompProjectFolder(chosenFor: CompProjectFolderChosenFor): Promise<string | null>;
  /** Queue `create_project` in `folder`, or with `null` in a folder the runtime draws under `~/projects`, resolving with the action queued and rejecting in the runtime's own words. */
  createCompProject(folder: string | null): Promise<ProjectCreationQueued>;
  /** Queue `open_project` in `folder`, which loads every comp asset in it running, resolving with the action queued and rejecting in the runtime's own words. */
  openCompProject(folder: string): Promise<ProjectActionQueued>;
  /** Queue `reload_project` on `projectDirectory`, an open project the runtime lists, which reads every comp asset in it again from disk, or `open_project` on a closed one, resolving with the action queued and rejecting in the runtime's own words. `from_scratch` has the runtime copy its imports again, move its packages to its own version and make its environment again first. */
  reloadProject(projectDirectory: string, howMuch?: ProjectReloadKind): Promise<ProjectActionQueued>;
  /** Where the project action `action` has got to, or the runtime's words that it no longer holds it; rejects when the runtime does not answer. */
  describeProjectAction(action: string): Promise<ProjectActionFollowed>;
  /** End the comp action `action` early, resolving once the runtime has dropped it or begun stopping it and rejecting in its own words, as for a stop past canceling; the comps it leaves arrive as the next statuses. */
  cancelProjectAction(action: string): Promise<ProjectActionCancelAnswer>;
  /** How the running runtime describes itself, rejecting in its own words when it does not answer. */
  describeRuntime(): Promise<RuntimeDescription>;
  /** Stop the app's runtime and start it again, resolving once it is asked to and rejecting in words for a runtime the app did not start; the state that follows arrives as the next statuses. */
  restartRuntime(): Promise<void>;
  /** Show the folder the runtime writes its own log to in the file manager, rejecting with why it could not. */
  openRuntimeLogFolder(): Promise<void>;
  /** Turn the notifications shown when a project fails on or off, resolving once it is remembered and rejecting with why it was not; the switch arrives as the next status. */
  setProjectFailureNotifications(enabled: boolean): Promise<void>;
  /** Turn Developer mode on or off, resolving once it is remembered and rejecting with why it was not; the switch arrives as the next status. */
  setDeveloperMode(enabled: boolean): Promise<void>;
  /** Have the desktop open Tatolab at login, or stop, resolving once it has and rejecting in its words; what it reports arrives as the next status. */
  setOpenTatolabAtLogin(enabled: boolean): Promise<void>;
  /** Update from the release channel `channel`, resolving once it is remembered and rejecting with why it was not; the channel, and the check it starts, arrive as the next statuses. */
  setTatolabAppUpdateChannel(channel: TatolabAppUpdateChannel): Promise<void>;
  onTatolabStatusChanged(listener: (status: TatolabStatus) => void): Promise<() => void>;
  /** Calls `listener` with the project each request from the app to show a project's page names; the returned function stops it. */
  onCompPageRequested(listener: (compId: string) => void): () => void;
  /** Calls `listener` each time the app tells this studio window its project is closing as the window closes, or that the runtime refused to close it; the returned function stops it. */
  onProjectClosing(listener: (closing: ProjectClosing) => void): () => void;
  /** Show the Projects window and bring it forward. */
  showTheProjectsWindow(): Promise<void>;
  /** macOS: show `menus` in the system menu bar while this window is in focus, rejecting in words for menus out of the contract's shape. */
  showTheMenusInTheSystemMenuBar(menus: SystemMenuBarMenu[]): Promise<void>;
  /** Calls `listener` with the `entry_id` of each entry the person chooses in the system menu bar from this window's menus; the returned function stops it. */
  onSystemMenuBarEntryChosen(listener: (entryId: string) => void): () => void;
  /** Ask the person for a project folder in the app's dialog and open it in its own window, or bring forward the window it has; `null` when they cancel, rejecting in the dialog's own words. */
  chooseProjectFolder(chosenFor: ProjectFolderChosenFor): Promise<ChosenProjectFolder | null>;
  /** The location and name the New project sheet opens with: `<Documents>/Tato Studio` and the first untitled name free there. */
  readNewProjectDefaults(): Promise<NewProjectDefaults>;
  /** Ask the person for the folder a new project goes in, in the app's dialog opened at `startingAt`; `null` when they cancel. */
  chooseNewProjectLocation(startingAt: string): Promise<string | null>;
  /** Create the project `name` in `location` with the runtime and open it, rejecting with nothing made in the app's or the runtime's own words. The project read arrives as the next open-project change. */
  createNewProject(name: string, location: string): Promise<ChosenProjectFolder>;
  /** Pop the view `target` names out of this studio window into a window of its own, or bring forward the one already popped out the same way; rejects in words from any other window. */
  popOutView(target: PoppedOutView): Promise<void>;
  /** The view this window shows when it is a popped-out view; `null` in the Projects and studio windows. */
  readPoppedOutView(): Promise<PoppedOutView | null>;
  /** Open this studio window's Module manager window on the section, and page, `asked` names, or bring it forward showing them; rejects in words from any other window. */
  openModuleManagerWindow(asked: ModuleManagerSectionAsked): Promise<void>;
  /** This window's workspace when it is a Module manager window, as last read from disk; `null` in any other window. Later readings arrive through `onOpenProjectChanged`. */
  readModuleManagerWorkspace(): Promise<OpenProjectReading | null>;
  /** The section this window was last asked to show when it is a Module manager window; `null` in any other window. Later asks arrive through `onModuleManagerSectionAsked`. */
  readModuleManagerSectionLastAsked(): Promise<ModuleManagerSectionAsked | null>;
  /** Calls `listener` with each section, and page, this Module manager window is asked to show once open; the returned function stops it. */
  onModuleManagerSectionAsked(listener: (asked: ModuleManagerSectionAsked) => void): () => void;
  /** The catalog get.tatolab.com serves, or why it was not read. */
  readPackageCatalog(): Promise<PackageCatalogReading>;
  /** The workspace's imports as the runtime lists them, each source read for a newer version with `checkForNewer`; rejects in the runtime's own words. */
  listWorkspaceDependencies(checkForNewer: boolean): Promise<WorkspaceDependency[]>;
  /** A project's folder or `.zip`, as `sourceKind` says, chosen in the desktop's dialog; `null` when the person cancels. */
  chooseDependencySource(sourceKind: DependencySourceKind): Promise<string | null>;
  /** Copy the project in `source`, an absolute folder or `.zip`, into the workspace's `imports/`; rejects in the runtime's own words. */
  addDependencyToTheWorkspace(source: string): Promise<ProjectDependency>;
  /** Copy the import `project` again from its source, overwriting files edited since its copy only with `overwriteEditedFiles`; rejects in the runtime's own words. */
  updateWorkspaceDependency(project: string, overwriteEditedFiles: boolean): Promise<WorkspaceDependencyUpdate>;
  /** Download the catalog entry `name`'s `.zip`, check it, and import it into the workspace, each stage told through `onMarketplaceImportProgressed`; `canceled` once its Cancel stopped the download. Rejects in words. */
  importFromTheMarketplace(name: string): Promise<MarketplaceImport>;
  /** Stop this window's download of the catalog entry `name`; rejects in words once it is checked or being added, or where none is under way. */
  cancelMarketplaceImport(name: string): Promise<void>;
  /** Calls `listener` with each stage, and each run of bytes, of a Marketplace add this window asked for; the returned function stops it. */
  onMarketplaceImportProgressed(listener: (progressed: MarketplaceImportProgressed) => void): () => void;
  /** Take the import `project` out of the workspace; rejects in the runtime's own words. */
  removeWorkspaceDependency(project: string): Promise<ProjectDependency>;
  /** Download the catalog's sample `name`, check it, and make a project of its own from it, opened in its studio window; the workspace is not changed. Rejects in words. */
  cloneMarketplaceSample(name: string): Promise<ChosenProjectFolder>;
  /** The full path of a file dropped on the window, or `""` for one with none, as a dragged-in browser item. */
  pathOfADroppedFile(droppedFile: File): string;
  /** This window's project as the app last read it from disk; `none_open` in the Projects window. */
  readOpenProject(): Promise<OpenProjectReading>;
  /** The projects opened before, recent first, for the Projects window. */
  readRecentProjects(): Promise<RecentProject[]>;
  /** Open `folder`, one of the recent projects, in its own window, rejecting for any other folder or in the words of what refused. */
  openRecentProject(folder: string): Promise<void>;
  /** Bring `folder`, one of the recent projects, to the runtime answering from scratch, then open it in its own window; `removeUnrecordedImportFolders` moves its unrecorded import folders to the Trash first. Rejects, with no window opened, in the runtime's own words when the update failed. */
  updateAndOpenRecentProject(folder: string, removeUnrecordedImportFolders: boolean): Promise<void>;
  /** Name `folder`, one of the recent projects, `name` through the runtime, its folder kept; rejects for a blank name or in the runtime's own words. */
  renameRecentProject(folder: string, name: string): Promise<void>;
  /** Duplicate `folder`, one of the recent projects, with its history beside it, first among them and unopened; answers the duplicate's folder, rejecting in the runtime's own words. */
  duplicateRecentProject(folder: string): Promise<string>;
  /** Take `folder` off the recent projects, its files left where they are, the runtime letting go of its projects so the next open loads it afresh; rejects in the runtime's own words. */
  removeRecentProject(folder: string): Promise<void>;
  /** Delete `folder`, one of the recent projects, through the runtime, which moves its folder to the Trash; answers once it has, rejecting in the runtime's own words. */
  deleteRecentProject(folder: string): Promise<void>;
  /** The image `folder`, one of the recent projects, is shown by, as a `data:` URL; `null` for its plain cover. Rejects in the runtime's own words. */
  readRecentProjectCover(folder: string): Promise<string | null>;
  /** Describe `folder`, one of the recent projects, as `description` through the runtime; a blank one clears it. Rejects in the runtime's own words. */
  setRecentProjectDescription(folder: string, description: string): Promise<void>;
  /** An image chosen in the desktop's dialog to show a project by; `null` when the person cancels. */
  chooseProjectCoverImage(): Promise<string | null>;
  /** Show `folder`, one of the recent projects, by the image file `image`, which the runtime imports into the project; `null` shows its plain cover. Rejects in the app's or the runtime's own words. */
  setRecentProjectCover(folder: string, image: string | null): Promise<void>;
  /** A project `.zip` chosen in the desktop's dialog, with where the Import project sheet starts for it; `null` when the person cancels. */
  chooseProjectArchiveToImport(): Promise<ProjectArchiveChosenToImport | null>;
  /** Make the project `name` in `location` from the `.zip` `archive` with the runtime and open it, rejecting with nothing made in the app's or the runtime's own words. */
  importProjectArchive(archive: string, name: string, location: string): Promise<ChosenProjectFolder>;
  /** Calls `listener` with each reading of the open project: another folder opened, a change in one of its folders, or the runtime starting to answer; the returned function stops it. */
  onOpenProjectChanged(listener: (reading: OpenProjectReading) => void): () => void;
  /** This window's project's change feed as the app last read it from the runtime; refused in the Projects window. Later readings arrive through `onProjectTransactionsChanged`. */
  readOpenProjectTransactions(): Promise<ProjectTransactionsReading>;
  /** Calls `listener` with each reading of the open project's change feed: a transaction the runtime applied, or the feed lost or followed again; the returned function stops it. */
  onProjectTransactionsChanged(listener: (reading: ProjectTransactionsReading) => void): () => void;
  /** Calls `listener` each time a file of the open project may have changed: saved in its folder by an editor or another tool, or changed while the app was not told; the returned function stops it. */
  onProjectFilesChanged(listener: () => void): () => void;
  /** Calls `listener` each time the node types the open project offers may have changed: one the runtime announced added, removed or updated, or a change that went untold; the returned function stops it. */
  onProjectNodeTypesChanged(listener: () => void): () => void;
  /** The runtime's `undo` by `author` on the open project, resolving with the undo it applied and rejecting in the runtime's own words. */
  undoInTheOpenProject(author: ProjectTransactionAuthor): Promise<ProjectTransaction>;
  /** The pending change `change` of the open project accepted, undone or with values of it put back, by the person editing in Studio, resolving with the transaction the runtime applied and rejecting in its own words. */
  settleThePendingChangeOfTheOpenProject(change: string, settling: PendingChangeSettling): Promise<ProjectTransaction>;
  /** The open project as it was before its pending change `change`, duplicated and opened on the runtime for one more view, resolving with the comps the two share and rejecting in the runtime's own words. */
  showTheOpenProjectBeforeAChange(change: string): Promise<ProjectBeforeAChange>;
  /** One view fewer showing the open project before `change`, which is let go of once none does. */
  stopShowingTheOpenProjectBeforeAChange(change: string): Promise<void>;
  /** The runtime's `transact` of `operations` on the graphs of the open project's comps as one transaction recorded as Studio's own, resolving with what it applied or the runtime's structured refusal, and rejecting in words for any other refusal. */
  transactInTheOpenProject(operations: readonly CompGraphAction[], mode: GraphEditMode, idempotencyKey: string | null): Promise<ProjectGraphTransactionTheRuntimeAnswered>;
  /** The runtime's `check_link_candidates` of `request` on a project of the open project, which changes nothing, resolving with its answer unchanged and rejecting in the runtime's or Studio's words. */
  checkLinkCandidatesInTheOpenProject(request: CheckLinkCandidatesRequest): Promise<LinkCandidatesCheckResult>;
  /** The person editing in Studio, whose graph edits the runtime records under them. */
  readThePersonEditingInStudio(): Promise<ProjectTransactionAuthor>;
  /** The runtime's `redo` by `author` on the open project, resolving with the redo it applied and rejecting in the runtime's own words. */
  redoInTheOpenProject(author: ProjectTransactionAuthor): Promise<ProjectTransaction>;
  /** `file` of the open project and its imports, as read from disk, rejecting for a file outside them or in the filesystem's words. */
  readProjectFile(file: string): Promise<ProjectFileRead>;
  /** Write `text` to `file` whole when the file on disk is still at `basedOnVersion` (`null` for a new file), rejecting with nothing written when it changed, belongs to an import, or the filesystem refuses. */
  saveProjectFile(file: string, text: string, basedOnVersion: string | null): Promise<ProjectFileSaved>;
  /** A new node file at `file` in the open project's own folder, from the runtime's node template for `startingPoint`, resolving with the node type it declares and rejecting in the runtime's own words. */
  createNodeFile(file: string, startingPoint: NodeFileStartingPoint): Promise<NodeFileCreated>;
  /** What the runtime's check of `file`, in the open project's own folder, finds in it, rejecting for an import's file and in the runtime's own words. */
  checkProjectFile(file: string): Promise<ProjectFileChecked>;
  /** Every file of `projectFolder`, the folder of the open project or of one of its imports. */
  listProjectFiles(projectFolder: string): Promise<ProjectFiles>;
  /** Start Pyright's language server in `projectFolder`, resolving with the session its messages arrive under. */
  startPythonLanguageServer(projectFolder: string): Promise<string>;
  /** Send one JSON-RPC `message` to the language server of `session`, rejecting once it has ended. */
  sendToPythonLanguageServer(session: string, message: JsonValue): Promise<void>;
  stopPythonLanguageServer(session: string): Promise<void>;
  /** Calls `listener` with each message a language server sends and each server's end; the returned function stops it. */
  onPythonLanguageServerEvent(listener: (event: PythonLanguageServerEvent) => void): () => void;
  /** The views the open project and its imports bring, as the runtime's `list_project_views` lists them, rejecting in words where none can be listed. */
  listStudioViewsOfTheOpenProject(): Promise<ListedStudioView[]>;
  /** Every node UI element the window's views pick their controls from, the Studio's own module's among them; rejecting in words where none can be listed. */
  listNodeUiElements(): Promise<readonly ListedNodeUiElement[]>;
  /** Read `target`'s output port, through `target.display_view` where it names one, while the port viewer is open, resolving with the id its events arrive under and rejecting in the runtime's own words. */
  openPortViewer(target: PortViewerTargetThroughADisplayView): Promise<string>;
  closePortViewer(portViewer: string): Promise<void>;
  /** Tell the app the `image_pixels` picture `portViewer` last sent has been read: a port viewer sends its next one only then. */
  tellTheAppPicturePixelsWereTaken(portViewer: string): Promise<void>;
  /** Tell the app whether the window is on screen: the port viewers of one that is not are sent no picture, and the latest of each as it comes back. */
  tellTheAppThePortViewersWindowIsOnScreen(isOnScreen: boolean): Promise<void>;
  /** Tell the runtime the display refreshed while the window showed `presentation.port_viewer`'s picture, resolving with whether such reports drive the project's beat and rejecting in the runtime's own words. */
  reportPortViewerPresentation(presentation: PortViewerPresentation): Promise<BeatAsAPresenterFindsIt>;
  /** Calls `listener` with each event of every port viewer the window opened; the returned function stops it. */
  onPortViewerEvent(listener: (event: PortViewerEvent) => void): () => void;
  /** Calls `listener` with each Image frame a port viewer hands over as a `VideoFrame`, which the listener closes once drawn; the returned function stops it. */
  onPortViewerImageFrame(listener: (videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => void): () => void;
}

/** Where the page runs: the packaged app's window with the preload's bridge, the app's own page without it, or a browser showing the mock. */
export type TatolabWindowHost =
  | { kind: "electron"; tatolabElectronBridge: TatolabElectronBridge }
  | { kind: "electron_without_its_bridge" }
  | { kind: "browser" };

/** The host this page runs in, told by what each one puts on `window` and the scheme it is served under. */
export function tatolabWindowHost(): TatolabWindowHost {
  if (window.tatolabElectronBridge !== undefined) return { kind: "electron", tatolabElectronBridge: window.tatolabElectronBridge };
  if (window.location.protocol === `${TATOLAB_WINDOW_PAGE_SCHEME}:`) return { kind: "electron_without_its_bridge" };
  return { kind: "browser" };
}

/** The text of a rejected command: the Electron backend rejects with the app's refusal string. */
export function describeBackendRejection(rejection: unknown): string {
  if (typeof rejection === "string") return rejection;
  if (rejection instanceof Error) return rejection.message;
  return jsonTextOf(rejection);
}
