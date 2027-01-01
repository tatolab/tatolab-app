// The window's contract with the main process. What a view reads too is the view SDK's, and is
// re-exported here so both sides name it the same way.

export type {
  JsonValue,
  CompLocation,
  ListedComp,
  ProjectCondition,
  CompDiagnostic,
  CompDiagnosticKind,
  CompDiagnosticPlace,
  CompDiagnosticRecovery,
  CompHealth,
  CompLoad,
  CompGraph,
  CompGraphPort,
  CompGraphInputValueRead,
  CompGraphInputValueChange,
  InputValueComesFrom,
  StreamGraphPortPin,
  ImageStreamFrameRate,
  ImageStreamContentLightLevel,
  ImageStreamMasteringDisplayColorVolume,
  PortStreamFacts,
  StudioCanvasPair,
  CompGraphNodeStudioFields,
  CompGraphGroup,
  CompGraphNote,
  CompGraphNode,
  CompGraphFragment,
  CompGraphInterfacePort,
  CompGraphLink,
  CompGraphLinkWarning,
  ListNodeTypesToolResult,
  DescribeNodeTypesToolResult,
  NodeTypeDescribedOrWhyNot,
  NodeTypeDescription,
  ProjectNodeTypesDescribed,
  ProjectAsset,
  ProjectAssetPreview,
  AssetPreviewPicture,
  AssetPreviewReading,
  AudioCaptureDeviceKindOnTheWire,
  AudioCaptureDeviceOnTheWire,
  AudioCaptureDevicesReading,
  ListAudioCaptureDevicesToolResult,
  ListVideoCaptureDevicesToolResult,
  ListColorSpacesToolResult,
  ColorSpacesReading,
  ListRecordingsToolResult,
  PerformanceRecordingChange,
  PerformanceRecordingExported,
  PerformanceRecordingExporting,
  PerformanceRecordingBlock,
  PerformanceRecordingBlockAsked,
  FoundInAPerformanceRecording,
  PerformanceRecordingLatePictures,
  PerformanceRecordingLogLines,
  PerformanceRecordingPart,
  FinishedPicturesReading,
  PicturesFinished,
  PastHourAsked,
  ProjectPastHour,
  ProjectPastHourReading,
  ProjectTick,
  ProjectTickAsked,
  ProjectTickReading,
  LivePerformanceMeasured,
  LivePerformanceReading,
  PerformanceRecordingSearch,
  PerformanceRecordingPictures,
  PerformanceRecordingReading,
  PerformanceRecordingStretch,
  PerformanceRecordingStretchAsked,
  PerformanceRecordingTotals,
  PerformanceRecordingsCompared,
  PerformanceRecordingsReading,
  VideoCaptureDeviceOnTheWire,
  VideoCaptureDevicesReading,
  ProjectAssetListing,
  ProjectAssetsImported,
  ProjectTheRuntimeNames,
  CompOfAnImportedProject,
  ImportedProjectSource,
  ImportedProject,
  OpenProject,
  OpenProjectReading,
  ProjectFileFinding,
  ProjectFileRead,
  ProjectFiles,
  ProjectLogRecord,
  ProjectTransaction,
  ProjectTransactions,
  ProjectTransactionsReading,
  PendingChange,
  PendingChangeSettling,
  ProjectBeforeAChange,
  PendingChangeValue,
  PendingChangeValueAddress,
  ProjectTransactionAuthor,
  ProjectActionRefusal,
  RefusedProjectAction,
  CompGraphActionLinkEnd,
  CompGraphNodeKind,
  CompGraphAction,
  GraphEditMode,
  GraphLinkEnd,
  ProjectGraphTransaction,
  ProjectGraphTransactionApplying,
  ProjectGraphTransactionTheRuntimeAnswered,
  CheckLinkCandidatesRequest,
  LinkCandidatesCheckResult,
  ThePersonEditingReading,
  PortViewerTarget,
  PortViewerTargetThroughADisplayView,
  PortViewerDisplayView,
  PortViewerChannelWaveform,
  PortViewerArrayAttributeReading,
  PortViewerMessageReading,
  PortViewerPictureDescription,
  PortViewerRecovery,
} from "@tatolab/tato-app-view-sdk/studio_readings";
export type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
export { TATO_STUDIO_MCP_CLIENT_NAME, fragmentOfTheNode, inputValueReadOfThePort, memberValueReadsOfThePort } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import type { JsonValue, ListedComp, PortViewerMessageReading, PortViewerPictureDescription, PortViewerRecovery, ProjectFileFinding, ProjectLogRecord } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The platform the app runs on, which decides the window's chrome. */
export type TatolabPlatform = "macos" | "linux" | "windows";

