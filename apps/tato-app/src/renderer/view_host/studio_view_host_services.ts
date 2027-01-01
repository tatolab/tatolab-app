import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import type { FinishedPicturesReadings } from "./finished_pictures_readings";
import type { LivePerformanceReadings } from "./live_performance_readings";
import type { PerformanceRecordingsReadings } from "./performance_recordings_readings";
import type { ProjectLogReadings } from "./project_log_readings";
import type { ProjectListingReadingsWhileWatched } from "./project_listing_readings_while_watched";
import type { AssetPreviewPicture, AssetPreviewReading, AudioCaptureDevicesReading, ColorSpacesReading, ExternalControlLearning, ExternalControlsReading, LearnExternalControlToolResult, ListExternalControlsToolResult, ListColorSpacesToolResult, PackageCatalogReading, ProjectAssetListing, RemoteEventsAsked, RemoteEventsSetting, SetRemoteEventsToolResult, VideoCaptureDevicesReading } from "../../shared/tatolab_backend_contract";
import type { ProjectTransactionsReadings } from "./project_transactions_readings";
import type { PythonLanguageServerConnections } from "./python_language_server_connections";
import type { PortViewerConnections } from "./port_viewer_connections";
import type { LiveInputValuesEndingWithViews } from "./live_input_values_ending_with_views";
import type { ProjectCompsRecovery, MarketplaceModuleAdding, MarketplaceReading, WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { AreasForAViewTypeInTheWindow, ListedCompsReading, OpenProjectReading, StopWatching, ProjectChanging, PerformanceRecordingChanging, ProjectCompsRecovering, ProjectAssetsImporting, CompTabAddress, StudioSelection, StudioViewHostServices, StudioViewsReading, ViewOpenedOnAsked, ViewOpening, ViewOpeningTarget } from "./studio_view_contract";
import type { CompGraphReadings } from "./comp_graph_readings";
import type { ProjectNodeTypesDescribedReadings } from "./project_node_types_described_readings";
import type { WatchedStudioValue } from "./watched_studio_value";
import type { NodeTypeSearchAsk, ProjectAssetPick, ProjectAssetPickEnding } from "@tatolab/tato-app-view-sdk";
import type { ProjectAssetPickAnswering } from "./project_asset_pick_held_in_the_window";
import type { NodeUiElementsReading } from "@tatolab/tato-app-view-sdk/node_ui_host";

/** What the studio publishes to its views, and what it does when a view opens a project's tab. */
export interface StudioWindowValuesServedToViews {
  openProject: WatchedStudioValue<OpenProjectReading>;
  listedComps: WatchedStudioValue<ListedCompsReading>;
  selection: WatchedStudioValue<StudioSelection>;
  select(selection: StudioSelection): void;
  activeCompTab: WatchedStudioValue<CompTabAddress | null>;
  openCompTab(compTab: CompTabAddress): void;
  viewsOpenedOn: WatchedStudioValue<Readonly<Record<string, ViewOpenedOnAsked>>>;
  openView(viewTypeId: string, on: ViewOpeningTarget): ViewOpening;
  watchAreasForTheViewType(viewTypeId: string, listener: (reading: AreasForAViewTypeInTheWindow) => void): StopWatching;
  showViewTypeInArea(viewTypeId: string, areaId: string): ViewOpening;
  pickAProjectAsset(pick: ProjectAssetPick): Promise<ProjectAssetPickEnding>;
  answerTheProjectAssetPick(asset: string): ProjectAssetPickAnswering;
  endTheProjectAssetPick(because: string): void;
  nodeTypeSearchAsk: WatchedStudioValue<NodeTypeSearchAsk | null>;
}

/** What the host reads and writes of the open project and its imports for its views: their files through the backend, their logs, node types, assets and history, their language servers, and the port viewers of their running nodes. */
export interface StudioViewHostProjectServices {
  backend: Pick<TatolabBackend, "readProjectFile" | "saveProjectFile" | "createNodeFile" | "checkProjectFile" | "listProjectFiles" | "importAssetsIntoTheOpenProject" | "relocateAssetInTheOpenProject" | "readAssetPreviewOfTheOpenProject" | "listAudioCaptureDevices" | "listVideoCaptureDevices" | "listColorSpacesOfTheOpenProject" | "listExternalControlsOfTheOpenProject" | "changeTheExternalControlsOfTheOpenProject" | "setRemoteEventsOfTheOpenProject" | "deleteAssetFromTheOpenProject" | "setNodeTypeGroupInTheOpenProject" | "openModuleManagerWindow" | "readPackageCatalog" | "importFromTheMarketplace" | "reloadProject" | "restartRuntime" | "readAStretchOfAPerformanceRecording" | "readThePicturesOfAPerformanceRecording" | "readABlockOfAPerformanceRecording" | "readTheTotalsOfAPerformanceRecording" | "readTheLogLinesOfAPerformanceRecording" | "readTheLatePicturesOfAPerformanceRecording" | "readTheMeshesOfAPerformanceRecording" | "readTheShaderNumbersOfAPerformanceRecording" | "findABlockOfAPerformanceRecording" | "compareTwoPerformanceRecordings" | "readAProjectTick" | "readThePastHour">;
  /** The control a person moves next, a key pressed in the window among them; `null` once the person leaves the learn or `ended` aborts. */
  learnAControl(ended: AbortSignal): Promise<LearnExternalControlToolResult | null>;
  projectLogReadings: ProjectLogReadings;
  performanceRecordingsReadings: PerformanceRecordingsReadings;
  livePerformanceReadings: LivePerformanceReadings;
  finishedPicturesReadings: FinishedPicturesReadings;
  projectNodeTypesDescribedReadings: ProjectNodeTypesDescribedReadings;
  projectAssetReadings: ProjectListingReadingsWhileWatched<ProjectAssetListing>;
  projectTransactionsReadings: ProjectTransactionsReadings;
  pythonLanguageServerConnections: PythonLanguageServerConnections;
  portViewerConnections: PortViewerConnections;
  liveInputValuesEndingWithViews: Pick<LiveInputValuesEndingWithViews, "hold" | "letGo">;
  /** The views an area can show, at once and again each time the open project's are listed. */
  watchStudioViews(listener: (reading: StudioViewsReading) => void): StopWatching;
  /** The node UI elements every view's control table picks from, once listed and again on each change. */
  watchNodeUiElements(listener: (reading: NodeUiElementsReading) => void): StopWatching;
}

/** The catalog as a view reads the Marketplace: each entry's kind, name, title, summary, nodes, whether it runs on this machine and whether it needs a newer runtime, or why the catalog was not read. */
function marketplaceReadingOfTheCatalog(catalog: PackageCatalogReading): MarketplaceReading {
  if (catalog.kind === "not_read") return catalog;
  return {
    kind: "read",
    entries: catalog.entries.map((entry) => ({
      kind: entry.kind,
      name: entry.name,
      title: entry.title,
      summary: entry.summary,
      nodes: entry.nodes.map((node) => ({ name: node.name, summary: node.summary })),
      runs_on_this_machine: entry.runs_on_this_machine,
      needs_a_newer_runtime: entry.newer_runtime_it_needs !== null,
    })),
  };
}

/** Why a view naming a folder other than the window's open project imports nothing into it. */
export function onlyTheOpenProjectImportsAssetsRefusal(projectFolder: string): string {
  return `Tato Studio imports assets into this window's project only, not ${projectFolder}.`;
}

/** What a view's Import asset… reaches: the window's open project, the backend that asks the person and imports, and the project's asset listing to read again. */
export interface AssetImportForAViewSources {
  readTheOpenProject: () => OpenProjectReading;
  backend: Pick<TatolabBackend, "importAssetsIntoTheOpenProject">;
  listTheProjectAgainNow: (projectFolder: string) => void;
}

/** The files the person chooses, the dialog offering those of `media`, imported into `projectFolder` when it is the window's open project, its asset listing read again at once; refused for any other folder. */
export async function importAssetsIntoTheOpenProjectForAView(projectFolder: string, media: readonly string[] | null, assetImportSources: AssetImportForAViewSources): Promise<ProjectAssetsImporting> {
  const openProject = assetImportSources.readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) return { kind: "not_imported", because: onlyTheOpenProjectImportsAssetsRefusal(projectFolder) };
  return assetImportSources.backend.importAssetsIntoTheOpenProject(media).then(
    (assetsImported): ProjectAssetsImporting => {
      assetImportSources.listTheProjectAgainNow(projectFolder);
      return assetsImported === null ? { kind: "nothing_chosen" } : { kind: "imported", assets_imported: assetsImported };
    },
    (rejection: unknown): ProjectAssetsImporting => ({ kind: "not_imported", because: describeBackendRejection(rejection) }),
  );
}

