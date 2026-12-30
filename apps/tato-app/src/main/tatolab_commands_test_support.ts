import { theCompListedIn, theNameTheRuntimeTakes } from "./comp_of_one_project.js";
import { mkdtemp, rm } from "node:fs/promises";
import { ExtensionFolderChecksKept } from "./extension_check_gate.js";
import { ProjectViewsListedToTheWindows } from "./extension_files_served_with_types_removed.js";
import { PortViewerConnectionNotOpened, RuntimePortViewers } from "./runtime_port_viewers.js";
import os from "node:os";
import path from "node:path";
import { Effect, Layer, ManagedRuntime } from "effect";
import { assert, vi } from "vitest";
import type { ListedComp, OpenProjectReading, ProjectTransactionAuthor, SystemMenuBarMenu, TatolabPlatform } from "../shared/tatolab_backend_contract.js";
import { controlOperationResultResponse, FakeLocalApiServer } from "./fake_local_api_server.js";
import { FakeCarriedRuntimeStarts, FakeTatolabAppOpenedAtLogin, FakeTatolabCommandLineToolLink, FakeTerminalOpenedInAFolder, fakeTatolabPlatformForThisBuild, FakeSystemMediaAccess } from "./fake_tatolab_platform_for_this_build.js";
import { FakeSystemNotifications } from "./fake_system_notifications.js";
import { SystemMediaAccessAskedAheadForViews } from "./system_media_access_asked_ahead_for_views.js";
import { HeldRememberedSetting, RememberedSettingFile } from "./remembered_setting_file.js";
import { StudioWarningsOfThisRun } from "./studio_warnings.js";
import type { ProjectReadingsOfTheRuntime } from "./open_project.js";
import { PythonLanguageServers } from "./python_language_servers.js";
import { ProjectsBeforeAChange, ProjectsBeforeAChangeShown } from "./projects_before_a_change_shown.js";
import { TatolabAppWindows } from "./tatolab_app_windows.js";
import { FakeTatolabElectronAppShell, PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { recentProjectFoldersFileIn } from "./recent_project_folders_file.js";
import { failedWith, succeeded } from "./result.js";
import { ProjectFailureNotifications } from "./project_failure_notifications.js";
import { TatolabAppController } from "./tatolab_app_controller.js";
import { createTatolabAppLog, type TatolabAppLog } from "./tatolab_app_log.js";
import type { TatolabAppSharedState } from "./tatolab_app_shared_state.js";
import type { TatolabWindowCommandHandlers } from "./tatolab_command_answers.js";
import { tatolabWindowCommandHandlers } from "./tatolab_commands.js";
import {
  ListedComps,
  ModuleManagerWindows,
  PackageCatalog,
  IdempotencyKeys,
  PersonEditingInStudio,
  RecentProjects,
  ProjectDialogs,
  ProjectViewsListed,
  StatusRounds,
  StudioSettings,
  CarriedTools,
  FileManager,
  FoldersChosenInTheWindow,
  Terminal,
  StudioAppVersion,
  studioRuntimeLayer,
  runtimePushesFollowedLayerOver,
  projectActionsFollowedLayerOver,
  runtimeConnectionsForPortViewersLayerOver,
  projectFeedsFollowedLayerOver,
  type WindowFollowingTheRuntime,
  StudioWindows,
  SystemMediaAccessAhead,
  ThisMachinesFolders,
  tatolabAppLogAsEffectsLogger,
  type StudioServices,
} from "./studio_runtime.js";
import { runtimeControlLayer } from "./runtime_control_layer.js";
import { ProjectActionsNoticed } from "./project_action_changes_followed_for_the_status.js";
import type { RuntimeControl } from "./tatolab_runtime_control_operation_call.js";
import { CommandRefused } from "./window_command.js";
import { MarketplaceImports, marketplaceImportsTelling } from "./marketplace_imports_followed.js";
import { SystemMenuBarOfTheFocusedWindow } from "./system_menu_bar_of_the_focused_window.js";
import { TatolabStatusPublisher } from "./tatolab_status_publisher.js";
import { TatolabAppUpdateAnnouncements } from "./tatolab_app_update_announcements.js";
import { TatolabAppUpdater } from "./tatolab_app_updater.js";


/** A command as the Projects window sends it. */
export const FROM_THE_PROJECTS_WINDOW = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID };

