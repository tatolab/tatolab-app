// The wire between the window and the Electron main process: the commands the window invokes,
// under their snake_case names, the event each status change arrives on, and how a
// command answers.

import type {
  BeatAsAPresenterFindsIt,
  ChosenProjectFolder,
  NewProjectDefaults,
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
  JsonValue,
  DependencySourceKind,
  MarketplaceImport,
  MarketplaceImportProgressed,
  ProjectDependency,
  WorkspaceDependency,
  WorkspaceDependencyUpdate,
  OpenProjectReading,
  PackageCatalogReading,
  PoppedOutView,
  PortViewerEvent,
  PortViewerImageFrameFacts,
  PortViewerPictureDescription,
  PortViewerPresentation,
  PortViewerTargetThroughADisplayView,
  RecentProject,
  ProjectCreationQueued,
  CompAssetCreated,
  PythonLanguageServerEvent,
  ProjectLogNarrowing,
  ProjectLogRecordsPage,
  FinishedPicturesReading,
  LivePerformanceReading,
  PastHourAsked,
  ProjectPastHour,
  ProjectTick,
  ProjectTickAsked,
  ProjectLogRecordsPushed,
  ProjectActionQueued,
  ProjectTransaction,
  ProjectGraphTransactionTheRuntimeAnswered,
  LinkCandidatesCheckResult,
  PendingChangeSettling,
  ProjectBeforeAChange,
  ProjectTransactionAuthor,
  ProjectTransactionsReading,
  RuntimeDescription,
  ProjectActionCancelAnswer,
  ProjectActionFollowed,
  CompGraph,
  CompGraphInputValueChange,
  CompGraphInputValueRead,
  InputValueComesFrom,
  CompProjectFolderChosenFor,
  TatolabAppUpdateAnnouncementKind,
  TatolabAppUpdateAnnouncementAnswer,
  StudioWarningKind,
  TatolabAppUpdateChannel,
  TatolabStatus,
  ProjectFileRead,
  ProjectFileSaved,
  NodeFileCreated,
  ProjectFileChecked,
  ProjectFolderChosenFor,
  ProjectArchiveChosenToImport,
  ListedStudioView,
  ProjectFiles,
  SystemMenuBarMenu,
} from "./tatolab_backend_contract.js";
import type { ProjectGraphTransactionSentByTheWindow } from "./transact_in_the_open_project_arguments.js";
import type { LinkCandidatesAskedByTheWindow } from "./check_link_candidates_in_the_open_project_arguments.js";
import type { NodeFileStartingPoint } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { ListedNodeUiElement } from "@tatolab/tato-app-view-sdk/node_ui_host";

/** The scheme the Electron app serves its window's page under: a page on it with no bridge is the app's window whose preload did not load. */
export const TATOLAB_WINDOW_PAGE_SCHEME = "tatolab-app";

/** The host of the window page's origin, which core views' pages and project views' files are served on too. */
export const TATOLAB_WINDOW_PAGE_HOST = "app";

/** Every command the window invokes, each an IPC channel the main process handles. */
export const TATOLAB_COMMAND_NAMES = [
  "get_tatolab_status",
  "link_command_line_tool",
  "quit_tatolab_app",
  "read_project_log_records",
  "describe_comp_graph",
  "read_node_contents",
  "list_node_types",
  "list_audio_capture_devices",
  "list_video_capture_devices",
  "list_performance_recordings",
  "start_a_performance_recording_of_the_open_project",
  "change_a_performance_recording",
  "export_a_performance_recording",
  "read_a_stretch_of_a_performance_recording",
  "read_the_pictures_of_a_performance_recording",
  "read_a_block_of_a_performance_recording",
  "read_the_totals_of_a_performance_recording",
  "read_the_log_lines_of_a_performance_recording",
  "read_the_late_pictures_of_a_performance_recording",
  "read_the_meshes_of_a_performance_recording",
  "read_the_shader_numbers_of_a_performance_recording",
  "find_a_block_of_a_performance_recording",
  "compare_two_performance_recordings",
  "export_a_table_comparing_performance_recordings",
  "follow_performance_recordings",
  "stop_following_performance_recordings",
  "follow_live_performance",
  "stop_following_live_performance",
  "follow_finished_pictures",
  "stop_following_finished_pictures",
  "read_a_project_tick",
  "read_the_past_hour",
  "describe_node_types",
  "list_project_assets",
  "import_assets_into_the_open_project",
  "relocate_asset_in_the_open_project",
  "read_asset_preview_of_the_open_project",
  "delete_asset_from_the_open_project",
  "set_node_type_group_in_the_open_project",
  "set_open_project_time_held",
  "list_color_spaces_of_the_open_project",
  "list_external_controls_of_the_open_project",
  "learn_an_external_control",
  "change_the_external_controls_of_the_open_project",
  "report_a_key_to_the_open_project",
  "set_remote_events_of_the_open_project",
  "choose_ocio_file_of_the_open_project",
  "set_ocio_of_the_open_project",
  "check_for_tatolab_app_updates",
  "take_the_newer_tatolab_app_version",
  "answer_the_app_update_announcement",
  "remove_project",
  "rename_comp",
  "create_comp_in_the_open_project",
  "delete_comp",
  "open_comp_project_folder",
  "open_terminal_at_comp_project",
  "open_project_log_folder",
  "choose_comp_project_folder",
  "read_new_project_defaults",
  "choose_new_project_location",
  "create_new_project",
  "create_comp_project",
  "open_comp_project",
  "reload_project",
  "describe_project_action",
  "cancel_project_action",
  "describe_runtime",
  "restart_runtime",
  "open_runtime_log_folder",
  "set_project_failure_notifications",
  "set_developer_mode",
  "set_tatolab_app_update_channel",
  "dismiss_the_studio_warning_dialog",
  "open_where_tato_studio_camera_is_allowed",
  "set_open_tatolab_at_login",
  "choose_project_folder",
  "read_open_project",
  "read_recent_projects",
  "open_recent_project",
  "update_and_open_recent_project",
  "rename_recent_project",
  "duplicate_recent_project",
  "remove_recent_project",
  "delete_recent_project",
  "choose_project_archive_to_import",
  "read_recent_project_cover",
  "set_recent_project_description",
  "choose_project_cover_image",
  "set_recent_project_cover",
  "import_project_archive",
  "show_projects_window",
  "pop_out_view",
  "read_popped_out_view",
  "open_module_manager_window",
  "read_module_manager_workspace",
  "read_module_manager_section_last_asked",
  "read_package_catalog",
  "list_workspace_dependencies",
  "choose_dependency_source",
  "add_dependency_to_the_workspace",
  "update_workspace_dependency",
  "import_from_the_marketplace",
  "cancel_marketplace_import",
  "remove_workspace_dependency",
  "clone_marketplace_sample",
  "read_project_file",
  "save_project_file",
  "create_node_file",
  "check_project_file",
  "list_project_files",
  "list_studio_views_of_the_open_project",
  "list_node_ui_elements",
  "read_open_project_transactions",
  "undo_in_the_open_project",
  "transact_in_the_open_project",
  "check_link_candidates_in_the_open_project",
  "read_the_person_editing_in_studio",
  "redo_in_the_open_project",
  "settle_the_pending_change_of_the_open_project",
  "show_the_open_project_before_a_change",
  "stop_showing_the_open_project_before_a_change",
  "start_python_language_server",
  "send_to_python_language_server",
  "stop_python_language_server",
  "open_port_viewer",
  "close_port_viewer",
  "port_viewer_picture_pixels_taken",
  "port_viewers_window_on_screen",
  "report_port_viewer_presentation",
  "follow_comp_graph_changes",
  "stop_following_comp_graph_changes",
  "follow_project_log_records",
  "stop_following_project_log_records",
  "show_menus_in_the_system_menu_bar",
] as const;

