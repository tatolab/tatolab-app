// Each runtime operation the main process asks for, as an Effect on `RuntimeControl`: the control
// operation or plain request it makes, and the reader that walks its answer into the shape Studio
// keeps, or the answer passed on as the contract types it. Every one fails with a
// `RuntimeControlFailure`, an answer its reader cannot read as not the contract's type.

import type { NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Clock, Effect } from "effect";
import type {
  CompOfAnImportedProject,
  ListedComp,
  DescribeNodeTypesToolResult,
  ListNodeTypesToolResult,
  ReadNodeContentsToolResult,
  ListAudioCaptureDevicesToolResult,
  ListVideoCaptureDevicesToolResult,
  ListColorSpacesToolResult,
  ListRecordingsToolResult,
  PerformanceRecordingChange,
  WhatARecordingCounts,
  PerformanceRecordingExported,
  PerformanceRecordingBlockAsked,
  PerformanceRecordingPart,
  PerformanceRecordingSearch,
  PerformanceRecordingStretchAsked,
  ProjectCreationQueued,
  PastHourAsked,
  ProjectPastHour,
  ProjectTickAsked,
  ProjectTick,
  ProjectDependency,
  ProjectTheRuntimeNames,
  WorkspaceDependencyUpdate,
  ProjectAssetListing,
  ProjectLogNarrowing,
  ProjectLogRecordsPage,
  ProjectActionQueued,
  ProjectTransaction,
  PendingChangeSettling,
  ProjectTransactionAuthor,
  RuntimeDescription,
  ProjectActionCancelAnswer,
  ProjectActionFollowed,
  CompGraph,
} from "../shared/tatolab_backend_contract.js";
import { assetPreviewPictureFromTheReadAssetPreviewToolResult, type AssetPreviewPictureTheRuntimeRead } from "./asset_preview_picture_on_the_wire.js";
import { compsOfAnImportFromTheListCompsToolResult, listedCompsOfTheProject, listedProjectsFromTheListOpenProjectsToolResult, theProjectListedAsItsOwnEntry } from "./listed_comps_on_the_wire.js";
import { jsonTextKeepingTheWrittenNumbers } from "./json_on_the_wire.js";
import { bodyOfAnOkAnswer } from "./local_api_plain_http.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { fromResult } from "./result_as_effect.js";
import { projectAssetListingFromTheListAssetsToolResult } from "./project_asset_listing.js";
import {
  assetAtItsPathFromTheToolResult,
  duplicateFromTheDuplicateProjectToolResult,
  projectFromTheImportProjectToolResult,
  projectSettingsFromTheToolResult,
  type ProjectAssetAtItsPath,
  type ProjectSettingsAfterTheTransaction,
} from "./project_changes_on_the_wire.js";
import {
  dependencyUpdateFromTheUpdateDependencyToolResult,
  projectDependencyFromTheAddDependencyToolResult,
  projectDependencyFromTheRemoveDependencyToolResult,
  workspaceDependenciesFromTheListDependenciesToolResult,
  type ListedProjectDependency,
} from "./project_dependencies_on_the_wire.js";
import {
  nodeFileCreationFromTheCreateNodeFileToolResult,
  projectFileBytesFromTheReadProjectFileToolResult,
  projectFilesFromTheListProjectFilesToolResult,
  projectFileWriteFromTheWriteProjectFileToolResult,
  type NodeFileCreationRecorded,
  type ProjectFileTheRuntimeListed,
  type ProjectFileWriteRecorded,
} from "./project_files_on_the_wire.js";
import { projectLogRecordsPageFromTheLogsToolResult } from "./project_log_records_page.js";
import { projectSummaryFromTheListAssetsToolResult, projectTheRuntimeNamesFromTheListAssetsToolResult, type ProjectSummaryTheRuntimeServes } from "./project_the_runtime_names.js";
import { projectTransactionFromAToolResult, projectTransactionsFromTheChangeFeed } from "./project_transactions_on_the_wire.js";
import { projectViewsFromTheListProjectViewsToolResult, type ProjectViewTheRuntimeListed } from "./project_views_on_the_wire.js";
import { ContractMismatch, type RuntimeControlFailure } from "./runtime_control_failures.js";
import {
  projectCreationQueuedFromTheCreateProjectToolResult,
  projectActionQueuedFromTheToolResult,
  projectActionCancelAnswerFromTheCancelProjectActionToolResult,
  projectActionDescriptionFromTheDescribeProjectActionToolResult,
} from "./project_action_description.js";
import { queuedProjectActionFromTheToolResult, compAssetChangeFromTheToolResult, type CompAssetChange } from "./comp_changes_on_the_wire.js";
import { authorOnTheWire, controlOperationReadWith, RuntimeControl, type CompareRecordingsToolResult, type FindRecordedBlockToolResult, type ListLatePicturesToolResult, type ListRecordedLogLinesToolResult, type ReadRecordedBlockToolResult, type ReadRecordingPicturesToolResult, type ReadRecordingStretchToolResult, type TotalRecordedBlocksToolResult, type TotalRecordedMeshesToolResult, type TotalRecordedShaderNumbersToolResult } from "./tatolab_runtime_control_operation_call.js";