/** The clean-ups of the fakes the running test made, run after it. */
export const cleanUps: (() => Promise<void>)[] = [];

/** Runs and forgets the clean-ups of the fakes the test that just ended made. */
export async function cleanUpTheFakesTheLastTestMade(): Promise<void> {
  await Promise.all(cleanUps.splice(0).map((cleanUp) => cleanUp()));
}

/** The app's log, keeping only errors and writing them nowhere. */
const quietTatolabAppLog = createTatolabAppLog("error", () => {});

/** Project readings of a runtime that answers none of them. */
const NO_RUNTIME_READS_THE_PROJECTS: ProjectReadingsOfTheRuntime = {
  nameTheProject: async () => failedWith("no runtime answers"),
  listTheDependencies: async () => failedWith("no runtime answers"),
  listTheCompsOfAnImport: async () => failedWith("no runtime answers"),
};

/** Project readings of a runtime that names every project `hallways`, with no dependencies. */
export const THE_RUNTIME_READS_EACH_PROJECT_AS_HALLWAYS: ProjectReadingsOfTheRuntime = {
  nameTheProject: async (folder) => succeeded({ folder, project: "6f1d0b7e-4c2a-4e8b-9a31-0d5e7c9b2f14", name: "hallways" }),
  listTheDependencies: async () => succeeded([]),
  listTheCompsOfAnImport: async () => succeeded([]),
};

/** The text of the recorded runtime response `fixtureFileName` under `test-fixtures/`. */
export { recordedListingAnswers, recordedResponseBody } from "./runtime_operations_test_support.js";

/** The control operation a request to the fake local API called and its params, or none for a request that calls no operation. */
function controlOperationCallOfTheRequest(request: string): [string, unknown][] {
  if (!request.startsWith("POST /control ")) return [];
  const requestBody: { method: string; params: unknown } = JSON.parse(request.slice(request.indexOf("\r\n\r\n") + 4));
  return [[requestBody.method, requestBody.params]];
}

/** The version of the Studio the command handlers in a test run as. */
export const STUDIO_APP_VERSION_UNDER_TEST = "0.45.0";

/** What a test's Studio services hold where the defaults of `studioServicesLayerForTest` do not suit it. */
export interface StudioServicesOfATest {
  /** The local API the live `RuntimeControl` calls, and how long it waits; nothing answers at the default. */
  readonly localApiSocketPath?: string;
  readonly localApiTimeLimitMs?: number;
  /** The `RuntimeControl` the comp graphs and project logs are followed over; the live one at the default. */
  readonly runtimeControlOfThePushes?: Layer.Layer<RuntimeControl>;
  /** What the studio window follows of the runtime's pushes as; none follows at the default. */
  readonly windowFollowingTheRuntime?: WindowFollowingTheRuntime;
  /** The one studio window, by its contents id, and the project it holds; a command from any other window is refused as one from the Projects window. */
  readonly studioWindow?: { readonly windowContentsId: number; readonly projectFolder: string };
  readonly compAssetsOfTheProject?: (projectFolder: string) => ReadonlySet<string>;
  /** Whether a name is one of a folder's projects the runtime lists; at the default, whether `compAssetsOfTheProject` gives it. */
  readonly namesACompOfTheProject?: (projectFolder: string, comp: string) => boolean;
  /** Whether the runtime lists a project from a folder; at the default, whether `compAssetsOfTheProject` gives it any. */
  readonly aCompIsListedFrom?: (projectFolder: string) => boolean;
  /** Whether the runtime lists a folder's project open; none at the default. */
  readonly theProjectIsListedOpen?: (projectFolder: string) => boolean;
  /** Each status round asked for; nothing happens at the default. */
  readonly requestARound?: Effect.Effect<void>;
  /** The project the runtime lists with an id; none at the default. */
  readonly listedComp?: (comp: string) => ListedComp | null;
  /** Every comp the runtime lists, of every project, which `listedComp` and the name a call to the runtime takes are read from; none at the default. */
  readonly everyCompListed?: readonly ListedComp[];
  /** The projects the runtime lists of a folder's project; none at the default. */
  readonly compsOfTheProject?: (projectFolder: string) => readonly ListedComp[];
  readonly author?: ProjectTransactionAuthor;
  /** The file the export dialog answers for the one it is opened on; the person cancels at the default. */
  readonly chooseAPerformanceRecordingExportFile?: (suggestedFile: string, exported: string) => Effect.Effect<string | null>;
  /** The projects from before a change the windows show; none at the default. */
  readonly projectsBeforeAChangeShown?: ProjectsBeforeAChangeShown;
  /** What the studio window reads its open project as; none open at the default. */
  readonly openProjectReading?: OpenProjectReading;
  /** Each idempotency key minted, in order; `a-key-<n>` at the default. */
  readonly idempotencyKeys?: Effect.Effect<string>;
  readonly appVersion?: string;
  /** Where Effect's logs go; nowhere at the default. */
  readonly tatolabAppLog?: TatolabAppLog;
}