/**
 * One command the window invokes. Arguments: `set_project_failure_notifications`, `set_developer_mode` and `set_open_tatolab_at_login` `{ enabled }`, `set_tatolab_app_update_channel` `{ channel }`, `read_project_log_records` `{ project_directory, project, action, after, until }`, `follow_project_log_records` and `stop_following_project_log_records` `{ project_directory }`,
 * `remove_project` and `list_node_types` `{ project_directory }`, `reload_project` `{ project_directory, from_scratch }`, `describe_node_types` `{ project_directory, node_types }`, `describe_comp_graph`, `open_comp_project_folder`, `open_terminal_at_comp_project` and `open_project_log_folder` `{ project }`, `rename_comp` `{ project, display_name }`, `delete_comp` `{ project }`, `create_comp_in_the_open_project` `{ display_name }`,
 * `choose_comp_project_folder` `{ chosen_for }`, `create_comp_project` and `open_comp_project` `{ folder }`, `describe_project_action` and `cancel_project_action` `{ action }`,
 * `choose_project_folder` `{ chosen_for }`, `update_and_open_recent_project` `{ folder, remove_unrecorded_import_folders }`, `open_recent_project`, `duplicate_recent_project`, `remove_recent_project` and `delete_recent_project` `{ folder }`, `rename_recent_project` `{ folder, name }`, `read_recent_project_cover` `{ folder }`, `set_recent_project_description` `{ folder, description }`, `set_recent_project_cover` `{ folder, image }`, `import_project_archive` `{ archive, name, location }`, `choose_new_project_location` `{ starting_at }`, `create_new_project` `{ name, location }`, `pop_out_view` a `PoppedOutView`, `open_module_manager_window` `{ shows, page }`, `list_workspace_dependencies` `{ check_for_newer }`, `choose_dependency_source` `{ source_kind }`, `add_dependency_to_the_workspace` `{ source }`, `update_workspace_dependency` `{ project, overwrite_edited_files }`, `import_from_the_marketplace`, `cancel_marketplace_import` and `clone_marketplace_sample` `{ name }`, `remove_workspace_dependency` `{ project }`, the project file, language server and port viewer commands as their signatures below give, the rest none. A command naming a comp opens the folder the runtime listed for it, or its log folder; one naming a folder
 * acts only on a folder the app handed the window from its folder dialog, `open_recent_project` and the recent-project commands only on one of the recent projects, `import_project_archive` on any absolute `.zip`, which the runtime reads, and `read_project_log_records`, `follow_project_log_records`, `list_node_types`, `describe_node_types`, `remove_project` and `reload_project` only on a project the runtime last listed a project from. `check_for_tatolab_app_updates` checks and, finding a newer Tatolab
 * that installs in place, downloads it; `take_the_newer_tatolab_app_version` restarts into a downloaded one, downloads one a check found, or opens a `.deb`'s download, the person choosing it being the confirmation. `restart_runtime` answers once the app's runtime has been started again; `open_runtime_log_folder` opens the
 * folder the runtime names when the app asks it, never one the window names.
 */
export type TatolabCommandName = (typeof TATOLAB_COMMAND_NAMES)[number];

/** The event each status change, and the status again each time the window is shown, arrives on; it carries a `TatolabStatus`. */
export const TATOLAB_STATUS_CHANGED_EVENT = "tatolab-status-changed";

/** The event the app asks the window to show a project's page on, as a click on that project's failure notification does; it carries a `TatolabCompPageRequest`. */
export const TATOLAB_COMP_PAGE_REQUESTED_EVENT = "tatolab-comp-page-requested";

/** The event each change of the open project arrives on: another folder opened, a change in one of its folders, or the runtime starting to answer; it carries an `OpenProjectReading`. */
export const TATOLAB_OPEN_PROJECT_CHANGED_EVENT = "tatolab-open-project-changed";

/** The event a Module manager window already open is asked on to show a section, as File › Marketplace… or Modules… brings it forward; it carries a `ModuleManagerSectionAsked`. */
export const TATOLAB_MODULE_MANAGER_SECTION_ASKED_EVENT = "tatolab-module-manager-section-asked";

/** The event a studio window is told on that its project is closing as the window closes, and why it did not when the runtime refused; it carries a `ProjectClosing`. */
export const TATOLAB_PROJECT_CLOSING_EVENT = "tatolab-project-closing";

/** The event each stage of a Marketplace package's add, and its download's bytes, arrive on in the window that asked for it; it carries a `MarketplaceImportProgressed`. */
export const TATOLAB_MARKETPLACE_IMPORT_PROGRESSED_EVENT = "tatolab-marketplace-import-progressed";

/** The event each new reading of a studio window's project's change feed arrives on: a transaction applied, or the feed lost or followed again; it carries a `ProjectTransactionsReading`. */
export const TATOLAB_PROJECT_TRANSACTIONS_CHANGED_EVENT = "tatolab-project-transactions-changed";

/** The event a studio window is told on that a file of its project may have changed; it carries nothing. */
export const TATOLAB_PROJECT_FILES_CHANGED_EVENT = "tatolab-project-files-changed";

/** The event a studio window is told on that the node types its project offers changed, as the runtime announces each added, removed or updated, or may have gone untold; it carries nothing. */
export const TATOLAB_PROJECT_NODE_TYPES_CHANGED_EVENT = "tatolab-project-node-types-changed";

/** The event each message a Python language server sends, and each server's end, arrives on; it carries a `PythonLanguageServerEvent`. */
export const TATOLAB_PYTHON_LANGUAGE_SERVER_EVENT = "tatolab-python-language-server-event";

/** The event each port viewer's messages, its CPU-read Image frames, its reopening and its end arrive on; it carries a `PortViewerEvent`. Its shared-texture Image frames arrive through Electron's `sharedTexture` receiver instead. */
export const TATOLAB_PORT_VIEWER_EVENT = "tatolab-port-viewer-event";

/** The event each change the runtime pushes to the graph of a project the window follows arrives on, and a change it may have missed, so the window reads that graph again; it carries a `CompGraphChanged`. */
export const TATOLAB_COMP_GRAPH_CHANGED_EVENT = "tatolab-comp-graph-changed";

/** The event what a project the window follows did in each second arrives on; it carries a `LivePerformanceMeasuredOfAProject`. */
export const TATOLAB_LIVE_PERFORMANCE_MEASURED_EVENT = "tatolab-live-performance-measured";

/** The event when a node the window follows finished each picture arrives on; it carries a `PicturesFinishedByANode`. */
export const TATOLAB_PICTURES_FINISHED_EVENT = "tatolab-pictures-finished";

/** The event the records the runtime pushes of the log of a project the window follows arrive on, or a nudge to read that log on from its cursor; it carries a `ProjectLogRecordsWritten`. */
export const TATOLAB_PROJECT_LOG_RECORDS_WRITTEN_EVENT = "tatolab-project-log-records-written";

/** The event a window following the performance recordings is told on that they changed, or may have untold, so it lists them again; it carries nothing. */
export const TATOLAB_PERFORMANCE_RECORDINGS_CHANGED_EVENT = "tatolab-performance-recordings-changed";

/** The event the system menu bar sends the window an entry the person chose on, from the menus that window last showed there; it carries a `SystemMenuBarEntryChosen`. */
export const TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT = "tatolab-system-menu-bar-entry-chosen";

/** What `tatolab-system-menu-bar-entry-chosen` carries: the `entry_id` of the entry chosen. */
export interface SystemMenuBarEntryChosen {
  entry_id: string;
}