/**
 * Whether the runtime answers its local API. `starting` is the runtime the app started not answering yet; `not_running`
 * is no runtime answering, with why in `TatolabStatus.runtime_not_running_because`: the app's own runtime exited and is
 * started again shortly, or an app that carries none (an unpackaged one) finding none running.
 */
export type RuntimeState = "running" | "starting" | "not_running";

/** The release channels the app updates from: stable, the tested releases; nightly, the newest build once a day; and dev, every change as it merges. */
export const TATOLAB_APP_UPDATE_CHANNELS = ["stable", "nightly", "dev"] as const;

/** One release channel the app updates from. */
export type TatolabAppUpdateChannel = (typeof TATOLAB_APP_UPDATE_CHANNELS)[number];

/** How a newer Tatolab found by a check reaches the person: downloaded in the background and installed in place as the app restarts; or its download opened, for a `.deb`, which only apt replaces. */
export type TatolabAppUpdateDelivery = "install_and_relaunch" | "open_the_download";

/**
 * Where checking for a newer Tatolab stands. `not_offered` is an app that cannot update itself (an
 * unpackaged one), with why; `available` is a newer version a check found that has not downloaded (a
 * `.deb`'s, or one whose background download failed); `ready_to_restart` is a newer version downloaded
 * and staged, which installs only when the person restarts to update; either keeps its version through a check the person
 * asked for that failed, naming the updater's words for it in `last_check_refusal`; `failed` carries the updater's own words, and
 * the installed app keeps working.
 */
export type TatolabAppUpdateState =
  | { kind: "not_offered"; reason: string }
  | { kind: "not_checked" }
  | { kind: "checking" }
  | { kind: "up_to_date" }
  | { kind: "available"; version: string; delivery: TatolabAppUpdateDelivery; last_check_refusal?: string }
  | { kind: "downloading"; version: string; percent: number }
  | { kind: "ready_to_restart"; version: string; last_check_refusal?: string }
  | { kind: "installing"; version: string }
  | { kind: "failed"; refusal: string };

/**
 * What a studio window's update dialog says, until the person answers it: `update_ready` is a downloaded version ready to
 * install, offered once per version each time the app runs; `update_landed` is the version the app opened as for the first
 * time since an update, with its release notes.
 */
export type TatolabAppUpdateAnnouncement = { kind: "update_ready"; version: string } | { kind: "update_landed"; version: string; release_notes_url: string };

/** Which update dialog an announcement is. */
export type TatolabAppUpdateAnnouncementKind = TatolabAppUpdateAnnouncement["kind"];

/** How the person answered the update dialog: its action (Install Update, or Release Notes), or closing it. */
export type TatolabAppUpdateAnnouncementAnswer = "take_its_action" | "dismiss";

/**
 * Whether the app opens at login, as the OS reports it: on, off, registered but waiting for the person's approval in
 * Login Items (macOS only), or not offered, with why, in a build that cannot open at login.
 */
export type TatolabAppOpenAtLogin =
  | { kind: "on" }
  | { kind: "off" }
  | { kind: "needs_approval_in_login_items" }
  | { kind: "not_offered"; reason: string };

/**
 * The `tatolab` CLI's version, from the first line `tatolab --version` prints: read; still being read as the app opens;
 * unreadable, with why; or not offered by a build that carries no CLI, with why.
 */
export type TatolabCommandLineToolVersion =
  | { kind: "read"; version: string }
  | { kind: "reading" }
  | { kind: "unreadable"; reason: string }
  | { kind: "not_offered"; reason: string };

/**
 * `~/.local/bin/tatolab`, which the app links to the CLI it carries only when the person asks: linked there; not
 * linked; taken by a file that is not Tatolab's, which the app leaves alone; or not offered, with why, by a build that
 * carries no CLI or has no home folder to link in.
 */
export type CommandLineToolLink =
  | { kind: "linked"; path: string }
  | { kind: "not_linked"; path: string }
  | { kind: "taken_by_something_else"; path: string }
  | { kind: "not_offered"; reason: string };

/** Notifications when a project fails: whether the person wants them, and whether this desktop shows notifications at all. */
export interface ProjectFailureNotificationsState {
  enabled: boolean;
  shown_by_this_desktop: boolean;
}

/** Which build of the app is running, as its build features recorded it when it was built. */
export interface TatolabAppBuild {
  /** The full 40-hex tatolab-app commit the build was built at. */
  tatolab_app_commit: string;
  /** `release` for a build the release workflow made; every other build, a local proof build included, is `dev`. */
  build_kind: "dev" | "release";
  /** Whether the checkout it was built from had changes, untracked files included, that the commit does not hold. */
  built_with_uncommitted_changes: boolean;
}