/** Idempotency keys `a-key-1`, `a-key-2`, and on, one for each minted. */
export function idempotencyKeysNumberedInOrder(): Effect.Effect<string> {
  let keysMinted = 0;
  return Effect.sync(() => `a-key-${++keysMinted}`);
}

/** A studio window a test's commands come from, holding hallways. */
export const STUDIO_WINDOW_UNDER_TEST = { windowContentsId: PROJECTS_WINDOW_CONTENTS_ID + 1, projectFolder: "/home/sam/projects/hallways" } as const;

/** Every Studio service a converted command runs on, as a test sets them up: the live `RuntimeControl` over a fake local API and the rest as `overrides` says. */
export function studioServicesLayerForTest(overrides: StudioServicesOfATest = {}): Layer.Layer<StudioServices> {
  const studioWindow = overrides.studioWindow ?? STUDIO_WINDOW_UNDER_TEST;
  const runtimeControl = runtimeControlLayer(overrides.localApiSocketPath ?? "/nowhere/tatolab.sock", overrides.localApiTimeLimitMs ?? 2_000);
  return Layer.mergeAll(
    runtimeControl,
    runtimePushesFollowedLayerOver(overrides.runtimeControlOfThePushes ?? runtimeControl, overrides.tatolabAppLog ?? quietTatolabAppLog),
    projectFeedsFollowedLayerOver(runtimeControl),
    runtimeConnectionsForPortViewersLayerOver(runtimeControl, overrides.tatolabAppLog ?? quietTatolabAppLog),
    projectActionsFollowedLayerOver(runtimeControl, overrides.tatolabAppLog ?? quietTatolabAppLog, new ProjectActionsNoticed(() => {}), () => {}),
    Layer.succeed(StudioWindows, {
      projectFolderOfTheWindow: (commandFromWindow) =>
        commandFromWindow.windowContentsId === studioWindow.windowContentsId ? Effect.succeed(studioWindow.projectFolder) : Effect.fail(new CommandRefused({ words: "No project is open in this window." })),
      openProjectReadingOfTheWindow: (commandFromWindow) =>
        commandFromWindow.windowContentsId === studioWindow.windowContentsId
          ? Effect.succeed(overrides.openProjectReading ?? { kind: "none_open" as const })
          : Effect.fail(new CommandRefused({ words: "No project is open in this window." })),
      projectFolderServingTheWindow: (commandFromWindow) => (commandFromWindow.windowContentsId === studioWindow.windowContentsId ? studioWindow.projectFolder : null),
      aStudioWindowHoldsTheProjectIn: (projectFolder) => projectFolder === studioWindow.projectFolder,
      folderOfTheWindowsOpenProject: (commandFromWindow, folder) => (commandFromWindow.windowContentsId === studioWindow.windowContentsId && folder === studioWindow.projectFolder ? folder : null),
      openedFolderOfTheStudioWindow: (commandFromWindow) => (commandFromWindow.windowContentsId === studioWindow.windowContentsId ? studioWindow.projectFolder : null),
      aStudioWindowIsOpenOrOpeningFor: (projectFolder) => projectFolder === studioWindow.projectFolder,
      openTheProjectInItsStudioWindow: () => Effect.void,
      closeTheStudioWindowOf: () => Effect.void,
      stepTheProjectsWindowAsideFor: () => Effect.void,
      windowFollowingTheRuntimeOf: (commandFromWindow) => (commandFromWindow.windowContentsId === studioWindow.windowContentsId ? (overrides.windowFollowingTheRuntime ?? null) : null),
    }),
    Layer.succeed(ProjectsBeforeAChange, overrides.projectsBeforeAChangeShown ?? new ProjectsBeforeAChangeShown("/nowhere/projects-before-a-change")),
    Layer.succeed(ModuleManagerWindows, {
      workspaceFolderOfTheWindow: () => Effect.fail(new CommandRefused({ words: "Only a Module manager window imports into a project." })),
      projectFolderOfAWindowOfTheProject: (commandFromWindow) =>
        commandFromWindow.windowContentsId === studioWindow.windowContentsId
          ? Effect.succeed(studioWindow.projectFolder)
          : Effect.fail(new CommandRefused({ words: "Only a project's studio window, a view popped out of it, or its Module manager window imports into the project." })),
      projectFolderOfTheStudioOrModuleManagerWindow: (commandFromWindow) =>
        commandFromWindow.windowContentsId === studioWindow.windowContentsId
          ? Effect.succeed(studioWindow.projectFolder)
          : Effect.fail(new CommandRefused({ words: "Only a project's studio window or its Module manager window updates the project's imports." })),
      chooseDependencySource: () => Effect.succeed(null),
    }),
    Layer.succeed(PackageCatalog, {
      readTheCatalogFor: () => Effect.succeed({ kind: "read" as const, entries: [], unreadable_entry_count: 0 }),
      downloadTheZipOf: (entry) => Effect.fail(new CommandRefused({ words: `${entry.title} was not downloaded.` })),
    }),
    Layer.succeed(MarketplaceImports, marketplaceImportsTelling(() => {}, () => 0)),
    Layer.succeed(ThisMachinesFolders, { homeDirectory: "/home/sam", documentsDirectory: "/home/sam/Documents" }),
    Layer.succeed(ProjectDialogs, {
      chooseAProjectFolder: () => Effect.succeed(null),
      chooseAProjectArchive: () => Effect.succeed(null),
      chooseAProjectCoverImage: () => Effect.succeed(null),
      chooseAnOcioFile: () => Effect.succeed(null),
      chooseAPerformanceRecordingExportFile: overrides.chooseAPerformanceRecordingExportFile ?? (() => Effect.succeed(null)),
      chooseAssetFilesToImport: () => Effect.succeed(null),
      chooseACompProjectFolder: () => Effect.succeed(null),
    }),
    Layer.succeed(RecentProjects, { readRecentFolders: Effect.succeed([]), rememberOpened: () => Effect.void, forget: () => Effect.void }),
    Layer.succeed(ProjectViewsListed, { passedExtensionFolder: () => null, startAListing: Effect.succeed(1), rememberTheListing: () => Effect.void, extensionFolderChecks: { kitFolderOfThisCheckout: null, checksKept: new ExtensionFolderChecksKept() } }),
    Layer.succeed(ListedComps, {
      compAssetsOfTheProject: overrides.compAssetsOfTheProject ?? (() => new Set()),
      namesACompOfTheProject: overrides.namesACompOfTheProject ?? ((projectFolder, comp) => overrides.compAssetsOfTheProject?.(projectFolder).has(comp) ?? false),
      aCompIsListedFrom: overrides.aCompIsListedFrom ?? ((projectFolder) => (overrides.compAssetsOfTheProject?.(projectFolder).size ?? 0) > 0),
      theProjectIsListedOpen: overrides.theProjectIsListedOpen ?? (() => false),
      listedComp: overrides.listedComp ?? ((comp, projectFolder) => theCompListedIn(overrides.everyCompListed ?? [], comp, projectFolder)),
      nameTheRuntimeTakes: (comp, projectFolder) => theNameTheRuntimeTakes(overrides.everyCompListed ?? [], comp, projectFolder),
      compsOfTheProject: overrides.compsOfTheProject ?? (() => []),
    }),
    Layer.succeed(SystemMediaAccessAhead, { askForTheDevicesTheViewsDeclare: () => Effect.void }),
    Layer.succeed(StatusRounds, { requestARound: overrides.requestARound ?? Effect.void, lastStatusWaitingUpTo: () => Effect.succeed(null) }),
    Layer.succeed(StudioSettings, {
      setProjectFailureNotifications: () => Effect.void,
      setDeveloperMode: () => Effect.void,
      setAppUpdateChannel: () => Effect.void,
      rememberTheWarningDialogWasShown: () => Effect.void,
      setOpenTatolabAtLogin: () => Effect.void,
    }),
    Layer.succeed(CarriedTools, { restartTheRuntime: Effect.void, linkTheCommandLineTool: Effect.void, openWhereTatoStudioCameraIsAllowed: Effect.void }),
    Layer.succeed(FileManager, { showAnExistingFolder: () => Effect.void }),
    Layer.succeed(Terminal, { openInAnExistingFolder: () => Effect.void }),
    Layer.succeed(FoldersChosenInTheWindow, { remember: () => Effect.void, holds: () => Effect.succeed(false) }),
    Layer.succeed(PersonEditingInStudio, { author: overrides.author ?? { kind: "person", name: "sam" } }),
    Layer.succeed(IdempotencyKeys, { mint: overrides.idempotencyKeys ?? idempotencyKeysNumberedInOrder() }),
    Layer.succeed(StudioAppVersion, { version: overrides.appVersion ?? STUDIO_APP_VERSION_UNDER_TEST }),
    tatolabAppLogAsEffectsLogger(overrides.tatolabAppLog ?? quietTatolabAppLog),
  );
}