/** Whether an event's payload is a `SystemMenuBarEntryChosen`. */
export function isASystemMenuBarEntryChosen(eventPayload: unknown): eventPayload is SystemMenuBarEntryChosen {
  return typeof eventPayload === "object" && eventPayload !== null && "entry_id" in eventPayload && typeof eventPayload.entry_id === "string";
}

/** The notice the window sends the main process once it has drawn its first status, carrying nothing; the window first goes on screen on it. */
export const TATOLAB_WINDOW_DREW_ITS_FIRST_STATUS_NOTICE = "tatolab-window-drew-its-first-status";

/** The part of a WebCodecs `VideoFrame` the contract names, since the main process's build has no DOM; the window narrows it with `instanceof VideoFrame`. */
export interface PortViewerVideoFrame {
  readonly codedWidth: number;
  readonly codedHeight: number;
  close(): void;
}

/** Whether `value` is a `PortViewerPictureDescription`, its color space read by what it names. */
function isAPortViewerPictureDescription(value: unknown): value is PortViewerPictureDescription {
  if (typeof value !== "object" || value === null || !("color_space" in value) || !("holds_8_bit_channels" in value) || !("shown_through" in value)) return false;
  const { color_space: colorSpace, holds_8_bit_channels: holds8BitChannels, shown_through: shownThrough } = value;
  if (holds8BitChannels !== null && typeof holds8BitChannels !== "boolean") return false;
  if (shownThrough !== "stored_values" && shownThrough !== "srgb_display_encoding" && shownThrough !== "display_view") return false;
  if (typeof colorSpace !== "object" || colorSpace === null || !("names" in colorSpace)) return false;
  if (colorSpace.names === "no_color_space") return true;
  if (colorSpace.names === "an_unknown_color_space") return "id" in colorSpace && typeof colorSpace.id === "number";
  return (
    colorSpace.names === "a_color_space" &&
    "name" in colorSpace &&
    typeof colorSpace.name === "string" &&
    "encoding" in colorSpace &&
    (colorSpace.encoding === null || typeof colorSpace.encoding === "string")
  );
}

/** Whether a shared texture's companion argument is a `PortViewerImageFrameFacts`. */
export function isPortViewerImageFrameFacts(companionArgument: unknown): companionArgument is PortViewerImageFrameFacts {
  return (
    typeof companionArgument === "object" &&
    companionArgument !== null &&
    "port_viewer" in companionArgument &&
    typeof companionArgument.port_viewer === "string" &&
    "format_wire_name" in companionArgument &&
    typeof companionArgument.format_wire_name === "string" &&
    "picture" in companionArgument &&
    isAPortViewerPictureDescription(companionArgument.picture) &&
    "skipped_since_last_read" in companionArgument &&
    typeof companionArgument.skipped_since_last_read === "number"
  );
}

/** What `tatolab-comp-page-requested` carries: the id of the project whose page to show. */
export interface TatolabCompPageRequest {
  comp: string;
}

/** What `tatolab-comp-graph-changed` carries: the project, by project id, whose graph changed, and the change of what one of its inputs reads, or `null` when the window reads that graph again. */
export interface CompGraphChanged {
  comp: string;
  input_value_changed: CompGraphInputValueChange | null;
}

/** What `tatolab-live-performance-measured` carries: the project, by the directory the window followed it as, and what it did or why it is not measured. */
export interface LivePerformanceMeasuredOfAProject {
  project_directory: string;
  reading: LivePerformanceReading;
}

/** Whether an event's payload is a `LivePerformanceMeasuredOfAProject`; the main process checked the reading against the runtime's contract. */
export function isALivePerformanceMeasuredOfAProject(eventPayload: unknown): eventPayload is LivePerformanceMeasuredOfAProject {
  return typeof eventPayload === "object" && eventPayload !== null && "project_directory" in eventPayload && typeof eventPayload.project_directory === "string" && "reading" in eventPayload && typeof eventPayload.reading === "object" && eventPayload.reading !== null;
}

/** What `tatolab-pictures-finished` carries: the project, by the directory the window followed it as, the node by its id in its graph, and the pictures it finished or why they are not told. */
export interface PicturesFinishedByANode {
  project_directory: string;
  node: string;
  reading: FinishedPicturesReading;
}

/** Whether an event's payload is a `PicturesFinishedByANode`; the main process checked the reading against the runtime's contract. */
export function isPicturesFinishedByANode(eventPayload: unknown): eventPayload is PicturesFinishedByANode {
  return (
    typeof eventPayload === "object" &&
    eventPayload !== null &&
    "project_directory" in eventPayload &&
    typeof eventPayload.project_directory === "string" &&
    "node" in eventPayload &&
    typeof eventPayload.node === "string" &&
    "reading" in eventPayload &&
    typeof eventPayload.reading === "object" &&
    eventPayload.reading !== null
  );
}

/** What `tatolab-project-log-records-written` carries: the project, by the directory the window followed it as, and the records the runtime pushed of its log, or `null` when the window reads that log on from its cursor. */
export interface ProjectLogRecordsWritten {
  project_directory: string;
  pushed: ProjectLogRecordsPushed | null;
}

/** Whether an event's payload is a `ProjectLogRecordsWritten`. */
export function isAProjectLogRecordsWritten(eventPayload: unknown): eventPayload is ProjectLogRecordsWritten {
  return (
    typeof eventPayload === "object" &&
    eventPayload !== null &&
    "project_directory" in eventPayload &&
    typeof eventPayload.project_directory === "string" &&
    "pushed" in eventPayload &&
    (eventPayload.pushed === null || isAProjectLogRecordsPushed(eventPayload.pushed))
  );
}

function isAProjectLogRecordsPushed(pushed: unknown): pushed is ProjectLogRecordsPushed {
  return (
    typeof pushed === "object" &&
    pushed !== null &&
    "records" in pushed &&
    Array.isArray(pushed.records) &&
    "after" in pushed &&
    typeof pushed.after === "string" &&
    "next_after" in pushed &&
    typeof pushed.next_after === "string" &&
    "records_no_longer_held" in pushed &&
    typeof pushed.records_no_longer_held === "boolean"
  );
}

/** Whether an event's payload is a `CompGraphChanged`. */
export function isACompGraphChanged(eventPayload: unknown): eventPayload is CompGraphChanged {
  return (
    typeof eventPayload === "object" &&
    eventPayload !== null &&
    "comp" in eventPayload &&
    typeof eventPayload.comp === "string" &&
    "input_value_changed" in eventPayload &&
    (eventPayload.input_value_changed === null || isACompGraphInputValueChange(eventPayload.input_value_changed))
  );
}

function isACompGraphInputValueChange(change: unknown): change is CompGraphInputValueChange {
  return (
    typeof change === "object" &&
    change !== null &&
    "node" in change &&
    typeof change.node === "string" &&
    "input" in change &&
    typeof change.input === "string" &&
    "member" in change &&
    (change.member === null || typeof change.member === "string") &&
    "value_read" in change &&
    isACompGraphInputValueRead(change.value_read)
  );
}

function isACompGraphInputValueRead(valueRead: unknown): valueRead is CompGraphInputValueRead {
  if (typeof valueRead !== "object" || valueRead === null || !("value" in valueRead) || !("comes_from" in valueRead)) return false;
  const comesFrom = valueRead.comes_from;
  return comesFrom === null || INPUT_VALUE_SOURCES.some((source) => source === comesFrom);
}

const INPUT_VALUE_SOURCES: readonly InputValueComesFrom[] = ["live", "saved", "default", "wire"];

/** Whether an event's payload is a `TatolabCompPageRequest`. */
export function isATatolabCompPageRequest(eventPayload: unknown): eventPayload is TatolabCompPageRequest {
  return typeof eventPayload === "object" && eventPayload !== null && "comp" in eventPayload && typeof eventPayload.comp === "string";
}

