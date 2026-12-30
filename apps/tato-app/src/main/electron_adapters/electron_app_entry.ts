// The main process's entry: Electron's app, windows, tray and Dock behind the shell the
// lifecycle in main.ts drives.

import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { app, autoUpdater as electronNativeAutoUpdater, Menu } from "electron";
import { startTatolabApp, type TatolabElectronAppShell, type TatolabRunningApp } from "../main.js";
import { describeCaughtFailure } from "../result.js";
import { graphicsCardARuntimeRendersOn, RUNTIME_VIEWER_FRAME_IMPORT_ADDON_FILE_NAME } from "../runtime_viewer_frame_import_addon.js";
import { createTatolabAppLogToStandardError } from "../tatolab_app_log.js";
import { TATOLAB_APP_BUILD_FEATURES, tatolabAppBuildForTheWindow } from "../tatolab_app_build_features.js";
import {
  streamlibCommitTheAppCarries,
  tatolabAppCopyHandedOverOnTheSingleInstanceLock,
  tatolabAppCopyOnTheSingleInstanceLock,
  asksTheRunningAppToQuit,
} from "../tatolab_app_copy_handoff.js";
import { tatolabAppIdentifierOfTheBuild } from "../platform/tatolab_app_identifier.js";
import { tatolabPlatformItemsForThisBuild } from "../platform/tatolab_platform_items.js";
import type { GraphicsCardOfThisMachine } from "../platform/viewer_image_frame_reading.js";
import type { TatolabPlatformHostServices } from "../platform/tatolab_platform_for_this_build.js";
import { startTheCarriedRuntimeAsAChildProcess } from "../platform/carried_runtime_child_process.js";
import { TATOLAB_WINDOW_PAGE_URL } from "../tatolab_window_page_source.js";
import { electronApplicationMenu } from "./electron_application_menu.js";
import { openAFolderInTheFileManagerThroughElectron } from "./electron_folder_in_the_file_manager.js";
import { askThePersonForACompProjectFolderThroughElectron } from "./electron_project_folder_to_add_dialog.js";
import {
  askThePersonForAProjectArchiveThroughElectron,
  askThePersonForAProjectCoverImageThroughElectron,
  askThePersonForAnOcioFileThroughElectron,
  askThePersonForAProjectFolderThroughElectron,
  askThePersonForFilesToImportAsAssetsThroughElectron,
} from "./electron_project_folder_dialog.js";
import { askThePersonForAPerformanceRecordingExportFileThroughElectron } from "./electron_performance_recording_export_dialog.js";
import { askThePersonForADependencySourceThroughElectron } from "./electron_dependency_source_dialog.js";
import { startANodeLanguageServerInAUtilityProcess } from "./electron_node_language_server_in_a_utility_process.js";
import { fetchBytesOverHttpsThroughElectron, fetchTextOverHttpsThroughElectron } from "./electron_text_over_https.js";
import { watchFolderEntriesOnThisMachine } from "../folder_entries_watch_on_this_machine.js";
import { createElectronMainWindowHostFactory } from "./electron_main_window_host.js";
import { answerTheWindowsCommandsOverIpc } from "./electron_tatolab_command_handlers.js";
import { createElectronTatolabAppUpdateFeed } from "./electron_tatolab_app_update_feed.js";
import { createElectronSystemNotifications } from "./electron_system_notifications.js";
import { ELECTRON_APP_MEDIA_ACCESS_SETTINGS } from "./electron_app_media_access_settings.js";
import { openAWebPageInTheBrowserThroughElectron } from "./electron_web_page_in_the_browser.js";
import { ELECTRON_APP_LOGIN_ITEM_SETTINGS } from "./electron_app_login_item_settings.js";
import { createElectronTrayIconHostFactory } from "./electron_tray_icon.js";
import { answerProjectViewFileRequestsWith, registerTheWindowPageSchemeBeforeReady, serveTheWindowPageScheme } from "./electron_window_page_protocol.js";

const tatolabAppLog = createTatolabAppLogToStandardError();
const tatolabPlatformItems = tatolabPlatformItemsForThisBuild();
// Every Linux launcher passes it: the AppImage's AppRun, the .deb's /usr/bin/Tatolab and the autostart entry.
if (app.commandLine.hasSwitch("no-sandbox")) tatolabAppLog.warn("the app runs without Chromium's sandbox, as --no-sandbox asks");
process.on("unhandledRejection", (unhandledRejection) => {
  tatolabAppLog.error("a promise was rejected and nothing handled it", { failure: describeCaughtFailure(unhandledRejection) });
});