/**
 * The handler of every command the window invokes over `sharedState`, the converted ones run on the app's live layers over it and the local API at
 * `localApiSocketPath`, its fake one at the default, disposed after the test; `quit_tatolab_app` quits through `quitTheApp`.
 */
export function commandHandlersOver(
  sharedState: TatolabAppSharedState & { localApiSocketPath: string },
  quitTheApp: () => void = () => {},
  localApiSocketPath: string = sharedState.localApiSocketPath,
): TatolabWindowCommandHandlers {
  const studioRuntime = ManagedRuntime.make(studioRuntimeLayer(sharedState, localApiSocketPath, STUDIO_APP_VERSION_UNDER_TEST));
  cleanUps.push(() => studioRuntime.dispose());
  return tatolabWindowCommandHandlers(sharedState, studioRuntime, quitTheApp);
}

/** The app's shared state over a fake local API answering `scriptedLocalApiResponses` and fakes of everything else it drives, with the fakes exposed to check. */
export async function sharedStateOverFakes(
  scriptedLocalApiResponses: readonly Buffer[],
  platform: TatolabPlatform,
  existingFolders: readonly string[] = [],
  folderTheDialogAnswers: string | null = null,
  projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime = NO_RUNTIME_READS_THE_PROJECTS,
): Promise<
  TatolabAppSharedState & {
    commandLineToolLink: FakeTatolabCommandLineToolLink;
    carriedRuntimeStarts: FakeCarriedRuntimeStarts;
    terminal: FakeTerminalOpenedInAFolder;
    foldersShownInTheFileManager: string[];
    webPagesOpenedInTheBrowser: string[];
    localApiSocketPath: string;
    systemNotifications: FakeSystemNotifications;
    systemMediaAccess: FakeSystemMediaAccess;
    tatolabAppOpenedAtLogin: FakeTatolabAppOpenedAtLogin;
    menusShownInTheSystemMenuBar: (readonly SystemMenuBarMenu[] | null)[];
    assetFilesTheDialogAnswers: { files: readonly string[] | null };
    localApiControlOperationCallsReceived: () => [string, unknown][];
    /** The request line of each request the fake local API read, in order. */
    localApiRequestLinesReceived: () => string[];
  }