/** The sections of the Modules and Marketplace window: the modules added to this project, and the catalog's packages and samples. */
export const MODULES_SHOWN = ["added_to_this_project", "marketplace"] as const;

/** One section of the Modules and Marketplace window. */
export type ModulesShown = (typeof MODULES_SHOWN)[number];

/** Whether a value is a `ModulesShown`. */
export function isModulesShown(value: unknown): value is ModulesShown {
  return MODULES_SHOWN.some((modulesShown) => modulesShown === value);
}

/** What `open_module_manager_window` takes, and what `tatolab-module-manager-section-asked` carries: the section the Module manager window shows, and the page of one of its entries it opens on. */
export interface ModuleManagerSectionAsked {
  shows: ModulesShown;
  /** The catalog's name of the Marketplace entry whose page it opens on; `null` for the section's list. */
  page: string | null;
}

/** Whether a command's arguments or an event's payload is a `ModuleManagerSectionAsked`. */
export function isAModuleManagerSectionAsked(value: unknown): value is ModuleManagerSectionAsked {
  if (typeof value !== "object" || value === null || !("shows" in value) || !isModulesShown(value.shows)) return false;
  return "page" in value && (value.page === null || typeof value.page === "string");
}

/** What `tatolab-project-closing` carries: the window's project closing as its window closes, or the runtime's refusal to close it, the window then staying open. */
export type ProjectClosing = { kind: "closing" } | { kind: "refused"; because: string };

/** Whether an event's payload is a `ProjectClosing`. */
export function isAProjectClosing(value: unknown): value is ProjectClosing {
  if (typeof value !== "object" || value === null || !("kind" in value)) return false;
  return value.kind === "closing" || (value.kind === "refused" && "because" in value && typeof value.because === "string");
}

/** What a command answers: its answer (`null` for a command that answers nothing), or a refusal in words, which the window shows as it is. A command never answers with a thrown error. */
export type TatolabCommandAnswer = { ok: true; value: unknown } | { ok: false; refusal: string };

type EveryCommandHasASignature<CommandSignatures extends Record<TatolabCommandName, { commandArguments: unknown; answer: unknown }>> = CommandSignatures;