/**
 * `GET requestTarget`'s body, from a `200`, read with `readTheBody`; any other status refused in the runtime's own words, and a body
 * `readTheBody` cannot read as `contractType` not the contract's answer.
 */
function restReadWith<Read>(requestTarget: string, contractType: string, readTheBody: (body: string) => Result<Read, string>): Effect.Effect<Read, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.get(requestTarget)).pipe(
    Effect.flatMap((response) => bodyOfAnOkAnswer(requestTarget, response)),
    Effect.flatMap((body) => fromResult(readTheBody(body), (why) => new ContractMismatch({ operation: `GET ${requestTarget}`, contractType, direction: "answer", words: why }))),
  );
}

/** How many log records one page the window reads holds. */
const PROJECT_LOG_RECORDS_PER_PAGE = 500;

/** One page of the log records of the project in `projectDirectory` after the cursor `after` (`null` for the oldest held) and before the cursor `until` (`null` for none), narrowed as `narrowing` asks, from the runtime's `logs`. */
export function readProjectLogRecords(
  projectDirectory: string,
  narrowing: ProjectLogNarrowing,
  after: string | null,
  until: string | null,
): Effect.Effect<ProjectLogRecordsPage, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "logs",
    {
      project_directory: projectDirectory,
      ...(narrowing.project_id === null ? {} : { project_id: narrowing.project_id }),
      ...(narrowing.action === null ? {} : { action: narrowing.action }),
      ...(after === null ? {} : { after }),
      ...(until === null ? {} : { until }),
      count: PROJECT_LOG_RECORDS_PER_PAGE,
    },
    (answered) => projectLogRecordsPageFromTheLogsToolResult(jsonTextKeepingTheWrittenNumbers(answered)),
  );
}

/** The graph of the project `project`, running or saved, each node without the rows of what it holds, the runtime's `graph` answer passed on as the contract types it; an answer of every project's graph, which a call naming one never gets, fails as not the contract's. */
export function describeCompGraph(compId: string): Effect.Effect<CompGraph, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("graph", { comp: compId, without_contents: true }, (answered) => ("projects" in answered ? failedWith("every open project's graph answered for a call naming one comp") : succeeded(answered)));
}

/** What the node `node` of the open project `projectId` holds inside it, such as the prims of a scene, the runtime's `read_node_contents` answer passed on as the contract types it. */
export function readNodeContents(projectId: string, node: string): Effect.Effect<ReadNodeContentsToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("read_node_contents", { project_id: projectId, node }));
}

/** The node types the project in `projectDirectory` offers, by source, the runtime's `list_node_types` answer passed on as the contract types it. */
export function listNodeTypes(projectDirectory: string): Effect.Effect<ListNodeTypesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_node_types", { project_directory: projectDirectory }));
}

/** The machine's audio inputs and the monitors of its outputs, the backend's default first, the runtime's `list_audio_capture_devices` answer passed on as the contract types it. */
export function listAudioCaptureDevices(): Effect.Effect<ListAudioCaptureDevicesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_audio_capture_devices", {}));
}

/** The machine's cameras, the one an unset `device_id` opens first, the runtime's `list_video_capture_devices` answer passed on as the contract types it. */
export function listVideoCaptureDevices(): Effect.Effect<ListVideoCaptureDevicesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_video_capture_devices", {}));
}

/** Every performance recording the runtime holds, the latest first, and what they are held to, the runtime's `list_recordings` answer passed on as the contract types it. */
export function listPerformanceRecordings(): Effect.Effect<ListRecordingsToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_recordings", {}));
}

/** The performance of the open project `projectId` recorded from now on, through the runtime's `start_recording`, until it is stopped or reaches the longest a recording records for; it counts what it is asked to of what the graphics card does too. */
export function startAPerformanceRecording(projectId: string, { counts_graphics_work, counts_each_mesh, counts_shader_numbers }: WhatARecordingCounts): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("start_recording", {
      project_id: projectId,
      ...(counts_graphics_work === true ? { count_graphics_work: true } : {}),
      ...(counts_each_mesh === true ? { count_each_mesh: true } : {}),
      ...(counts_shader_numbers === true ? { count_shader_numbers: true } : {}),
    })).pipe(Effect.asVoid);
}

/** The performance recording `recording` changed as `change` says, through the runtime's `stop_recording`, `change_recording` or `delete_recording`. */
export function changeAPerformanceRecording(recording: string, change: PerformanceRecordingChange): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl): Effect.Effect<unknown, RuntimeControlFailure> => {
    switch (change.kind) {
      case "stop":
        return runtimeControl.call("stop_recording", { recording_id: recording });
      case "add_marker":
        return runtimeControl.call("add_recording_marker", { recording_id: recording, name: change.name, author: { kind: "person" } });
      case "rename":
        return runtimeControl.call("change_recording", { recording_id: recording, name: change.name });
      case "keep":
        return runtimeControl.call("change_recording", { recording_id: recording, is_kept: change.is_kept });
      case "delete":
        return runtimeControl.call("delete_recording", { recording_id: recording });
    }
  }).pipe(Effect.asVoid);
}