> {
  const localApiServer = await FakeLocalApiServer.answering(scriptedLocalApiResponses);
  const appConfigDirectory = await mkdtemp(path.join(os.tmpdir(), "tl-app-config-"));
  cleanUps.push(() => localApiServer.close(), () => rm(appConfigDirectory, { recursive: true, force: true }));
  const commandLineToolLink = new FakeTatolabCommandLineToolLink({ kind: "linked", path: "/Users/someone/.local/bin/tatolab" });
  const terminal = new FakeTerminalOpenedInAFolder();
  const carriedRuntimeStarts = new FakeCarriedRuntimeStarts();
  const tatolabAppOpenedAtLogin = new FakeTatolabAppOpenedAtLogin();
  const platformForThisBuild = fakeTatolabPlatformForThisBuild({
    localApiSocket: localApiServer.localApiSocketPath,
    commandLineToolLink,
    terminalOpenedInAFolder: terminal,
    tatolabAppOpenedAtLogin,
  });
  const studioWarnings = new StudioWarningsOfThisRun(
    platform === "linux",
    await HeldRememberedSetting.load(RememberedSettingFile.x11WarningDialogShownInAppConfigDirectory(appConfigDirectory, quietTatolabAppLog)),
  );
  const controller = TatolabAppController.create({
    platform,
    platformForThisBuild,
    startTheCarriedRuntime: carriedRuntimeStarts.startTheCarriedRuntime,
    appVersion: STUDIO_APP_VERSION_UNDER_TEST,
    appBuild: { tatolab_app_commit: "22b07a1c0ffee5d1e4a7b3c9e8f6a2d4b5c7e9f1", build_kind: "dev", built_with_uncommitted_changes: true },
    readMonotonicClockMs: () => 0,
    readTheAppUpdateState: () => ({ kind: "not_checked" }),
    readTheAppUpdateChannel: () => "stable",
    readTheAppUpdateAnnouncement: () => null,
    readProjectFailureNotifications: () => ({ enabled: true, shown_by_this_desktop: true }),
    readDeveloperMode: () => false,
    readTheCommandLineToolVersion: () => ({ kind: "read", version: "0.55.2" }),
    readTheStudioWarnings: () => studioWarnings.warningsNow(),
    keepTheTatoStudioCameraState: (tatoStudioCamera) => studioWarnings.keepTheTatoStudioCameraState(tatoStudioCamera),
    whenTheRuntimeExits: () => {},
    projectVenvSyncsOfTheFollowedProjectActions: { takeTheProjectVenvSyncs: () => ({ underWay: [], justEnded: [] }) },
    projectActionFailuresOfTheFollowedProjectActions: { projectActionFailuresNow: () => [] },
    tatolabAppLog: quietTatolabAppLog,
  });
  const statusPublisher = new TatolabStatusPublisher(controller, () => {}, () => 0, quietTatolabAppLog);
  const tatolabAppUpdater = new TatolabAppUpdater(
    { kind: "not_offered", reason: "this fake platform updates nothing" },
    await HeldRememberedSetting.load(RememberedSettingFile.appUpdateChannelInAppConfigDirectory(appConfigDirectory, quietTatolabAppLog)),
    { notifyANewerVersionIsAvailable: () => {}, notifyTheAppIsUpToDate: () => {}, notifyTheUpdateFailed: () => {} },
    () => {},
    () => {},
    quietTatolabAppLog,
  );
  const foldersShownInTheFileManager: string[] = [];
  const webPagesOpenedInTheBrowser: string[] = [];
  const systemNotifications = new FakeSystemNotifications();
  const systemMediaAccess = new FakeSystemMediaAccess();
  const projectFailureNotifications = await ProjectFailureNotifications.load(
    RememberedSettingFile.projectFailureNotificationsInAppConfigDirectory(appConfigDirectory, quietTatolabAppLog),
    systemNotifications,
    () => {},
    quietTatolabAppLog,
  );
  const developerModeSwitch = await HeldRememberedSetting.load(RememberedSettingFile.developerModeInAppConfigDirectory(appConfigDirectory, quietTatolabAppLog));
  const fakeShellForTheWindows = new FakeTatolabElectronAppShell();
  const menusShownInTheSystemMenuBar: (readonly SystemMenuBarMenu[] | null)[] = [];
  const assetFilesTheDialogAnswers: { files: readonly string[] | null } = { files: null };
  const appWindows = new TatolabAppWindows({
    mainWindowHostFactory: fakeShellForTheWindows.tatolabElectronAppShell.mainWindowHostFactory,
    platformItems: { mainWindowChrome: { titleBarStyle: "default" }, setDockIconVisible: () => {} },
    dockIconHost: fakeShellForTheWindows.tatolabElectronAppShell.dockIconHost,
    watchFolderEntries: () => null,
    projectReadingsOfTheRuntime,
    followOverTheRuntime: () => null,
    extensionFolderChecksKept: new ExtensionFolderChecksKept(),
    runAfter: () => () => {},
    closeTheProjectAsItsWindowCloses: async () => succeeded(undefined),
    openTheProjectOnTheRuntimeThatStarted: async () => succeeded(false),
    whenAWindowStartingLanguageServersClosed: () => {},
    whenAWindowShowingPortViewersClosed: () => {},
    tatolabAppLog: quietTatolabAppLog,
  });
  appWindows.showTheProjectsWindow();
  return {
    controller,
    statusPublisher,
    projectActionsNoticed: new ProjectActionsNoticed(() => {}),
    tatolabAppUpdater,
    tatolabAppUpdateAnnouncements: new TatolabAppUpdateAnnouncements(() => {}),
    machineModulesInstallOn: { sys_platform: "darwin", platform_machine: "arm64" },
    openAWebPageInTheBrowser: async (webPageUrl) => {
      webPagesOpenedInTheBrowser.push(webPageUrl);
      return succeeded(undefined);
    },
    compProjectFolderOpeners: {
      openAFolderInTheFileManager: async (folder) => {
        foldersShownInTheFileManager.push(folder);
        return succeeded(undefined);
      },
      terminalOpenedInAFolder: terminal,
      isAnExistingFolder: async (folderPath) => existingFolders.includes(folderPath),
    },
    projectFolderToAddDialog: async () => succeeded(folderTheDialogAnswers),
    developerModeSwitch,
    studioWarnings,
    homeDirectory: appConfigDirectory,
    documentsDirectory: path.join(appConfigDirectory, "Documents"),
    projectFolderDialog: async () => succeeded(null),
    projectArchiveDialog: async () => succeeded(null),
    projectCoverImageDialog: async () => succeeded(null),
    ocioFileDialog: async () => succeeded(null),
    performanceRecordingExportDialog: async () => succeeded(null),
    recentProjectFolders: recentProjectFoldersFileIn(appConfigDirectory, quietTatolabAppLog),
    appWindows,
    pythonLanguageServers: new PythonLanguageServers({
      startANodeLanguageServer: () => failedWith("these tests start no language server"),
      pyrightLanguageServerModulePath: "/fake/pyright/langserver.index.js",
      tatolabAppLog: quietTatolabAppLog,
    }),
    runtimePortViewers: new RuntimePortViewers({
      openTheViewerConnection: Effect.fail(new PortViewerConnectionNotOpened({ words: "these tests open no viewer connection" })),
      openAChannelReader: () => failedWith("these tests read no channel"),
      viewerProcessId: 4242,
      waitBeforeReopening: Effect.never,
      theRuntimeHasListedItsProjects: () => false,
      projectStateTheRuntimeListsNow: () => "running",
      projectIdTheRuntimeListsNow: () => null,
      monotonicNowMs: () => 0,
    tatolabAppLog: quietTatolabAppLog,
    }),
    systemMenuBar: new SystemMenuBarOfTheFocusedWindow({
      applicationMenu: platform === "macos" ? "macos_menu_bar" : "none",
      setTheApplicationMenu: (_applicationMenu, menusOfTheFocusedWindow) => menusShownInTheSystemMenuBar.push(menusOfTheFocusedWindow),
      sendTheWindowTheChosenEntry: () => {},
    }),
    menusShownInTheSystemMenuBar,
    fetchTextOverHttps: async () => failedWith("these tests reach no network"),
    fetchBytesOverHttps: async () => failedWith("these tests reach no network"),
    readMonotonicClockMs: () => 0,
    moduleDownloadsFolder: path.join(appConfigDirectory, "module-downloads"),
    dependencySourceDialog: async () => succeeded(null),
    projectAssetFilesDialog: async () => succeeded(assetFilesTheDialogAnswers.files),
    assetFilesTheDialogAnswers,
    thePersonEditingInStudio: { kind: "person", name: "sam" },
    projectsBeforeAChangeShown: new ProjectsBeforeAChangeShown("/nowhere/projects-before-a-change"),
    projectViewsListed: new ProjectViewsListedToTheWindows(),
    extensionFolderChecks: { kitFolderOfThisCheckout: null, checksKept: new ExtensionFolderChecksKept() },
    systemMediaAccessAskedAheadForViews: new SystemMediaAccessAskedAheadForViews(systemMediaAccess, systemNotifications),
    systemMediaAccess,
    tatolabAppLog: quietTatolabAppLog,
    commandLineToolLink,
    carriedRuntimeStarts,
    terminal,
    foldersShownInTheFileManager,
    webPagesOpenedInTheBrowser,
    localApiSocketPath: localApiServer.localApiSocketPath,
    localApiControlOperationCallsReceived: () => localApiServer.receivedRequests().flatMap(controlOperationCallOfTheRequest),
    localApiRequestLinesReceived: () => localApiServer.receivedRequests().map((request) => request.split("\r\n")[0] ?? ""),
    projectFailureNotifications,
    systemNotifications,
    tatolabAppOpenedAtLogin,
  };
}


