// Tato Studio: opening it starts the runtime it carries as its own child, shows the Projects
// window and puts it in the tray; each project opens in its own studio window, and every window
// shares the one runtime. Opening the app again shows the Projects window of the one app already
// running — or, when the copy opened is another build, quits the running one and opens it.
// Closing every window leaves the app and its runtime in the tray, so the CLI and MCP keep
// working; quitting stops both. The first opening also links the `tatolab` command in the home
// folder and starts checking for updates on its own.

import path from "node:path";
import { Duration, Effect, ManagedRuntime } from "effect";
import type { FetchBytesOverHttps, FetchTextOverHttps } from "./package_catalog.js";
import { MODULE_DOWNLOADS_FOLDER_NAME } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import type { TatolabAppLog } from "./tatolab_app_log.js";
import type { ProjectTransactionAuthor, SystemMenuBarMenu } from "../shared/tatolab_backend_contract.js";
import type { ApplicationMenu } from "./platform/application_menu.js";
import type { StartTheCarriedRuntimeAsAChildProcess } from "./platform/carried_runtime.js";
import type { DockIconHost } from "./platform/main_window_chrome.js";
import type { TatolabAppUpdatePackaging } from "./platform/tatolab_app_update_packaging.js";
import type { TatolabPlatformForThisBuild } from "./platform/tatolab_platform_for_this_build.js";
import type { TatolabPlatformItems } from "./platform/tatolab_platform_items.js";
import { TatolabAppController } from "./tatolab_app_controller.js";
import { describeCaughtFailure, failedWith } from "./result.js";
import {
  runTatolabAppUpdateWorkInTheBackground,
  quitTheTatolabApp,
  stopTheRuntimeWithinTheQuitWaitLimit,
  runInTheBackgroundWithTheController,
  type TatolabAppSharedState,
} from "./tatolab_app_shared_state.js";
import type { TatolabWindowCommandHandlers } from "./tatolab_command_answers.js";
import { tatolabWindowCommandHandlers } from "./tatolab_commands.js";
import { listDependencies, listTheCompsOfAnImport, nameTheProject } from "./runtime_operations.js";
import { fromResult, resultInWordsOf } from "./result_as_effect.js";
import { answerOnTheStudioRuntime } from "./window_command.js";
import { RuntimeConnectionsForPortViewers, ProjectFeedsFollowed, ProjectLogsFollowed, LivePerformanceFollowed, FinishedPicturesFollowed, PerformanceRecordingsFollowed, ProjectActionsFollowed, CompGraphsFollowed, studioRuntimeLayer, type StudioServices } from "./studio_runtime.js";
import type { MainWindowHostFactory } from "./tatolab_main_window.js";
import { TatolabAppWindows } from "./tatolab_app_windows.js";
import { TatolabAppUpdater, tatolabAppUpdateNotifierOver, type RepeatingTimer, type TatolabAppUpdateFeedForThisBuild } from "./tatolab_app_updater.js";
import { announceWhenAnUpdateLanded, LastOpenedAppVersionFile, TatolabAppUpdateAnnouncements } from "./tatolab_app_update_announcements.js";
import { HeldRememberedSetting, RememberedSettingFile } from "./remembered_setting_file.js";
import { theCompListedIn } from "./comp_of_one_project.js";
import { ProjectFailureNotifications } from "./project_failure_notifications.js";
import { TatolabCommandLineToolVersionReadOncePerLaunch } from "./tatolab_command_line_tool_version.js";
import type { SystemNotifications } from "./system_notifications.js";
import { TatolabStatusPublisher } from "./tatolab_status_publisher.js";
import { TatolabTrayMenu, type TrayIconHostFactory, type TrayMenuChoice } from "./tatolab_tray_menu.js";
import type { Result } from "./result.js";
import { isAnExistingFolderOnThisMachine } from "./file_system_entries_on_this_machine.js";
import type { ProjectFolderToAddDialog } from "./comp_project_adding.js";
import { closeTheProjectToItsEnd, openTheProjectOnTheRuntimeThatStarted, type FolderEntriesWatch, type OcioFileDialog, type ProjectArchiveDialog, type ProjectCoverImageDialog, type ProjectFolderDialog, type ProjectReadingsOfTheRuntime } from "./open_project.js";
import type { PerformanceRecordingExportDialog } from "./performance_recording_exporting.js";
import type { DependencySourceDialog } from "./workspace_dependencies.js";
import type { ProjectAssetFilesDialog } from "./project_assets_imported_from_chosen_files.js";
import { PythonLanguageServers, type StartANodeLanguageServer } from "./python_language_servers.js";
import { projectViewFileRequestsAnsweredOn, ProjectViewsListedToTheWindows, type AnswerAProjectViewFileRequest } from "./extension_files_served_with_types_removed.js";
import { ExtensionFolderChecksKept } from "./extension_check_gate.js";
import { SystemMediaAccessAskedAheadForViews } from "./system_media_access_asked_ahead_for_views.js";
import { PORT_VIEWER_REOPEN_AFTER_MS, PortViewerConnectionNotOpened, RuntimePortViewers } from "./runtime_port_viewers.js";
import { ProjectActionsNoticed } from "./project_action_changes_followed_for_the_status.js";
import { SystemMenuBarOfTheFocusedWindow } from "./system_menu_bar_of_the_focused_window.js";
import { runtimeViewerChannelReaderOpenerOver } from "./runtime_viewer_frame_import_addon.js";
import { StudioWarningsOfThisRun } from "./studio_warnings.js";
import { recentProjectFoldersFileIn } from "./recent_project_folders_file.js";
import { runProgramToCompletion } from "./platform/run_program_to_completion.js";
import { isAnotherBuildOfTatolab, type TatolabAppCopy } from "./tatolab_app_copy_handoff.js";
import { PROJECTS_BEFORE_A_CHANGE_FOLDER, ProjectsBeforeAChangeShown } from "./projects_before_a_change_shown.js";
import { letGoOfTheDuplicatesLeftBehind, stopShowingTheWindowProjectsBeforeAChange } from "./projects_before_a_change.js";