/** The performance recording `recording` copied to the new file `toFile`, through the runtime's `export_recording`. */
export function exportAPerformanceRecording(recording: string, toFile: string): Effect.Effect<PerformanceRecordingExported, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("export_recording", { recording_id: recording, to: toFile })).pipe(Effect.map(({ path, notice }) => ({ path, notice })));
}

/** What is on a stretch of the performance recording `recording`, blocks thinner than one of its pixels as one, the runtime's `read_recording_stretch` answer passed on as the contract types it. */
export function readAStretchOfAPerformanceRecording(recording: string, stretch: PerformanceRecordingStretchAsked): Effect.Effect<ReadRecordingStretchToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("read_recording_stretch", { recording_id: recording, from_ns: stretch.from_ns, to_ns: stretch.to_ns, pixels: stretch.pixels }));
}

/** When the node of `row` in the performance recording `recording` finished each picture, the runtime's `read_recording_pictures` answer passed on as the contract types it. */
export function readThePicturesOfAPerformanceRecording(recording: string, row: number | null): Effect.Effect<ReadRecordingPicturesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("read_recording_pictures", { recording_id: recording, row }));
}

/** One block of the performance recording `recording`, the runtime's `read_recorded_block` answer passed on as the contract types it. */
export function readABlockOfAPerformanceRecording(recording: string, { row, depth, from_ns, to_ns }: PerformanceRecordingBlockAsked): Effect.Effect<ReadRecordedBlockToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("read_recorded_block", { recording_id: recording, row, depth, from_ns, to_ns }));
}

/** The most the runtime answers at once of a recording's totals or log lines, or of two compared. */
const MOST_ANSWERED_OF_A_RECORDING = 1_000;

/** What the time of a part of the performance recording `recording` went to, the runtime's `total_recorded_blocks` answer passed on as the contract types it. */
export function readTheTotalsOfAPerformanceRecording(recording: string, { from_ns, to_ns }: PerformanceRecordingPart): Effect.Effect<TotalRecordedBlocksToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("total_recorded_blocks", { recording_id: recording, from_ns, to_ns, at_most: MOST_ANSWERED_OF_A_RECORDING }));
}

/** The lines of the project's log written on a part of the performance recording `recording`, the runtime's `list_recorded_log_lines` answer passed on as the contract types it. */
export function readTheLogLinesOfAPerformanceRecording(recording: string, { from_ns, to_ns }: PerformanceRecordingPart): Effect.Effect<ListRecordedLogLinesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_recorded_log_lines", { recording_id: recording, from_ns, to_ns, at_most: MOST_ANSWERED_OF_A_RECORDING }));
}

/** The most late pictures of a recording the runtime is asked for, the longest gaps first: more than a person goes through one by one, and it works out what ran in each. */
const MOST_LATE_PICTURES = 200;

/** The late pictures of the node of `row` in the performance recording `recording`, late as the runtime takes it by itself, its `list_late_pictures` answer passed on as the contract types it. */
export function readTheLatePicturesOfAPerformanceRecording(recording: string, row: number | null): Effect.Effect<ListLatePicturesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_late_pictures", { recording_id: recording, row, at_most: MOST_LATE_PICTURES }));
}

/** The most rows the runtime answers of what a recording counted. */
const MOST_ROWS_OF_WHAT_WAS_COUNTED = 1_000;

/** The meshes of the performance recording `recording` that counted each, the runtime's `total_recorded_meshes` answer passed on as the contract types it. */
export function readTheMeshesOfAPerformanceRecording(recording: string): Effect.Effect<TotalRecordedMeshesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("total_recorded_meshes", { recording_id: recording, at_most: MOST_ROWS_OF_WHAT_WAS_COUNTED }));
}

/** The numbers the shaders of the performance recording `recording` told, the runtime's `total_recorded_shader_numbers` answer passed on as the contract types it. */
export function readTheShaderNumbersOfAPerformanceRecording(recording: string): Effect.Effect<TotalRecordedShaderNumbersToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("total_recorded_shader_numbers", { recording_id: recording, at_most: MOST_ROWS_OF_WHAT_WAS_COUNTED }));
}

/** One block of the performance recording `recording` by its name, the runtime's `find_recorded_block` answer passed on as the contract types it. */
export function findABlockOfAPerformanceRecording(recording: string, { words, number, from_ns }: PerformanceRecordingSearch): Effect.Effect<FindRecordedBlockToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("find_recorded_block", { recording_id: recording, words, ...(number === null ? { from_ns } : { number }) }));
}