/** The pattern project the recorded `list_open_projects`, `open_project` and `reload_project` answers name. */
export const RECORDED_PATTERN_PROJECT = "/tmp/tatolab-proof-projects/pattern";
/** The action of the recorded `reload_project` answer of the pattern project. */
export const RECORDED_PATTERN_RELOAD_ACTION = "Rhrb4oumhnnzujbb137ivd7ah-7";
/** The hallways project the recorded `list_open_projects` answer lists running. */
export const RECORDED_HALLWAYS_PROJECT = "/tmp/tatolab-proof-projects/hallways";
/** The lobby project the recorded answers name. */
export const RECORDED_LOBBY_PROJECT = "/tmp/tatolab-proof-projects/lobby";
/** The action of the recorded `open_project` answer of the lobby project. */
export const RECORDED_LOBBY_OPEN_ACTION = "Rhrb4oumhnnzujbb137ivd7ah-8";
/** A project the runtime holds open that the recorded `list_open_projects` answer does not list. */
export const RECORDED_UNLISTED_PROJECT_THE_RUNTIME_HOLDS_OPEN = "/tmp/tatolab-proof-projects/doorways";

/** A project of the project in `projectDirectory` as `list_open_projects` lists it in `state`. */
export function listedCompOfTheProject(projectDirectory: string, state: string, compName = "main"): ListedComp {
  return {
    comp: `${path.basename(projectDirectory)}-${compName}-${state}`,
    project_id: `${path.basename(projectDirectory)}-project-${state}`,
    display_name: compName,
    location: { project_directory: projectDirectory, project: "4be1ae19-0c7f-4cff-a959-d596c611e05b", comp_asset: `asset-${compName}-${state}` },
    state,
    node_count: state === "failed" || state === "closed" ? null : 3,
    failed_because: state === "failed" ? "process() raised SyntaxError" : null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action: null,
    step: null,
  };
}