/**
 * A warning Studio shows while it holds: `viewer_frames_copied_on_x11` while the desktop session is not Wayland, so each viewer's frames are copied
 * through the CPU; `tato_studio_camera_waiting_for_approval`, `tato_studio_camera_not_running`, `tato_studio_camera_waiting_for_restart` and
 * `tato_studio_camera_refused` while Tato Studio Camera cannot run until the person allows it, turns it off and on again, restarts the Mac, or does what
 * macOS's refusal says.
 */
export type StudioWarningKind =
  | "viewer_frames_copied_on_x11"
  | "tato_studio_camera_waiting_for_approval"
  | "tato_studio_camera_not_running"
  | "tato_studio_camera_waiting_for_restart"
  | "tato_studio_camera_refused";

/** The kinds of [`StudioWarningKind`], in the order the main process checks a window's argument against. */
export const STUDIO_WARNING_KINDS = [
  "viewer_frames_copied_on_x11",
  "tato_studio_camera_waiting_for_approval",
  "tato_studio_camera_not_running",
  "tato_studio_camera_waiting_for_restart",
  "tato_studio_camera_refused",
] as const satisfies readonly StudioWarningKind[];

/**
 * A warning that holds now, and whether its dialog is still to be shown: for X11 once per machine, the first time the app opens while it holds; for Tato
 * Studio Camera each time it starts holding in a run of the app. `detail` is what its source said, which only a refusal carries.
 */
export interface StudioWarning {
  kind: StudioWarningKind;
  first_open_dialog_due: boolean;
  detail: string | null;
}

/**
 * Tato Studio Camera's state, as `describe_runtime` answers it: macOS's answer to the runtime's request to turn the Camera Extension on, checked against
 * whether the camera's device is there.
 */
export type TatoStudioCameraState =
  | { state: "not_carried" }
  | { state: "turning_on" }
  | { state: "waiting_for_approval" }
  | { state: "waiting_for_restart" }
  | { state: "not_running" }
  | { state: "refused"; because: string }
  | { state: "running" };

/** One side's control contract: its version, which a breaking change raises, and its revision, the additions made within that version. */
export interface ControlContractAge {
  version: number;
  revision: number;
}

/**
 * What the person does about a runtime of another age: update Tato Studio, which is the older side or carries the older
 * runtime it started; quit the older runtime it did not start, so it starts the one it carries; or, in a build that carries
 * no runtime, update the runtime that answers.
 */
export type RuntimeOfAnotherAgeRemedy = "update_studio" | "quit_the_running_runtime" | "update_the_runtime";

/**
 * The runtime refused this Studio's control contract, as its mismatch record states it: which side is older, the runtime's
 * release, both contracts, and the one thing to do about it. It blocks nothing on its own.
 */
export interface RuntimeOfAnotherAge {
  older_side: "runtime" | "studio";
  /** The runtime's release, as its record names it. */
  runtime_version: string;
  runtime_contract: ControlContractAge;
  studio_contract: ControlContractAge;
  remedy: RuntimeOfAnotherAgeRemedy;
}

/** What `get_tatolab_status` answers and `tatolab-status-changed` carries. */
export interface TatolabStatus {
  app_version: string;
  /** `null` for a build that recorded none, which only `electron-vite dev` runs. */
  app_build: TatolabAppBuild | null;
  platform: TatolabPlatform;
  runtime_state: RuntimeState;
  /** Why no runtime answers while `runtime_state` is `not_running`, in words the window shows; `null` otherwise. */
  runtime_not_running_because: string | null;
  /** The runtime answering, when it refused this Studio's control contract as older or newer; `null` while it agrees, is not read yet, or is down. */
  runtime_of_another_age: RuntimeOfAnotherAge | null;
  machine_name: string | null;
  /** `null` when the open projects were not listed: the runtime is down or listing them failed. */
  projects: ListedComp[] | null;
  /** Each project's `.venv` sync under way, for each action a listed comp names on its `making_the_venv` step whose sync uv has started; empty otherwise. */
  project_venv_syncs_under_way: ProjectVenvSyncOfAProjectAction[];
  /** Each project's `.venv` sync that ended since the last status: its action's last sync, read once as its comps left the `making_the_venv` step; empty otherwise. */
  project_venv_syncs_just_ended: ProjectVenvSyncOfAProjectAction[];
  /** Each project whose latest comp action failed, with the runtime's words for why, until another action of the project begins; empty otherwise. */
  project_action_failures: FailedProjectAction[];
  /** Why listing the open projects failed while the runtime answers, in the failure's own words; `null` when they were listed or the runtime is down. */
  projects_not_listed_because: string | null;
  command_line_tool_link: CommandLineToolLink;
  app_update: TatolabAppUpdateState;
  /** The release channel the app checks for updates on, stable until the person chooses another. */
  app_update_channel: TatolabAppUpdateChannel;
  /** The update dialog every studio window shows; `null` while there is nothing to say. */
  app_update_announcement: TatolabAppUpdateAnnouncement | null;
  /** The socket this build reads the runtime's local API at. */
  local_api_socket: string;
  project_failure_notifications: ProjectFailureNotificationsState;
  /** Whether Developer mode is on, which offers the Transactions view in every area's view menu. */
  developer_mode: boolean;
  open_at_login: TatolabAppOpenAtLogin;
  command_line_tool_version: TatolabCommandLineToolVersion;
  /** Each warning that holds now; empty when none does. */
  studio_warnings: StudioWarning[];
}