/** electron-vite's renderer dev server, which an unpackaged app loads the window from when `electron-vite dev` names it in `ELECTRON_RENDERER_URL`; a packaged app always serves its built window. */
const windowDevServerUrl = app.isPackaged ? null : windowDevServerUrlNamedIn(process.env["ELECTRON_RENDERER_URL"]);
const windowPageUrl = windowDevServerUrl ?? TATOLAB_WINDOW_PAGE_URL;
const builtWindowDirectory = path.join(app.getAppPath(), "out", "renderer");
const builtWindowPreloadScript = path.join(app.getAppPath(), "out", "preload", "tatolab_window_preload.cjs");
const runtimeViewerFrameImportAddonPath =
  app.isPackaged && tatolabPlatformItems !== null
    ? tatolabPlatformItems.viewerAddonThePackagedAppCarries(process.resourcesPath)
    : path.join(app.getAppPath(), "out", "native", RUNTIME_VIEWER_FRAME_IMPORT_ADDON_FILE_NAME);

/** The runtime's graphics card, once Chromium is told to draw the windows on it; Chromium takes the switch only before `ready`. */
function graphicsCardTheWindowsAreDrawnOn(): GraphicsCardOfThisMachine | null {
  if (tatolabPlatformItems?.windowsAreDrawnOnTheRuntimesGraphicsCard !== true) return null;
  const graphicsCard = graphicsCardARuntimeRendersOn(runtimeViewerFrameImportAddonPath);
  if (!graphicsCard.ok) {
    tatolabAppLog.warn("the runtime's graphics card is not known, so viewers copy each frame through the CPU", { failure: graphicsCard.failure });
    return null;
  }
  if (graphicsCard.value !== null) app.commandLine.appendSwitch("use-adapter-luid", graphicsCard.value.chromiumAdapterLuid);
  tatolabAppLog.info("graphics card of the windows", { graphics_card: graphicsCard.value?.name ?? null, adapter_luid: graphicsCard.value?.chromiumAdapterLuid ?? null });
  return graphicsCard.value;
}

let chromiumGpuInformation: unknown = null;

/** Keep what Chromium says of the graphics card it draws on, asked again each time its GPU process starts. */
function followTheGraphicsCardChromiumDrawsOn(): void {
  if (tatolabPlatformItems?.windowsAreDrawnOnTheRuntimesGraphicsCard !== true) return;
  app.on("gpu-info-update", () => {
    app.getGPUInfo("basic").then(
      (gpuInformation) => {
        chromiumGpuInformation = gpuInformation;
      },
      (failure: unknown) => tatolabAppLog.warn("Chromium did not say which graphics card draws the windows", { failure: describeCaughtFailure(failure) }),
    );
  });
  app.on("child-process-gone", (_event, { type }) => {
    if (type === "GPU") chromiumGpuInformation = null;
  });
}
followTheGraphicsCardChromiumDrawsOn();

const tatolabPlatformHostServices: TatolabPlatformHostServices = {
  homeDirectory: app.getPath("home"),
  appExecutable: process.execPath,
  appIsPackaged: app.isPackaged,
  appResourcesDirectory: process.resourcesPath,
  appLoginItemSettings: ELECTRON_APP_LOGIN_ITEM_SETTINGS,
  appMediaAccessSettings: ELECTRON_APP_MEDIA_ACCESS_SETTINGS,
  graphicsCardOfTheWindows: graphicsCardTheWindowsAreDrawnOn(),
  aGraphicsCardDrawsTheWindows: () => app.getGPUFeatureStatus().gpu_compositing === "enabled",
  chromiumGpuInformationNow: () => chromiumGpuInformation,
};
const tatolabAppIdentifier = tatolabAppIdentifierOfTheBuild(TATOLAB_APP_BUILD_FEATURES);
const appConfigDirectory = path.join(app.getPath("appData"), tatolabAppIdentifier);
const appUserModelId = tatolabPlatformItems?.appUserModelIdOfTheBuild(tatolabAppIdentifier) ?? null;
if (appUserModelId !== null) app.setAppUserModelId(appUserModelId);

/** The account name of the person signed in; `os.userInfo()` throws when the account has no passwd entry, as in some containers, and the home folder's name stands in. */
function accountNameOfThePersonSignedIn(): string {
  try {
    return os.userInfo().username;
  } catch {
    return path.basename(os.homedir());
  }
}
// Chromium's profile would otherwise land in `<appData>/<productName>`, beside the app's own config
// directory rather than in it.
app.setPath("userData", appConfigDirectory);
registerTheWindowPageSchemeBeforeReady(windowDevServerUrl);
// macOS hands the notification whose click in Notification Center launched the app (its `UNNotificationRequest`
// identifier) only to `ready`'s listeners, as `launchInfo`, so it is kept from there. Linux passes no `launchInfo`.
let notificationIdentifierThatLaunchedTheApp: string | null = null;
app.once("ready", (_readyEvent, launchInfo: unknown) => {
  const launchingIdentifier: unknown = typeof launchInfo === "object" && launchInfo !== null && "identifier" in launchInfo ? launchInfo.identifier : null;
  notificationIdentifierThatLaunchedTheApp = typeof launchingIdentifier === "string" && launchingIdentifier !== "" ? launchingIdentifier : null;
});