/** Have the status publisher answer that it last listed `projects`. */
export function statusLastPublishedListing(sharedState: TatolabAppSharedState, projects: ListedComp[]): void {
  const lastPublished = sharedState.statusPublisher.lastPublishedStatusNow();
  assert(lastPublished !== null, "the status publisher published no status yet");
  vi.spyOn(sharedState.statusPublisher, "lastPublishedStatusNow").mockReturnValue({ ...lastPublished, projects });
}

/** A local API carrying out each project action the open-project commands ask of it as the runtime does, recording each in order with its folder, and answering `open_project` with `openRefusedWith` instead when given. */
export async function aLocalApiQueuingEachProjectAction(openRefusedWith: Buffer | null = null): Promise<{ localApiSocketPath: string; projectActionsQueued: [string, string][] }> {
  const projectActionsQueued: [string, string][] = [];
  const localApiServer = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    const projectDirectory = String(params["project_directory"]);
    projectActionsQueued.push([method, projectDirectory]);
    switch (method) {
      case "open_project":
        return openRefusedWith ?? controlOperationResultResponse({ action: `${method}-1`, project_directory: projectDirectory });
      case "reload_project":
      case "close_project":
        return controlOperationResultResponse({ action: `${method}-1`, project_directory: projectDirectory });
      default:
        return null;
    }
  });
  cleanUps.push(() => localApiServer.close());
  return { localApiSocketPath: localApiServer.localApiSocketPath, projectActionsQueued };
}