const TATOLAB_HAS_NOT_REACHED_THE_RUNTIME_YET = "Tato Studio has not reached the runtime yet.";

/** The Electron app as the lifecycle drives it. */
export interface TatolabElectronAppShell {
  /** The identifier of the notification whose click in Notification Center launched the app, once ready; `null` for any other launch. */
  notificationThatLaunchedTheApp(): string | null;
  /** Which build this copy of the app is and the executable that opens it. */
  readThisCopyOfTatolab(): Promise<TatolabAppCopy>;
  /** Whether this is the one running app; a second launch gets false and hands `thisCopy` to the first. */
  requestTheSingleInstanceLock(thisCopy: TatolabAppCopy): boolean;
  /** Whether this copy was opened only to have the running one quit. */
  wasOpenedToQuitTheRunningApp(): boolean;
  whenReady(): Promise<void>;
  /**
   * Calls `listener` when the user opens the running app again: a second launch, with the copy it handed over, or macOS
   * reopening it from the Dock or Finder, with `null`.
   */
  onTheAppOpenedAgain(listener: (openedCopy: TatolabAppCopy | null) => void): void;
  /** Calls `listener` when a second launch asks the running app to quit. */
  onTheAppAskedToQuit(listener: () => void): void;
  /** Open `executable` once this process exits. */
  openAnotherCopyOnceThisOneExits(executable: string): void;
  /** Calls `listener` as the app begins to quit, from the tray, the window or the system. */
  onTheAppQuitting(listener: () => void): void;
  /** As the system quits the app (Cmd-Q, logging out, an update's install), hold the quit until the work `workBeforeTheQuitGoesOn` hands back has finished; `null` lets the quit go on at once. */
  holdTheQuitUntil(workBeforeTheQuitGoesOn: () => Promise<void> | null): void;
  exitTheApp(exitCode: number): void;
  /** Show `menusOfTheFocusedWindow` in the system menu bar, or the default bar for `null`; `whenAnEntryIsChosen` hears each entry the person chooses. */
  setTheApplicationMenu(applicationMenu: ApplicationMenu, menusOfTheFocusedWindow: readonly SystemMenuBarMenu[] | null, whenAnEntryIsChosen: (entryId: string) => void): void;
  /** Calls `listener` with a window's page id each time that window comes into focus. */
  onAWindowFocused(listener: (windowContentsId: number) => void): void;
  /** Calls `listener` with a window's page id once that window has closed. */
  onAWindowClosed(listener: (windowContentsId: number) => void): void;
  /** This platform's carried runtime, the command's link and the local API socket, built from `platformItems` with the app's host services. */
  buildTheTatolabPlatformForThisBuild(platformItems: TatolabPlatformItems): Promise<TatolabPlatformForThisBuild>;
  /** Answer each command the window invokes with its handler. */
  answerTheWindowsCommands(tatolabWindowCommandHandlers: TatolabWindowCommandHandlers): void;
  /** Show `folder` in the desktop's file manager, refused in its own words. */
  openAFolderInTheFileManager(folder: string): Promise<Result<void, string>>;
  /** The desktop's folder dialog over the window, which the window's Add project asks through. */
  askThePersonForACompProjectFolder: ProjectFolderToAddDialog;
  /** The desktop's folder dialog over the window, which the studio opens and creates a project through. */
  askThePersonForAProjectFolder: ProjectFolderDialog;
  /** The desktop's open dialog over the window, which the Projects window's Import project .zip… asks through. */
  askThePersonForAProjectArchive: ProjectArchiveDialog;
  /** The desktop's open dialog over the window, which the Project details panel's Choose image… asks through. */
  askThePersonForAProjectCoverImage: ProjectCoverImageDialog;
  /** The desktop's open dialog over the window, which Settings' Project section chooses an OpenColorIO setup file through. */
  askThePersonForAnOcioFile: OcioFileDialog;
  askThePersonForAPerformanceRecordingExportFile: PerformanceRecordingExportDialog;
  /** The desktop's open dialog over the window, which Module manager imports a project's folder or `.zip` through. */
  askThePersonForADependencySource: DependencySourceDialog;
  /** The desktop's open dialog over the window, which the Library's Import asset… asks for files through. */
  askThePersonForFilesToImportAsAssets: ProjectAssetFilesDialog;
  /** How the code pane's language servers start, each in its own process. */
  startANodeLanguageServer: StartANodeLanguageServer;
  /** Pyright's `langserver.index.js` as this build carries it. */
  pyrightLanguageServerModulePath: string;
  /** The extension SDK kit an unpackaged app's checkout built, which a runtime started by hand is to be pointed at; `null` in a packaged app, whose runtime carries its kit. */
  extensionSdkKitOfThisCheckout: string | null;
  /** Tato Studio's viewer addon as this build carries it. */
  runtimeViewerFrameImportAddonPath: string;
  /** The main process's id, which `open_viewer` admits to import the runtime's frames. */
  mainProcessId: number;
  /** Watching the entries directly in one folder, which the open project reads again on. */
  watchFolderEntries: FolderEntriesWatch;
  /** Fetching a file over HTTPS, which the module manager reads the package catalog through. */
  fetchTextOverHttps: FetchTextOverHttps;
  /** Fetching a file's bytes over HTTPS, which the Marketplace downloads a module's `.zip` through. */
  fetchBytesOverHttps: FetchBytesOverHttps;
  /** The person's home directory, where the folder dialog opens, or at `~/projects` for a new project once that folder exists. */
  homeDirectory: string;
  /** The platform's Documents folder, where new projects go under `Tato Studio/`. */
  documentsDirectory: string;
  /** Serve every request for a project view's file with `answerAProjectViewFileRequest`. */
  answerProjectViewFileRequestsWith(answerAProjectViewFileRequest: AnswerAProjectViewFileRequest): void;
  /** The update feed `appUpdatePackaging` reads and takes from, or why this app cannot update itself. */
  createTheAppUpdateFeed(appUpdatePackaging: TatolabAppUpdatePackaging): TatolabAppUpdateFeedForThisBuild;
  /** Open `webPageUrl` in the person's browser, as an update's release notes open. */
  openAWebPageInTheBrowser(webPageUrl: string): Promise<Result<void, string>>;
  /** The desktop's notifications, which updates and failing projects are told through. */
  systemNotifications: SystemNotifications;
  /** The timer the daily update check repeats on. */
  repeatingTimer: RepeatingTimer;
  /** How the carried runtime is started as the app's child. */
  startTheCarriedRuntime: StartTheCarriedRuntimeAsAChildProcess;
  /** The app's own config directory, where its switches and recent projects are remembered. */
  appConfigDirectory: string;
  /** The person signed in to this computer, by their account name, whose Studio edits the runtime records under them. */
  thePersonSignedInToThisComputer: ProjectTransactionAuthor;
  readMonotonicClockMs(): number;
  mainWindowHostFactory: MainWindowHostFactory;
  trayIconHostFactory: TrayIconHostFactory;
  dockIconHost: DockIconHost;
}