/** What a view's change to the window's project reaches: the open project, what of it changes in Studio's words, as "assets", and the listing of that to read again. */
export interface ProjectChangeForAViewSources {
  readTheOpenProject: () => OpenProjectReading;
  readonly whatChanges: "assets" | "node type groups" | "controls";
  listTheProjectAgainNow: (projectFolder: string) => void;
}

/** `change`, a change through the backend such as an asset's move or a node type's group, made when `projectFolder` is the window's open project, what it changed listed again at once; refused for any other folder. */
export function changeTheOpenProjectForAView(projectFolder: string, changeSources: ProjectChangeForAViewSources, change: () => Promise<void>): Promise<ProjectChanging> {
  const openProject = changeSources.readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_changed", because: `Tato Studio changes the ${changeSources.whatChanges} of this window's project only, not ${projectFolder}.` });
  }
  return change().then(
    (): ProjectChanging => {
      changeSources.listTheProjectAgainNow(projectFolder);
      return { kind: "changed" };
    },
    (rejection: unknown): ProjectChanging => ({ kind: "not_changed", because: describeBackendRejection(rejection) }),
  );
}

/** What a view's recovery of a project's comps reaches: the window's open project, and the backend that reloads it and restarts the runtime. */
export interface ProjectCompsRecoveryForAViewSources {
  readTheOpenProject: () => OpenProjectReading;
  backend: Pick<TatolabBackend, "reloadProject" | "restartRuntime">;
}