/** The performance recordings `a` and `b` beside each other, the runtime's `compare_recordings` answer passed on as the contract types it. */
export function compareTwoPerformanceRecordings(a: string, b: string): Effect.Effect<CompareRecordingsToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("compare_recordings", { recording_id_a: a, recording_id_b: b, at_most: MOST_ANSWERED_OF_A_RECORDING }));
}

/** What every node of the open project `projectId` did in one tick of the last minute, the runtime's `read_project_tick` answer passed on as the contract types it. */
export function readAProjectTick(projectId: string, { tick, beat_epoch }: ProjectTickAsked): Effect.Effect<ProjectTick, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("read_project_tick", { project_id: projectId, tick, beat_epoch }));
}

/** How long the runtime keeps what a project did, in milliseconds. */
const PAST_HOUR_MS = 60 * 60 * 1000;

/** What the nodes and wires `asked` of the open project `projectId`, in `projectDirectory`, did over the past hour, beside every edit made in it: the runtime's `read_past_hour` and `read_project_changes` answers. */
export function readThePastHour(projectId: string, projectDirectory: string, { nodes, wires }: PastHourAsked): Effect.Effect<ProjectPastHour, RuntimeControlFailure, RuntimeControl> {
  return Effect.gen(function* () {
    const { call } = yield* RuntimeControl;
    const nowMs = yield* Clock.currentTimeMillis;
    const [measured, { transactions }] = yield* Effect.all(
      [
        call("read_past_hour", { project_id: projectId, nodes: [...nodes], wires: [...wires] }),
        controlOperationReadWith("read_project_changes", { project_directory: projectDirectory, since_unix_ms: nowMs - PAST_HOUR_MS }, (changeFeed) => projectTransactionsFromTheChangeFeed(changeFeed)),
      ],
      { concurrency: 2 },
    );
    return { measured, edits: transactions };
  });
}

/** The color spaces, displays, views and looks of the OpenColorIO setup the project in `projectDirectory` takes its color from, the runtime's `list_color_spaces` answer passed on as the contract types it. */
export function listColorSpaces(projectDirectory: string): Effect.Effect<ListColorSpacesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_color_spaces", { project_directory: projectDirectory }));
}

/** The project in `projectDirectory` taking its color from the OpenColorIO setup `ocio` names, through the runtime's `set_project_ocio`, one transaction on its history by `author`; `null` takes OCIO's ACES studio setup again. */
export function setProjectOcio(projectDirectory: string, ocio: string | null, author: ProjectTransactionAuthor): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("set_project_ocio", { project_directory: projectDirectory, ocio, author: authorOnTheWire(author) })).pipe(Effect.asVoid);
}

/** Each of `nodeTypes`, as the project in `projectDirectory` lists them, described or with why not, the runtime's `describe_node_types` answer passed on as the contract types it. */
export function describeNodeTypes(projectDirectory: string, nodeTypes: readonly string[]): Effect.Effect<DescribeNodeTypesToolResult, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("describe_node_types", { project_directory: projectDirectory, node_types: [...nodeTypes] }));
}

/** Every asset of the project in `projectDirectory`, its graph documents among them, from the runtime's `list_assets`. */
export function listProjectAssets(projectDirectory: string): Effect.Effect<ProjectAssetListing, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_assets", { project_directory: projectDirectory }, projectAssetListingFromTheListAssetsToolResult);
}

/** The project action `action` ended early through the runtime's `cancel_project_action`: dropped while queued, stopped at its step while running. */
export function cancelProjectAction(action: string): Effect.Effect<ProjectActionCancelAnswer, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("cancel_project_action", { action }, projectActionCancelAnswerFromTheCancelProjectActionToolResult);
}

/** The removal of every project the runtime holds of the project in `projectDirectory` queued through its `remove_project`: the id of the action it queued. */
export function removeProject(projectDirectory: string): Effect.Effect<string, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("remove_project", { project_directory: projectDirectory }, (answered) => queuedProjectActionFromTheToolResult("remove_project", answered));
}

/** The time of the open project `projectId` held where it stands when `held`, or carried on from where it was held when not, through the runtime's `set_project_time_held`; every node of it keeps running either way. */
export function setProjectTimeHeld(projectId: string, held: boolean): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("set_project_time_held", { project_id: projectId, held }, (answered) =>
    answered.project_id === projectId && answered.time_held === held ? succeeded(undefined) : failedWith(`it answered \`${answered.project_id}\` with its time ${answered.time_held ? "held" : "not held"}`),
  );
}

/** A load that first brings the project to the runtime answering from nothing: its imports copied again, its first-party packages moved to the runtime's version and its `.venv` made again. */
export interface ProjectLoadFromScratch {
  /** Whether each folder under `imports/` the project file records no import in is moved to the Trash first. */
  readonly removeUnrecordedImportFolders: boolean;
}