/** The running app's windows, tray and status publisher, which the process holds for its whole life: a tray nothing references is collected and leaves the menu bar or panel. */
export interface TatolabRunningApp {
  tatolabAppWindows: TatolabAppWindows;
  tatolabTrayMenu: TatolabTrayMenu;
  statusPublisher: TatolabStatusPublisher;
}

/** Start the app on `tatolabElectronAppShell` with this build's platform items; `null` when it exits instead — a second launch, or an OS Tatolab does not run on. */
export async function startTatolabApp(
  tatolabElectronAppShell: TatolabElectronAppShell,
  platformItems: TatolabPlatformItems | null,
  tatolabAppLog: TatolabAppLog,
): Promise<TatolabRunningApp | null> {
  if (platformItems === null) {
    tatolabAppLog.error("Tato Studio runs on macOS, Linux and Windows only");
    tatolabElectronAppShell.exitTheApp(1);
    return null;
  }
  const thisCopyOfTatolab = await tatolabElectronAppShell.readThisCopyOfTatolab();
  if (!tatolabElectronAppShell.requestTheSingleInstanceLock(thisCopyOfTatolab)) {
    tatolabAppLog.info(tatolabElectronAppShell.wasOpenedToQuitTheRunningApp() ? "Tatolab is running; this copy asked it to quit" : "Tatolab is already running; this copy hands it its build", {
      app_version: thisCopyOfTatolab.appVersion,
      executable: thisCopyOfTatolab.executableThatOpensTheCopy,
    });
    tatolabElectronAppShell.exitTheApp(0);
    return null;
  }
  if (tatolabElectronAppShell.wasOpenedToQuitTheRunningApp()) {
    tatolabAppLog.info("no Tato Studio is running to quit; this copy exits");
    tatolabElectronAppShell.exitTheApp(0);
    return null;
  }
  let pythonLanguageServersOnceBuilt: PythonLanguageServers | null = null;
  let runtimePortViewersOnceBuilt: RuntimePortViewers | null = null;
  let sharedStateOnceBuilt: TatolabAppSharedState | null = null;
  let studioRuntimeOnceBuilt: ManagedRuntime.ManagedRuntime<StudioServices, never> | null = null;
  /** `effect`, named `workName`, run on the studio runtime once it is built: its answer, or its failure in its words; never rejecting. */
  const answerInWordsOnTheStudioRuntime = <Answer>(workName: string, effect: Effect.Effect<Answer, { readonly words: string }, StudioServices>): Promise<Result<Answer, string>> =>
    studioRuntimeOnceBuilt === null
      ? Promise.resolve(failedWith(TATOLAB_HAS_NOT_REACHED_THE_RUNTIME_YET))
      : answerOnTheStudioRuntime(studioRuntimeOnceBuilt, workName, resultInWordsOf(effect), (words) => failedWith(words));
  const projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime = {
    nameTheProject: (projectFolder) => answerInWordsOnTheStudioRuntime("naming the project", nameTheProject(projectFolder)),
    listTheDependencies: (projectFolder) => answerInWordsOnTheStudioRuntime("listing the project's dependencies", listDependencies(projectFolder, false)),
    listTheCompsOfAnImport: (importFolder) => answerInWordsOnTheStudioRuntime("listing the comps an import brings", listTheCompsOfAnImport(importFolder)),
  };
  const extensionFolderChecksKept = new ExtensionFolderChecksKept();
  const tatolabAppWindows = new TatolabAppWindows({
    mainWindowHostFactory: tatolabElectronAppShell.mainWindowHostFactory,
    platformItems,
    dockIconHost: tatolabElectronAppShell.dockIconHost,
    watchFolderEntries: tatolabElectronAppShell.watchFolderEntries,
    projectReadingsOfTheRuntime,
    followOverTheRuntime: (following) => {
      if (studioRuntimeOnceBuilt === null) return null;
      const followingFiber = studioRuntimeOnceBuilt.runFork(ProjectFeedsFollowed.use((followed) => followed.follow(following)));
      return () => followingFiber.interruptUnsafe();
    },
    extensionFolderChecksKept,
    runAfter: (delayMs, work) => {
      const timer = setTimeout(work, delayMs);
      return () => clearTimeout(timer);
    },
    closeTheProjectAsItsWindowCloses: (projectFolder) => answerInWordsOnTheStudioRuntime("closing the project as its window closes", closeTheProjectToItsEnd(projectFolder)),
    openTheProjectOnTheRuntimeThatStarted: (projectFolder) => answerInWordsOnTheStudioRuntime("opening a window's project on the runtime that started", openTheProjectOnTheRuntimeThatStarted(projectFolder)),
    whenAWindowStartingLanguageServersClosed: (languageServerOfTheWindow) => pythonLanguageServersOnceBuilt?.stopTheLanguageServersOf(languageServerOfTheWindow),
    whenAWindowShowingPortViewersClosed: (tatolabMainWindow) => {
      runtimePortViewersOnceBuilt?.closeThePortViewersOf(tatolabMainWindow);
      if (studioRuntimeOnceBuilt === null) return;
      void answerOnTheStudioRuntime(
        studioRuntimeOnceBuilt,
        "stopping what the closed window followed",
        Effect.all([CompGraphsFollowed.use((followed) => followed.stopFollowingEverySubjectOf(tatolabMainWindow)), ProjectLogsFollowed.use((followed) => followed.stopFollowingEverySubjectOf(tatolabMainWindow)), PerformanceRecordingsFollowed.use((followed) => followed.stopFollowingEverySubjectOf(tatolabMainWindow)), LivePerformanceFollowed.use((followed) => followed.stopFollowingEverySubjectOf(tatolabMainWindow)), FinishedPicturesFollowed.use((followed) => followed.stopFollowingEverySubjectOf(tatolabMainWindow))], { discard: true }),
        () => undefined,
      );
    },
    tatolabAppLog,
  });
  tatolabElectronAppShell.onTheAppQuitting(() => tatolabAppWindows.letEveryWindowCloseAsTheAppQuits());
  await tatolabElectronAppShell.whenReady();
  const systemMenuBar = new SystemMenuBarOfTheFocusedWindow({
    applicationMenu: platformItems.applicationMenu,
    setTheApplicationMenu: (applicationMenu, menusOfTheFocusedWindow, whenAnEntryIsChosen) =>
      tatolabElectronAppShell.setTheApplicationMenu(applicationMenu, menusOfTheFocusedWindow, whenAnEntryIsChosen),
    sendTheWindowTheChosenEntry: (windowContentsId, entryId) => tatolabAppWindows.windowWithContents(windowContentsId)?.sendTheWindowTheChosenSystemMenuBarEntry(entryId),
  });
  systemMenuBar.showTheDefaultMenuBar();
  tatolabElectronAppShell.onAWindowFocused((windowContentsId) => systemMenuBar.noticeTheWindowFocused(windowContentsId));
  tatolabElectronAppShell.onAWindowClosed((windowContentsId) => systemMenuBar.forgetTheWindow(windowContentsId));
  const quitTheApp = () =>
    quitTheTatolabApp(
      tatolabAppWindows,
      () => sharedStateOnceBuilt?.controller.stopTheRuntimeAsTheAppQuits() ?? Promise.resolve(),
      (exitCode) => tatolabElectronAppShell.exitTheApp(exitCode),
      tatolabAppLog,
    );
  tatolabElectronAppShell.onTheAppAskedToQuit(() => void quitTheApp());
  tatolabElectronAppShell.onTheAppOpenedAgain((openedCopy) => {
    if (openedCopy !== null && isAnotherBuildOfTatolab(thisCopyOfTatolab, openedCopy)) {
      tatolabAppLog.info("another build of Tatolab was opened; this copy quits and opens it", {
        running_app_version: thisCopyOfTatolab.appVersion,
        opened_app_version: openedCopy.appVersion,
        opened_executable: openedCopy.executableThatOpensTheCopy,
      });
      tatolabElectronAppShell.openAnotherCopyOnceThisOneExits(openedCopy.executableThatOpensTheCopy);
      void quitTheApp();
      return;
    }
    tatolabAppWindows.showTheProjectsWindow();
    if (sharedStateOnceBuilt === null) return;
    sharedStateOnceBuilt.statusPublisher.sendTheLastPublishedStatusToTheWindow();
    sharedStateOnceBuilt.statusPublisher.requestRefresh();
  });
  const platformForThisBuild = await tatolabElectronAppShell.buildTheTatolabPlatformForThisBuild(platformItems);
  let statusPublisherOnceBuilt: TatolabStatusPublisher | null = null;
  const tatolabAppUpdateAnnouncements = new TatolabAppUpdateAnnouncements(() => {
    if (tatolabAppUpdateAnnouncements.shownAnnouncement() !== null) tatolabAppWindows.showAWindowForTheUpdateDialog();
    statusPublisherOnceBuilt?.requestRefresh();
  });
  const tatolabAppUpdater = new TatolabAppUpdater(
    tatolabElectronAppShell.createTheAppUpdateFeed(platformForThisBuild.appUpdatePackaging),
    await HeldRememberedSetting.load(RememberedSettingFile.appUpdateChannelInAppConfigDirectory(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog)),
    tatolabAppUpdateNotifierOver(tatolabElectronAppShell.systemNotifications, () => {
      tatolabAppWindows.showTheProjectsWindow();
      statusPublisherOnceBuilt?.sendTheLastPublishedStatusToTheWindow();
    }),
    (version) => tatolabAppUpdateAnnouncements.announceTheDownloadedVersionIsReady(version),
    () => {
      const appUpdateState = tatolabAppUpdater.state();
      tatolabAppUpdateAnnouncements.withdrawTheReadyAnnouncementUnlessStaged(appUpdateState.kind === "ready_to_restart" ? appUpdateState.version : null);
      statusPublisherOnceBuilt?.requestRefresh();
    },
    tatolabAppLog,
  );
  const projectFailureNotifications = await ProjectFailureNotifications.load(
    RememberedSettingFile.projectFailureNotificationsInAppConfigDirectory(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog),
    tatolabElectronAppShell.systemNotifications,
    ({ comp: compId, location }) => {
      tatolabAppWindows
        .showTheCompsPageInItsProjectsWindow(compId, location?.project_directory ?? null)
        .then(() => statusPublisherOnceBuilt?.sendTheLastPublishedStatusToTheWindow())
        .catch((unexpectedFailure: unknown) =>
          tatolabAppLog.error("showing a failed project's page ended without finishing", { comp: compId, failure: describeCaughtFailure(unexpectedFailure) }),
        );
    },
    tatolabAppLog,
  );
  const developerModeSwitch = await HeldRememberedSetting.load(RememberedSettingFile.developerModeInAppConfigDirectory(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog));
  const studioWarnings = new StudioWarningsOfThisRun(
    platformForThisBuild.aWaylandSessionWouldShowFramesFaster,
    await HeldRememberedSetting.load(RememberedSettingFile.x11WarningDialogShownInAppConfigDirectory(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog)),
  );
  const tatolabCommandLineToolVersion = new TatolabCommandLineToolVersionReadOncePerLaunch(
    platformForThisBuild.tatolabCommandLineTool,
    runProgramToCompletion,
    tatolabAppLog,
  );
  const projectActionsNoticed = new ProjectActionsNoticed((projectFolder) => tatolabAppWindows.closeTheStudioWindowOfAProjectTheRuntimeLetGoOf(projectFolder));
  const controller = TatolabAppController.create({
    platform: platformItems.platform,
    platformForThisBuild,
    startTheCarriedRuntime: tatolabElectronAppShell.startTheCarriedRuntime,
    appVersion: thisCopyOfTatolab.appVersion,
    appBuild: thisCopyOfTatolab.appBuild,
    readMonotonicClockMs: () => tatolabElectronAppShell.readMonotonicClockMs(),
    readTheAppUpdateState: () => tatolabAppUpdater.state(),
    readTheAppUpdateChannel: () => tatolabAppUpdater.channelNow(),
    readTheAppUpdateAnnouncement: () => tatolabAppUpdateAnnouncements.shownAnnouncement(),
    readProjectFailureNotifications: () => projectFailureNotifications.stateNow(),
    readDeveloperMode: () => developerModeSwitch.valueNow(),
    readTheCommandLineToolVersion: () => tatolabCommandLineToolVersion.versionNow(),
    readTheStudioWarnings: () => studioWarnings.warningsNow(),
    keepTheTatoStudioCameraState: (tatoStudioCamera) => studioWarnings.keepTheTatoStudioCameraState(tatoStudioCamera),
    whenTheRuntimeExits: () => statusPublisherOnceBuilt?.requestRefresh(),
    projectVenvSyncsOfTheFollowedProjectActions: projectActionsNoticed,
    projectActionFailuresOfTheFollowedProjectActions: projectActionsNoticed,
    tatolabAppLog,
  });
  const statusPublisher = new TatolabStatusPublisher(
    controller,
    (status) => tatolabAppWindows.sendEveryWindowTheStatus(status),
    () => tatolabElectronAppShell.readMonotonicClockMs(),
    tatolabAppLog,
  );
  statusPublisherOnceBuilt = statusPublisher;
  statusPublisher.attachProjectFailureNotifications(projectFailureNotifications);
  tatolabElectronAppShell.onTheAppQuitting(() => statusPublisher.stopPolling());
  // The one quit hold: Electron runs each hold as its own before-quit listener, and a second one fires the quit again.
  // The Effect runtime is disposed on every quit, and waited for while a held quit waits on the runtime the app started.
  tatolabElectronAppShell.holdTheQuitUntil(() => {
    const aRuntimeTheAppStartedIsRunning = controller.aRuntimeTheAppStartedIsRunning();
    const runtimeStopped = stopTheRuntimeWithinTheQuitWaitLimit(() => controller.stopTheRuntimeAsTheAppQuits(), tatolabAppLog);
    const studioRuntimeDisposed = studioRuntimeOnceBuilt?.dispose() ?? Promise.resolve();
    return aRuntimeTheAppStartedIsRunning ? Promise.all([runtimeStopped, studioRuntimeDisposed]).then(() => undefined) : null;
  });
  const projectViewsListed = new ProjectViewsListedToTheWindows();
  const pythonLanguageServers = new PythonLanguageServers({
    startANodeLanguageServer: tatolabElectronAppShell.startANodeLanguageServer,
    pyrightLanguageServerModulePath: tatolabElectronAppShell.pyrightLanguageServerModulePath,
    tatolabAppLog,
  });
  pythonLanguageServersOnceBuilt = pythonLanguageServers;
  const runtimePortViewers = new RuntimePortViewers({
    openTheViewerConnection: Effect.promise(() => answerInWordsOnTheStudioRuntime("opening the port viewers' connection", RuntimeConnectionsForPortViewers.use((connections) => connections.open))).pipe(
      Effect.flatMap((opened) => fromResult(opened, (words) => new PortViewerConnectionNotOpened({ words }))),
    ),
    openAChannelReader: runtimeViewerChannelReaderOpenerOver(tatolabElectronAppShell.runtimeViewerFrameImportAddonPath, () => platformForThisBuild.howTheWindowReadsFramesNow()),
    viewerProcessId: tatolabElectronAppShell.mainProcessId,
    waitBeforeReopening: Effect.sleep(Duration.millis(PORT_VIEWER_REOPEN_AFTER_MS)),
    theRuntimeHasListedItsProjects: () => (statusPublisher.lastPublishedStatusNow()?.projects ?? null) !== null,
    projectStateTheRuntimeListsNow: (compId, projectFolder) => theCompListedIn(statusPublisher.lastPublishedStatusNow()?.projects ?? [], compId, projectFolder)?.state ?? null,
    projectIdTheRuntimeListsNow: (compId, projectFolder) => theCompListedIn(statusPublisher.lastPublishedStatusNow()?.projects ?? [], compId, projectFolder)?.project_id ?? null,
    monotonicNowMs: () => performance.now(),
    tatolabAppLog,
  });
  runtimePortViewersOnceBuilt = runtimePortViewers;
  statusPublisher.attachRuntimePortViewers(runtimePortViewers);
  const projectsBeforeAChangeShown = new ProjectsBeforeAChangeShown(path.join(tatolabElectronAppShell.appConfigDirectory, PROJECTS_BEFORE_A_CHANGE_FOLDER));
  const sharedState: TatolabAppSharedState = {
    controller,
    statusPublisher,
    projectActionsNoticed,
    tatolabAppUpdater,
    tatolabAppUpdateAnnouncements,
    openAWebPageInTheBrowser: (webPageUrl) => tatolabElectronAppShell.openAWebPageInTheBrowser(webPageUrl),
    compProjectFolderOpeners: {
      openAFolderInTheFileManager: (folder) => tatolabElectronAppShell.openAFolderInTheFileManager(folder),
      terminalOpenedInAFolder: platformForThisBuild.terminalOpenedInAFolder,
      isAnExistingFolder: isAnExistingFolderOnThisMachine,
    },
    projectFolderToAddDialog: tatolabElectronAppShell.askThePersonForACompProjectFolder,
    projectFailureNotifications,
    developerModeSwitch,
    studioWarnings,
    homeDirectory: tatolabElectronAppShell.homeDirectory,
    documentsDirectory: tatolabElectronAppShell.documentsDirectory,
    projectFolderDialog: tatolabElectronAppShell.askThePersonForAProjectFolder,
    projectArchiveDialog: tatolabElectronAppShell.askThePersonForAProjectArchive,
    projectCoverImageDialog: tatolabElectronAppShell.askThePersonForAProjectCoverImage,
    ocioFileDialog: tatolabElectronAppShell.askThePersonForAnOcioFile,
    performanceRecordingExportDialog: tatolabElectronAppShell.askThePersonForAPerformanceRecordingExportFile,
    recentProjectFolders: recentProjectFoldersFileIn(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog),
    appWindows: tatolabAppWindows,
    pythonLanguageServers,
    runtimePortViewers,
    systemMenuBar,
    fetchTextOverHttps: tatolabElectronAppShell.fetchTextOverHttps,
    fetchBytesOverHttps: tatolabElectronAppShell.fetchBytesOverHttps,
    readMonotonicClockMs: () => tatolabElectronAppShell.readMonotonicClockMs(),
    machineModulesInstallOn: platformItems.machineModulesInstallOn,
    moduleDownloadsFolder: path.join(tatolabElectronAppShell.appConfigDirectory, MODULE_DOWNLOADS_FOLDER_NAME),
    dependencySourceDialog: tatolabElectronAppShell.askThePersonForADependencySource,
    projectAssetFilesDialog: tatolabElectronAppShell.askThePersonForFilesToImportAsAssets,
    thePersonEditingInStudio: tatolabElectronAppShell.thePersonSignedInToThisComputer,
    projectsBeforeAChangeShown,
    projectViewsListed,
    extensionFolderChecks: { kitFolderOfThisCheckout: tatolabElectronAppShell.extensionSdkKitOfThisCheckout, checksKept: extensionFolderChecksKept },
    systemMediaAccessAskedAheadForViews: new SystemMediaAccessAskedAheadForViews(platformForThisBuild.systemMediaAccess, tatolabElectronAppShell.systemNotifications),
    tatolabAppLog,
  };
  const answerAClickOnAnEarlierRunsNotification = (notificationIdentifier: string) =>
    sharedState.systemMediaAccessAskedAheadForViews.answerAClickOnAnEarlierRunsNotification(notificationIdentifier).catch((unexpectedFailure: unknown) => {
      tatolabAppLog.error("answering a click on an earlier run's notification ended without finishing", { failure: describeCaughtFailure(unexpectedFailure) });
    });
  const launchingNotificationIdentifier = tatolabElectronAppShell.notificationThatLaunchedTheApp();
  if (launchingNotificationIdentifier !== null) void answerAClickOnAnEarlierRunsNotification(launchingNotificationIdentifier);
  tatolabElectronAppShell.systemNotifications.whenAnEarlierRunsNotificationIsClicked((notificationIdentifier) => void answerAClickOnAnEarlierRunsNotification(notificationIdentifier));
  tatolabElectronAppShell.onTheAppQuitting(() => tatolabAppWindows.stopWatchingEveryProject());
  tatolabElectronAppShell.onTheAppQuitting(() => sharedState.pythonLanguageServers.stopEveryLanguageServer());
  tatolabElectronAppShell.onTheAppQuitting(() => sharedState.runtimePortViewers.closeEveryPortViewer());
  const showTheWindowWithTheLastStatus = () => {
    tatolabAppWindows.showTheProjectsWindow();
    statusPublisher.sendTheLastPublishedStatusToTheWindow();
  };
  const studioRuntime = ManagedRuntime.make(studioRuntimeLayer(sharedState, platformForThisBuild.localApiSocket, thisCopyOfTatolab.appVersion));
  studioRuntimeOnceBuilt = studioRuntime;
  tatolabElectronAppShell.onAWindowClosed((windowContentsId) => studioRuntime.runFork(stopShowingTheWindowProjectsBeforeAChange(windowContentsId)));
  statusPublisher.onceTheProjectsAreListed(() => studioRuntime.runFork(letGoOfTheDuplicatesLeftBehind));
  tatolabElectronAppShell.answerTheWindowsCommands(tatolabWindowCommandHandlers(sharedState, studioRuntime, quitTheApp));
  // Both answer on the studio runtime, and both are in place before the first window shows below.
  tatolabElectronAppShell.answerProjectViewFileRequestsWith(projectViewFileRequestsAnsweredOn(studioRuntime, tatolabAppLog));
  sharedStateOnceBuilt = sharedState;
  const onTrayMenuChoice = (trayMenuChoice: TrayMenuChoice) => {
    if (typeof trayMenuChoice === "object") {
      tatolabAppWindows.openTheProjectInItsStudioWindow(trayMenuChoice.projectFolder).catch((unexpectedFailure: unknown) =>
        tatolabAppLog.error("showing a project chosen from the tray ended on a failure nothing expected", { failure: describeCaughtFailure(unexpectedFailure) }),
      );
      return;
    }
    switch (trayMenuChoice) {
      case "open_tatolab":
        showTheWindowWithTheLastStatus();
        return;
      case "respond_to_the_app_updates_item":
        runTatolabAppUpdateWorkInTheBackground(sharedState, "the tray's updates item", (tatolabAppUpdater) => tatolabAppUpdater.respondToTheTrayUpdatesItem());
        return;
      case "quit_the_app":
        quitTheApp();
        return;
    }
  };
  const tatolabTrayMenu = TatolabTrayMenu.build(tatolabElectronAppShell.trayIconHostFactory, platformItems.trayIconImage, onTrayMenuChoice);
  statusPublisher.attachTrayMenu(tatolabTrayMenu);
  showTheWindowWithTheLastStatus();
  if (tatolabAppUpdater.state().kind !== "not_offered") {
    announceWhenAnUpdateLanded(
      thisCopyOfTatolab.appVersion,
      LastOpenedAppVersionFile.inAppConfigDirectory(tatolabElectronAppShell.appConfigDirectory, tatolabAppLog),
      tatolabAppUpdateAnnouncements,
    ).catch((unexpectedFailure: unknown) => tatolabAppLog.error("announcing a landed update ended on a failure nothing expected", { failure: describeCaughtFailure(unexpectedFailure) }));
  }
  runInTheBackgroundWithTheController(sharedState, "tatolab-app-opened", async (controller, statusPublisher) => {
    statusPublisher.startPolling();
    studioRuntime.runFork(ProjectActionsFollowed.use((followed) => followed.follow));
    tatolabAppUpdater.startCheckingOnItsOwn(tatolabElectronAppShell.repeatingTimer);
    await controller.linkTheCommandLineToolUnlessSomethingElseHoldsTheName();
    statusPublisher.requestRefresh();
  });
  return { tatolabAppWindows, tatolabTrayMenu, statusPublisher };
}
