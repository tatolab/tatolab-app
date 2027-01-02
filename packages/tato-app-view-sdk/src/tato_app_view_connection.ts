// A view's side of the view contract: the one way any panel, Tato Studio's own or brought by a project,
// reads from and asks of Tato Studio. It runs inside the view's own frame, depends on no UI
// framework, and takes what Studio sends as the contract's types, since Studio's own build wrote it.

import { CompGraphReadingsJoined } from "./contents_of_nodes_held.js";
import type {
  CheckLinkCandidatesRequest,
  GraphEditMode,
  JsonValue,
  LinkCandidatesChecking,
  ListedCompsReading,
  MarketplaceModuleAdding,
  MarketplaceReading,
  ProjectNodeTypesDescribedReading,
  OpenProjectReading,
  PortViewerTargetThroughADisplayView,
  ProjectFileReading,
  ProjectFileSaving,
  NodeFileCreating,
  NodeFileStartingPoint,
  ProjectFileChecking,
  ProjectFilesListing,
  ProjectGraphTransactionApplying,
  FinishedPicturesReading,
  LivePerformanceReading,
  PastHourAsked,
  ProjectPastHourReading,
  ProjectTickAsked,
  ProjectTickReading,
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
  ProjectCompsRecovery,
  ProjectTransactionAuthor,
  PendingChangeSettling,
  ProjectTransactionsReading,
  StudioViewsReading,
  PythonLanguageServerConnectionEvent,
  CompGraphAction,
  CompGraphReading,
  CompInputValuesReading,
  CompTabAddress,
  StudioSelection,
  ThePersonEditingReading,
  ViewHeaderRow,
  ViewOpenedOn,
  ProjectBeforeAChangeReading,
} from "./studio_readings.js";
import type { NodeUiElementsReading } from "./node_ui/node_ui_elements_listing.js";
import type { ViewSettings } from "./view_settings.js";
import {
  VIEW_PORT_HANDOVER,
  type MessageFromStudio,
  type AreasForAViewTypeReading,
  type MessageFromTheView,
  type ModulesAndMarketplaceSection,
  type NodeTypeSearchAsk,
  type PortViewerEvent,
  type ProjectAssetPick,
  type ViewAsk,
  type ViewAskAnswer,
  type ViewGrant,
  type ViewInputEvent,
  type ViewOpeningTarget,
  type ViewWatchedReading,
  type ViewWatchedSubject,
} from "./view_wire_messages.js";

/** Stops a watch; calling it again does nothing. */
export type StopWatching = () => void;

/** Called with Studio's words when it refuses a watch. */
export type WhenStudioRefuses = (because: string) => void;

/** What a view sends on an output: JSON, as the output's family takes it. A panel writes Array, Channels and Records outputs, never Image or Packets. */
export type ViewOutputPayload = JsonValue;

/**
 * How a graph transaction is sent: kept or live, and the key of the person's gesture it belongs to, `null` for none. With
 * `endsWithTheView`, each input value it sets live is the view's to steer only while it is open: Studio sets each back to its saved
 * value when the view closes, as a view going away sends nothing more itself; a commit, and any action but setting an input's value,
 * pays it no heed.
 */
export interface GraphTransactionSending {
  readonly mode: GraphEditMode;
  readonly idempotencyKey: string | null;
  readonly endsWithTheView?: boolean;
}

/** A new idempotency key for one gesture of the person's: its live edits may share it, its one committed transaction is sent under it, and a retry of that commit answers the first. */
export function newGestureIdempotencyKey(): string {
  return crypto.randomUUID();
}

/** How a pick in the asset picker ended: the UUID of the asset the person chose, nothing chosen and why, or why it never started. */
export type ProjectAssetPickEnding = { kind: "chosen"; asset: string } | { kind: "ended"; because: string } | { kind: "not_started"; because: string };

/** Studio done, or refused in its own words. */
export type ViewAskDone = { kind: "done" } | { kind: "refused"; because: string };

/** One Python language server started for the view, its JSON-RPC messages carried both ways. */
export interface PythonLanguageServerConnection {
  /** Send one JSON-RPC message; messages sent before the server has started are held and sent in order. */
  send(message: JsonValue): void;
  /** Stop the server; nothing arrives after. */
  close(): void;
}