/**
 * Recover the projects of `projectFolder` with `recovery` when it is the window's open project: the project reloaded, or the runtime restarted. Refused for any
 * other folder, or in the runtime's own words, as for a runtime Tato Studio did not start.
 */
export function recoverTheOpenProjectsCompsForAView(projectFolder: string, recovery: ProjectCompsRecovery, sources: ProjectCompsRecoveryForAViewSources): Promise<ProjectCompsRecovering> {
  const openProject = sources.readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_asked", because: `Tato Studio recovers the comps of this window's project only, not ${projectFolder}.` });
  }
  const asked: Promise<unknown> = recovery === "restart_the_runtime" ? sources.backend.restartRuntime() : sources.backend.reloadProject(projectFolder);
  return asked.then(
    (): ProjectCompsRecovering => ({ kind: "asked" }),
    (rejection: unknown): ProjectCompsRecovering => ({ kind: "not_asked", because: describeBackendRejection(rejection) }),
  );
}

/** The preview picture of `asset` of the window's project for a view, when `projectFolder` names it, read with `readThePicture`; refused for any other folder, or in the runtime's own words. */
export function readAnAssetPreviewOfTheOpenProjectForAView(projectFolder: string, readTheOpenProject: () => OpenProjectReading, readThePicture: () => Promise<AssetPreviewPicture>): Promise<AssetPreviewReading> {
  const openProject = readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_read", because: `Tato Studio reads the assets of this window's project only, not ${projectFolder}.` });
  }
  return readThePicture().then(
    (picture): AssetPreviewReading => ({ kind: "read", picture }),
    (rejection: unknown): AssetPreviewReading => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
  );
}

