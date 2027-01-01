// Every value crossing this contract is JSON, carried over the MessagePort each view's frame is handed.

import type { JsonValue, OpenProjectReading, PortViewerTargetThroughADisplayView } from "../../shared/tatolab_backend_contract";
import type {
  ListedCompsReading,
  ProjectNodeTypesDescribedReading,
  ProjectFileReading,
  ProjectFileSaving,
  NodeFileCreating,
  NodeFileStartingPoint,
  ProjectFileChecking,
  ProjectFilesListing,
  ProjectLogReading,
  ProjectAssetsImporting,
  AssetPreviewReading,
  AudioCaptureDevicesReading,
  VideoCaptureDevicesReading,
  ColorSpacesReading,
  ExternalControlLearning,
  ExternalControlsChange,
  ExternalControlsReading,
  RemoteEventsAsked,
  RemoteEventsSetting,
  PerformanceRecordingChange,
  PerformanceRecordingExporting,
  PerformanceRecordingBlock,
  PerformanceRecordingBlockAsked,
  FoundInAPerformanceRecording,
  PerformanceRecordingLatePictures,
  PerformanceRecordingLogLines,
  PerformanceRecordingMeshes,
  PerformanceRecordingShaderNumbers,
  WhatARecordingCounts,
  PerformanceRecordingPart,
  FinishedPicturesReading,
  LivePerformanceReading,
  PastHourAsked,
  ProjectPastHourReading,
  ProjectTickAsked,
  ProjectTickReading,
  PerformanceRecordingSearch,
  PerformanceRecordingPictures,
  PerformanceRecordingReading,
  PerformanceRecordingStretch,
  PerformanceRecordingStretchAsked,
  PerformanceRecordingTotals,
  PerformanceRecordingsCompared,
  PerformanceRecordingsReading,
  ProjectAssetsReading,
  ProjectTransactionApplying,
  PendingChangeSettling,
  ProjectTransactionAuthor,
  ProjectBeforeAChangeReading,
  ProjectTransactionsReading,
  StudioViewsReading,
  PythonLanguageServerConnectionEvent,
  CompGraphReading,
  CompInputValuesReading,
  CompTabAddress,
  StudioSelection,
  ViewOpenedOn,
  GraphEditMode,
  ProjectGraphTransactionApplying,
  CompGraphAction,
  ThePersonEditingReading,
  CheckLinkCandidatesRequest,
  LinkCandidatesChecking,
  MarketplaceModuleAdding,
  MarketplaceReading,
  ProjectCompsRecovery,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import type { AreaForAViewType, ModulesAndMarketplaceSection, NodeTypeSearchAsk, PortViewerEvent, ProjectAssetPick, ProjectAssetPickEnding, ViewOpeningTarget } from "@tatolab/tato-app-view-sdk";
import type { ProjectAssetPickAnswering } from "./project_asset_pick_held_in_the_window";
import type { NodeUiElementsReading } from "@tatolab/tato-app-view-sdk/node_ui_host";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { LiveInputValuesEndingWithViews } from "./live_input_values_ending_with_views";

export type {
  JsonValue,
  OpenProjectReading,
  PortViewerTarget,
  PortViewerTargetThroughADisplayView,
  CompGraphNode,
  CompGraph,
  ProjectFileRead,
} from "../../shared/tatolab_backend_contract";
export type {
  ListedCompsReading,
  ProjectNodeTypesDescribedReading,
  ProjectFileReading,
  ProjectLogReading,
  ProjectAssetsImporting,
  ProjectAssetsReading,
  ProjectTransaction,
  ProjectTransactionApplying,
  PendingChangeSettling,
  ProjectTransactionAuthor,
  StudioViewsReading,
  ProjectBeforeAChangeReading,
  ProjectTransactionsReading,
  PythonLanguageServerConnectionEvent,
  CompGraphReading,
  CompInputValue,
  CompInputValuesReading,
  CompTabAddress,
  StudioSelection,
  ViewHeaderRow,
  GraphEditMode,
  ProjectGraphTransactionApplying,
  CompGraphAction,
  ThePersonEditingReading,
  ViewOpenedOn,
  CheckLinkCandidatesRequest,
  LinkCandidatesChecking,
} from "@tatolab/tato-app-view-sdk/studio_readings";
export type {
  PortViewerEvent as PortViewerConnectionEvent,
  ViewOpeningTarget,
} from "@tatolab/tato-app-view-sdk";

/** Stops a watch; calling it again does nothing. */
export type StopWatching = () => void;


/** What views of one type were last opened on; each opening has an id of its own, so opening on the same file, port or selection again is a new opening. */
export interface ViewOpenedOnAsked {
  on: ViewOpeningTarget;
  opening_id: string;
}

/** A view opened on a file or port in an area of the layout, or why no area could show it. */
export type ViewOpening = { kind: "opened" } | { kind: "not_opened"; because: string };

/** A change to the window's project made, as an asset's move or a node type's group, or why not, in Studio's or the runtime's words. */
export type ProjectChanging = { kind: "changed" } | { kind: "not_changed"; because: string };

/** A performance recording started or changed, or why not, in Studio's or the runtime's words. */
export type PerformanceRecordingChanging = { kind: "changed" } | { kind: "not_changed"; because: string };

/** Whether a recovery of a project's comps was asked of the runtime, or why not, in Studio's or the runtime's own words. */
export type ProjectCompsRecovering = { kind: "asked" } | { kind: "not_asked"; because: string };

/** One Python language server, started for a project folder, its JSON-RPC messages carried both ways. */
export interface PythonLanguageServerConnection {
  /** Send one JSON-RPC message; messages sent before the server has started are held and sent in order. */
  send(message: JsonValue): void;
  /** Stop the server; nothing arrives after. */
  close(): void;
}

/** A view node in a running project: the level of the open project it sits on, where a value is set on its inputs, and the node's UUID, as `graph` lists it under `id`; or why no value can be set on it. */
export type StudioViewNodeAddress = { kind: "addressed"; graph: GraphAddress; node_id: string } | { kind: "not_addressed"; because: string };

/** The layout's areas for a view type as the window holds them: none when no view type has the id, or why the window has no areas. */
export type AreasForAViewTypeInTheWindow =
  | { kind: "not_a_view_type" }
  | { kind: "areas_listed"; view_title: string; areas: Omit<AreaForAViewType, "is_the_asking_views_area">[] }
  | { kind: "no_areas"; because: string };

/** One port viewer, reading a running node's output port until closed. */
export interface PortViewerConnection {
  /** The reader has read the `image_pixels` picture last delivered, so the next one may come. */
  picturePixelsTaken(): void;
  /** Close the viewer; nothing arrives after. */
  close(): void;
}

/** Everything a view may read or ask for, besides its own area's settings. */
export interface StudioViewHostServices {
  watchOpenProject(listener: (reading: OpenProjectReading) => void): StopWatching;
  watchListedComps(listener: (reading: ListedCompsReading) => void): StopWatching;
  watchSelection(listener: (selection: StudioSelection) => void): StopWatching;
  select(selection: StudioSelection): void;
  watchActiveCompTab(listener: (activeCompTab: CompTabAddress | null) => void): StopWatching;
  openCompTab(compTab: CompTabAddress): void;
  /** The graph of `project`, read while any view watches it and the window is shown; the first reading arrives once read. */
  watchCompGraph(comp: string, listener: (reading: CompGraphReading) => void): StopWatching;
  /** Every input's value in the graph of `project`, once it is read, then each change the runtime announces; it keeps that graph followed as `watchCompGraph` does. */
  watchCompInputValues(comp: string, listener: (reading: CompInputValuesReading) => void): StopWatching;
  /** Open a view of `viewTypeId` on `on`, in the area of the layout showing that type; refused while no area shows it. */
  openView(viewTypeId: string, on: ViewOpeningTarget): ViewOpening;
  /** What views of `viewTypeId` were last opened on, at once and again on each `openView` of that type; `null` until one is. */
  watchViewOpenedOn(viewTypeId: string, listener: (openedOn: ViewOpenedOn) => void): StopWatching;
  readProjectFile(file: string): Promise<ProjectFileReading>;
  /** Write `text` to `file` whole when it is still at `basedOnVersion` on disk (`null` for a new file); never over a file changed since, or an import's. */
  saveProjectFile(file: string, text: string, basedOnVersion: string | null): Promise<ProjectFileSaving>;
  /** A new node file at `file` in the open project's own folder, from the runtime's node template for `startingPoint`; never over a file the project holds, or in an import. */
  createNodeFile(file: string, startingPoint: NodeFileStartingPoint): Promise<NodeFileCreating>;
  /** What the runtime's check of `file`, in the open project's own folder, finds in it; never for an import's file. */
  checkProjectFile(file: string): Promise<ProjectFileChecking>;
  listProjectFiles(projectFolder: string): Promise<ProjectFilesListing>;
  /** `projectFolder`'s log, read while any view watches it and the window is shown; the first reading arrives once read. */
  watchProjectLog(projectFolder: string, listener: (reading: ProjectLogReading) => void): StopWatching;
  /** Every performance recording the runtime holds, listed while any view watches them and the window is shown, again as they change and while one is under way; the first reading arrives once listed. */
  watchPerformanceRecordings(listener: (reading: PerformanceRecordingsReading) => void): StopWatching;
  /** What the project in `projectFolder` does in each second, followed while any view watches it and the window is shown: the last minute first, then each second as it ends. */
  watchLivePerformance(projectFolder: string, listener: (reading: LivePerformanceReading) => void): StopWatching;
  /** When the node `node`, by its id in its graph, of the project in `projectFolder` finishes each picture, followed while any view watches it and the window is shown: those of the last minute first, then as they come. */
  watchFinishedPictures(projectFolder: string, node: string, listener: (reading: FinishedPicturesReading) => void): StopWatching;
  /** What every node of the project in `projectFolder` did in the tick `tick` of the last minute. */
  readAProjectTick(projectFolder: string, tick: ProjectTickAsked): Promise<ProjectTickReading>;
  /** What some nodes and wires of the project in `projectFolder` did over the past hour, and the edits made in it. */
  readThePastHour(projectFolder: string, asked: PastHourAsked): Promise<ProjectPastHourReading>;
  /** Start recording the performance of the window's project, when `projectFolder` names it; refused for any other folder, or in the runtime's own words. */
  startAPerformanceRecordingOfTheProject(projectFolder: string, counts: WhatARecordingCounts): Promise<PerformanceRecordingChanging>;
  /** Stop, rename, keep or delete the performance recording `recording`, by its id; refused in the runtime's own words. */
  changeAPerformanceRecording(recording: string, change: PerformanceRecordingChange): Promise<PerformanceRecordingChanging>;
  /** Copy the performance recording `recording`, by its id, to a file the person chooses, the save dialog opened on `suggestedName`. */
  exportAPerformanceRecording(recording: string, suggestedName: string): Promise<PerformanceRecordingExporting>;
  /** What is on a stretch of the performance recording `recording`, by its id, at the detail it is drawn. */
  readAStretchOfAPerformanceRecording(recording: string, stretch: PerformanceRecordingStretchAsked): Promise<PerformanceRecordingReading<PerformanceRecordingStretch>>;
  /** When the node of `row` in the performance recording `recording` finished each picture, the node that finishes last for `null`. */
  readThePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingReading<PerformanceRecordingPictures>>;
  /** One block of the performance recording `recording`, by its id, beside every other of its name on its row, and what ran while it did. */
  readABlockOfAPerformanceRecording(recording: string, block: PerformanceRecordingBlockAsked): Promise<PerformanceRecordingReading<PerformanceRecordingBlock>>;
  /** What the time of the part `part` of the performance recording `recording`, by its id, went to: each node's runs, the steps inside of them, its passes on the graphics card and its waits. */
  readTheTotalsOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingReading<PerformanceRecordingTotals>>;
  /** The lines of the project's log written on the part `part` of the performance recording `recording`, by its id. */
  readTheLogLinesOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingReading<PerformanceRecordingLogLines>>;
  /** The pictures the node of `row` in the performance recording `recording`, by its id, finished later after the one before than usual, the longest gap first, and what ran in each gap; the node that finishes last for `null`. */
  readTheLatePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingReading<PerformanceRecordingLatePictures>>;
  /** The meshes of the performance recording `recording`, by its id, that counted each, over all of it; refused as a stretch is. */
  readTheMeshesOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingReading<PerformanceRecordingMeshes>>;
  /** The numbers the shaders of the performance recording `recording`, by its id, told, over all of it; refused as a stretch is. */
  readTheShaderNumbersOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingReading<PerformanceRecordingShaderNumbers>>;
  /** The block `search` asks for of those of the performance recording `recording`, by its id, whose name holds its words, and how many there are. */
  findABlockOfAPerformanceRecording(recording: string, search: PerformanceRecordingSearch): Promise<PerformanceRecordingReading<FoundInAPerformanceRecording>>;
  /** The performance recordings `a` and `b` beside each other, by their ids. */
  compareTwoPerformanceRecordings(a: string, b: string): Promise<PerformanceRecordingReading<PerformanceRecordingsCompared>>;
  /** Write `table`, comma-separated text of what two performance recordings compared came to, to a file the person chooses, the save dialog opened on `suggestedName`. */
  exportATableComparingPerformanceRecordings(table: string, suggestedName: string): Promise<PerformanceRecordingExporting>;
  /** The node types `projectFolder` offers, each described, listed and described while any view watches them and the window is shown, and again as they change or a project of the project loads; the first reading arrives once described. */
  watchNodeTypes(projectFolder: string, listener: (reading: ProjectNodeTypesDescribedReading) => void): StopWatching;
  /** `projectFolder`'s assets, listed while any view watches it and the window is shown; the first reading arrives once listed. */
  watchProjectAssets(projectFolder: string, listener: (reading: ProjectAssetsReading) => void): StopWatching;
  /** The layout's areas for `viewTypeId`, at once and again as the layout or the view types change. */
  watchAreasForTheViewType(viewTypeId: string, listener: (reading: AreasForAViewTypeInTheWindow) => void): StopWatching;
  /** Area `areaId` of the layout showing `viewTypeId` in place of what it shows. */
  showViewTypeInArea(viewTypeId: string, areaId: string): ViewOpening;
  /** The open project's Modules and Marketplace window opened on `shows`, or brought forward on it, on the page of the Marketplace entry `page` names when it is not `null`. */
  openModulesAndMarketplace(shows: ModulesAndMarketplaceSection, page: string | null): Promise<ViewOpening>;
  /** The Marketplace's packages and samples, the catalog read afresh. */
  readTheMarketplace(): Promise<MarketplaceReading>;
  /** The Marketplace's package `name` downloaded, checked against the catalog and added to the open project as a module. */
  addFromTheMarketplace(name: string): Promise<MarketplaceModuleAdding>;
  /** The files the person chooses, the dialog offering those of `media` (`null` for any), imported into `projectFolder`, the open project only. */
  importAssetsIntoTheProject(projectFolder: string, media: readonly string[] | null): Promise<ProjectAssetsImporting>;
  /** Put the asset `asset` of the window's project, when `projectFolder` names it, at `toPath` by the person editing, the project's assets listed again at once; refused for any other folder, or in the runtime's own words. */
  relocateAssetInTheProject(projectFolder: string, asset: string, toPath: string): Promise<ProjectChanging>;
  /** The preview picture of the asset `asset` of the window's project, when `projectFolder` names it; refused for any other folder, or in the runtime's own words. */
  readAssetPreviewInTheProject(projectFolder: string, asset: string): Promise<AssetPreviewReading>;
  /** The machine's audio inputs and the monitors of its outputs, listed afresh by the runtime, or why they were not listed, in its own words. */
  listAudioCaptureDevices(): Promise<AudioCaptureDevicesReading>;
  /** The machine's cameras, listed afresh by the runtime, or why they were not listed, in its own words. */
  listVideoCaptureDevices(): Promise<VideoCaptureDevicesReading>;
  /** The color spaces, displays, views and looks of the OpenColorIO setup the window's project takes its color from, when `projectFolder` names it, listed afresh by the runtime; refused for any other folder, or in the runtime's own words. */
  listColorSpacesInTheProject(projectFolder: string): Promise<ColorSpacesReading>;
  /** The MIDI devices connected, whether the runtime listens for OSC messages, and the bindings of the window's project, when `projectFolder` names it; refused for any other folder, or in the runtime's own words. */
  listExternalControlsInTheProject(projectFolder: string): Promise<ExternalControlsReading>;
  /** The control a person moves next, its `control` null once half a minute passed or `ended` aborted; refused where none can be heard, or for a key Studio already uses. */
  learnAnExternalControl(ended: AbortSignal): Promise<ExternalControlLearning>;
  /** Change the controls of the window's project, when `projectFolder` names it, as `change` says, by the person editing; refused for any other folder, or in the runtime's own words. */
  changeTheExternalControlsOfTheProject(projectFolder: string, change: ExternalControlsChange): Promise<ProjectChanging>;
  /** Take or refuse the events other programs send the window's project, when `projectFolder` names it, as `asked`; refused for any other folder, or in the runtime's own words. */
  setRemoteEventsOfTheProject(projectFolder: string, asked: RemoteEventsAsked): Promise<RemoteEventsSetting>;
  /** Stop tracking the asset `asset` of the window's project, when `projectFolder` names it, by the person editing, the project's assets listed again at once; refused for any other folder, or in the runtime's own words. */
  deleteAssetFromTheProject(projectFolder: string, asset: string): Promise<ProjectChanging>;
  /** File the node type `nodeType` of the window's project, when `projectFolder` names it, under `group`, a `/`-separated path, or with `null` put it back where an import or its author files it, by the person editing, the project's node types listed again at once; refused for any other folder, or in the runtime's own words. */
  setNodeTypeGroupInTheProject(projectFolder: string, nodeType: string, group: string | null): Promise<ProjectChanging>;
  /** Recover the projects of the window's project, when `projectFolder` names it, with `recovery`: the project reloaded, or the runtime restarted; refused for any other folder, or in the runtime's own words. */
  recoverTheProjectsComps(projectFolder: string, recovery: ProjectCompsRecovery): Promise<ProjectCompsRecovering>;
  /** The views an area can show, at once and again each time the open project's are listed. */
  watchStudioViews(listener: (reading: StudioViewsReading) => void): StopWatching;
  /** The node UI elements every view's control table picks from; the first reading arrives once listed. */
  watchNodeUiElements(listener: (reading: NodeUiElementsReading) => void): StopWatching;
  /** The open project's change feed, when `projectFolder` is its folder: read once, then again each time the runtime applies a transaction. */
  watchProjectTransactions(projectFolder: string, listener: (reading: ProjectTransactionsReading) => void): StopWatching;
  /** The runtime's `undo` by `author` on the open project, answering the undo it applied or its refusal. */
  undoInTheProject(projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying>;
  /** The runtime's `redo` by `author` on the open project, answering the redo it applied or its refusal. */
  redoInTheProject(projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying>;
  /** The pending change `change` of the open project settled as the person editing in Studio, answering the transaction the runtime applied or its refusal. */
  settleThePendingChange(projectFolder: string, change: string, settling: PendingChangeSettling): Promise<ProjectTransactionApplying>;
  /** The open project as it was before its pending change `change`, made and opened for the watch and let go of once none watches it. */
  watchTheProjectBeforeAChange(projectFolder: string, change: string, listener: (reading: ProjectBeforeAChangeReading) => void): StopWatching;
  /** The runtime's `transact` of `operations` on the open project's comps as one transaction, answering what it applied, its structured refusal, or why it was never sent. */
  transactInTheProject(projectFolder: string, operations: readonly CompGraphAction[], mode: GraphEditMode, idempotencyKey: string | null): Promise<ProjectGraphTransactionApplying>;
  /** The input values the window's open views set live to end with them, set back as the last view holding each closes and as the window goes. */
  readonly liveInputValuesEndingWithViews: Pick<LiveInputValuesEndingWithViews, "hold" | "letGo">;
  /** The person editing in Studio, the author their graph edits are recorded under, or why it was not read. */
  /** The runtime's `check_link_candidates` of `request` on a comp of the open project, answering how a link from its placed pin to each candidate would connect, or why it was not checked. */
  checkLinkCandidates(projectFolder: string, request: CheckLinkCandidatesRequest): Promise<LinkCandidatesChecking>;
  readThePersonEditing(): Promise<ThePersonEditingReading>;
  /** Start Pyright's language server for `projectFolder`, each message and its end arriving on `onEvent`. */
  connectToPythonLanguageServer(projectFolder: string, onEvent: (event: PythonLanguageServerConnectionEvent) => void): PythonLanguageServerConnection;
  /** Hold `pick` in the window's asset picker, ending any asset pick held, until the person chooses an asset or closes the picker. */
  pickAProjectAsset(pick: ProjectAssetPick): Promise<ProjectAssetPickEnding>;
  /** The asset pick a view is shown in the asset picker to answer, at once and on each change; always `null` for a view shown anywhere else. */
  watchProjectAssetPickShownHere(listener: (pick: ProjectAssetPick | null) => void): StopWatching;
  /** End the asset pick held with the asset `asset` chosen. */
  answerTheProjectAssetPick(asset: string): ProjectAssetPickAnswering;
  /** End the asset pick held, if any, with nothing chosen. */
  endTheProjectAssetPick(because: string): void;
  /** The window's latest ask, from Project › Node › Add node…, that a view showing a project open its node type search, at once and on each new ask; `null` until one is asked. */
  watchNodeTypeSearchAsk(listener: (ask: NodeTypeSearchAsk | null) => void): StopWatching;
  /** Read `target`'s output port, through `target.display_view` where it names one, each frame or message and the viewer's end arriving on `onEvent`. */
  watchPortViewer(target: PortViewerTargetThroughADisplayView, onEvent: (event: PortViewerEvent) => void): PortViewerConnection;
}

/** Who brought a view type: the studio itself, or the open project or one of its imports. */
export type StudioViewTypeSource = { kind: "tato_studio" } | { kind: "project"; project_name: string };

/** Whether an area fills the window in place of the layout, and growing it to or putting the layout back. */
export interface StudioAreaExpansion {
  watchIsExpanded(listener: (isExpanded: boolean) => void): StopWatching;
  /** Refused, in words for the person, where the area is in no layout. */
  expand(isExpanded: boolean): { kind: "done" } | { kind: "refused"; because: string };
}