/** A view's connection to Studio: what it was granted, and each part of the contract it may read or ask for. */
export interface TatoAppViewConnection {
  readonly grant: ViewGrant;
  watchOpenProject(listener: (reading: OpenProjectReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  watchListedComps(listener: (reading: ListedCompsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  watchActiveCompTab(listener: (activeCompTab: CompTabAddress | null) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** What is selected in Studio, at once and on each change. */
  watchSelection(listener: (selection: StudioSelection) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** `project`'s graph; the first reading arrives once read. */
  watchCompGraph(comp: string, listener: (reading: CompGraphReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** Every input's value in `project`'s graph once it is read, then each change the runtime announces of one. */
  watchCompInputValues(comp: string, listener: (reading: CompInputValuesReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The log of the project in `projectFolder`; the first reading arrives once read. */
  watchProjectLog(projectFolder: string, listener: (reading: ProjectLogReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** Every performance recording the runtime holds, of whichever project, the latest first; the first reading arrives once listed, and another as one begins, changes or ends, and while one is under way. */
  watchPerformanceRecordings(listener: (reading: PerformanceRecordingsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** What the project in `projectFolder` does in each second: the last minute first, then each second as it ends, so each reading adds to those before it unless it starts over; or why it is not measured. */
  watchLivePerformance(projectFolder: string, listener: (reading: LivePerformanceReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** When the node `node`, by its id in its graph, of the project in `projectFolder` finishes each picture: those of the last minute first, then as they come, so each reading adds to those before it unless it starts over; or why they are not told. */
  watchFinishedPictures(projectFolder: string, node: string, listener: (reading: FinishedPicturesReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The node types the project in `projectFolder` offers, each with its inputs and outputs; the first reading arrives once listed and described, and another whenever they change. */
  watchNodeTypes(projectFolder: string, listener: (reading: ProjectNodeTypesDescribedReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The assets of the project in `projectFolder`; the first reading arrives once listed, and another whenever the listing changes. */
  watchProjectAssets(projectFolder: string, listener: (reading: ProjectAssetsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The views Studio ships with and those the open project and its imports bring; another reading each time the project's are listed again. */
  watchStudioViews(listener: (reading: StudioViewsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The node UI elements the Studio and the open project bring, which a panel's control table picks each input's control from; the first reading arrives once listed. */
  watchNodeUiElements(listener: (reading: NodeUiElementsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** The history of the project in `projectFolder`; the first reading arrives once read, and another each time the runtime applies a transaction to the project. */
  watchProjectTransactions(projectFolder: string, listener: (reading: ProjectTransactionsReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /**
   * The project as it was before its pending change `change`: the runtime makes a duplicate with the change undone and runs it beside the project until the watch
   * stops. A comp of it is watched, and its editor views steered live, as the project's own are, by the asset the reading names.
   */
  watchTheProjectBeforeAChange(projectFolder: string, change: string, listener: (reading: ProjectBeforeAChangeReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** Each frame or message of `target`'s output port, its pictures through `target.display_view` where it names one; an Image frame arrives as a `VideoFrame` the view closes once drawn. */
  watchPortViewer(target: PortViewerTargetThroughADisplayView, onEvent: (event: PortViewerEvent) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** What the output wired into the `node` view's input `input` carries; an Image frame arrives as a `VideoFrame` the view closes once drawn. */
  watchInput(input: string, onEvent: (inputEvent: ViewInputEvent) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /**
   * The view's settings, checked against the view's declared settings: an `area` view's as its area holds them, a `node` view's as its
   * node does, at once, then on each change, however it was made: `rememberSettings`, Properties, Undo or an agent.
   */
  watchSettings(listener: (settings: ViewSettings) => void): StopWatching;
  /** The file, port or selection the view's area was opened on, at once and again whenever the area is opened on another. */
  watchOpenedOn(listener: (openedOn: ViewOpenedOn) => void): StopWatching;
  /** Where the view's own header row lies in its frame, after Studio's name tab, at once and on each change. */
  watchHeaderRow(listener: (headerRow: ViewHeaderRow) => void): StopWatching;
  /** Whether the view's area fills the window now, at once and on each change; never `true` outside a layout. */
  watchAreaExpansion(listener: (isExpanded: boolean) => void): StopWatching;
  /** Grow the view's area to fill the window, or put the layout back; refused where the view shows outside a layout, as in a popped-out window. */
  expandTheArea(isExpanded: boolean): Promise<ViewAskDone>;
  /** Select `selection` in Studio. */
  select(selection: StudioSelection): Promise<ViewAskDone>;
  /** Open `compTab` in Studio. */
  openCompTab(compTab: CompTabAddress): Promise<ViewAskDone>;
  /** Open a view of `viewTypeId` on `on`: a file, a running node's output port, or what is selected, brought into view. */
  openView(viewTypeId: string, on: ViewOpeningTarget): Promise<ViewAskDone>;
  /**
   * Keep `settings`: an `area` view's with its area, a `node` view's on its node, each setting that changed set as its input's value in
   * one edit of the project's history; refused when they do not fit what the view declares, or in the runtime's words. Each call on a
   * `node` view is one Undo step, so a slider calls it as it is let go, not on each move.
   */
  rememberSettings(settings: ViewSettings): Promise<ViewAskDone>;
  /** `file`'s text and the version it is at, or why it was not read. */
  readProjectFile(file: string): Promise<ProjectFileReading>;
  /** Write `text` to `file` whole when it is still at `basedOnVersion` on disk (`null` for a new file). */
  saveProjectFile(file: string, text: string, basedOnVersion: string | null): Promise<ProjectFileSaving>;
  /** A new node file at `file` in the open project's own folder, from the runtime's node template for `startingPoint`, `"python_node"` when it is left out, with the node type it declares, or why the runtime did not create it. */
  createNodeFile(file: string, startingPoint?: NodeFileStartingPoint): Promise<NodeFileCreating>;
  /** What the runtime's check of `file`, in the open project's own folder, finds in it: a `.py` node file's declarations, or the views or node UI folder holding a `.ts` file, the findings in that file alone. */
  checkProjectFile(file: string): Promise<ProjectFileChecking>;
  /** The files of the project in `projectFolder`, or why they were not listed. */
  listProjectFiles(projectFolder: string): Promise<ProjectFilesListing>;
  /** Start Pyright's language server for `projectFolder`, each message and its end arriving on `onEvent`. */
  connectToPythonLanguageServer(projectFolder: string, onEvent: (event: PythonLanguageServerConnectionEvent) => void): PythonLanguageServerConnection;
  /** Undo `author`'s latest transaction in the project not undone yet, answering the undo the runtime applied. */
  undoInTheProject(projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying>;
  /** Redo what `author`'s latest undo in the project reversed, answering the redo the runtime applied. */
  redoInTheProject(projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying>;
  /** Settle the pending change `change` of the project as the person editing in Studio: accept it, undo all of it, or put single values back, answering the transaction the runtime applied. */
  settleThePendingChange(projectFolder: string, change: string, settling: PendingChangeSettling): Promise<ProjectTransactionApplying>;
  /** The layout's areas for the view type `viewTypeId`, at once and again as the layout or the view types change. */
  watchAreasForTheViewType(viewTypeId: string, listener: (reading: AreasForAViewTypeReading) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** Show the view type `viewTypeId` in area `areaId` of the layout, in place of what it shows. */
  showViewTypeInArea(viewTypeId: string, areaId: string): Promise<ViewAskDone>;
  /** Open the open project's Modules and Marketplace window on `shows`, or bring it forward on it; on the page of the Marketplace entry `page` names, by the catalog's name for it, when given. */
  openModulesAndMarketplace(shows: ModulesAndMarketplaceSection, page?: string): Promise<ViewAskDone>;
  /** The Marketplace's packages and samples in its catalog's order, as the catalog lists them now, or why it was not read. */
  readTheMarketplace(): Promise<MarketplaceReading>;
  /** Download the Marketplace's package `name`, by the catalog's name for it, and add it to the open project as a module under `imports/`, or why it was not, in the words of what refused. */
  addFromTheMarketplace(name: string): Promise<MarketplaceModuleAdding>;
  /** Ask the person for files in the desktop's open dialog, offering the files of `media` (`null` for any), and import each into the project, where the runtime places it in its kind's folder under its own name, numbered past a name already taken. */
  importAssetsIntoTheProject(projectFolder: string, media: readonly string[] | null): Promise<ProjectAssetsImporting>;
  /** Put the asset `asset` of the project at `toPath`, `/`-separated in the project, renaming it, moving it or both, by the person editing; refused in the runtime's own words, as for a path another asset takes. */
  relocateAssetInTheProject(projectFolder: string, asset: string, toPath: string): Promise<ViewAskDone>;
  /** The preview picture of the asset `asset` of the project, an image's own or a video's poster frame, as a `data:` URL with its size; refused in the runtime's own words, as for an asset whose `preview` is `null`. */
  readAssetPreviewInTheProject(projectFolder: string, asset: string): Promise<AssetPreviewReading>;
  /** Stop tracking the asset `asset` of the project, its file leaving it, by the person editing; refused in the runtime's own words, as while a project's graph document references it. */
  deleteAssetFromTheProject(projectFolder: string, asset: string): Promise<ViewAskDone>;
  /** The machine's audio inputs and the monitors of its outputs, each by the id a Microphone Source's `device_id` takes, the backend's default first, or why they were not listed. */
  listAudioCaptureDevices(): Promise<AudioCaptureDevicesReading>;
  /** The machine's cameras, each by the id a Camera Source's `device_id` takes, the one an unset `device_id` opens first, or why they were not listed. */
  listVideoCaptureDevices(): Promise<VideoCaptureDevicesReading>;
  /** The color spaces, displays, views and looks of the OpenColorIO setup the project in `projectFolder` takes its color from, each by the name a Color transform takes, or why they were not listed. */
  listColorSpacesInTheProject(projectFolder: string): Promise<ColorSpacesReading>;
  /** The MIDI devices connected, whether the runtime listens for OSC messages, and which control moves which input of the project in `projectFolder`, or why they were not listed. */
  listExternalControlsInTheProject(projectFolder: string): Promise<ExternalControlsReading>;
  /** Wait for a person to press a key, move a MIDI control or send an OSC message, or another program to send an event, and answer which, its `control` null once half a minute passed; refused for a key Studio already uses, and for a view a project brings. */
  learnAnExternalControl(): Promise<ExternalControlLearning>;
  /** End the learn under way, which then answers no control. */
  stopLearningAnExternalControl(): void;
  /** Save or remove a binding of a control to an input of the project in `projectFolder`, as one change under undo, or turn listening for OSC messages on or off; refused in the runtime's own words, and for a view a project brings. */
  changeTheExternalControlsOfTheProject(projectFolder: string, change: ExternalControlsChange): Promise<ViewAskDone>;
  /** Turn taking the events other programs send the project in `projectFolder` on or off, answering the token they send with each; refused in the runtime's own words, and for a view a project brings. */
  setRemoteEventsOfTheProject(projectFolder: string, asked: RemoteEventsAsked): Promise<RemoteEventsSetting>;
  /** Start recording the performance of the project in `projectFolder`, until it is stopped or reaches the longest a recording records for; refused in the runtime's own words, as with too little free on the disk. It counts what `counts` says of what the graphics card does too, which slows the card. */
  startAPerformanceRecordingOfTheProject(projectFolder: string, counts?: WhatARecordingCounts): Promise<ViewAskDone>;
  /** Stop, rename, keep or delete the performance recording `recording`, by its id; refused in the runtime's own words, and for a view a project brings. */
  changeAPerformanceRecording(recording: string, change: PerformanceRecordingChange): Promise<ViewAskDone>;
  /** Copy the performance recording `recording`, by its id, to a file the person chooses in the desktop's save dialog, opened on `suggestedName`, which Perfetto opens; refused for a view a project brings. */
  exportAPerformanceRecording(recording: string, suggestedName: string): Promise<PerformanceRecordingExporting>;
  /** What is on a stretch of the performance recording `recording`, by its id, at the detail it is drawn; refused in the runtime's own words, as while it is under way, and for a view a project brings. */
  readAStretchOfAPerformanceRecording(recording: string, stretch: PerformanceRecordingStretchAsked): Promise<PerformanceRecordingReading<PerformanceRecordingStretch>>;
  /** When the node of `row` in the performance recording `recording` finished each picture, the node that finishes last for `null`, and when each tick began; refused as a stretch is. */
  readThePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingReading<PerformanceRecordingPictures>>;
  /** One block of the performance recording `recording`, by its id, beside every other of its name on its row, and what ran while it did; refused as a stretch is, and when no block began then. */
  readABlockOfAPerformanceRecording(recording: string, block: PerformanceRecordingBlockAsked): Promise<PerformanceRecordingReading<PerformanceRecordingBlock>>;
  /** What the time of the part `part` of the performance recording `recording`, by its id, went to: each node's runs, the steps inside of them, its passes on the graphics card and its waits; refused as a stretch is. */
  readTheTotalsOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingReading<PerformanceRecordingTotals>>;
  /** The lines of the project's log written on the part `part` of the performance recording `recording`, by its id; refused as a stretch is. */
  readTheLogLinesOfAPerformanceRecording(recording: string, part: PerformanceRecordingPart): Promise<PerformanceRecordingReading<PerformanceRecordingLogLines>>;
  /** The pictures the node of `row` in the performance recording `recording`, by its id, finished later after the one before than usual, the longest gap first, and what ran in each gap; the node that finishes last for `null`; refused as a stretch is. */
  readTheLatePicturesOfAPerformanceRecording(recording: string, row: number | null): Promise<PerformanceRecordingReading<PerformanceRecordingLatePictures>>;
  /** The meshes of the performance recording `recording`, by its id, that counted each, over all of it; refused as a stretch is. */
  readTheMeshesOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingReading<PerformanceRecordingMeshes>>;
  /** The numbers the shaders of the performance recording `recording`, by its id, told, over all of it; refused as a stretch is. */
  readTheShaderNumbersOfAPerformanceRecording(recording: string): Promise<PerformanceRecordingReading<PerformanceRecordingShaderNumbers>>;
  /** The block `search` asks for of those of the performance recording `recording`, by its id, whose name holds its words, and how many there are. */
  findABlockOfAPerformanceRecording(recording: string, search: PerformanceRecordingSearch): Promise<PerformanceRecordingReading<FoundInAPerformanceRecording>>;
  /** The performance recordings `a` and `b` beside each other, by their ids: their pictures, how long each node's runs, steps and passes took in both, and the input values that differed as they began; refused as a stretch is. */
  compareTwoPerformanceRecordings(a: string, b: string): Promise<PerformanceRecordingReading<PerformanceRecordingsCompared>>;
  /** What every node of the project in `projectFolder` did in the tick `tick` of the last minute. */
  readAProjectTick(projectFolder: string, tick: ProjectTickAsked): Promise<ProjectTickReading>;
  /** What some nodes and wires of the project in `projectFolder` did over the past hour, and the edits made in it. */
  readThePastHour(projectFolder: string, asked: PastHourAsked): Promise<ProjectPastHourReading>;
  /** Write `table`, comma-separated text of what two performance recordings compared came to, to a file the person chooses in the desktop's save dialog, opened on `suggestedName`; refused for a view a project brings. */
  exportATableComparingPerformanceRecordings(table: string, suggestedName: string): Promise<PerformanceRecordingExporting>;
  /** File the node type `nodeType`, as the project lists it, under `group`, a `/`-separated path such as `Effects/Stylize`, a group no node type is filed under made by filing it there, by the person editing, one edit Undo takes back; `null` puts it back where an import or its author files it. Refused in the runtime's own words, as for a group with a blank name in it. */
  setNodeTypeGroupInTheProject(projectFolder: string, nodeType: string, group: string | null): Promise<ViewAskDone>;
  /** Recover the project's comps with `recovery`: the project read again from disk, or the runtime restarted, which loads each open project again; answered once asked, refused in Studio's or the runtime's own words. */
  recoverTheProjectsComps(projectFolder: string, recovery: ProjectCompsRecovery): Promise<ViewAskDone>;
  /** The person editing in Studio: the author their graph edits are recorded under, and so whose edits their own Undo reverts. */
  readThePersonEditing(): Promise<ThePersonEditingReading>;
  /** How a link from `request`'s placed pin to each of its candidates would connect, or why not, as the runtime's `check_link_candidates` judges it on a comp of the project in `projectFolder`; nothing is changed. */
  checkLinkCandidates(projectFolder: string, request: CheckLinkCandidatesRequest): Promise<LinkCandidatesChecking>;
  /** Apply `operations` on the graphs of the project's comps as one transaction, whole or not at all, answering what it applied or the runtime's structured refusal. */
  transactInTheProject(projectFolder: string, operations: readonly CompGraphAction[], sending: GraphTransactionSending): Promise<ProjectGraphTransactionApplying>;
  /** Have the person choose a project asset of `pick`'s media in Studio's asset picker over the window, ending any asset pick held; answered once the picker closes. */
  pickAProjectAsset(pick: ProjectAssetPick): Promise<ProjectAssetPickEnding>;
  /** The asset pick this view is shown in Studio's asset picker to answer, at once and on each change; `null` for a view shown anywhere else. */
  watchProjectAssetPick(listener: (pick: ProjectAssetPick | null) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /** End the asset pick held with the asset `asset` chosen, by its UUID. */
  answerTheProjectAssetPick(asset: string): Promise<ViewAskDone>;
  /** Studio's latest ask, from Project › Node › Add node…, that a view showing a project open its node type search, at once and on each new ask; `null` until one is asked. */
  watchNodeTypeSearchAsk(listener: (ask: NodeTypeSearchAsk | null) => void, whenRefused?: WhenStudioRefuses): StopWatching;
  /**
   * Send `payload` on the `node` view's output `output`, an Array, Channels or Records output: Studio sets it, live, on the view node's input of the output's name, whose value the node
   * publishes on the output. Refused in the runtime's words when it does not take the value, and in Studio's for an Image or Packets output, which a panel never writes.
   */
  sendOutput(output: string, payload: ViewOutputPayload): Promise<ViewAskDone>;
  /** Stop every watch and close the port. */
  close(): void;
}

interface WatchHeld {
  onWatched: (watched: ViewWatchedReading) => void;
  whenRefused: WhenStudioRefuses;
}

const IGNORE_THE_REFUSAL: WhenStudioRefuses = () => undefined;
const CLOSED_BECAUSE = "The view closed its connection to Tato Studio.";

function settingsOf(reading: JsonValue): ViewSettings {
  return typeof reading === "object" && reading !== null && !Array.isArray(reading) ? reading : null;
}

function doneOf(answer: ViewAskAnswer): ViewAskDone {
  if (answer.kind === "done") return { kind: "done" };
  if (answer.kind === "refused") return answer;
  return { kind: "refused", because: `Tato Studio answered with ${answer.kind}, which this ask does not take.` };
}

function exportingOf(answer: ViewAskAnswer): PerformanceRecordingExporting {
  if (answer.kind === "performance_recording_exported") return { kind: "exported", exported: answer.exported };
  if (answer.kind === "nothing_chosen") return answer;
  return { kind: "not_exported", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
}

function transactionApplyingOf(answer: ViewAskAnswer): ProjectTransactionApplying {
  if (answer.kind === "project_transaction_applied") return { kind: "applied", transaction: answer.transaction };
  return { kind: "not_applied", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
}

function graphTransactionApplyingOf(answer: ViewAskAnswer): ProjectGraphTransactionApplying {
  if (answer.kind === "project_graph_transaction_applied") return { kind: "applied", transaction: answer.transaction };
  if (answer.kind === "project_action_refused") return { kind: "refused", refusal: answer.refusal };
  return { kind: "not_sent", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
}

function carriesPicturePixels(watched: ViewWatchedReading): boolean {
  return (watched.subject === "port_viewer" || watched.subject === "input") && watched.reading.kind === "image_pixels";
}

/** The view's connection over `port`, once Studio has said what it granted. */
export function connectToTatoAppOverPort(port: MessagePort): Promise<TatoAppViewConnection> {
  return new Promise((resolveConnection) => {
    const watchesHeldById = new Map<number, WatchHeld>();
    const answerWaitersByAskId = new Map<number, (answer: ViewAskAnswer) => void>();
    let nextId = 1;
    let isClosed = false;

    const send = (message: MessageFromTheView, transfer: Transferable[] = []) => {
      if (!isClosed) port.postMessage(message, transfer);
    };
    const watch = (subject: ViewWatchedSubject, watchHeld: WatchHeld): { watchId: number; stopWatching: StopWatching } => {
      const watchId = nextId++;
      watchesHeldById.set(watchId, watchHeld);
      send({ kind: "watch", watch_id: watchId, subject });
      return {
        watchId,
        stopWatching: () => {
          if (!watchesHeldById.delete(watchId)) return;
          send({ kind: "stop_watching", watch_id: watchId });
        },
      };
    };
    const watchFor = (subject: ViewWatchedSubject, onWatched: (watched: ViewWatchedReading) => void, whenRefused: WhenStudioRefuses): StopWatching =>
      watch(subject, { onWatched, whenRefused }).stopWatching;
    const ask = (askedFor: ViewAsk, payload?: ViewOutputPayload): Promise<ViewAskAnswer> => {
      if (isClosed) return Promise.resolve({ kind: "refused", because: CLOSED_BECAUSE });
      const askId = nextId++;
      return new Promise((resolveAnswer) => {
        answerWaitersByAskId.set(askId, resolveAnswer);
        if (payload === undefined) send({ kind: "ask", ask_id: askId, ask: askedFor });
        else send({ kind: "ask", ask_id: askId, ask: askedFor, payload });
      });
    };

    // Studio's own build sent it, so it reaches the switch as typed: a kind this SDK does not know falls through, and a watched reading goes to the watch that asked for its subject.
    const onPortMessage = ({ data: message }: MessageEvent<MessageFromStudio>) => {
      switch (message.kind) {
        case "hello":
          resolveConnection(connectionGranted(message.grant));
          return;
        case "watched":
          try {
            watchesHeldById.get(message.watch_id)?.onWatched(message.watched);
          } finally {
            if (carriesPicturePixels(message.watched)) send({ kind: "picture_pixels_taken", watch_id: message.watch_id });
          }
          return;
        case "watch_refused": {
          const watchHeld = watchesHeldById.get(message.watch_id);
          watchesHeldById.delete(message.watch_id);
          watchHeld?.whenRefused(message.because);
          return;
        }
        case "answered":
          answerWaitersByAskId.get(message.ask_id)?.(message.answer);
          answerWaitersByAskId.delete(message.ask_id);
          return;
      }
    };
    port.addEventListener("message", onPortMessage);
    port.start();

    const connectionGranted = (grant: ViewGrant): TatoAppViewConnection => ({
      grant,
      watchOpenProject: (listener, whenRefused = IGNORE_THE_REFUSAL) => watchFor({ kind: "open_project" }, (watched) => watched.subject === "open_project" && listener(watched.reading), whenRefused),
      watchListedComps: (listener, whenRefused = IGNORE_THE_REFUSAL) => watchFor({ kind: "listed_comps" }, (watched) => watched.subject === "listed_comps" && listener(watched.reading), whenRefused),
      watchActiveCompTab: (listener, whenRefused = IGNORE_THE_REFUSAL) => watchFor({ kind: "active_comp_tab" }, (watched) => watched.subject === "active_comp_tab" && listener(watched.reading), whenRefused),
      watchSelection: (listener, whenRefused = IGNORE_THE_REFUSAL) => watchFor({ kind: "selection" }, (watched) => watched.subject === "selection" && listener(watched.reading), whenRefused),
      watchCompGraph: (compId, listener, whenRefused = IGNORE_THE_REFUSAL) => {
        const readings = new CompGraphReadingsJoined();
        return watchFor({ kind: "comp_graph", comp: compId }, (watched) => watched.subject === "comp_graph" && listener(readings.next(watched.reading, watched.contents)), whenRefused);
      },
      watchCompInputValues: (compId, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "input_values", comp: compId }, (watched) => watched.subject === "input_values" && listener(watched.reading), whenRefused),
      watchProjectLog: (projectFolder, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "project_log", project_folder: projectFolder }, (watched) => watched.subject === "project_log" && listener(watched.reading), whenRefused),
      watchPerformanceRecordings: (listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "performance_recordings" }, (watched) => watched.subject === "performance_recordings" && listener(watched.reading), whenRefused),
      watchLivePerformance: (projectFolder, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "live_performance", project_folder: projectFolder }, (watched) => watched.subject === "live_performance" && listener(watched.reading), whenRefused),
      watchFinishedPictures: (projectFolder, node, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "finished_pictures", project_folder: projectFolder, node }, (watched) => watched.subject === "finished_pictures" && listener(watched.reading), whenRefused),
      watchNodeTypes: (projectFolder, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "node_types", project_folder: projectFolder }, (watched) => watched.subject === "node_types" && listener(watched.reading), whenRefused),
      watchProjectAssets: (projectFolder, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "project_assets", project_folder: projectFolder }, (watched) => watched.subject === "project_assets" && listener(watched.reading), whenRefused),
      watchStudioViews: (listener, whenRefused = IGNORE_THE_REFUSAL) => watchFor({ kind: "studio_views" }, (watched) => watched.subject === "studio_views" && listener(watched.reading), whenRefused),
      watchNodeUiElements: (listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "node_ui_elements" }, (watched) => watched.subject === "node_ui_elements" && listener(watched.reading), whenRefused),
      watchProjectTransactions: (projectFolder, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "project_transactions", project_folder: projectFolder }, (watched) => watched.subject === "project_transactions" && listener(watched.reading), whenRefused),
      watchTheProjectBeforeAChange: (projectFolder, change, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "project_before_a_change", project_folder: projectFolder, change }, (watched) => watched.subject === "project_before_a_change" && listener(watched.reading), whenRefused),
      watchPortViewer: (target, onEvent, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "port_viewer", target }, (watched) => watched.subject === "port_viewer" && onEvent(watched.reading), whenRefused),
      watchInput: (input, onEvent, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "input", input }, (watched) => watched.subject === "input" && onEvent(watched.reading), whenRefused),
      watchSettings: (listener) => watchFor({ kind: "settings" }, (watched) => watched.subject === "settings" && listener(settingsOf(watched.reading)), IGNORE_THE_REFUSAL),
      watchOpenedOn: (listener) => watchFor({ kind: "opened_on" }, (watched) => watched.subject === "opened_on" && listener(watched.reading), IGNORE_THE_REFUSAL),
      watchHeaderRow: (listener) => watchFor({ kind: "header_row" }, (watched) => watched.subject === "header_row" && listener(watched.reading), IGNORE_THE_REFUSAL),
      watchAreaExpansion: (listener) => watchFor({ kind: "area_expansion" }, (watched) => watched.subject === "area_expansion" && listener(watched.reading.is_expanded), IGNORE_THE_REFUSAL),
      expandTheArea: (isExpanded) => ask({ kind: "expand_the_area", is_expanded: isExpanded }).then(doneOf),
      select: (selection) => ask({ kind: "select", selection }).then(doneOf),
      openCompTab: (compTab) => ask({ kind: "open_comp_tab", comp_tab: compTab }).then(doneOf),
      openView: (viewTypeId, on) => ask({ kind: "open_view", view_type_id: viewTypeId, on }).then(doneOf),
      rememberSettings: (settings) => ask({ kind: "remember_settings", settings }).then(doneOf),
      readProjectFile: (file) =>
        ask({ kind: "read_project_file", file }).then((answer): ProjectFileReading => {
          if (answer.kind === "project_file_read") return { kind: "read", file_read: answer.file_read };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      saveProjectFile: (file, text, basedOnVersion) =>
        ask({ kind: "save_project_file", file, text, based_on_version: basedOnVersion }).then((answer): ProjectFileSaving => {
          if (answer.kind === "project_file_saved") return { kind: "saved", version: answer.version };
          return { kind: "not_saved", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      createNodeFile: (file, startingPoint = "python_node") =>
        ask({ kind: "create_node_file", file, starting_point: startingPoint }).then((answer): NodeFileCreating => {
          if (answer.kind === "node_file_created") return { kind: "created", file: answer.file, node_type: answer.node_type };
          return { kind: "not_created", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      checkProjectFile: (file) =>
        ask({ kind: "check_project_file", file }).then((answer): ProjectFileChecking => {
          if (answer.kind === "project_file_checked") return { kind: "checked", findings: answer.findings };
          return { kind: "not_checked", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      listProjectFiles: (projectFolder) =>
        ask({ kind: "list_project_files", project_folder: projectFolder }).then((answer): ProjectFilesListing => {
          if (answer.kind === "project_files_listed") return { kind: "listed", project_files: answer.project_files };
          return { kind: "not_listed", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      undoInTheProject: (projectFolder, author) => ask({ kind: "undo_in_the_project", project_folder: projectFolder, author }).then(transactionApplyingOf),
      redoInTheProject: (projectFolder, author) => ask({ kind: "redo_in_the_project", project_folder: projectFolder, author }).then(transactionApplyingOf),
      settleThePendingChange: (projectFolder, change, settling) => ask({ kind: "settle_the_pending_change", project_folder: projectFolder, change, settling }).then(transactionApplyingOf),
      transactInTheProject: (projectFolder, operations, sending) =>
        ask({ kind: "transact_in_the_project", project_folder: projectFolder, operations: [...operations], mode: sending.mode, idempotency_key: sending.idempotencyKey, ends_with_the_view: sending.endsWithTheView ?? false }).then(graphTransactionApplyingOf),
      checkLinkCandidates: (projectFolder, request) =>
        ask({ kind: "check_link_candidates", project_folder: projectFolder, request }).then((answer): LinkCandidatesChecking => {
          if (answer.kind === "link_candidates_checked") return { kind: "checked", result: answer.result };
          return { kind: "not_checked", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      importAssetsIntoTheProject: (projectFolder, media) =>
        ask({ kind: "import_assets_into_the_project", project_folder: projectFolder, media: media === null ? null : [...media] }).then((answer): ProjectAssetsImporting => {
          if (answer.kind === "project_assets_imported") return { kind: "imported", assets_imported: answer.assets_imported };
          if (answer.kind === "nothing_chosen") return { kind: "nothing_chosen" };
          return { kind: "not_imported", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      watchAreasForTheViewType: (viewTypeId, listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "areas_for_the_view_type", view_type_id: viewTypeId }, (watched) => watched.subject === "areas_for_the_view_type" && listener(watched.reading), whenRefused),
      relocateAssetInTheProject: (projectFolder, asset, toPath) => ask({ kind: "relocate_asset_in_the_project", project_folder: projectFolder, asset, to_path: toPath }).then(doneOf),
      readAssetPreviewInTheProject: (projectFolder, asset) =>
        ask({ kind: "read_asset_preview_in_the_project", project_folder: projectFolder, asset }).then((answer): AssetPreviewReading => {
          if (answer.kind === "asset_preview_read") return { kind: "read", picture: answer.picture };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      deleteAssetFromTheProject: (projectFolder, asset) => ask({ kind: "delete_asset_from_the_project", project_folder: projectFolder, asset }).then(doneOf),
      listAudioCaptureDevices: () =>
        ask({ kind: "list_audio_capture_devices" }).then((answer): AudioCaptureDevicesReading => {
          if (answer.kind === "audio_capture_devices_listed") return { kind: "listed", listing: answer.listing };
          return { kind: "not_listed", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      listVideoCaptureDevices: () =>
        ask({ kind: "list_video_capture_devices" }).then((answer): VideoCaptureDevicesReading => {
          if (answer.kind === "video_capture_devices_listed") return { kind: "listed", listing: answer.listing };
          return { kind: "not_listed", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      listColorSpacesInTheProject: (projectFolder) =>
        ask({ kind: "list_color_spaces_in_the_project", project_folder: projectFolder }).then((answer): ColorSpacesReading => {
          if (answer.kind === "color_spaces_listed") return { kind: "listed", listing: answer.listing };
          return { kind: "not_listed", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      listExternalControlsInTheProject: (projectFolder) =>
        ask({ kind: "list_external_controls_in_the_project", project_folder: projectFolder }).then((answer): ExternalControlsReading => {
          if (answer.kind === "external_controls_listed") return { kind: "listed", listing: answer.listing };
          return { kind: "not_listed", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      learnAnExternalControl: () =>
        ask({ kind: "learn_an_external_control" }).then((answer): ExternalControlLearning => {
          if (answer.kind === "external_control_learned") return { kind: "learned", learned: answer.learned };
          if (answer.kind === "done") return { kind: "left" };
          return { kind: "not_learned", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      stopLearningAnExternalControl: () => void ask({ kind: "stop_learning_an_external_control" }),
      changeTheExternalControlsOfTheProject: (projectFolder, change) => ask({ kind: "change_the_external_controls_of_the_project", project_folder: projectFolder, change }).then(doneOf),
      setRemoteEventsOfTheProject: (projectFolder, asked) =>
        ask({ kind: "set_remote_events_of_the_project", project_folder: projectFolder, asked }).then((answer): RemoteEventsSetting => {
          if (answer.kind === "remote_events_set") return { kind: "set", set: answer.set };
          return { kind: "not_set", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      startAPerformanceRecordingOfTheProject: (projectFolder, counts = {}) => ask({ kind: "start_a_performance_recording_of_the_project", project_folder: projectFolder, ...counts }).then(doneOf),
      changeAPerformanceRecording: (recording, change) => ask({ kind: "change_a_performance_recording", recording, change }).then(doneOf),
      exportAPerformanceRecording: (recording, suggestedName) =>
        ask({ kind: "export_a_performance_recording", recording, suggested_name: suggestedName }).then(exportingOf),
      exportATableComparingPerformanceRecordings: (table, suggestedName) => ask({ kind: "export_a_table_comparing_performance_recordings", table, suggested_name: suggestedName }).then(exportingOf),
      compareTwoPerformanceRecordings: (a, b) =>
        ask({ kind: "compare_two_performance_recordings", a, b }).then((answer): PerformanceRecordingReading<PerformanceRecordingsCompared> => {
          if (answer.kind === "performance_recordings_compared") return { kind: "read", read: answer.compared };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readAProjectTick: (projectFolder, tick) =>
        ask({ kind: "read_a_project_tick", project_folder: projectFolder, tick }).then((answer): ProjectTickReading => {
          if (answer.kind === "project_tick_read") return { kind: "read", read: answer.project_tick };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readThePastHour: (projectFolder, asked) =>
        ask({ kind: "read_the_past_hour", project_folder: projectFolder, asked }).then((answer): ProjectPastHourReading => {
          if (answer.kind === "past_hour_read") return { kind: "read", read: answer.past_hour };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readAStretchOfAPerformanceRecording: (recording, stretch) =>
        ask({ kind: "read_a_stretch_of_a_performance_recording", recording, stretch }).then((answer): PerformanceRecordingReading<PerformanceRecordingStretch> => {
          if (answer.kind === "performance_recording_stretch_read") return { kind: "read", read: answer.stretch };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readThePicturesOfAPerformanceRecording: (recording, row) =>
        ask({ kind: "read_the_pictures_of_a_performance_recording", recording, row }).then((answer): PerformanceRecordingReading<PerformanceRecordingPictures> => {
          if (answer.kind === "performance_recording_pictures_read") return { kind: "read", read: answer.pictures };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readABlockOfAPerformanceRecording: (recording, block) =>
        ask({ kind: "read_a_block_of_a_performance_recording", recording, block }).then((answer): PerformanceRecordingReading<PerformanceRecordingBlock> => {
          if (answer.kind === "performance_recording_block_read") return { kind: "read", read: answer.block };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readTheTotalsOfAPerformanceRecording: (recording, part) =>
        ask({ kind: "read_the_totals_of_a_performance_recording", recording, part }).then((answer): PerformanceRecordingReading<PerformanceRecordingTotals> => {
          if (answer.kind === "performance_recording_totals_read") return { kind: "read", read: answer.totals };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readTheLogLinesOfAPerformanceRecording: (recording, part) =>
        ask({ kind: "read_the_log_lines_of_a_performance_recording", recording, part }).then((answer): PerformanceRecordingReading<PerformanceRecordingLogLines> => {
          if (answer.kind === "performance_recording_log_lines_read") return { kind: "read", read: answer.log_lines };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readTheLatePicturesOfAPerformanceRecording: (recording, row) =>
        ask({ kind: "read_the_late_pictures_of_a_performance_recording", recording, row }).then((answer): PerformanceRecordingReading<PerformanceRecordingLatePictures> => {
          if (answer.kind === "performance_recording_late_pictures_read") return { kind: "read", read: answer.late_pictures };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readTheMeshesOfAPerformanceRecording: (recording) =>
        ask({ kind: "read_the_meshes_of_a_performance_recording", recording }).then((answer): PerformanceRecordingReading<PerformanceRecordingMeshes> => {
          if (answer.kind === "performance_recording_meshes_read") return { kind: "read", read: answer.meshes };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      readTheShaderNumbersOfAPerformanceRecording: (recording) =>
        ask({ kind: "read_the_shader_numbers_of_a_performance_recording", recording }).then((answer): PerformanceRecordingReading<PerformanceRecordingShaderNumbers> => {
          if (answer.kind === "performance_recording_shader_numbers_read") return { kind: "read", read: answer.shader_numbers };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      findABlockOfAPerformanceRecording: (recording, search) =>
        ask({ kind: "find_a_block_of_a_performance_recording", recording, search }).then((answer): PerformanceRecordingReading<FoundInAPerformanceRecording> => {
          if (answer.kind === "performance_recording_searched") return { kind: "read", read: answer.found };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      setNodeTypeGroupInTheProject: (projectFolder, nodeType, group) =>
        ask({ kind: "set_node_type_group_in_the_project", project_folder: projectFolder, node_type: nodeType, group }).then(doneOf),
      recoverTheProjectsComps: (projectFolder, recovery) => ask({ kind: "recover_the_projects_comps", project_folder: projectFolder, recovery }).then(doneOf),
      showViewTypeInArea: (viewTypeId, areaId) => ask({ kind: "show_view_type_in_area", view_type_id: viewTypeId, area_id: areaId }).then(doneOf),
      openModulesAndMarketplace: (shows, page) => ask({ kind: "open_modules_and_marketplace", shows, ...(page === undefined ? {} : { page }) }).then(doneOf),
      readTheMarketplace: () =>
        ask({ kind: "read_the_marketplace" }).then((answer): MarketplaceReading => {
          if (answer.kind === "marketplace_read") return { kind: "read", entries: answer.entries };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      addFromTheMarketplace: (name) =>
        ask({ kind: "add_from_the_marketplace", name }).then((answer): MarketplaceModuleAdding => {
          if (answer.kind === "marketplace_module_added") return { kind: "added", folder: answer.folder };
          return { kind: "not_added", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      pickAProjectAsset: (pick) =>
        ask({ kind: "pick_a_project_asset", pick }).then((answer): ProjectAssetPickEnding => {
          if (answer.kind === "project_asset_chosen") return { kind: "chosen", asset: answer.asset };
          if (answer.kind === "project_asset_pick_ended") return { kind: "ended", because: answer.because };
          return { kind: "not_started", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      watchProjectAssetPick: (listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "project_asset_pick" }, (watched) => watched.subject === "project_asset_pick" && listener(watched.reading), whenRefused),
      answerTheProjectAssetPick: (asset) => ask({ kind: "answer_the_project_asset_pick", asset }).then(doneOf),
      watchNodeTypeSearchAsk: (listener, whenRefused = IGNORE_THE_REFUSAL) =>
        watchFor({ kind: "node_type_search_ask" }, (watched) => watched.subject === "node_type_search_ask" && listener(watched.reading), whenRefused),
      readThePersonEditing: () =>
        ask({ kind: "read_the_person_editing" }).then((answer): ThePersonEditingReading => {
          if (answer.kind === "the_person_editing") return { kind: "read", author: answer.author };
          return { kind: "not_read", because: answer.kind === "refused" ? answer.because : `Tato Studio answered with ${answer.kind}.` };
        }),
      connectToPythonLanguageServer: (projectFolder, onEvent) => {
        const { watchId, stopWatching } = watch(
          { kind: "python_language_server", project_folder: projectFolder },
          {
            onWatched: (watched) => {
              if (watched.subject === "python_language_server") onEvent(watched.reading);
            },
            whenRefused: (because) => onEvent({ kind: "ended", because }),
          },
        );
        return {
          send: (message) => void ask({ kind: "send_to_python_language_server", watch_id: watchId, message }),
          close: stopWatching,
        };
      },
      sendOutput: async (output, payload) => doneOf(await ask({ kind: "send_output", output }, payload)),
      close: () => {
        if (isClosed) return;
        isClosed = true;
        watchesHeldById.clear();
        for (const answerWaiter of answerWaitersByAskId.values()) answerWaiter({ kind: "refused", because: CLOSED_BECAUSE });
        answerWaitersByAskId.clear();
        port.removeEventListener("message", onPortMessage);
        port.close();
      },
    });
  });
}

/** The view's connection, once Studio hands `viewWindow`'s frame its port and says what it granted. */
export function connectToTatoApp(viewWindow: Window = window): Promise<TatoAppViewConnection> {
  return new Promise((resolveConnection) => {
    const onHandover = (event: MessageEvent<unknown>) => {
      const port = event.ports[0];
      const isTheHandover = typeof event.data === "object" && event.data !== null && "kind" in event.data && event.data.kind === VIEW_PORT_HANDOVER;
      if (event.source !== viewWindow.parent || !isTheHandover || port === undefined) return;
      viewWindow.removeEventListener("message", onHandover);
      resolveConnection(connectToTatoAppOverPort(port));
    };
    viewWindow.addEventListener("message", onHandover);
  });
}