/** What `describe_runtime` answers: the running runtime's version and build, how long it has been up, the folder of its own log, and Tato Studio Camera's state. */
export interface RuntimeDescription {
  version: string;
  /** `<version>+<git sha>.<per-build nonce>`, which tells two builds of one version apart. */
  build_id: string;
  /** Monotonic milliseconds since this runtime's engine started; a restart starts it again from 0. */
  up_for_ms: number;
  /** The folder the runtime writes its own log to, absolute for `tatolabd`; `null` when it keeps none. */
  runtime_log_directory: string | null;
  /** Tato Studio Camera's state; absent from a runtime older than control contract revision 5.4. */
  tato_studio_camera?: TatoStudioCameraState;
}

/** The folder under a project directory that the runtime writes the project's log segments into. */
export const PROJECT_LOG_FOLDER_IN_THE_PROJECT = ".streamlib/logs";

/** Which of a project's log records a read asks for: all of them, one run's of the project by the id it ran under, one action's, or both narrowings at once. */
export interface ProjectLogNarrowing {
  project_id: string | null;
  action: string | null;
}

/** What `read_project_log_records` answers: a page of one project's log records after the cursor asked for. */
export interface ProjectLogRecordsPage {
  project_directory: string;
  records: ProjectLogRecord[];
  /** The opaque cursor the next page starts after. */
  next_after: string;
  /** Whether the log's retention deleted records between the cursor asked for and this page. */
  records_no_longer_held: boolean;
}

/** The records the runtime pushed of a followed project's log: those after the cursor `after`, up to the cursor `next_after`. */
export interface ProjectLogRecordsPushed {
  records: ProjectLogRecord[];
  after: string;
  next_after: string;
  /** Whether the log's retention deleted records between `after` and these. */
  records_no_longer_held: boolean;
}

/** What a project folder is chosen for in the app's folder dialog: a project to import, or the folder a new project is created in, which may not exist yet. */
export type CompProjectFolderChosenFor = "project_to_open" | "new_project_directory";

/** What `create_project` answers at once: the action it queued, the id the new project runs under, and the project's folder resolved. */
export interface ProjectCreationQueued {
  action: string;
  project_id: string;
  project_directory: string;
}

/** What a new project's creation answers: the UUID of the comp asset the runtime made, which the project it lists carries in its `location`. */
export interface CompAssetCreated {
  comp_asset: string;
}

/** What `open_project` and `reload_project` answer at once: the action each queued, and the project's folder. */
export interface ProjectActionQueued {
  action: string;
  project_directory: string;
}

/** An open project an action took in, as `describe_project_action` lists it: `running` or `failed`, or a state newer than this app. */
export interface ProjectTakenInByAnAction {
  project_id: string;
  display_name: string;
  /** The project's state in the runtime's listing; `null` while the action has not yet started it. */
  state: string | null;
}

/** What `describe_project_action` answers, field for field. */
export interface ProjectActionDescription {
  action: string;
  project_directory: string;
  /** `load`, or a kind newer than this app. */
  kind: string;
  /** `queued`, `in_progress`, `done`, `failed`, `canceled`, or a state newer than this app. */
  state: string;
  /** `reading_the_graph_documents`, `making_the_venv` or `starting` while `in_progress`; `null` otherwise. */
  step: string | null;
  projects: ProjectTakenInByAnAction[];
  /** Why a `failed` action failed, in the runtime's words; `null` otherwise. */
  failed_because: string | null;
  /** What the action's latest uv sync of the project's `.venv` has done, kept once it ends; `null` for an action that has not synced. */
  venv_sync: ProjectActionVenvSync | null;
}

/** The comp action step in which the runtime runs uv to make the project's `.venv`. */
export const PROJECT_ACTION_STEP_MAKING_THE_VENV = "making_the_venv";