/** Each command's arguments and answer, as the window sends and reads them. */
export type TatolabCommandSignatures = EveryCommandHasASignature<{
  get_tatolab_status: { commandArguments: undefined; answer: TatolabStatus };
  /** Links `~/.local/bin/tatolab` to the CLI the app carries; refused in words when something else holds the name or the build offers none. */
  link_command_line_tool: { commandArguments: undefined; answer: null };
  quit_tatolab_app: { commandArguments: undefined; answer: null };
  /** `project` and `action` narrow the read, `null` for no narrowing; `after` is the `next_after` of the page before, `null` for the oldest record held; `until` a cursor the read stops at, `null` for none. */
  read_project_log_records: { commandArguments: { project_directory: string; after: string | null; until: string | null } & ProjectLogNarrowing; answer: ProjectLogRecordsPage };
  /** Each node of the graph without the rows of what it holds, which `read_node_contents` reads; its `contents_held` names their revision. */
  describe_comp_graph: { commandArguments: { comp: string }; answer: CompGraph };
  /** What the node `node` holds inside it, by its id in the graph of the open project `project_id`. */
  read_node_contents: { commandArguments: { project_id: string; node: string }; answer: ReadNodeContentsToolResult };
  list_node_types: { commandArguments: { project_directory: string }; answer: ListNodeTypesToolResult };
  /** The machine's audio inputs and the monitors of its outputs, the runtime's `list_audio_capture_devices` answer as the contract types it; refused in the runtime's own words. */
  list_audio_capture_devices: { commandArguments: undefined; answer: ListAudioCaptureDevicesToolResult };
  /** The machine's cameras, the runtime's `list_video_capture_devices` answer as the contract types it; refused in the runtime's own words. */
  list_video_capture_devices: { commandArguments: undefined; answer: ListVideoCaptureDevicesToolResult };
  /** Every performance recording the runtime holds, the latest first, the runtime's `list_recordings` answer as the contract types it; refused in Studio's words for a runtime from before it recorded, else in the runtime's own. */
  list_performance_recordings: { commandArguments: undefined; answer: ListRecordingsToolResult };
  /** From a studio window or a popped-out view only: starts recording the performance of the window's project; refused in the runtime's own words. */
  start_a_performance_recording_of_the_open_project: { commandArguments: WhatARecordingCounts; answer: null };
  /** `recording` a recording's id; stops, renames, keeps or deletes it, refused in the runtime's own words. */
  change_a_performance_recording: { commandArguments: { recording: string; change: PerformanceRecordingChange }; answer: null };
  /** `recording` a recording's id; copies it to a file the person chooses in the desktop's save dialog, opened on `suggested_name`, answering `null` when they cancel. */
  export_a_performance_recording: { commandArguments: { recording: string; suggested_name: string }; answer: PerformanceRecordingExported | null };
  /** `recording` a recording's id; what is on a stretch of it, the runtime's `read_recording_stretch` answer with its numbers as arrays, refused in the runtime's own words. */
  read_a_stretch_of_a_performance_recording: { commandArguments: { recording: string; stretch: PerformanceRecordingStretchAsked }; answer: PerformanceRecordingStretch };
  /** `recording` a recording's id; when the node of `row` finished each picture, the runtime's `read_recording_pictures` answer with its numbers as arrays, refused in the runtime's own words. */
  read_the_pictures_of_a_performance_recording: { commandArguments: { recording: string; row: number | null }; answer: PerformanceRecordingPictures };
  /** `recording` a recording's id; one block of it beside the others of its name, and what ran while it did, the runtime's `read_recorded_block` answer with its numbers as arrays, refused in the runtime's own words. */
  read_a_block_of_a_performance_recording: { commandArguments: { recording: string; block: PerformanceRecordingBlockAsked }; answer: PerformanceRecordingBlock };
  /** `recording` a recording's id; what the time of a part of it went to, the runtime's `total_recorded_blocks` answer, refused in the runtime's own words. */
  read_the_totals_of_a_performance_recording: { commandArguments: { recording: string; part: PerformanceRecordingPart }; answer: PerformanceRecordingTotals };
  /** `recording` a recording's id; the lines of the project's log written on a part of it, the runtime's `list_recorded_log_lines` answer, refused in the runtime's own words. */
  read_the_log_lines_of_a_performance_recording: { commandArguments: { recording: string; part: PerformanceRecordingPart }; answer: PerformanceRecordingLogLines };
  /** The pictures the node of a row in a performance recording, by its id, finished later after the one before than usual, and what ran in each gap. */
  read_the_late_pictures_of_a_performance_recording: { commandArguments: { recording: string; row: number | null }; answer: PerformanceRecordingLatePictures };
  /** `recording` a recording's id; what the graphics card counted of each mesh in each pass, the runtime's `total_recorded_meshes` answer, refused in the runtime's own words. */
  read_the_meshes_of_a_performance_recording: { commandArguments: { recording: string }; answer: PerformanceRecordingMeshes };
  /** `recording` a recording's id; the numbers its pixel shaders told, added up in each pass, the runtime's `total_recorded_shader_numbers` answer, refused in the runtime's own words. */
  read_the_shader_numbers_of_a_performance_recording: { commandArguments: { recording: string }; answer: PerformanceRecordingShaderNumbers };
  /** `recording` a recording's id; one block of it by its name, the runtime's `find_recorded_block` answer, refused in the runtime's own words. */
  find_a_block_of_a_performance_recording: { commandArguments: { recording: string; search: PerformanceRecordingSearch }; answer: FoundInAPerformanceRecording };
  /** `a` and `b` recordings' ids; the two beside each other, the runtime's `compare_recordings` answer, refused in the runtime's own words. */
  compare_two_performance_recordings: { commandArguments: { a: string; b: string }; answer: PerformanceRecordingsCompared };
  /** Writes `table`, comma-separated text of what two recordings compared came to, to a file the person chooses in the desktop's save dialog, opened on `suggested_name`, answering `null` when they cancel. */
  export_a_table_comparing_performance_recordings: { commandArguments: { table: string; suggested_name: string }; answer: PerformanceRecordingExported | null };
  /** Send the window `tatolab-performance-recordings-changed` each time a recording begins, changes or ends, until it stops following. */
  follow_performance_recordings: { commandArguments: undefined; answer: null };
  stop_following_performance_recordings: { commandArguments: undefined; answer: null };
  /** Send the window `tatolab-live-performance-measured` with what the project in `project_directory` did in the last minute, then in each second as it ends, until it stops following. */
  follow_live_performance: { commandArguments: { project_directory: string }; answer: null };
  stop_following_live_performance: { commandArguments: { project_directory: string }; answer: null };
  /** Send the window `tatolab-pictures-finished` with when the node `node`, by its id in its graph, finished each picture of the last minute, then as they come, until it stops following. */
  follow_finished_pictures: { commandArguments: { project_directory: string; node: string }; answer: null };
  stop_following_finished_pictures: { commandArguments: { project_directory: string; node: string }; answer: null };
  /** What every node of the project did in one tick of the last minute, the runtime's `read_project_tick` answer, refused in the runtime's own words. */
  read_a_project_tick: { commandArguments: { project_directory: string; tick: ProjectTickAsked }; answer: ProjectTick };
  /** What some nodes and wires of the project in `project_directory` did over the past hour, and the edits made in it, the runtime's `read_past_hour` and `read_project_changes` answers, refused in the runtime's own words. */
  read_the_past_hour: { commandArguments: { project_directory: string; asked: PastHourAsked }; answer: ProjectPastHour };
  describe_node_types: { commandArguments: { project_directory: string; node_types: readonly string[] }; answer: DescribeNodeTypesToolResult };
  /** `project_directory` the asking window's project, one of its imports, or a project the runtime lists; refused in the runtime's own words. */
  list_project_assets: { commandArguments: { project_directory: string }; answer: ProjectAssetListing };
  check_for_tatolab_app_updates: { commandArguments: undefined; answer: null };
  take_the_newer_tatolab_app_version: { commandArguments: undefined; answer: null };
  /** The `kind` and `version` of the announcement the dialog answered, as the status carried it; an answer to one no longer waiting does nothing. */
  answer_the_app_update_announcement: { commandArguments: { kind: TatolabAppUpdateAnnouncementKind; version: string; answer: TatolabAppUpdateAnnouncementAnswer }; answer: null };
  /** Answers once the runtime has queued the removal of every project it holds from the project; deletes no file. */
  remove_project: { commandArguments: { project_directory: string }; answer: null };
  /** `project` a project's id; answers once the runtime has recorded `display_name` as one transaction by the person editing, refused in its own words. */
  rename_comp: { commandArguments: { comp: string; display_name: string }; answer: null };
  /** From a studio window only: a new, empty project in the window's project shown under `display_name`, its graph document placed in `projects/` under a name no file holds, as one transaction by the person editing; answers its comp asset's UUID, refused in the runtime's own words. */
  create_comp_in_the_open_project: { commandArguments: { display_name: string }; answer: CompAssetCreated };
  /** `project` a project's id; answers once the runtime has deleted its comp asset as one transaction by the person editing, which an undo writes back, refused in its own words. */
  delete_comp: { commandArguments: { comp: string }; answer: null };
  open_comp_project_folder: { commandArguments: { comp: string }; answer: null };
  open_terminal_at_comp_project: { commandArguments: { comp: string }; answer: null };
  open_project_log_folder: { commandArguments: { comp: string }; answer: null };
  /** The chosen folder, absolute with its links resolved; `null` when the person cancels the dialog. */
  choose_comp_project_folder: { commandArguments: { chosen_for: CompProjectFolderChosenFor }; answer: string | null };
  /** `folder` `null` lets the runtime draw one under `~/projects`; answers once the runtime has queued the creation, which the window follows with `describe_project_action`. */
  create_comp_project: { commandArguments: { folder: string | null }; answer: ProjectCreationQueued };
  /** Answers once the runtime has queued the open of the project in the folder, which runs it, and which the window follows with `describe_project_action`. */
  open_comp_project: { commandArguments: { folder: string }; answer: ProjectActionQueued };
  /** Answers once the runtime has queued `reload_project` on a project it lists open, or `open_project` on one it lists closed, which the window follows with `describe_project_action`; `from_scratch` asks the runtime to bring the project to itself from nothing first. */
  reload_project: { commandArguments: { project_directory: string; from_scratch: boolean }; answer: ProjectActionQueued };
  /** The action's description, or the runtime's words that it no longer holds it; refused when the runtime could not be asked. */
  describe_project_action: { commandArguments: { action: string }; answer: ProjectActionFollowed };
  /** Answers once the runtime has dropped the action or begun stopping it, which the listing and `describe_project_action` then show; refused in the runtime's own words, as for a stop past canceling. */
  cancel_project_action: { commandArguments: { action: string }; answer: ProjectActionCancelAnswer };
  describe_runtime: { commandArguments: undefined; answer: RuntimeDescription };
  restart_runtime: { commandArguments: undefined; answer: null };
  open_runtime_log_folder: { commandArguments: undefined; answer: null };
  /** Refused when the choice could not be remembered, though it holds until the app quits. */
  set_project_failure_notifications: { commandArguments: { enabled: boolean }; answer: null };
  /** Refused when the choice could not be remembered, though it holds until the app quits. */
  set_developer_mode: { commandArguments: { enabled: boolean }; answer: null };
  /** Answers once the channel is chosen; its check then runs, and arrives as the status's `app_update`. Refused when the choice could not be remembered, though it holds until the app quits. */
  set_tatolab_app_update_channel: { commandArguments: { channel: TatolabAppUpdateChannel }; answer: null };
  /** Remembers that the warning's dialog was shown, so no window shows it again; refused when that could not be remembered. */
  dismiss_the_studio_warning_dialog: { commandArguments: { kind: StudioWarningKind }; answer: null };
  /** Answers once System Settings is asked to open where the person allows Tato Studio Camera; refused in the desktop's words, or on Linux. */
  open_where_tato_studio_camera_is_allowed: { commandArguments: undefined; answer: null };
  /** Answers once the desktop has; refused in its words, or with why this build does not offer it. */
  set_open_tatolab_at_login: { commandArguments: { enabled: boolean }; answer: null };
  /** `chosen_in_a_file_dialog` opens the app's own file dialog and answers once the person picks or cancels; refused naming why, the choice unchanged. */
  /** The app's folder dialog; the chosen project folder becomes the open project, first among the recent projects. `null` when the person cancels; refused in the dialog's own words. */
  choose_project_folder: { commandArguments: { chosen_for: ProjectFolderChosenFor }; answer: ChosenProjectFolder | null };
  /** Where the New project sheet starts, and the name it suggests. */
  read_new_project_defaults: { commandArguments: undefined; answer: NewProjectDefaults };
  /** The desktop's folder dialog, opened at `starting_at`, for the folder a new project goes in; `null` when the person cancels. */
  choose_new_project_location: { commandArguments: { starting_at: string }; answer: string | null };
  /** `name` a folder name and `location` absolute: `<location>/<name>` is created with the runtime's `create_project` and opens in its own studio window; refused with nothing created for a name that is no folder name or is taken there, and in the runtime's own words. */
  create_new_project: { commandArguments: { name: string; location: string }; answer: ChosenProjectFolder };
  /** The asking window's project as last read from disk; `none_open` for the Projects window. */
  read_open_project: { commandArguments: undefined; answer: OpenProjectReading };
  /** The projects opened before, recent first, for the Projects window. */
  read_recent_projects: { commandArguments: undefined; answer: RecentProject[] };
  /** `folder` one of the recent projects; it opens in its own studio window, or that window comes forward, and it moves first among them. */
  open_recent_project: { commandArguments: { folder: string }; answer: null };
  /** `folder` one of the recent projects, brought to the runtime answering from scratch and then opened as `open_recent_project` opens it; answers once it has, and refused with no window opened in the runtime's own words when the update failed. `remove_unrecorded_import_folders` moves each folder under its `imports/` its file records no import in to the Trash first. */
  update_and_open_recent_project: { commandArguments: { folder: string; remove_unrecorded_import_folders: boolean }; answer: null };
  /** `folder` one of the recent projects, named `name` through the runtime's `rename_project`; its folder keeps its name. Refused for a blank name, and in the runtime's own words. */
  rename_recent_project: { commandArguments: { folder: string; name: string }; answer: null };
  /** `folder` one of the recent projects, duplicated with its history beside it as `<folder> copy` through the runtime's `duplicate_project` and put first among them, unopened; answers the duplicate's folder. */
  duplicate_recent_project: { commandArguments: { folder: string }; answer: string };
  /** `folder` one of the recent projects, deleted through the runtime's `delete_project`, its folder moved to the Trash; answers once the runtime has, its studio window closed and the project forgotten. Refused in the runtime's own words. */
  remove_recent_project: { commandArguments: { folder: string }; answer: null };
  delete_recent_project: { commandArguments: { folder: string }; answer: null };
  /** `folder` one of the recent projects: its chosen cover as a `data:` URL of the image, read through the runtime's `read_project_file`; `null` when it has none a window shows. */
  read_recent_project_cover: { commandArguments: { folder: string }; answer: string | null };
  /** `folder` one of the recent projects, described as `description` through the runtime's `set_project_description`; a blank one clears it. Refused in the runtime's own words. */
  set_recent_project_description: { commandArguments: { folder: string; description: string }; answer: null };
  /** The desktop's open dialog for an image to show a project by, opened at home; `null` when the person cancels. */
  choose_project_cover_image: { commandArguments: undefined; answer: string | null };
  /** `folder` one of the recent projects, shown by `image`, an absolute PNG, JPEG, WebP or GIF the runtime's `import_asset` copies into its `media/`, through `set_project_cover`; `null` shows its plain cover again. Refused in the runtime's own words. */
  set_recent_project_cover: { commandArguments: { folder: string; image: string | null }; answer: null };
  /** The desktop's open dialog for a project `.zip`, and where the Import project sheet starts for it; `null` when the person cancels. */
  choose_project_archive_to_import: { commandArguments: undefined; answer: ProjectArchiveChosenToImport | null };
  /** `archive` an absolute `.zip`, `name` a folder name and `location` absolute: the runtime's `import_project` makes `<location>/<name>` from it, which opens in its own studio window and is put first among the recent projects; refused with nothing made for a name that is no folder name or is taken there, and in the runtime's own words. */
  import_project_archive: { commandArguments: { archive: string; name: string; location: string }; answer: ChosenProjectFolder };
  /** Shows the Projects window and brings it forward. */
  show_projects_window: { commandArguments: undefined; answer: null };
  /** From a studio window only: opens the view in a window of its own, or brings forward the one already popped out with the same view type and pin; it closes with the studio window. */
  pop_out_view: { commandArguments: PoppedOutView; answer: null };
  /** The view the asking window shows when it is a popped-out view; `null` in the Projects and studio windows. */
  read_popped_out_view: { commandArguments: undefined; answer: PoppedOutView | null };
  /** From a studio window only: opens its Module manager window on the section `shows`, its project the workspace, or brings that window forward and has it show `shows`; it closes with the studio window. */
  open_module_manager_window: { commandArguments: ModuleManagerSectionAsked; answer: null };
  /** The asking Module manager window's workspace project as last read from disk; `null` in any other window. Each later reading arrives on `tatolab-open-project-changed`. */
  read_module_manager_workspace: { commandArguments: undefined; answer: OpenProjectReading | null };
  /** The section the asking Module manager window was last asked to show; `null` in any other window. Each later ask arrives on `tatolab-module-manager-section-asked`. */
  read_module_manager_section_last_asked: { commandArguments: undefined; answer: ModuleManagerSectionAsked | null };
  /** The catalog get.tatolab.com serves, fetched afresh, or why it was not read; never refused. */
  read_package_catalog: { commandArguments: undefined; answer: PackageCatalogReading };
  /** From a project's studio window or its Module manager window, never a view popped out of it: the workspace's imports from the runtime's `list_dependencies`, each source read for a newer version with `check_for_newer`; refused in the runtime's own words. */
  list_workspace_dependencies: { commandArguments: { check_for_newer: boolean }; answer: WorkspaceDependency[] };
  /** From a Module manager window only: the desktop's open dialog for a project's folder or a `.zip` of one, as `source_kind` says; `null` when the person cancels. */
  choose_dependency_source: { commandArguments: { source_kind: DependencySourceKind }; answer: string | null };
  /** From a Module manager window only: the runtime's `add_dependency` copies `source`, an absolute folder or `.zip`, into the workspace's `imports/`; refused in the runtime's own words. */
  add_dependency_to_the_workspace: { commandArguments: { source: string }; answer: ProjectDependency };
  /** From a project's studio window or its Module manager window, never a view popped out of it: the runtime's `update_dependency` copies the import `project` again from its source; files edited since its copy are overwritten only with `overwrite_edited_files`. */
  update_workspace_dependency: { commandArguments: { project: string; overwrite_edited_files: boolean }; answer: WorkspaceDependencyUpdate };
  /**
   * From a project's studio window, a view popped out of it, or its Module manager window: the catalog entry `name` downloaded as its
   * `.zip`, checked against the catalog's SHA-256, then imported as `add_dependency_to_the_workspace` imports one, each stage told to
   * the asking window on `tatolab-marketplace-import-progressed`; answers `canceled` where `cancel_marketplace_import` stopped the
   * download, refused in words.
   */
  import_from_the_marketplace: { commandArguments: { name: string }; answer: MarketplaceImport };
  /** The asking window's add of the catalog entry `name` stopped while it downloads, nothing imported; refused once the download is checked or the runtime is adding it, or where none is under way. */
  cancel_marketplace_import: { commandArguments: { name: string }; answer: null };
  /** From a Module manager window only: the import `project`, by the UUID the listing gives it, taken out of the workspace; answers the import removed, refused in the runtime's own words. */
  remove_workspace_dependency: { commandArguments: { project: string }; answer: ProjectDependency };
  /** From a Module manager window only: the catalog's sample `name` downloaded and checked as an import is, then made into a project of its own under `<Documents>/Tato Studio` and opened in its studio window; the workspace is not changed. Refused in words. */
  clone_marketplace_sample: { commandArguments: { name: string }; answer: ChosenProjectFolder };
  /** `file` absolute, inside the open project's folder or a folder import's, links resolved; refused for any other file, or in the filesystem's words. */
  read_project_file: { commandArguments: { file: string }; answer: ProjectFileRead };
  /** Written whole when the file on disk still has `based_on_version` (`null` for a new file), and only inside the open project's own folder; refused with nothing written otherwise. */
  save_project_file: { commandArguments: { file: string; text: string; based_on_version: string | null }; answer: ProjectFileSaved };
  /** From a studio window only: a new node file at `file`, absolute, inside the open project's own folder, from the runtime's node template for `starting_point` as one transaction; refused for an import's file, and in the runtime's own words. */
  create_node_file: { commandArguments: { file: string; starting_point: NodeFileStartingPoint }; answer: NodeFileCreated };
  /** From a studio window only: the runtime's `check_project_code` of `file`, absolute, inside the open project's own folder, answering the findings in that file; refused for an import's file, and in the runtime's own words. */
  check_project_file: { commandArguments: { file: string }; answer: ProjectFileChecked };
  /** `project_folder` the folder of the open project or of one of its imports. */
  list_project_files: { commandArguments: { project_folder: string }; answer: ProjectFiles };
  /** From a studio window only: the runtime's `list_project_views` of its open project, each view's folder served under the window page's scheme; refused while no project is open, and in the runtime's own words. */
  list_studio_views_of_the_open_project: { commandArguments: undefined; answer: ListedStudioView[] };
  /** From a studio window or a popped-out view only: every node UI element the window's views pick their controls from, the Studio's own module's among them, each script served under the window page's scheme; refused in words. */
  list_node_ui_elements: { commandArguments: undefined; answer: readonly ListedNodeUiElement[] };
  /** The asking studio window's project's change feed as last read; refused in the Projects window. */
  read_open_project_transactions: { commandArguments: undefined; answer: ProjectTransactionsReading };
  /** The runtime's `undo` by `author` on the asking studio window's project, answering the undo it applied; refused in the runtime's own words. */
  undo_in_the_open_project: { commandArguments: { author: ProjectTransactionAuthor }; answer: ProjectTransaction };
  /** The runtime's `transact` of `operations` on the graphs of the asking studio window's project's comps, as one transaction by the person editing; a project outside the project is refused in Studio's words, a refusal the runtime structures is answered as `refused`, any other refusal in its own words. */
  transact_in_the_open_project: { commandArguments: ProjectGraphTransactionSentByTheWindow; answer: ProjectGraphTransactionTheRuntimeAnswered };
  check_link_candidates_in_the_open_project: { commandArguments: LinkCandidatesAskedByTheWindow; answer: LinkCandidatesCheckResult };
  /** From a studio window only: the desktop's open dialog for files, offering first the files of `media` (`media_facts` members, `null` for any) and every file after, each one chosen copied by the runtime's `import_asset` into the window's project, which places it in its kind's folder under its own name, numbered past a name already taken, by the person editing; `null` when they choose nothing. A file refused leaves the rest to import. */
  import_assets_into_the_open_project: { commandArguments: { media: readonly string[] | null }; answer: ProjectAssetsImported | null };
  /** From a studio window only: the runtime's `relocate_asset` of `asset`, a UUID the window's project holds, to `to_path`, `/`-separated in the project, renaming it, moving it or both, by the person editing; refused in the runtime's own words. */
  relocate_asset_in_the_open_project: { commandArguments: { asset: string; to_path: string }; answer: null };
  /** From a studio window only: the runtime's `read_asset_preview` of `asset`, a UUID the window's project holds, answered as a `data:` URL with its size; refused in the runtime's own words, as for an asset with no preview or one whose bytes it is still reading. */
  read_asset_preview_of_the_open_project: { commandArguments: { asset: string }; answer: AssetPreviewPicture };
  /** From a studio window only: the runtime's `delete_asset` of `asset`, a UUID the window's project holds, its file and sidecar leaving the project, by the person editing; refused in the runtime's own words, as while a project's graph document references it. */
  delete_asset_from_the_open_project: { commandArguments: { asset: string }; answer: null };
  /** From a studio window only: the runtime's `set_node_type_group` of `node_type`, as the window's project lists it, filing it under `group`, a `/`-separated path, or with `null` putting it back where an import or its author files it, by the person editing; refused in the runtime's own words, as for a group with a blank name in it. */
  set_node_type_group_in_the_open_project: { commandArguments: { node_type: string; group: string | null }; answer: null };
  /** The open project's time, whose folder the window never names, held where it stands when `held` or carried on from where it stood when not: `set_project_time_held` on each project of it the runtime holds loaded, every node of it running and every edit applying all the while. Refused while none of its projects is loaded, or in the runtime's own words. */
  set_open_project_time_held: { commandArguments: { held: boolean }; answer: null };
  /** From a studio window only: the runtime's `list_color_spaces` of the window's project, the color spaces, displays, views and looks of the OpenColorIO setup it takes its color from, as the contract types them; refused in the runtime's own words, as for a setup that does not open. */
  list_color_spaces_of_the_open_project: { commandArguments: undefined; answer: ListColorSpacesToolResult };
  /** From a studio window only: the runtime's `list_external_controls` of the window's project, the contract's own answer. */
  list_external_controls_of_the_open_project: { commandArguments: undefined; answer: ListExternalControlsToolResult };
  /** The runtime's `learn_external_control`: the control a person moves next, its `control` null once half a minute passed. */
  learn_an_external_control: { commandArguments: undefined; answer: LearnExternalControlToolResult };
  /** From a studio window only: a binding of the window's project saved or removed by the person editing, or listening for OSC messages turned on or off. */
  change_the_external_controls_of_the_open_project: { commandArguments: ExternalControlsChange; answer: null };
  /** From a window of an open project: a key pressed, `position` 1, or let go, 0, through the runtime's `report_external_control_move`; refused while the project is not loaded. */
  report_a_key_to_the_open_project: { commandArguments: { key: KeyOfAKeyboard; position: 0 | 1 }; answer: null };
  /** From a studio window only: taking the events other programs send the window's project turned on or off, through the runtime's `set_remote_events`, answering the token they send; refused in the runtime's own words. */
  set_remote_events_of_the_open_project: { commandArguments: RemoteEventsAsked; answer: SetRemoteEventsToolResult };
  /** From a studio window only: the desktop's open dialog for an OpenColorIO setup file, opened at the window's project folder, answering the file chosen by its `/`-separated path inside the project; `null` when the person cancels. Refused for a file outside the project. */
  choose_ocio_file_of_the_open_project: { commandArguments: undefined; answer: string | null };
  /** From a studio window only: the runtime's `set_project_ocio` of the window's project, naming `ocio`, a built-in setup by its `ocio://` name or an `.ocio` file by its path inside the project, by the person editing; `null` takes OCIO's ACES studio setup again. Refused in the runtime's own words, as for a path that holds no file. */
  set_ocio_of_the_open_project: { commandArguments: { ocio: string | null }; answer: null };
  /** The person editing in Studio, whose graph edits the runtime records under them. */
  read_the_person_editing_in_studio: { commandArguments: undefined; answer: ProjectTransactionAuthor };
  /** The pending change `change` of the asking studio window's project settled by the person editing in Studio, answering the transaction the runtime applied; refused in its own words. */
  settle_the_pending_change_of_the_open_project: { commandArguments: { change: string; settling: PendingChangeSettling }; answer: ProjectTransaction };
  /** The asking studio window's project as it was before its pending change `change`, duplicated and opened for one more view of the window, answering once it is asked to open; refused in the runtime's own words. */
  show_the_open_project_before_a_change: { commandArguments: { change: string }; answer: ProjectBeforeAChange };
  /** One view of the asking studio window fewer showing its project before `change`; the duplicate is closed and its folder removed once none does. */
  stop_showing_the_open_project_before_a_change: { commandArguments: { change: string }; answer: null };
  /** The runtime's `redo` by `author` on the asking studio window's project, answering the redo it applied; refused in the runtime's own words. */
  redo_in_the_open_project: { commandArguments: { author: ProjectTransactionAuthor }; answer: ProjectTransaction };
  /** Starts Pyright's language server in `project_folder`, the folder of the open project or of one of its imports; its messages arrive on `tatolab-python-language-server-event` under the session answered. */
  start_python_language_server: { commandArguments: { project_folder: string }; answer: { session: string } };
  /** `message` one JSON-RPC message, framed onto the server's input; refused for a session that has ended. */
  send_to_python_language_server: { commandArguments: { session: string; message: JsonValue }; answer: null };
  stop_python_language_server: { commandArguments: { session: string }; answer: null };
  /** From a studio window or a popped-out view: the runtime's `open_viewer` on `node`'s output `port`, through `display_view` where it names one, read as the main process; its events arrive under the port viewer answered, refused in the runtime's own words. */
  open_port_viewer: { commandArguments: PortViewerTargetThroughADisplayView; answer: { port_viewer: string } };
  /** Closes the port viewer; one already closed is left as it is. */
  close_port_viewer: { commandArguments: { port_viewer: string }; answer: null };
  /** From the window that opened the port viewer: it has read the `image_pixels` picture last sent, so the latest one written since may follow; a port viewer already closed is left as it is. */
  port_viewer_picture_pixels_taken: { commandArguments: { port_viewer: string }; answer: null };
  /** From any window, as it opens and each time it comes on screen or goes off it: a window off screen, hidden or minimized, is sent no picture of its port viewers, and the latest of each at once as it comes back; one that shows no ports is left as it is. */
  port_viewers_window_on_screen: { commandArguments: { is_on_screen: boolean }; answer: null };
  /** From the window that opened the port viewer: the runtime's `report_presentation` of one refresh of the display the window shows its picture on, the window the presenter; refused for a port viewer the window does not hold open, and in the runtime's own words. */
  report_port_viewer_presentation: { commandArguments: PortViewerPresentation; answer: { beat: BeatAsAPresenterFindsIt } };
  /** From a studio window or a popped-out view: follow `project`'s graph, each change the runtime pushes to it arriving on `tatolab-comp-graph-changed`; a project the runtime does not hold loaded is followed once it does. */
  follow_comp_graph_changes: { commandArguments: { comp: string }; answer: null };
  /** Stops following `project`'s graph; one the window does not follow is left as it is. */
  stop_following_comp_graph_changes: { commandArguments: { comp: string }; answer: null };
  /** From a studio window or a popped-out view: follow the log of the project in `project_directory`, each write the runtime pushes to it arriving on `tatolab-project-log-records-written`. */
  follow_project_log_records: { commandArguments: { project_directory: string }; answer: null };
  /** Stops following the project's log; one the window does not follow is left as it is. */
  stop_following_project_log_records: { commandArguments: { project_directory: string }; answer: null };
  /** macOS: the asking window's menus, which the system menu bar shows while that window is focused, each choice arriving back on `tatolab-system-menu-bar-entry-chosen`; kept and never shown on Linux, whose windows draw their own. Refused for menus not in the contract's shape. */
  show_menus_in_the_system_menu_bar: { commandArguments: { menus: SystemMenuBarMenu[] }; answer: null };
}>;