function windowDevServerUrlNamedIn(windowDevServerUrlText: string | undefined): string | null {
  if (windowDevServerUrlText === undefined) return null;
  if (URL.canParse(windowDevServerUrlText)) return windowDevServerUrlText;
  tatolabAppLog.warn("ELECTRON_RENDERER_URL is not a URL; the built window loads instead", {
    window_dev_server_url: windowDevServerUrlText,
  });
  return null;
}

const tatolabElectronAppShell: TatolabElectronAppShell = {
  readThisCopyOfTatolab: async () => ({
    // An AppImage runs from a mount that goes when it exits; `APPIMAGE` names the file that opens it again.
    executableThatOpensTheCopy: process.env["APPIMAGE"] ?? process.execPath,
    appVersion: app.getVersion(),
    appBuild: tatolabAppBuildForTheWindow(TATOLAB_APP_BUILD_FEATURES.tatolabAppBuildId),
    carriedStreamlibCommit: await streamlibCommitTheAppCarries(tatolabPlatformItems?.streamlibCommitFileTheAppCarries(process.resourcesPath) ?? null),
  }),
  notificationThatLaunchedTheApp: () => notificationIdentifierThatLaunchedTheApp,
  requestTheSingleInstanceLock: (thisCopy) => app.requestSingleInstanceLock(tatolabAppCopyOnTheSingleInstanceLock(thisCopy)),
  wasOpenedToQuitTheRunningApp: () => asksTheRunningAppToQuit(process.argv),
  whenReady: async () => {
    await app.whenReady();
    await serveTheWindowPageScheme(windowDevServerUrl === null ? { kind: "built_window", builtWindowDirectory } : { kind: "dev_server", windowDevServerUrl }, tatolabAppLog);
  },
  onTheAppOpenedAgain: (listener) => {
    app.on("second-instance", (_event, argv, _workingDirectory, additionalData) => {
      if (!asksTheRunningAppToQuit(argv)) listener(tatolabAppCopyHandedOverOnTheSingleInstanceLock(additionalData));
    });
    app.on("activate", () => listener(null));
  },
  onTheAppAskedToQuit: (listener) => {
    app.on("second-instance", (_event, argv) => {
      if (asksTheRunningAppToQuit(argv)) listener();
    });
  },
  // The copy opens as this one did, without Chromium's sandbox where this one runs without it.
  openAnotherCopyOnceThisOneExits: (executable) => app.relaunch({ execPath: executable, args: app.commandLine.hasSwitch("no-sandbox") ? ["--no-sandbox"] : [] }),
  onTheAppQuitting: (listener) => {
    app.on("before-quit", listener);
    // An update's quitAndInstall closes the windows before `before-quit`, so the window learns here that it may close.
    electronNativeAutoUpdater.on("before-quit-for-update", listener);
  },
  holdTheQuitUntil: (workBeforeTheQuitGoesOn) => {
    let workHoldingTheQuit: Promise<void> | null = null;
    let theQuitMayGoOn = false;
    app.on("before-quit", (beforeQuitEvent) => {
      if (theQuitMayGoOn) return;
      if (workHoldingTheQuit === null) {
        const work = workBeforeTheQuitGoesOn();
        if (work === null) return;
        workHoldingTheQuit = work.finally(() => {
          theQuitMayGoOn = true;
          app.quit();
        });
      }
      // Squirrel.Mac's ShipIt waits for the app's process to end, so an update's install still runs once the held quit goes on.
      beforeQuitEvent.preventDefault();
    });
  },
  exitTheApp: (exitCode) => app.exit(exitCode),
  setTheApplicationMenu: (applicationMenu, menusOfTheFocusedWindow, whenAnEntryIsChosen) =>
    Menu.setApplicationMenu(electronApplicationMenu(applicationMenu, menusOfTheFocusedWindow, whenAnEntryIsChosen)),
  onAWindowFocused: (listener) => app.on("browser-window-focus", (_focusEvent, focusedWindow) => listener(focusedWindow.webContents.id)),
  onAWindowClosed: (listener) =>
    app.on("browser-window-created", (_createdEvent, createdWindow) => {
      // A closed window's webContents is gone, so its id is read while it is alive.
      const windowContentsId = createdWindow.webContents.id;
      createdWindow.on("closed", () => listener(windowContentsId));
    }),
  buildTheTatolabPlatformForThisBuild: (platformItems) => platformItems.tatolabPlatformForThisBuild(tatolabAppLog, tatolabPlatformHostServices),
  answerTheWindowsCommands: (tatolabWindowCommandHandlers) => answerTheWindowsCommandsOverIpc(windowPageUrl, tatolabWindowCommandHandlers, tatolabAppLog),
  openAFolderInTheFileManager: openAFolderInTheFileManagerThroughElectron,
  askThePersonForACompProjectFolder: askThePersonForACompProjectFolderThroughElectron,
  askThePersonForAProjectFolder: askThePersonForAProjectFolderThroughElectron,
  askThePersonForAProjectArchive: askThePersonForAProjectArchiveThroughElectron,
  askThePersonForAProjectCoverImage: askThePersonForAProjectCoverImageThroughElectron,
  askThePersonForAnOcioFile: askThePersonForAnOcioFileThroughElectron,
  askThePersonForAPerformanceRecordingExportFile: askThePersonForAPerformanceRecordingExportFileThroughElectron,
  askThePersonForADependencySource: askThePersonForADependencySourceThroughElectron,
  askThePersonForFilesToImportAsAssets: askThePersonForFilesToImportAsAssetsThroughElectron,
  startANodeLanguageServer: startANodeLanguageServerInAUtilityProcess,
  // A packaged app carries Pyright outside app.asar, in app.asar.unpacked, so its worker threads and typeshed stubs load from plain files;
  // an unpackaged one finds it where the npm workspace installed it, which is usually the monorepo root's node_modules.
  pyrightLanguageServerModulePath: app.isPackaged
    ? path.join(`${app.getAppPath()}.unpacked`, "node_modules", "pyright", "langserver.index.js")
    : createRequire(import.meta.url).resolve("pyright/langserver.index.js"),
  // An unpackaged app starts no runtime, so whoever starts tatolabd names the kit this checkout's SDK build wrote.
  extensionSdkKitOfThisCheckout: app.isPackaged ? null : path.join(path.dirname(createRequire(import.meta.url).resolve("@tatolab/tato-app-view-sdk/package.json")), "dist", "kit"),
  runtimeViewerFrameImportAddonPath,
  mainProcessId: process.pid,
  watchFolderEntries: watchFolderEntriesOnThisMachine,
  fetchTextOverHttps: fetchTextOverHttpsThroughElectron,
  fetchBytesOverHttps: fetchBytesOverHttpsThroughElectron,
  homeDirectory: app.getPath("home"),
  // On Linux Electron reads XDG_DOCUMENTS_DIR from user-dirs.dirs, falling back to ~/Documents.
  documentsDirectory: app.getPath("documents"),
  answerProjectViewFileRequestsWith,
  createTheAppUpdateFeed: (appUpdatePackaging) => createElectronTatolabAppUpdateFeed(appUpdatePackaging, TATOLAB_APP_BUILD_FEATURES.appUpdateFeedUrl, tatolabAppLog),
  openAWebPageInTheBrowser: openAWebPageInTheBrowserThroughElectron,
  systemNotifications: createElectronSystemNotifications(tatolabAppLog),
  repeatingTimer: (intervalMs, work) => {
    setInterval(work, intervalMs);
  },
  startTheCarriedRuntime: startTheCarriedRuntimeAsAChildProcess,
  appConfigDirectory,
  thePersonSignedInToThisComputer: { kind: "person", name: accountNameOfThePersonSignedIn() },
  readMonotonicClockMs: () => performance.now(),
  mainWindowHostFactory: createElectronMainWindowHostFactory(
    windowPageUrl,
    builtWindowPreloadScript,
    !app.isPackaged,
    tatolabAppLog,
  ),
  trayIconHostFactory: createElectronTrayIconHostFactory(path.join(app.getAppPath(), "resources")),
  dockIconHost: {
    setActivationPolicy: (activationPolicy) => app.setActivationPolicy(activationPolicy),
  },
};

/** The running app, held by this module for the life of the process so the tray is never collected. */
export const tatolabRunningApp: Promise<TatolabRunningApp | null> = startTatolabApp(
  tatolabElectronAppShell,
  tatolabPlatformItems,
  tatolabAppLog,
).catch((startFailure: unknown) => {
  tatolabAppLog.error("Tatolab could not start", { failure: describeCaughtFailure(startFailure) });
  app.exit(1);
  return null;
});