/** One package uv named in a project action's sync, as the runtime's `venv_sync.packages[]` spells it. */
export interface ProjectActionVenvSyncPackage {
  name: string;
  /** Named once uv installs or uninstalls it; `null` before. */
  version: string | null;
  /** `distribution`, `python_interpreter`, or a kind newer than this app. */
  kind: string;
  /** `downloading`, `downloaded`, `building`, `built`, `installed`, `uninstalled`, or a state newer than this app. */
  state: string;
  /** The size uv states as the download starts; uv names only downloads over about a MiB, and no byte as it arrives. */
  download_size_bytes: number | null;
}

/** A comp action's uv sync of its project's `.venv`, read from uv's own lines, as the runtime's `venv_sync` spells it. */
export interface ProjectActionVenvSync {
  /** `resolving`, `downloading`, `building`, `installing`, `installed`, or a phase newer than this app. */
  phase: string;
  /** Each count is uv's own, `null` until uv states it. */
  packages_resolved: number | null;
  packages_prepared: number | null;
  packages_installed: number | null;
  downloads_started: number;
  downloads_done: number;
  /** Each package uv named, first named first. */
  packages: ProjectActionVenvSyncPackage[];
}

/** A project's sync, read from the project action making its `.venv`. */
export interface ProjectVenvSyncOfAProjectAction {
  action: string;
  project_directory: string;
  venv_sync: ProjectActionVenvSync;
}

/** A project action the runtime ended `failed`, read once from its description. */
export interface FailedProjectAction {
  action: string;
  project_directory: string;
  /** `open`, `load`, `close`, or another kind the runtime names. */
  kind: string;
  /** Why it failed, in the runtime's words. */
  failed_because: string;
}

/** What `cancel_project_action` answers: the action, `canceled` for one dropped from its queue, or `in_progress` for one stopping at the step it is on, or a state newer than this app. */
export interface ProjectActionCancelAnswer {
  action: string;
  state: string;
}

/** What following a project action read: its description, or the runtime's words that it no longer holds the action. */
export type ProjectActionFollowed = { kind: "described"; description: ProjectActionDescription } | { kind: "not_held"; words: string };

/** A view popped out of a studio window into a window of its own: its view type, the words that window is titled with, and what it is pinned to. */
export interface PoppedOutView {
  view_type_id: string;
  window_title: string;
  /** The project tab, selection and area settings the view popped out with; the main process keeps it as given and only the window reads it. */
  pinned_to: JsonValue;
}

/** A display connected to this computer. */
export interface ConnectedDisplay {
  /** The desktop's own id for it, which a display usually keeps when it is unplugged and plugged in again. */
  display_id: string;
  /** The name the desktop shows it by; a number for one the desktop names nothing. */
  name: string;
  pixel_width: number;
  pixel_height: number;
  /** `null` where the desktop does not say. */
  refresh_hz: number | null;
}

/** A picture shown full screen: an output port of a node of one of the project's comps. */
export interface PictureShownFullScreen {
  comp: string;
  node_id: string;
  port: string;
  /** The words the picture was chosen by, such as `Camera › image`. */
  title: string;
}

/** A picture the project keeps showing full screen on a display, and whether that display is connected now. */
export interface FullScreenOutput {
  display: Pick<ConnectedDisplay, "display_id" | "name">;
  picture: PictureShownFullScreen;
  is_display_connected: boolean;
}

/** The displays connected now and the pictures a studio window's project shows full screen. */
export interface FullScreenOutputsReading {
  displays: ConnectedDisplay[];
  outputs: FullScreenOutput[];
}

/** The view type of the window a picture shows full screen in, whose area settings are the `PictureShownFullScreen`. */
export const FULL_SCREEN_PICTURE_VIEW_TYPE_ID = "full_screen_picture";

/** A `@node` or `@project` a catalog entry brings: its name, where it is imported from, and one line on what it does. */
export interface PackageCatalogMember {
  name: string;
  import_path: string;
  summary: string;
}

/** Where a catalog entry's project is downloaded from, as a `.zip`, and the SHA-256 the download must have. */
export interface PackageCatalogDownload {
  url: string;
  sha256: string;
}

/** A machine a module's wheels install on, named as PEP 508's `sys_platform` and `platform_machine` name it, as `{ sys_platform: "darwin", platform_machine: "arm64" }`. */
export interface PackageCatalogMachine {
  sys_platform: string;
  platform_machine: string;
}