/** What `open_project` and `reload_project` are sent for the project in `projectDirectory`, loaded `fromScratch` when it is given. */
function openOrReloadArguments(projectDirectory: string, fromScratch: ProjectLoadFromScratch | null): { project_directory: string; from_scratch?: boolean; remove_unrecorded_import_folders?: boolean } {
  if (fromScratch === null) return { project_directory: projectDirectory };
  return { project_directory: projectDirectory, from_scratch: true, remove_unrecorded_import_folders: fromScratch.removeUnrecordedImportFolders };
}

/** The open of the closed or never-opened project in `projectDirectory` queued through the runtime's `open_project`, which loads each of its comp assets running, `fromScratch` when it is given. */
export function openProject(projectDirectory: string, fromScratch: ProjectLoadFromScratch | null = null): Effect.Effect<ProjectActionQueued, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("open_project", openOrReloadArguments(projectDirectory, fromScratch), (answered) => projectActionQueuedFromTheToolResult("open_project", answered));
}

/** The reload from disk of the open project in `projectDirectory` queued through the runtime's `reload_project`, which retries its failed projects, `fromScratch` when it is given. */
export function reloadProject(projectDirectory: string, fromScratch: ProjectLoadFromScratch | null = null): Effect.Effect<ProjectActionQueued, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("reload_project", openOrReloadArguments(projectDirectory, fromScratch), (answered) => projectActionQueuedFromTheToolResult("reload_project", answered));
}

/** The load of the project in `projectDirectory` from disk the runtime takes for it: a reload when it lists it open as `listedOpen` says, an open when it does not, `fromScratch` when it is given. */
export function loadTheProjectAsListed(projectDirectory: string, listedOpen: boolean, fromScratch: ProjectLoadFromScratch | null = null): Effect.Effect<ProjectActionQueued, RuntimeControlFailure, RuntimeControl> {
  return listedOpen ? reloadProject(projectDirectory, fromScratch) : openProject(projectDirectory, fromScratch);
}

/** Where the project action `action` is, from the runtime's `describe_project_action`, or the runtime's words that it no longer holds it. */
export function describeProjectAction(action: string): Effect.Effect<ProjectActionFollowed, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("describe_project_action", { action }, projectActionDescriptionFromTheDescribeProjectActionToolResult).pipe(
    Effect.map((description): ProjectActionFollowed => ({ kind: "described", description })),
    Effect.catchTag("RuntimeRefused", (refused) => (refused.byTheOperation ? Effect.succeed<ProjectActionFollowed>({ kind: "not_held", words: refused.words }) : Effect.fail(refused))),
  );
}

/** The files of the project in `projectDirectory`, or of its folder `under` alone, from the runtime's `list_project_files`. */
export function listProjectFiles(projectDirectory: string, under: string | null): Effect.Effect<ProjectFileTheRuntimeListed[], RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "list_project_files",
    under === null ? { project_directory: projectDirectory } : { project_directory: projectDirectory, under },
    projectFilesFromTheListProjectFilesToolResult,
  );
}

/** A project made in the project in `projectDirectory`, its empty graph document at `compDocumentPath`, shown under `displayName`, through the runtime's `create_comp`, one transaction by `author`. */
export function createComp(projectDirectory: string, compDocumentPath: string, displayName: string, author: ProjectTransactionAuthor): Effect.Effect<CompAssetChange, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "create_comp",
    { project_directory: projectDirectory, path: compDocumentPath, display_name: displayName, author: authorOnTheWire(author) },
    (answered) => compAssetChangeFromTheToolResult("create_comp", answered),
  );
}

/** The comp asset `compAsset` of the project in `projectDirectory` shown under `displayName` through the runtime's `set_comp_display_name`, one transaction by `author`. */
export function setCompDisplayName(projectDirectory: string, compAsset: string, displayName: string, author: ProjectTransactionAuthor): Effect.Effect<CompAssetChange, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "set_comp_display_name",
    { project_directory: projectDirectory, comp: compAsset, display_name: displayName, author: authorOnTheWire(author) },
    (answered) => compAssetChangeFromTheToolResult("set_comp_display_name", answered),
  );
}

/** The comp asset `compAsset` deleted from the project in `projectDirectory`, its project unloaded and forgotten, through the runtime's `delete_comp`, one transaction by `author`. */
export function deleteComp(projectDirectory: string, compAsset: string, author: ProjectTransactionAuthor): Effect.Effect<CompAssetChange, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "delete_comp",
    { project_directory: projectDirectory, comp: compAsset, author: authorOnTheWire(author) },
    (answered) => compAssetChangeFromTheToolResult("delete_comp", answered),
  );
}

/** The project in `projectDirectory` as the runtime's `list_assets` names it; refused in the runtime's words, as for a folder holding no `tatolab-project.json`. */
export function nameTheProject(projectDirectory: string): Effect.Effect<ProjectTheRuntimeNames, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_assets", { project_directory: projectDirectory }, projectTheRuntimeNamesFromTheListAssetsToolResult);
}