/** What the command `CommandName` answers, typed by its signature. */
export type TatolabCommandAnswerTo<CommandName extends TatolabCommandName> =
  | { ok: true; value: TatolabCommandSignatures[CommandName]["answer"] }
  | { ok: false; refusal: string };

/** What the window's preload exposes to the page as `window.tatolabElectronBridge`: the only way the page reaches the main process. */
export interface TatolabElectronBridge {
  invokeTatolabCommand<CommandName extends TatolabCommandName>(
    commandName: CommandName,
    commandArguments: TatolabCommandSignatures[CommandName]["commandArguments"],
  ): Promise<TatolabCommandAnswerTo<CommandName>>;
  /** Calls `listener` with each status the main process sends; the returned function stops it. */
  onTatolabStatusChanged(listener: (status: TatolabStatus) => void): () => void;
  /** Calls `listener` with the id of the project each request to show a project's page names; the returned function stops it. */
  onCompPageRequested(listener: (comp: string) => void): () => void;
  /** Calls `listener` with each reading of the open project the main process sends; the returned function stops it. */
  onOpenProjectChanged(listener: (reading: OpenProjectReading) => void): () => void;
  /** Calls `listener` with each section, and page, the Module manager window is asked to show once open; the returned function stops it. */
  onModuleManagerSectionAsked(listener: (asked: ModuleManagerSectionAsked) => void): () => void;
  /** Calls `listener` each time the main process tells the window its project is closing as the window closes, or that the runtime refused to close it; the returned function stops it. */
  onProjectClosing(listener: (closing: ProjectClosing) => void): () => void;
  /** Calls `listener` with each stage of a Marketplace package's add this window asked for, and its download's bytes; the returned function stops it. */
  onMarketplaceImportProgressed(listener: (progressed: MarketplaceImportProgressed) => void): () => void;
  /** Calls `listener` with each reading of the window's project's change feed the main process sends; the returned function stops it. */
  onProjectTransactionsChanged(listener: (reading: ProjectTransactionsReading) => void): () => void;
  /** Calls `listener` each time the main process tells the window a file of its project may have changed; the returned function stops it. */
  onProjectFilesChanged(listener: () => void): () => void;
  /** Calls `listener` each time the main process tells the window the node types its project offers changed; the returned function stops it. */
  onProjectNodeTypesChanged(listener: () => void): () => void;
  /** Calls `listener` with each message a Python language server sends and each server's end; the returned function stops it. */
  onPythonLanguageServerEvent(listener: (event: PythonLanguageServerEvent) => void): () => void;
  /** Calls `listener` with each event of every port viewer the window opened; the returned function stops it. */
  onPortViewerEvent(listener: (event: PortViewerEvent) => void): () => void;
  /** Calls `listener` with each Image frame a port viewer hands over as a shared texture, a WebCodecs `VideoFrame` the listener closes once drawn; the returned function stops it. */
  onPortViewerImageFrame(listener: (videoFrame: PortViewerVideoFrame, frameFacts: PortViewerImageFrameFacts) => void): () => void;
  /** Calls `listener` with the project id of each project the window follows whose graph changed, and the change of what one of its inputs reads, or `null` to read that graph again; the returned function stops it. */
  onCompGraphChanged(listener: (comp: string, inputValueChange: CompGraphInputValueChange | null) => void): () => void;
  /** Calls `listener` with the directory of each project the window follows whose log has new records, and the records the runtime pushed, or `null` to read on from the cursor; the returned function stops it. */
  onProjectLogRecordsWritten(listener: (projectDirectory: string, pushed: ProjectLogRecordsPushed | null) => void): () => void;
  /** Calls `listener` each time the performance recordings the window follows changed; the returned function stops it. */
  onPerformanceRecordingsChanged(listener: () => void): () => void;
  /** Calls `listener` with the directory of each project whose live performance the window follows, and what it did in the seconds not sent before, or why it is not measured; the returned function stops it. */
  onLivePerformanceMeasured(listener: (projectDirectory: string, reading: LivePerformanceReading) => void): () => void;
  /** Calls `listener` with the directory of the project and the id of each node whose pictures the window follows, and those it finished that were not sent before, or why they are not told; the returned function stops it. */
  onPicturesFinished(listener: (projectDirectory: string, node: string, reading: FinishedPicturesReading) => void): () => void;
  /** Calls `listener` with the `entry_id` of each entry the person chooses in the system menu bar from this window's menus; the returned function stops it. */
  onSystemMenuBarEntryChosen(listener: (entryId: string) => void): () => void;
  /** Tell the main process the window has drawn its first status, so it can put the window on screen. */
  tellTheAppTheWindowDrewItsFirstStatus(): void;
  /** The full path of a file or folder dropped on the window, or `""` for an item with none. */
  pathOfADroppedFile(droppedFile: File): string;
}