/** The color spaces of the OpenColorIO setup of the window's project, when `projectFolder` names it, as `listThem` reads them; refused for any other folder, or in the runtime's own words. */
export function listTheColorSpacesOfTheOpenProjectForAView(projectFolder: string, readTheOpenProject: () => OpenProjectReading, listThem: () => Promise<ListColorSpacesToolResult>): Promise<ColorSpacesReading> {
  const openProject = readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_listed", because: `Tato Studio lists the color spaces of this window's project only, not ${projectFolder}.` });
  }
  return listThem().then(
    (listing): ColorSpacesReading => ({ kind: "listed", listing }),
    (rejection: unknown): ColorSpacesReading => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
  );
}

/** The external controls of the window's project, when `projectFolder` names it, as `listThem` reads them; refused for any other folder, or in the runtime's own words. */
export function listTheExternalControlsOfTheOpenProjectForAView(projectFolder: string, readTheOpenProject: () => OpenProjectReading, listThem: () => Promise<ListExternalControlsToolResult>): Promise<ExternalControlsReading> {
  const openProject = readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_listed", because: `Tato Studio lists the controls of this window's project only, not ${projectFolder}.` });
  }
  return listThem().then(
    (listing): ExternalControlsReading => ({ kind: "listed", listing }),
    (rejection: unknown): ExternalControlsReading => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
  );
}

/** The events other programs send the window's project taken or refused as `asked`, when `projectFolder` names it; refused for any other folder, or in the runtime's own words. */
function setTheRemoteEventsOfTheOpenProjectForAView(projectFolder: string, asked: RemoteEventsAsked, readTheOpenProject: () => OpenProjectReading, setThem: (asked: RemoteEventsAsked) => Promise<SetRemoteEventsToolResult>): Promise<RemoteEventsSetting> {
  const openProject = readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_set", because: `Tato Studio changes the events of this window's project only, not ${projectFolder}.` });
  }
  return setThem(asked).then(
    (set): RemoteEventsSetting => ({ kind: "set", set }),
    (rejection: unknown): RemoteEventsSetting => ({ kind: "not_set", because: describeBackendRejection(rejection) }),
  );
}

/** The performance of the window's project recorded from now on for a view, when `projectFolder` names it; refused for any other folder, or in the runtime's own words. */
export function startAPerformanceRecordingOfTheOpenProjectForAView(
  projectFolder: string,
  counts: WhatARecordingCounts,
  readTheOpenProject: () => OpenProjectReading,
  performanceRecordingsReadings: Pick<PerformanceRecordingsReadings, "startARecordingOfTheOpenProject">,
): Promise<PerformanceRecordingChanging> {
  const openProject = readTheOpenProject();
  if (openProject.kind !== "read" || openProject.open_project.project.folder !== projectFolder) {
    return Promise.resolve({ kind: "not_changed", because: `Tato Studio records this window's project only, not ${projectFolder}.` });
  }
  return performanceRecordingsReadings.startARecordingOfTheOpenProject(counts);
}