/** Each view the project in `projectDirectory` and its imports bring, from the runtime's `list_project_views`. */
export function listProjectViews(projectDirectory: string): Effect.Effect<ProjectViewTheRuntimeListed[], RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_project_views", { project_directory: projectDirectory }, projectViewsFromTheListProjectViewsToolResult);
}

/** Each import of the project in `projectDirectory` from the runtime's `list_dependencies`, each source read for a newer version with `checkForNewer`. */
export function listDependencies(projectDirectory: string, checkForNewer: boolean): Effect.Effect<ListedProjectDependency[], RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_dependencies", { project_directory: projectDirectory, check_for_newer: checkForNewer }, workspaceDependenciesFromTheListDependenciesToolResult);
}

/** The project in `source`, an absolute folder or `.zip`, copied into `imports/` of the project in `projectDirectory` by the runtime's `add_dependency`. */
export function addDependency(projectDirectory: string, source: string): Effect.Effect<ProjectDependency, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("add_dependency", { project_directory: projectDirectory, source }, projectDependencyFromTheAddDependencyToolResult);
}

/**
 * The import `project` of the project in `projectDirectory` copied again by the runtime's `update_dependency`, from `source` where given and
 * from the source it was last copied from otherwise, overwriting files edited since its copy only with `overwriteEditedFiles`.
 */
export function updateDependency(projectDirectory: string, project: string, overwriteEditedFiles: boolean, source: string | null = null): Effect.Effect<WorkspaceDependencyUpdate, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "update_dependency",
    { project_directory: projectDirectory, project, overwrite_edited_files: overwriteEditedFiles, ...(source === null ? {} : { source }) },
    dependencyUpdateFromTheUpdateDependencyToolResult,
  );
}

/** The import `project` taken out of the project in `projectDirectory` by the runtime's `remove_dependency`, answering the import it removed. */
export function removeDependency(projectDirectory: string, project: string): Effect.Effect<ProjectDependency, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("remove_dependency", { project_directory: projectDirectory, project }, projectDependencyFromTheRemoveDependencyToolResult);
}

/** `author`'s latest transaction in the project in `projectDirectory` not undone yet, undone through the runtime's `undo`, or what `author`'s latest undo reversed, redone through its `redo`: the transaction it applied. */
export function undoOrRedo(undoOrRedoTool: "undo" | "redo", projectDirectory: string, author: ProjectTransactionAuthor): Effect.Effect<ProjectTransaction, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(undoOrRedoTool, { project_directory: projectDirectory, author: authorOnTheWire(author) }, (answered) =>
    projectTransactionFromAToolResult(undoOrRedoTool, answered),
  );
}

/** The pending change `change` of the project in `projectDirectory` settled by `author` through the runtime's `accept_change`, `undo_change` or `put_back_change_values`: the transaction it applied. */
export function settleThePendingChange(projectDirectory: string, change: string, settling: PendingChangeSettling, author: ProjectTransactionAuthor): Effect.Effect<ProjectTransaction, RuntimeControlFailure, RuntimeControl> {
  const named = { project_directory: projectDirectory, change, author: authorOnTheWire(author) };
  switch (settling.kind) {
    case "accept":
      return controlOperationReadWith("accept_change", named, (answered) => projectTransactionFromAToolResult("accept_change", answered));
    case "undo":
      return controlOperationReadWith("undo_change", named, (answered) => projectTransactionFromAToolResult("undo_change", answered));
    case "put_values_back":
      return controlOperationReadWith("put_back_change_values", { ...named, values: settling.values }, (answered) => projectTransactionFromAToolResult("put_back_change_values", answered));
  }
}

/** The asset `asset` of the project in `projectDirectory` put at `toPath`, renamed, moved to another folder or both, through the runtime's `relocate_asset`, one transaction recorded under `author`: the asset at its new path. */
export function relocateAsset(projectDirectory: string, asset: string, toPath: string, author: ProjectTransactionAuthor): Effect.Effect<ProjectAssetAtItsPath, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("relocate_asset", { project_directory: projectDirectory, asset, to_path: toPath, author: authorOnTheWire(author) }, (answered) =>
    assetAtItsPathFromTheToolResult("relocate_asset", answered),
  );
}

/** The asset `asset` of the project in `projectDirectory` no longer tracked through the runtime's `delete_asset`, its file and sidecar leaving the project, one transaction recorded under `author`: the asset as it was. */
export function deleteAsset(projectDirectory: string, asset: string, author: ProjectTransactionAuthor): Effect.Effect<ProjectAssetAtItsPath, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("delete_asset", { project_directory: projectDirectory, asset, author: authorOnTheWire(author) }, (answered) => assetAtItsPathFromTheToolResult("delete_asset", answered));
}

/** The node type `nodeType` filed under `group`, a `/`-separated path, in the project in `projectDirectory` through the runtime's `set_node_type_group`, or with `null` put back where an import or its author files it, one transaction recorded under `author`. */
export function setNodeTypeGroup(projectDirectory: string, nodeType: string, group: string | null, author: ProjectTransactionAuthor): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("set_node_type_group", { project_directory: projectDirectory, node_type: nodeType, group, author: authorOnTheWire(author) })).pipe(Effect.asVoid);
}