/** One package or sample project the catalog at get.tatolab.com lists, as its version 1 serves it. */
export interface PackageCatalogEntry {
  kind: "package" | "sample";
  /** The project's name, as a requirement names it. */
  name: string;
  title: string;
  summary: string;
  version: string;
  /** The `.zip` of the project Import downloads and its SHA-256, or `null` where the catalog names none. */
  download: PackageCatalogDownload | null;
  nodes: PackageCatalogMember[];
  streams: PackageCatalogMember[];
  homepage_url: string | null;
  /** Each machine the catalog's `platforms` says its wheels install on, or `null` where it names none, as for a pure-Python module that installs anywhere. */
  platforms: PackageCatalogMachine[] | null;
  /** Whether it brings anything on this machine: `platforms` is `null` or names this one. On any other the import succeeds and brings no node. */
  runs_on_this_machine: boolean;
  /** The lowest runtime release it runs on, as the catalog names it; `null` for an entry published before the catalog named one. */
  lowest_runtime_version: string | null;
  /** `lowest_runtime_version` where the runtime answering is an older release, so the runtime cannot resolve it; `null` where it can, or where no runtime answered to tell. */
  newer_runtime_it_needs: string | null;
}

/** What `read_package_catalog` answers: the catalog's entries and how many it served that the app could not read, or why it was not read, in the words of what refused. */
export type PackageCatalogReading =
  | { kind: "read"; entries: PackageCatalogEntry[]; unreadable_entry_count: number }
  | { kind: "not_read"; because: string };

/** A project the workspace imports, as the runtime's dependency tools answer it: a copy of `source` in `imports/<folder>/`. */
export interface ProjectDependency {
  /** The imported project's UUID. */
  project: string;
  folder: string;
  /** The folder or `.zip` it was copied from, as it was given. */
  source: string;
  /** The SHA-256 naming the version its copy carried. */
  version: string;
}

/**
 * How far adding a Marketplace package has come: its `.zip` downloading, `bytes_read` of `bytes_total` (`null` where the server
 * announced no length); the download checked against the catalog's `sha256`; or the runtime's `add_dependency` adding it to the
 * project, which can no longer be canceled.
 */
export type MarketplaceImportStage =
  | { kind: "downloading"; bytes_read: number; bytes_total: number | null }
  | { kind: "verifying"; sha256: string }
  | { kind: "adding" };

/** How far adding the Marketplace package `name`, asked from the window told, has come. */
export interface MarketplaceImportProgressed {
  name: string;
  stage: MarketplaceImportStage;
}

/** A Marketplace package added to the project, as the runtime's `add_dependency` copied it, or its download canceled with nothing imported. */
export type MarketplaceImport = { kind: "imported"; dependency: ProjectDependency } | { kind: "canceled" };

/** One of the workspace's imports as Module manager lists it: what the runtime says of it, and its name from `imports/<folder>/tatolab-project.json`. */
export interface WorkspaceDependency extends ProjectDependency {
  /** `imports/<folder>/` inside the workspace, absolute. */
  folder_path: string;
  /** The name the runtime reads from its copy, or `null` where it could not read it. */
  name: string | null;
  /** Each file of its folder edited since its copy, by its path inside the folder. */
  edited_files: string[];
  /** Whether its source holds another version than its copy; `null` when not checked or the check was refused. */
  newer_version_exists: boolean | null;
  /** Why its source could not be read for the check, in the runtime's words. */
  check_refused_because: string | null;
  /** Where it is a Marketplace download the catalog lists at another version the runtime answering runs, that release, which an Update takes; `null` otherwise, or when not checked. */
  marketplace_release_to_update_to: MarketplaceReleaseOfAnImport | null;
  /** The views its `views/` folders bring, as the runtime's `list_project_views` of the workspace lists them, or why that listing was refused, in the runtime's words. */
  views: ViewsOfAWorkspaceDependency;
}

/** The catalog's current release of an import downloaded from the Marketplace: its entry's name, which its Marketplace page is opened by, its title, and the version downloaded beside the version listed. */
export interface MarketplaceReleaseOfAnImport {
  catalog_entry_name: string;
  title: string;
  version_downloaded: string;
  version_listed: string;
}

/** The views one import brings, or why the runtime listed none. */
export type ViewsOfAWorkspaceDependency = { kind: "listed"; views: ViewOfAWorkspaceDependency[] } | { kind: "not_listed"; because: string };

/** One view an import brings: its node type, its `tatolab_view.json` as written (`null` when it is not JSON), and whether it opens. */
export type ViewOfAWorkspaceDependency = { view_type_id: string; manifest_json: JsonValue | null } & StudioViewOpening;

/** What `update_workspace_dependency` answers: the copy updated, or, with the overwrite not confirmed, each file edited since its copy and nothing changed. */
export type WorkspaceDependencyUpdate = { kind: "updated"; dependency: ProjectDependency } | { kind: "edited_since_its_copy"; edited_files: string[] };