/** What every view's bridge answers its frame from, read from `sources`, for a project's graph and input values from `compReadings`, and for the open project and its imports from `projectServices`. */
export function studioViewHostServicesOf(
  sources: StudioWindowValuesServedToViews,
  compReadings: CompGraphReadings,
  projectServices: StudioViewHostProjectServices,
): StudioViewHostServices {
  const { backend } = projectServices;
  const assetChangeSources: ProjectChangeForAViewSources = {
    readTheOpenProject: sources.openProject.readLatest,
    whatChanges: "assets",
    listTheProjectAgainNow: (folder) => projectServices.projectAssetReadings.listTheProjectAgainNow(folder),
  };
  const nodeTypeGroupChangeSources: ProjectChangeForAViewSources = {
    readTheOpenProject: sources.openProject.readLatest,
    whatChanges: "node type groups",
    listTheProjectAgainNow: (folder) => projectServices.projectNodeTypesDescribedReadings.listTheProjectAgainNow(folder),
  };
  return {
    watchOpenProject: sources.openProject.watch,
    watchListedComps: sources.listedComps.watch,
    watchSelection: sources.selection.watch,
    select: (selection) => sources.select(selection),
    pickAProjectAsset: (pick) => sources.pickAProjectAsset(pick),
    watchProjectAssetPickShownHere: (listener) => {
      listener(null);
      return () => undefined;
    },
    answerTheProjectAssetPick: (asset) => sources.answerTheProjectAssetPick(asset),
    endTheProjectAssetPick: (because) => sources.endTheProjectAssetPick(because),
    watchNodeTypeSearchAsk: sources.nodeTypeSearchAsk.watch,
    watchActiveCompTab: sources.activeCompTab.watch,
    openCompTab: (compTab) => sources.openCompTab(compTab),
    watchCompGraph: compReadings.watchCompGraph,
    watchCompInputValues: compReadings.watchCompInputValues,
    openView: (viewTypeId, on) => sources.openView(viewTypeId, on),
    watchAreasForTheViewType: (viewTypeId, listener) => sources.watchAreasForTheViewType(viewTypeId, listener),
    showViewTypeInArea: (viewTypeId, areaId) => sources.showViewTypeInArea(viewTypeId, areaId),
    watchViewOpenedOn: (viewTypeId, listener) => {
      let openingLastTold: string | null | undefined = undefined;
      return sources.viewsOpenedOn.watch((viewsOpenedOn) => {
        const openedOnAsked = viewsOpenedOn[viewTypeId];
        const openingId = openedOnAsked?.opening_id ?? null;
        if (openingId === openingLastTold) return;
        openingLastTold = openingId;
        listener(openedOnAsked === undefined ? null : { ...openedOnAsked.on, opening_id: openedOnAsked.opening_id });
      });
    },
    readProjectFile: (file) =>
      backend.readProjectFile(file).then(
        (fileRead) => ({ kind: "read", file_read: fileRead }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    saveProjectFile: (file, text, basedOnVersion) =>
      backend.saveProjectFile(file, text, basedOnVersion).then(
        (fileSaved) => ({ kind: "saved", version: fileSaved.version }),
        (rejection: unknown) => ({ kind: "not_saved", because: describeBackendRejection(rejection) }),
      ),
    createNodeFile: (file, startingPoint) =>
      backend.createNodeFile(file, startingPoint).then(
        (nodeFileCreated) => ({ kind: "created", file: nodeFileCreated.file, node_type: nodeFileCreated.node_type }),
        (rejection: unknown) => ({ kind: "not_created", because: describeBackendRejection(rejection) }),
      ),
    checkProjectFile: (file) =>
      backend.checkProjectFile(file).then(
        (fileChecked) => ({ kind: "checked", findings: fileChecked.findings }),
        (rejection: unknown) => ({ kind: "not_checked", because: describeBackendRejection(rejection) }),
      ),
    listProjectFiles: (projectFolder) =>
      backend.listProjectFiles(projectFolder).then(
        (projectFiles) => ({ kind: "listed", project_files: projectFiles }),
        (rejection: unknown) => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
      ),
    watchProjectLog: projectServices.projectLogReadings.watchProjectLog,
    watchPerformanceRecordings: projectServices.performanceRecordingsReadings.watchPerformanceRecordings,
    watchLivePerformance: projectServices.livePerformanceReadings.watchLivePerformance,
    watchFinishedPictures: projectServices.finishedPicturesReadings.watchFinishedPictures,
    readAProjectTick: (projectFolder, tick) =>
      backend.readAProjectTick(projectFolder, tick).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readThePastHour: (projectFolder, asked) =>
      backend.readThePastHour(projectFolder, asked).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    startAPerformanceRecordingOfTheProject: (projectFolder, counts) => startAPerformanceRecordingOfTheOpenProjectForAView(projectFolder, counts, sources.openProject.readLatest, projectServices.performanceRecordingsReadings),
    changeAPerformanceRecording: projectServices.performanceRecordingsReadings.changeARecording,
    exportAPerformanceRecording: projectServices.performanceRecordingsReadings.exportARecording,
    exportATableComparingPerformanceRecordings: projectServices.performanceRecordingsReadings.exportATableComparingRecordings,
    compareTwoPerformanceRecordings: (a, b) =>
      backend.compareTwoPerformanceRecordings(a, b).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readAStretchOfAPerformanceRecording: (recording, stretch) =>
      backend.readAStretchOfAPerformanceRecording(recording, stretch).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readThePicturesOfAPerformanceRecording: (recording, row) =>
      backend.readThePicturesOfAPerformanceRecording(recording, row).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readABlockOfAPerformanceRecording: (recording, block) =>
      backend.readABlockOfAPerformanceRecording(recording, block).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readTheTotalsOfAPerformanceRecording: (recording, part) =>
      backend.readTheTotalsOfAPerformanceRecording(recording, part).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readTheLogLinesOfAPerformanceRecording: (recording, part) =>
      backend.readTheLogLinesOfAPerformanceRecording(recording, part).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readTheLatePicturesOfAPerformanceRecording: (recording, row) =>
      backend.readTheLatePicturesOfAPerformanceRecording(recording, row).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readTheMeshesOfAPerformanceRecording: (recording) =>
      backend.readTheMeshesOfAPerformanceRecording(recording).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    readTheShaderNumbersOfAPerformanceRecording: (recording) =>
      backend.readTheShaderNumbersOfAPerformanceRecording(recording).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    findABlockOfAPerformanceRecording: (recording, search) =>
      backend.findABlockOfAPerformanceRecording(recording, search).then(
        (read) => ({ kind: "read", read }),
        (rejection: unknown) => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
      ),
    watchNodeTypes: projectServices.projectNodeTypesDescribedReadings.watchTheProject,
    watchProjectAssets: projectServices.projectAssetReadings.watchTheProject,
    importAssetsIntoTheProject: (projectFolder, media) =>
      importAssetsIntoTheOpenProjectForAView(projectFolder, media, {
        readTheOpenProject: sources.openProject.readLatest,
        backend,
        listTheProjectAgainNow: (folder) => projectServices.projectAssetReadings.listTheProjectAgainNow(folder),
      }),
    watchStudioViews: projectServices.watchStudioViews,
    watchNodeUiElements: projectServices.watchNodeUiElements,
    relocateAssetInTheProject: (projectFolder, asset, toPath) =>
      changeTheOpenProjectForAView(projectFolder, assetChangeSources, () => backend.relocateAssetInTheOpenProject(asset, toPath)),
    readAssetPreviewInTheProject: (projectFolder, asset) => readAnAssetPreviewOfTheOpenProjectForAView(projectFolder, sources.openProject.readLatest, () => backend.readAssetPreviewOfTheOpenProject(asset)),
    deleteAssetFromTheProject: (projectFolder, asset) => changeTheOpenProjectForAView(projectFolder, assetChangeSources, () => backend.deleteAssetFromTheOpenProject(asset)),
    listAudioCaptureDevices: () =>
      backend.listAudioCaptureDevices().then(
        (listing): AudioCaptureDevicesReading => ({ kind: "listed", listing }),
        (rejection: unknown): AudioCaptureDevicesReading => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
      ),
    listVideoCaptureDevices: () =>
      backend.listVideoCaptureDevices().then(
        (listing): VideoCaptureDevicesReading => ({ kind: "listed", listing }),
        (rejection: unknown): VideoCaptureDevicesReading => ({ kind: "not_listed", because: describeBackendRejection(rejection) }),
      ),
    listColorSpacesInTheProject: (projectFolder) => listTheColorSpacesOfTheOpenProjectForAView(projectFolder, sources.openProject.readLatest, () => backend.listColorSpacesOfTheOpenProject()),
    listExternalControlsInTheProject: (projectFolder) => listTheExternalControlsOfTheOpenProjectForAView(projectFolder, sources.openProject.readLatest, () => backend.listExternalControlsOfTheOpenProject()),
    learnAnExternalControl: (ended) =>
      projectServices.learnAControl(ended).then(
        (learned): ExternalControlLearning => (learned === null ? { kind: "left" } : { kind: "learned", learned }),
        (rejection: unknown): ExternalControlLearning => ({ kind: "not_learned", because: describeBackendRejection(rejection) }),
      ),
    changeTheExternalControlsOfTheProject: (projectFolder, change) =>
      changeTheOpenProjectForAView(projectFolder, { readTheOpenProject: sources.openProject.readLatest, whatChanges: "controls", listTheProjectAgainNow: () => undefined }, () => backend.changeTheExternalControlsOfTheOpenProject(change)),
    setRemoteEventsOfTheProject: (projectFolder, asked) => setTheRemoteEventsOfTheOpenProjectForAView(projectFolder, asked, sources.openProject.readLatest, (asks) => backend.setRemoteEventsOfTheOpenProject(asks)),
    setNodeTypeGroupInTheProject: (projectFolder, nodeType, group) =>
      changeTheOpenProjectForAView(projectFolder, nodeTypeGroupChangeSources, () => backend.setNodeTypeGroupInTheOpenProject(nodeType, group)),
    recoverTheProjectsComps: (projectFolder, recovery) => recoverTheOpenProjectsCompsForAView(projectFolder, recovery, { readTheOpenProject: sources.openProject.readLatest, backend }),
    openModulesAndMarketplace: (shows, page) =>
      backend.openModuleManagerWindow({ shows, page }).then(
        (): ViewOpening => ({ kind: "opened" }),
        (rejection: unknown): ViewOpening => ({ kind: "not_opened", because: describeBackendRejection(rejection) }),
      ),
    readTheMarketplace: () => backend.readPackageCatalog().then(marketplaceReadingOfTheCatalog),
    addFromTheMarketplace: (name) =>
      backend.importFromTheMarketplace(name).then(
        // Only the Module manager offers Cancel, so a view's own add is never canceled; the words say so if one were.
        (imported): MarketplaceModuleAdding => (imported.kind === "imported" ? { kind: "added", folder: imported.dependency.folder } : { kind: "not_added", because: "Its download was canceled; nothing was added." }),
        (rejection: unknown): MarketplaceModuleAdding => ({ kind: "not_added", because: describeBackendRejection(rejection) }),
      ),
    watchProjectTransactions: projectServices.projectTransactionsReadings.watchProjectTransactions,
    undoInTheProject: projectServices.projectTransactionsReadings.undoInTheProject,
    redoInTheProject: projectServices.projectTransactionsReadings.redoInTheProject,
    settleThePendingChange: projectServices.projectTransactionsReadings.settleThePendingChange,
    watchTheProjectBeforeAChange: projectServices.projectTransactionsReadings.watchTheProjectBeforeAChange,
    transactInTheProject: projectServices.projectTransactionsReadings.transactInTheProject,
    liveInputValuesEndingWithViews: projectServices.liveInputValuesEndingWithViews,
    checkLinkCandidates: projectServices.projectTransactionsReadings.checkLinkCandidates,
    readThePersonEditing: projectServices.projectTransactionsReadings.readThePersonEditing,
    connectToPythonLanguageServer: projectServices.pythonLanguageServerConnections.connectToPythonLanguageServer,
    watchPortViewer: projectServices.portViewerConnections.watchPortViewer,
  };
}