/** The preview picture of the asset `asset` of the project in `projectDirectory`, an image's own or a video's poster frame, from the runtime's `read_asset_preview`. */
export function readAssetPreview(projectDirectory: string, asset: string): Effect.Effect<AssetPreviewPictureTheRuntimeRead, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("read_asset_preview", { project_directory: projectDirectory, asset }, (answered) => assetPreviewPictureFromTheReadAssetPreviewToolResult(asset, answered));
}

/** Every comp of each project the runtime holds open, from its `list_open_projects` and each project's `list_comps`; a project whose comps were not read is listed as itself. */
export function listComps(): Effect.Effect<ListedComp[], RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_open_projects", {}, listedProjectsFromTheListOpenProjectsToolResult).pipe(
    Effect.flatMap((listedProjects) =>
      Effect.forEach(listedProjects, (listedProject) =>
        listedProject.location === null
          ? Effect.succeed([theProjectListedAsItsOwnEntry(listedProject)])
          : controlOperationReadWith("list_comps", { project_directory: listedProject.location.project_directory }, (answered) => listedCompsOfTheProject(listedProject, answered)).pipe(
              Effect.orElseSucceed(() => [theProjectListedAsItsOwnEntry(listedProject)]),
            ),
      ),
    ),
    Effect.map((listedCompsOfEachProject) => listedCompsOfEachProject.flat()),
  );
}

/** The comp asset kept in each graph document of the project in `projectDirectory`, by the document's path in it, from the runtime's `list_comps`. */
export function compAssetsByDocumentPath(projectDirectory: string): Effect.Effect<ReadonlyMap<string, string>, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("list_comps", { project_directory: projectDirectory })).pipe(Effect.map(({ comps }) => new Map(comps.map((comp) => [comp.path, comp.asset]))));
}

/** The comps the imported project copied into `importFolder` brings, from the runtime's `list_comps`. */
export function listTheCompsOfAnImport(importFolder: string): Effect.Effect<CompOfAnImportedProject[], RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_comps", { project_directory: importFolder }, compsOfAnImportFromTheListCompsToolResult);
}

/** The project in `projectDirectory` as its card shows it, from the runtime's `list_assets`: its name, description, last edit and cover. */
export function summarizeTheProject(projectDirectory: string): Effect.Effect<ProjectSummaryTheRuntimeServes, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("list_assets", { project_directory: projectDirectory }, projectSummaryFromTheListAssetsToolResult);
}

/** The bytes of the file `filePath`, `/`-separated in the project in `projectDirectory`, from the runtime's `read_project_file`. */
export function readProjectFile(projectDirectory: string, filePath: string): Effect.Effect<Buffer, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("read_project_file", { project_directory: projectDirectory, path: filePath }, projectFileBytesFromTheReadProjectFileToolResult);
}

/** `text` written whole to `filePath`, `/`-separated in the project in `projectDirectory`, through the runtime's `write_project_file`: one transaction on its history by `author`, keyed by `idempotencyKey`. */
export function writeProjectFile(
  projectDirectory: string,
  filePath: string,
  text: string,
  author: ProjectTransactionAuthor,
  idempotencyKey: string,
): Effect.Effect<ProjectFileWriteRecorded, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "write_project_file",
    { project_directory: projectDirectory, path: filePath, content: text, author: authorOnTheWire(author), idempotency_key: idempotencyKey },
    projectFileWriteFromTheWriteProjectFileToolResult,
  );
}

/** A new node file at `filePath`, `/`-separated in the project in `projectDirectory`, from the runtime's node template for `startingPoint` through its `create_node_file`: one transaction on its history by `author`, keyed by `idempotencyKey`. */
export function createNodeFile(projectDirectory: string, filePath: string, startingPoint: NodeFileStartingPoint, author: ProjectTransactionAuthor, idempotencyKey: string): Effect.Effect<NodeFileCreationRecorded, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "create_node_file",
    { project_directory: projectDirectory, path: filePath, starting_point: startingPoint, author: authorOnTheWire(author), idempotency_key: idempotencyKey },
    nodeFileCreationFromTheCreateNodeFileToolResult,
  );
}

/** The project in `projectDirectory` named `name` through the runtime's `rename_project`, one transaction on its history: how people see it after. */
export function renameProject(projectDirectory: string, name: string): Effect.Effect<ProjectSettingsAfterTheTransaction, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("rename_project", { project_directory: projectDirectory, name }, (answered) => projectSettingsFromTheToolResult("rename_project", answered));
}

/** The project in `projectDirectory` described as `description` through the runtime's `set_project_description`, one transaction on its history; `null` clears it. */
export function setProjectDescription(projectDirectory: string, description: string | null): Effect.Effect<ProjectSettingsAfterTheTransaction, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("set_project_description", { project_directory: projectDirectory, description }, (answered) =>
    projectSettingsFromTheToolResult("set_project_description", answered),
  );
}

