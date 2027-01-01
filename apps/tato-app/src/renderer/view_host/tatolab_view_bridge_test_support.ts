// What the tests of the view bridge share: host and area services that record what a view asks, the manifests and
// answers they serve, and a view connected through a bridge over them.

import { expect } from "vitest";
import type { ListedNodeUiElement } from "@tatolab/tato-app-view-sdk/node_ui_host";
import type {
  AudioCaptureDevicesReading,
  ListColorSpacesToolResult,
  ListExternalControlsToolResult,
  ProjectActionRefusal,
  StudioViewListed,
  VideoCaptureDevicesReading,
  ProjectCompsRecovery,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { readTatolabViewManifest } from "@tatolab/tato-app-view-sdk/studio_host";
import { connectToTatoAppOverPort, type NodeTypeSearchAsk, type TatoAppViewConnection, type TatolabViewManifest } from "@tatolab/tato-app-view-sdk";
import { aBlockBeginningAt, aPictureOfTheRow, anEmptyStretchFrom, logLinesOfThePart, noLatePicturesOfTheRow, THE_LIGHTS_ALONE, THE_ROAD_ALONE, theBlockFound, theTwoCompared, totalsOfThePart } from "./performance_recording_readings_test_support";
import { ProjectAssetPickHeldInTheWindow } from "./project_asset_pick_held_in_the_window";
import { WatchedStudioValue } from "./watched_studio_value";
import type {
  JsonValue,
  PortViewerConnectionEvent,
  PortViewerTarget,
  ProjectFileRead,
  ProjectFileReading,
  ProjectTransaction,
  ProjectTransactionAuthor,
  PythonLanguageServerConnectionEvent,
  StudioSelection,
  StudioViewHostServices,
  StudioViewNodeAddress,
  ViewHeaderRow,
  ViewOpenedOnAsked,
  ViewOpeningTarget,
} from "./studio_view_contract";
import type { InputWiring } from "@tatolab/tato-app-view-sdk/pin_model/input_wiring";
import { LiveInputValuesEndingWithViews } from "./live_input_values_ending_with_views";
import { TatolabViewBridge, type TatolabViewAreaServices } from "./tatolab_view_bridge";

/** What the runtime's `list_color_spaces` answers for OCIO's ACES studio setup, cut to one name of each kind. */
export const STUDIO_OCIO_LISTING: ListColorSpacesToolResult = {
  ocio: "ocio://studio-config-v5.0.0_aces-v2.1_ocio-v2.6",
  default_display: "sRGB - Display",
  default_view: "ACES 2.0 - SDR 100 nits (Rec.709)",
  color_spaces: [{ name: "ACEScg", category: "ACES", encoding: "scene-linear", aliases: ["acescg"] }],
  displays: [{ name: "sRGB - Display", views: ["ACES 2.0 - SDR 100 nits (Rec.709)"] }],
  looks: [],
};

/** What the runtime lists for a project with no bindings, one MIDI controller connected and OSC off. */
export const EXTERNAL_CONTROLS_LISTING: ListExternalControlsToolResult = {
  midi_devices: [{ name: "nanoKONTROL2", sends: true, takes: true }],
  osc: { listening: false, port: 9000, from_other_machines: false },
  bindings: [],
};

export function manifestOf(manifestJson: unknown): TatolabViewManifest {
  const reading = readTatolabViewManifest(manifestJson);
  if (reading.kind === "not_read") return expect.unreachable(reading.because);
  return reading.manifest;
}

export const STUDIOS_FLOAT_CONTROL_LISTED: ListedNodeUiElement = {
  module: "studio",
  brought_by: "studio",
  script: "float_number.ts",
  folder_version: "0.45.0",
  registration: { kind: "control", type: "float", control: null },
  script_serving: { kind: "served", script_url: "tatolab-app://app/core_node_ui/float_number.ts" },
};

export const DJ_DECK_MANIFEST = manifestOf({
  contract: "1.1",
  title: "DJ Deck",
  entry: "index.html",
  placement: "node",
  inputs: [{ name: "deck_a", pin_type: { type: "audio" } }],
  outputs: [
    { name: "crossfader", pin_type: { type: "tensor" } },
    { name: "play_a", pin_type: { type: "tensor" } },
    { name: "cover", pin_type: { type: "texture" } },
  ],
  settings: { type: "object", properties: { show_waveform: { type: "boolean", default: true }, zoom: { type: "number", minimum: 1, default: 1 } } },
});

/** An `area` view declaring DJ Deck's settings, which its area keeps. */
export const DECK_SETTINGS_MANIFEST = manifestOf({
  contract: "1.0",
  title: "Deck settings",
  entry: "index.html",
  placement: "area",
  inputs: [],
  outputs: [],
  settings: { type: "object", properties: { show_waveform: { type: "boolean", default: true }, zoom: { type: "number", minimum: 1, default: 1 } } },
});

export const COMP_FILE_READ: ProjectFileRead = { file: "/set/project.py", project_folder: "/set", text: "print()", version: "v1", is_editable: true };

export const UNDO_APPLIED: ProjectTransaction = {
  format_version: 2,
  transaction: "t-undo",
  commit: "c2",
  parent_commit: "c1",
  author_kind: "agent",
  author_name: "claude-code",
  operations: [{ operation: "remove_node" }],
  inverse_operations: [{ operation: "add_node" }],
  undoes: "t-add",
  redoes: null,
  takes_back: [],
  accepts_change: null,
  idempotency_key: null,
  undo_state: null,
  applied_at: "2026-11-09T18:42:00Z",
};

export const GRAPH_TRANSACTION_APPLIED = {
  mode: "commit" as const,
  transaction: "t-add",
  commit: "c3",
  operations: [{ operation: "add_node" }],
  added_nodes: [{ project_id: "set-project-1a2b3c", node: "n-uuid", name: "holdframe", as: "hold" }],
  connected_links: [],
  added_groups: [],
  added_notes: [],
};

export const GRAPH_TRANSACTION_REFUSAL: ProjectActionRefusal = {
  refusal_code: "params_do_not_match_schema",
  action: "transact",
  refused_operation_index: 0,
  refused_node: "n-uuid",
  refused_link: null,
  refused_input: null,
  refused_params_pointer: "/operations/0/name",
  refused_file: { path: "comps/main.comp.json", line: 12, column: 5 },
  suggested_call: { operation: "describe_operations", params: { operations: ["transact"] } },
  runtime_words: "a node of that name exists",
};

/** The runtime's refusal of a value its view node's input does not take, as `transact` answers it. */
export const VIEW_OUTPUT_VALUE_REFUSAL: ProjectActionRefusal = {
  refusal_code: "input_value_not_valid",
  action: "transact",
  refused_operation_index: 0,
  refused_node: "id-dj-deck",
  refused_link: null,
  refused_input: "play_a",
  refused_params_pointer: "/operations/0/value",
  refused_file: null,
  suggested_call: null,
  runtime_words: "output `play_a` of node `deck` carries Array, and an Array value is a number or a list of numbers",
};

export const DECK_A_TARGET: PortViewerTarget = { comp: "set", node_id: "id-deck-a", port: "audio" };
export const DECK_B_TARGET: PortViewerTarget = { comp: "set", node_id: "id-deck-b", port: "audio" };

/** Host services answering the selection from a watched value and each port viewer from a recorded list; every other part refuses. */
export function recordingHostServices() {
  const selection = new WatchedStudioValue<StudioSelection>({ kind: "nothing" });
  const portViewersOpened: { target: PortViewerTarget; onEvent: (event: PortViewerConnectionEvent) => void; closed: boolean; picturePixelsTaken: number }[] = [];
  const selectionsAsked: StudioSelection[] = [];
  const viewsOpened: { viewTypeId: string; on: ViewOpeningTarget }[] = [];
  const viewsOpenedOn = new WatchedStudioValue<Readonly<Record<string, ViewOpenedOnAsked>>>({});
  const languageServerMessagesSent: JsonValue[] = [];
  const undosAsked: { projectFolder: string; author: ProjectTransactionAuthor }[] = [];
  const assetImportsAsked: { projectFolder: string; media: readonly string[] | null }[] = [];
  const assetChangesAsked: string[][] = [];
  const nodeTypeGroupsAsked: [string, string, string | null][] = [];
  const recoveriesAsked: [string, ProjectCompsRecovery][] = [];
  const modulesAndMarketplaceSectionsOpened: string[] = [];
  const viewTypesShownInAreas: { viewTypeId: string; areaId: string }[] = [];
  const graphTransactionsAsked: { projectFolder: string; operations: readonly unknown[]; mode: string; idempotencyKey: string | null }[] = [];
  const languageServers: { projectFolder: string; onEvent: (event: PythonLanguageServerConnectionEvent) => void; closed: boolean }[] = [];
  const projectAssetPickHeld = new ProjectAssetPickHeldInTheWindow();
  const nodeTypeSearchAsk = new WatchedStudioValue<NodeTypeSearchAsk | null>(null);
  const audioCaptureDeviceReadingsToAnswer: AudioCaptureDevicesReading[] = [
    { kind: "listed", listing: { audio_backend: "stub-audio", devices: [{ id: "stub-microphone", name: "Stub Microphone", kind: "input" }] } },
    { kind: "not_listed", because: "No runtime answers." },
  ];
  const videoCaptureDeviceReadingsToAnswer: VideoCaptureDevicesReading[] = [
    { kind: "listed", listing: { video_backend: "stub-video", devices: [{ id: "stub-usb-camera", name: "Stub USB Camera" }] } },
    { kind: "not_listed", because: "No runtime answers." },
  ];
  const hostServices: StudioViewHostServices = {
    watchOpenProject: (listener) => {
      listener({ kind: "none_open" });
      return () => undefined;
    },
    watchListedComps: () => () => undefined,
    watchSelection: selection.watch,
    select: (asked) => selectionsAsked.push(asked),
    watchActiveCompTab: () => () => undefined,
    openCompTab: () => undefined,
    watchCompGraph: () => () => undefined,
    watchNodeTypes: () => () => undefined,
    watchCompInputValues: () => () => undefined,
    openView: (viewTypeId, on) => {
      viewsOpened.push({ viewTypeId, on });
      if (viewTypeId === "acme-dj:nowhere") return { kind: "not_opened", because: "No area shows acme-dj:nowhere." };
      viewsOpenedOn.publish({ ...viewsOpenedOn.readLatest(), [viewTypeId]: { on, opening_id: `opening-${viewsOpened.length}` } });
      return { kind: "opened" };
    },
    watchViewOpenedOn: (viewTypeId, listener) =>
      viewsOpenedOn.watch((openedOn) => {
        const opening = openedOn[viewTypeId];
        listener(opening === undefined ? null : { ...opening.on, opening_id: opening.opening_id });
      }),
    readProjectFile: async (file): Promise<ProjectFileReading> =>
      file === COMP_FILE_READ.file ? { kind: "read", file_read: COMP_FILE_READ } : { kind: "not_read", because: `${file} is not in the project.` },
    saveProjectFile: async () => ({ kind: "not_saved", because: "no files in this test" }),
    createNodeFile: async () => ({ kind: "not_created", because: "no files in this test" }),
    checkProjectFile: async () => ({ kind: "not_checked", because: "no files in this test" }),
    listProjectFiles: async () => ({ kind: "not_listed", because: "no files in this test" }),
    watchProjectLog: () => () => undefined,
    watchPerformanceRecordings: () => () => undefined,
    watchLivePerformance: () => () => undefined,
    watchFinishedPictures: (projectFolder, node, listener) => (listener({ kind: "not_told", because: `${node} of ${projectFolder} is not told` }), () => undefined),
    readAProjectTick: async (_projectFolder, { tick }) => (tick === 7 ? { kind: "read", read: { nodes: [] } } : { kind: "not_read", because: `no tick ${tick}` }),
    readThePastHour: async (projectFolder, { nodes }) => (nodes.length > 0 ? { kind: "read", read: { measured: { points: { ended_at_us: [], ended_at_unix_ms: [], seconds_measured: [], ticks_skipped_for_the_graphics_card: [] }, nodes: [], wires: [] }, edits: [] } } : { kind: "not_read", because: `${projectFolder} has no hour` }),
    startAPerformanceRecordingOfTheProject: async (projectFolder, counts) => {
      if (counts.counts_shader_numbers === true) return { kind: "not_changed", because: "This graphics card counts nothing." };
      return projectFolder === "/set" ? { kind: "changed" } : { kind: "not_changed", because: `Tato Studio records this window's project only, not ${projectFolder}.` };
    },
    changeAPerformanceRecording: async (recording, change) =>
      recording === "r1" && change.kind === "rename" && change.name === "Before the bloom" ? { kind: "changed" } : { kind: "not_changed", because: `no recording is named ${recording}` },
    exportAPerformanceRecording: async (recording, suggestedName) => {
      if (recording === "not-chosen") return { kind: "nothing_chosen" };
      return recording === "r1" ? { kind: "exported", exported: { path: `/home/sam/Documents/${suggestedName}.pftrace`, notice: "It names the project's nodes." } } : { kind: "not_exported", because: `no recording is named ${recording}` };
    },
    readAStretchOfAPerformanceRecording: async (recording, stretch) => (recording === "r1" ? { kind: "read", read: anEmptyStretchFrom(stretch.from_ns) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readThePicturesOfAPerformanceRecording: async (recording, row) => (recording === "r1" ? { kind: "read", read: aPictureOfTheRow(row) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readABlockOfAPerformanceRecording: async (recording, block) => (recording === "r1" ? { kind: "read", read: aBlockBeginningAt(block.from_ns) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readTheTotalsOfAPerformanceRecording: async (recording, part) => (recording === "r1" ? { kind: "read", read: totalsOfThePart(part) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readTheLogLinesOfAPerformanceRecording: async (recording, part) => (recording === "r1" ? { kind: "read", read: logLinesOfThePart(part) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readTheMeshesOfAPerformanceRecording: async (recording) => (recording === "r1" ? { kind: "read", read: THE_ROAD_ALONE } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readTheShaderNumbersOfAPerformanceRecording: async (recording) => (recording === "r1" ? { kind: "read", read: THE_LIGHTS_ALONE } : { kind: "not_read", because: `no recording is named ${recording}` }),
    readTheLatePicturesOfAPerformanceRecording: async (recording, row) => (recording === "r1" ? { kind: "read", read: noLatePicturesOfTheRow(row) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    findABlockOfAPerformanceRecording: async (recording, search) => (recording === "r1" ? { kind: "read", read: theBlockFound(search) } : { kind: "not_read", because: `no recording is named ${recording}` }),
    compareTwoPerformanceRecordings: async (a, b) => (a === "r1" ? { kind: "read", read: theTwoCompared(a, b) } : { kind: "not_read", because: `no recording is named ${a}` }),
    exportATableComparingPerformanceRecordings: async (table, suggestedName) => (table === "" ? { kind: "not_exported", because: "the disk is full" } : { kind: "exported", exported: { path: `/home/sam/Documents/${suggestedName}.csv`, notice: table } }),
    watchProjectAssets: (projectFolder, listener) => {
      listener({ kind: "not_listed", because: `list_assets failed: ${projectFolder} holds no project: it has no tatolab-project.json` });
      return () => undefined;
    },
    watchStudioViews: (listener) => {
      listener({ kind: "listed", studio_views: [STUDIO_VIEW_LISTED_DJ_DECK] });
      return () => undefined;
    },
    watchNodeUiElements: (listener) => {
      listener({ elements: [STUDIOS_FLOAT_CONTROL_LISTED] });
      return () => undefined;
    },
    importAssetsIntoTheProject: async (projectFolder, media) => {
      assetImportsAsked.push({ projectFolder, media });
      if (projectFolder === "/canceled") return { kind: "nothing_chosen" };
      return {
        kind: "imported",
        assets_imported: { imported: [{ asset: "a-uuid", path: "media/intro.mp4" }], refused: [{ file_name: "main.comp.json", because: "import_asset failed: `data/main.comp.json` is not an asset path: it names a comp's document, which only the comp verbs write" }] },
      };
    },
    relocateAssetInTheProject: async (projectFolder, asset, toPath) => {
      assetChangesAsked.push(["relocate", projectFolder, asset, toPath]);
      return toPath === "media/taken.png" ? { kind: "not_changed", because: "relocate_asset failed: `media/taken.png` is already the path of the asset b-uuid" } : { kind: "changed" };
    },
    readAssetPreviewInTheProject: async (projectFolder, asset) => {
      assetChangesAsked.push(["read_preview", projectFolder, asset]);
      return asset === "a-uuid"
        ? { kind: "read", picture: { picture_url: "data:image/png;base64,iVBORw0KGgo=", pixel_width: 512, pixel_height: 288 } }
        : { kind: "not_read", because: "read_asset_preview failed: asset c-uuid has no preview picture; the runtime makes one for an image" };
    },
    listAudioCaptureDevices: async () => audioCaptureDeviceReadingsToAnswer.shift() ?? { kind: "not_listed", because: "This test answers no more listings." },
    listVideoCaptureDevices: async () => videoCaptureDeviceReadingsToAnswer.shift() ?? { kind: "not_listed", because: "This test answers no more listings." },
    listColorSpacesInTheProject: async (projectFolder) =>
      projectFolder === "/set"
        ? { kind: "listed", listing: STUDIO_OCIO_LISTING }
        : { kind: "not_listed", because: `Tato Studio lists the color spaces of this window's project only, not ${projectFolder}.` },
    listExternalControlsInTheProject: async (projectFolder) =>
      projectFolder === "/set" ? { kind: "listed", listing: EXTERNAL_CONTROLS_LISTING } : { kind: "not_listed", because: `Tato Studio lists the controls of this window's project only, not ${projectFolder}.` },
    learnAnExternalControl: async () => ({ kind: "learned", learned: { control: { kind: "osc", address: "/mixer/fader/1" }, acted_as_a_button: false } }),
    changeTheExternalControlsOfTheProject: async (_projectFolder, change) =>
      change.kind === "set_osc_listening" ? { kind: "not_changed", because: "set_osc_listening failed: port 9000 is taken" } : { kind: "changed" },
    setRemoteEventsOfTheProject: async (_projectFolder, { taking, port = 9010, from_other_machines: fromOtherMachines = false }) =>
      port === 80 ? { kind: "not_set", because: "port 80 is taken" } : { kind: "set", set: { remote_events: { taking, port, from_other_machines: fromOtherMachines }, token: taking ? "a-token" : null } },
    deleteAssetFromTheProject: async (projectFolder, asset) => {
      assetChangesAsked.push(["delete", projectFolder, asset]);
      return { kind: "changed" };
    },
    setNodeTypeGroupInTheProject: async (projectFolder, nodeType, group) => {
      nodeTypeGroupsAsked.push([projectFolder, nodeType, group]);
      return group === "Show//Levels"
        ? { kind: "not_changed", because: 'set_node_type_group failed: "Show//Levels" cannot file `nodes.mix:Mixer`: a group is one or more names split by `/`, none of them blank, as `Effects/Stylize`' }
        : { kind: "changed" };
    },
    recoverTheProjectsComps: async (projectFolder, recovery) => {
      recoveriesAsked.push([projectFolder, recovery]);
      return projectFolder === "/set" ? { kind: "asked" } : { kind: "not_asked", because: `Tato Studio recovers the comps of this window's project only, not ${projectFolder}.` };
    },
    watchAreasForTheViewType: (viewTypeId, listener) => {
      listener(
        viewTypeId === "acme-dj:deck"
          ? {
              kind: "areas_listed",
              view_title: "DJ Deck",
              areas: [
                { area_id: "viewer", shows_view_title: "Viewer", shows_the_view_type: false },
                { area_id: "properties", shows_view_title: "Properties", shows_the_view_type: false },
              ],
            }
          : { kind: "not_a_view_type" },
      );
      return () => undefined;
    },
    showViewTypeInArea: (viewTypeId, areaId) => {
      viewTypesShownInAreas.push({ viewTypeId, areaId });
      return areaId === "viewer" ? { kind: "opened" } : { kind: "not_opened", because: `The layout shown has no area ${areaId}.` };
    },
    openModulesAndMarketplace: async (shows) => {
      modulesAndMarketplaceSectionsOpened.push(shows);
      return modulesAndMarketplaceSectionsOpened.length === 1 ? { kind: "opened" } : { kind: "not_opened", because: "Only a project's studio window opens its Modules and Marketplace window." };
    },
    readTheMarketplace: async () => ({
      kind: "read",
      entries: [{ kind: "package", name: "tatolab-camera", title: "Camera", summary: "Captures frames from a camera.", nodes: [{ name: "CameraSource", summary: "Frames from one camera." }], runs_on_this_machine: true, needs_a_newer_runtime: false }],
    }),
    addFromTheMarketplace: async (name) => (name === "tatolab-camera" ? { kind: "added", folder: "tatolab-camera" } : { kind: "not_added", because: `The catalog lists nothing named ${name}.` }),
    watchProjectTransactions: (projectFolder, listener) => {
      listener({ kind: "not_read", because: `No runtime follows ${projectFolder}.` });
      return () => undefined;
    },
    undoInTheProject: async (projectFolder, author) => {
      undosAsked.push({ projectFolder, author });
      return { kind: "applied", transaction: UNDO_APPLIED };
    },
    redoInTheProject: async () => ({ kind: "not_applied", because: "redo failed: claude-code has nothing to redo" }),
    watchTheProjectBeforeAChange: () => () => undefined,
    settleThePendingChange: async (projectFolder, change, settling) => {
      if (settling.kind === "undo") return { kind: "not_applied", because: `undo_change failed: ${projectFolder} holds no pending change ${change}` };
      return { kind: "applied", transaction: UNDO_APPLIED };
    },
    transactInTheProject: async (projectFolder, operations, mode, idempotencyKey) => {
      graphTransactionsAsked.push({ projectFolder, operations, mode, idempotencyKey });
      if (operations[0]?.operation === "rename_node") return { kind: "refused", refusal: GRAPH_TRANSACTION_REFUSAL };
      if (operations[0]?.operation === "remove_node") return { kind: "not_sent", because: "No runtime answers." };
      if (operations[0]?.operation === "set_node_input_value" && operations[0].input === "play_a") return { kind: "refused", refusal: VIEW_OUTPUT_VALUE_REFUSAL };
      return { kind: "applied", transaction: GRAPH_TRANSACTION_APPLIED };
    },
    liveInputValuesEndingWithViews: new LiveInputValuesEndingWithViews((projectFolder, operations) => void hostServices.transactInTheProject(projectFolder, operations, "live", null)),
    checkLinkCandidates: async (projectFolder, request) =>
      projectFolder === "/set" ? { kind: "checked", result: { candidates: [{ end: { kind: "placed_port", node: "n-uuid", port: "video" }, check: { outcome: "connects" } }] } } : { kind: "not_checked", because: `No runtime follows ${request.comp}.` },
    readThePersonEditing: async () => ({ kind: "read", author: { kind: "person", name: "sam" } }),
    connectToPythonLanguageServer: (projectFolder, onEvent) => {
      const opened = { projectFolder, onEvent, closed: false };
      languageServers.push(opened);
      return {
        send: (message) => languageServerMessagesSent.push(message),
        close: () => {
          opened.closed = true;
        },
      };
    },
    pickAProjectAsset: (pick) => projectAssetPickHeld.start(pick, null),
    watchProjectAssetPickShownHere: projectAssetPickHeld.projectAssetPick.watch,
    answerTheProjectAssetPick: (asset) => projectAssetPickHeld.answer(asset),
    endTheProjectAssetPick: (because) => projectAssetPickHeld.end(because),
    watchNodeTypeSearchAsk: nodeTypeSearchAsk.watch,
    watchPortViewer: (target, onEvent) => {
      const opened = { target, onEvent, closed: false, picturePixelsTaken: 0 };
      portViewersOpened.push(opened);
      return {
        picturePixelsTaken: () => {
          opened.picturePixelsTaken += 1;
        },
        close: () => {
          opened.closed = true;
        },
      };
    },
  };
  return { hostServices, projectAssetPickHeld, nodeTypeSearchAsk, selection, portViewersOpened, selectionsAsked, viewsOpened, languageServers, languageServerMessagesSent, undosAsked, assetImportsAsked, assetChangesAsked, nodeTypeGroupsAsked, recoveriesAsked, modulesAndMarketplaceSectionsOpened, viewTypesShownInAreas, graphTransactionsAsked };
}

/** An area that keeps the settings it is asked to remember, says where the view's header row lies, and expands while a layout holds it. */
export function recordingAreaServices(savedSettings: JsonValue | undefined) {
  const saved = new WatchedStudioValue<{ saved: JsonValue | undefined }>({ saved: savedSettings });
  const headerRow = new WatchedStudioValue<ViewHeaderRow>({ leading_inset_px: 120, height_px: 30 });
  const isExpanded = new WatchedStudioValue(false);
  const areaServices: TatolabViewAreaServices = {
    areaId: "properties",
    watchSavedSettings: (listener) => saved.watch((latest) => listener(latest.saved)),
    readSavedSettings: () => saved.readLatest().saved,
    rememberSettings: (settings) => saved.publish({ saved: settings }),
    watchHeaderRow: headerRow.watch,
    expansion: {
      watchIsExpanded: isExpanded.watch,
      expand: (isExpandedNext) => {
        isExpanded.publish(isExpandedNext);
        return { kind: "done" };
      },
    },
  };
  return { areaServices, saved, headerRow, isExpanded };
}

export const bridgesOpen: TatolabViewBridge[] = [];
export const connectionsOpen: TatoAppViewConnection[] = [];

/** Closes every bridge and view connection a test opened, after each test. */
export function closeTheBridgesAndConnectionsOpen(): void {
  for (const bridge of bridgesOpen.splice(0)) bridge.close();
  for (const connection of connectionsOpen.splice(0)) connection.close();
}

export async function connectedView(manifest: TatolabViewManifest, inputWiring: Record<string, InputWiring>, savedSettings?: JsonValue, viewNode: StudioViewNodeAddress | null = null) {
  const host = recordingHostServices();
  const area = recordingAreaServices(savedSettings);
  const channel = new MessageChannel();
  const bridge = new TatolabViewBridge(channel.port1, "acme-dj:deck", manifest, host.hostServices, area.areaServices, inputWiring, viewNode);
  bridgesOpen.push(bridge);
  const connecting = connectToTatoAppOverPort(channel.port2);
  bridge.start();
  const connection = await connecting;
  connectionsOpen.push(connection);
  return { ...host, ...area, bridge, connection };
}

/** Resolves once the view has been told something on the next turn, which a MessagePort delivers on. */
export function messagesDelivered(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

export const STUDIO_VIEW_LISTED_DJ_DECK: StudioViewListed = { view_type_id: "acme-dj:deck", title: "DJ Deck", description: "Two decks and a crossfader.", brought_by: "Acme DJ", is_built_in: false, placement: "node", inputs: [], outputs: [{ name: "crossfader", family: "array", pin_type: { type: "tensor" }, description: "" }], not_opened_because: null };