/** What a dependency source is chosen as in the dialog: a project's folder, or a `.zip` of one. */
export type DependencySourceKind = "folder" | "zip";

/** What the project folder dialog is opened for from the window: an existing project to open. */
export type ProjectFolderChosenFor = "project_to_open";

/** What the New project sheet starts from: the folder new projects go in, and a name no folder there holds yet. */
export interface NewProjectDefaults {
  /** `<Documents>/Tato Studio`, absolute; made the first time a project is created in it. */
  location: string;
  /** `Untitled project`, or `Untitled project 2`, `3`, … where that is taken in `location`. */
  name: string;
}

/** A folder now the open project, and for a new project the `create_project` the runtime queued in it. */
export interface ChosenProjectFolder {
  folder: string;
  project_creation: ProjectCreationQueued | null;
}

/** One project opened before, as `read_recent_projects` answers it for the Projects window, recent first. */
export interface RecentProject {
  folder: string;
  /** The project's name as the runtime reads it now, or `null` when the runtime names no project there or has not answered. */
  project_name: string | null;
  /** Whether no runtime answered about the project, so it is still to be read; `false` once one named it or said it holds no project. */
  is_not_read_yet: boolean;
  /** What opening the project would update, when the runtime answering is not the one that last updated it or it holds import folders its file does not record; `null` when it is current or was not read. */
  update_on_open: ProjectUpdateOnOpen | null;
  /** What the project is, as the runtime reads it now; `null` when nobody has described it or the runtime names no project there. */
  project_description: string | null;
  /** When the project's history last changed, in milliseconds since the epoch on the wall clock, for display only; `null` before its first edit or where the runtime names no project. */
  last_edited_at_wall_clock_ms: number | null;
  /** Whether the project is shown by an image chosen for it, which `read_recent_project_cover` reads; otherwise its card wears a plain cover. */
  has_a_chosen_cover: boolean;
  /** When it was last opened, in milliseconds since the epoch on the wall clock: for display only. */
  last_opened_at_wall_clock_ms: number;
}

/** What "Update and open" brings a project to: the runtime answering, from the one that last updated it, and the folders it clears on the way. */
export interface ProjectUpdateOnOpen {
  /** The runtime version that last updated the project, or created it; `null` when it records neither. */
  last_updated_with_runtime_version: string | null;
  /** The version of the runtime answering now. */
  runtime_version: string;
  /** Each folder under the project's `imports/` its file records no import in, which the update moves to the Trash. */
  unrecorded_import_folders: string[];
}

/** A project `.zip` chosen to import, and where the Import project sheet starts: the folder new projects go in, and the zip's own name where nothing there holds it yet. */
export interface ProjectArchiveChosenToImport {
  /** The `.zip`, absolute. */
  archive: string;
  location: string;
  /** The zip's name without `.zip`, or that name numbered (`pattern 2`, …) where it is taken in `location`. */
  name: string;
}

/** What `save_project_file` answers: the version the file now has on disk. */
export interface ProjectFileSaved {
  version: string;
}

/** What `check_project_file` answers: each finding of the runtime's check in the file, none when it passed. */
export interface ProjectFileChecked {
  findings: ProjectFileFinding[];
}

/** What `create_node_file` answers: the new file, absolute, and the node type it declares, `<module>:<class>`, as a graph adds it. */
export interface NodeFileCreated {
  file: string;
  node_type: string;
}

/** What `tatolab-python-language-server-message` carries: one JSON-RPC message a session's language server sent, or its end, with why. */
export type PythonLanguageServerEvent =
  | { session: string; kind: "message"; message: JsonValue }
  | { session: string; kind: "ended"; because: string };

/** A view the open project or one of its imports brings, as the runtime's `list_project_views` lists it from a `views/<folder>/`, and the URL its folder is served under, which its entry and every file it loads resolve against. */
export type ListedStudioView = ListedStudioViewFacts & StudioViewOpening;

/** Whether the runtime opens a listed view, and when it does not, why in its own words. */
export type StudioViewOpening = { opens: true; not_opened_because: null } | { opens: false; not_opened_because: string };