/** The project in `projectDirectory` shown by the media asset `cover`, a UUID it holds, through the runtime's `set_project_cover`, one transaction on its history; `null` clears it. */
export function setProjectCover(projectDirectory: string, cover: string | null): Effect.Effect<ProjectSettingsAfterTheTransaction, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("set_project_cover", { project_directory: projectDirectory, cover }, (answered) => projectSettingsFromTheToolResult("set_project_cover", answered));
}

/**
 * The file at `source`, an absolute path on this machine, copied into the project in `projectDirectory` as an asset through the runtime's `import_asset`, at
 * `assetPath` or, for `null`, in its kind's folder under its own name numbered past a name already taken, recorded under `author` or, for `null`, the runtime's own.
 */
export function importAsset(projectDirectory: string, source: string, assetPath: string | null, author: ProjectTransactionAuthor | null): Effect.Effect<ProjectAssetAtItsPath, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith(
    "import_asset",
    { project_directory: projectDirectory, source, ...(assetPath === null ? {} : { asset_path: assetPath }), ...(author === null ? {} : { author: authorOnTheWire(author) }) },
    (answered) => assetAtItsPathFromTheToolResult("import_asset", answered),
  );
}

/** The project in `projectDirectory` copied with its history into `into`, a folder that does not exist yet, as a project of its own, through the runtime's `duplicate_project`: the duplicate. */
export function duplicateProject(projectDirectory: string, into: string): Effect.Effect<ProjectTheRuntimeNames, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("duplicate_project", { project_directory: projectDirectory, into }, duplicateFromTheDuplicateProjectToolResult);
}

/** The project in `projectDirectory` copied into `into`, a folder that does not exist yet, with its pending change `change` undone by `author` in the copy and each comp under an asset of its own, through the runtime's `duplicate_project_before_change`. */
export function duplicateProjectBeforeAChange(projectDirectory: string, change: string, into: string, author: ProjectTransactionAuthor): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("duplicate_project_before_change", { project_directory: projectDirectory, change, into, author: authorOnTheWire(author) })).pipe(Effect.asVoid);
}

/** A project made in `projectDirectory`, a folder that does not exist yet, from `source`, an absolute `.zip` of one, through the runtime's `import_project`, which runs nothing: the project it made. */
export function importProject(source: string, projectDirectory: string): Effect.Effect<ProjectTheRuntimeNames, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("import_project", { source, project_directory: projectDirectory }, projectFromTheImportProjectToolResult);
}

/** The deletion of the project in `projectDirectory` queued through the runtime's `delete_project`, its projects unloaded and forgotten, then its folder moved to the Trash: the id of the action it queued. */
export function deleteProject(projectDirectory: string): Effect.Effect<string, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("delete_project", { project_directory: projectDirectory }, (answered) => queuedProjectActionFromTheToolResult("delete_project", answered));
}

/** A new project's creation and open queued through the runtime's `create_project`, in `projectDirectory`, a folder that does not exist yet, or with `null` in a folder the runtime draws under `~/projects`. */
export function createProject(projectDirectory: string | null): Effect.Effect<ProjectCreationQueued, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("create_project", projectDirectory === null ? {} : { project_directory: projectDirectory }, projectCreationQueuedFromTheCreateProjectToolResult);
}

/** How the running runtime describes itself through `describe_runtime`: its version, build, uptime and own log folder. */
export function describeRuntime(): Effect.Effect<RuntimeDescription, RuntimeControlFailure, RuntimeControl> {
  return RuntimeControl.use((runtimeControl) => runtimeControl.call("describe_runtime", {})).pipe(
    Effect.map((described) => ({
      version: described.version,
      build_id: described.build_id,
      up_for_ms: Number(described.up_for_ms),
      runtime_log_directory: described.runtime_log_directory ?? null,
      ...(described.tato_studio_camera === undefined ? {} : { tato_studio_camera: described.tato_studio_camera }),
    })),
  );
}

/** Whether the runtime is up: it answers `GET /health` with `200 ok`; another status is refused in the runtime's own words, and another body is not the contract's answer. */
export function checkTheRuntimesHealth(): Effect.Effect<void, RuntimeControlFailure, RuntimeControl> {
  return restReadWith("/health", "the health answer", (body) => (body.trim() === "ok" ? succeeded(undefined) : failedWith(`the runtime answered /health with: ${body.trim()}`)));
}

/** The close of the open project in `projectDirectory` queued through the runtime's `close_project`, which ends and unloads every project of it: the id of the action it queued. */
export function closeProject(projectDirectory: string): Effect.Effect<string, RuntimeControlFailure, RuntimeControl> {
  return controlOperationReadWith("close_project", { project_directory: projectDirectory }, (answered) => queuedProjectActionFromTheToolResult("close_project", answered));
}