/** What the window draws a listed view from, beside whether it opens. */
export interface ListedStudioViewFacts {
  /** The node type a node of the view is, as the runtime lists it; the window never reads its parts. */
  view_type_id: string;
  /** The UUID of the project bringing it; `null` for a view Studio brings itself. */
  project: string | null;
  /** The name of the project bringing it, which only shows. */
  project_name: string;
  /** The view's folder in that project's `views/`. */
  view_folder: string;
  /** That project's folder under `imports/`; `null` for the open project's own view. */
  import_folder: string | null;
  /** Its `tatolab_view.json` as written, `null` when it is not JSON. */
  manifest_json: JsonValue | null;
  /** The URL its folder is served under; empty for a project view that does not open, of which nothing is served. */
  folder_url: string;
  /** Why the newest version of a project view is blocked while the Studio keeps serving the version that last passed, its line then the gate's words; `null` while the newest is served. */
  newer_version_blocked_because: string | null;
}

/** The facts beside an Image frame a port viewer hands the window as a shared texture. */
export interface PortViewerImageFrameFacts {
  port_viewer: string;
  /** The runtime's wire name of the frame's pixel format (`bgra32`, `rgba32`, `nv12`, …). */
  format_wire_name: string;
  /** What the runtime states of the picture's color, and how the window shows it. */
  picture: PortViewerPictureDescription;
  /** Messages the viewer skipped before this one, because a viewer reads only the latest. */
  skipped_since_last_read: number;
}

/** One refresh of the display a window shows a port viewer's picture on, both times in whole nanoseconds on the window's own clock. */
export interface PortViewerPresentation {
  /** The port viewer whose project's picture was shown. */
  port_viewer: string;
  /** The refresh's place among the window's, counting the ones it missed. */
  sequence: number;
  presented_at_ns: number;
  sent_at_ns: number;
}

/** Whether a window's reports of its display's refreshes drive the beat of the project it shows, as the runtime's `report_presentation` answers it. */
export type BeatAsAPresenterFindsIt = "driven_by_this_presenter" | "driven_by_another_presenter" | "not_driven_by_presenters";

/**
 * What `tatolab-port-viewer-event` carries about one port viewer: Image frames a shared texture cannot carry, as their pixels (a GPU
 * whose memory crosses only as CPU-readable bytes); any other message, read by its kind, with the port's pin type as `open_viewer`
 * answers it, `null` for a port with none; the viewer reopening after its connection to the runtime closed or did not open; or its end, with why in
 * the runtime's words.
 */
export type PortViewerEvent =
  | {
      port_viewer: string;
      kind: "image_pixels";
      width: number;
      height: number;
      format_wire_name: string;
      picture: PortViewerPictureDescription;
      bytes_per_row: number;
      pixels: Uint8Array;
      /** When the frame was made on the project's clock, as an Image frame's `VideoFrame` states it in its `timestamp`. */
      timestamp_microseconds: number;
      skipped_since_last_read: number;
    }
  | { port_viewer: string; kind: "message"; reading: PortViewerMessageReading; pin_type: PinType | null; skipped_since_last_read: number }
  | { port_viewer: string; kind: "reopening"; because: string }
  | { port_viewer: string; kind: "ended"; because: string; recovery: PortViewerRecovery };

/** The items of the system menu bar only the desktop draws, which a studio menu places among its own entries: macOS's Services, Hide and Quit; Undo through Select All; Close Window, on ⇧⌘W beside a Close tab that holds ⌘W; Minimize and Zoom; Bring All to Front; and Enter Full Screen. */
export type SystemMenuBarItems = "app_services_hide_and_quit" | "text_editing" | "close_window" | "close_window_beside_close_tab" | "window_arrangement" | "bring_all_to_front" | "full_screen";

/** The menus macOS treats as its own: the app menu, named for the app whatever its label; the Window menu, which lists the open windows; and the Help menu, which holds the menu search. */
export type SystemMenuOfTheDesktop = "app" | "window" | "help";

/** One entry of a studio menu as the window sends it to the system menu bar: a command (dim, saying why, while `unavailable_because` is set), one of a set of choices, a submenu, a hairline, or items the desktop draws. `entry_id` is what `tatolab-system-menu-bar-entry-chosen` names when the person chooses it; `shortcut_hint` is the key cap the window shows, as `⌘O`, `Ctrl W` or `Shift A`. */
export type SystemMenuBarEntry =
  | { kind: "command"; entry_id: string; label: string; shortcut_hint: string | null; unavailable_because: string | null }
  | { kind: "choice"; entry_id: string; label: string; shortcut_hint: string | null; is_chosen: boolean }
  | { kind: "submenu"; label: string; entries: SystemMenuBarEntry[] }
  | { kind: "separator" }
  | { kind: "system_items"; system_items: SystemMenuBarItems };

/** One menu of the system menu bar as the window sends it: its name on the bar, which of the desktop's own menus it is, if any, and its entries. */
export interface SystemMenuBarMenu {
  label: string;
  system_menu: SystemMenuOfTheDesktop | null;
  entries: SystemMenuBarEntry[];
}
