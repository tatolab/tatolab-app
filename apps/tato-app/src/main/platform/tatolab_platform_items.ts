// Everything that differs by platform: where the app carries the runtime and the CLI, the machine's
// paths, the desktop's terminal, and the window's and the tray's platform looks. Each platform
// module exposes the same items, picked here, so the rest of the app never asks which platform it
// runs on; where a platform has nothing to do for one — Linux and Windows have no Dock icon — that item says so.

import type { PackageCatalogMachine, TatolabPlatform } from "../../shared/tatolab_backend_contract.js";
import type { TatolabAppLog } from "../tatolab_app_log.js";
import type { ApplicationMenu } from "./application_menu.js";
import type { DockIconHost, FullScreenWindowMechanism, MainWindowChrome } from "./main_window_chrome.js";
import type { TatolabPlatformForThisBuild, TatolabPlatformHostServices } from "./tatolab_platform_for_this_build.js";
import type { TrayIconImage } from "./tray_icon_image.js";
import { MACOS_FULL_SCREEN_WINDOW_MECHANISM, MACOS_MAIN_WINDOW_CHROME, setMacosDockIconVisible } from "./macos/main_window_chrome.js";
import { macosTatolabPlatformForThisBuild } from "./macos/macos_tatolab_platform_for_this_build.js";
import { MACOS_TRAY_ICON_IMAGE } from "./macos/tray_icon_image.js";
import { streamlibCommitFileTheAppCarriesBeside, viewerAddonThePackagedAppCarriesInItsFrameworks } from "./macos/tatolab_machine_paths.js";
import { LINUX_FULL_SCREEN_WINDOW_MECHANISM, LINUX_MAIN_WINDOW_CHROME, setLinuxDockIconVisible } from "./linux/main_window_chrome.js";
import { linuxTatolabPlatformForThisBuild } from "./linux/linux_tatolab_platform_for_this_build.js";
import { runtimeUnitTheLinuxPackageCarries } from "./linux/tatolab_machine_paths.js";
import { LINUX_TRAY_ICON_IMAGE } from "./linux/tray_icon_image.js";
import { WINDOWS_FULL_SCREEN_WINDOW_MECHANISM, WINDOWS_MAIN_WINDOW_CHROME, setWindowsDockIconVisible } from "./windows/main_window_chrome.js";
import { runtimeUnitTheWindowsAppCarries } from "./windows/tatolab_machine_paths.js";
import { WINDOWS_TRAY_ICON_IMAGE } from "./windows/tray_icon_image.js";
import { windowsTatolabPlatformForThisBuild } from "./windows/windows_tatolab_platform_for_this_build.js";

/** The platform items the app's lifecycle, window and tray use. */
export interface TatolabPlatformItems {
  platform: TatolabPlatform;
  /** This machine as the Marketplace catalog's `platforms` names one, so a module whose wheels leave it out is not offered. */
  machineModulesInstallOn: PackageCatalogMachine;
  trayIconImage: TrayIconImage;
  mainWindowChrome: MainWindowChrome;
  /** How a window showing a picture full screen fills its display. */
  fullScreenWindowMechanism: FullScreenWindowMechanism;
  applicationMenu: ApplicationMenu;
  setDockIconVisible(dockIconHost: DockIconHost, dockIconVisible: boolean): void;
  /** The AppUserModelID Windows groups this build's windows, notifications and startup entry under; `null` on a system that has none. */
  appUserModelIdOfTheBuild(tatolabAppIdentifier: string): string | null;
  /** Whether the app has Chromium draw its windows on the graphics card the runtime renders on, which Windows needs to share a picture between them. */
  windowsAreDrawnOnTheRuntimesGraphicsCard: boolean;
  /** The file naming the streamlib commit of the runtime the app carries, found from the app's resources folder; `null` where the app carries none. */
  streamlibCommitFileTheAppCarries(appResourcesDirectory: string): string | null;
  /** The viewer addon a packaged app carries, found from the app's resources folder. */
  viewerAddonThePackagedAppCarries(appResourcesDirectory: string): string;
  /** This platform's carried runtime, the command's link and the local API socket, built from the host's services. */
  tatolabPlatformForThisBuild(tatolabAppLog: TatolabAppLog, tatolabPlatformHostServices: TatolabPlatformHostServices): Promise<TatolabPlatformForThisBuild>;
}

/** This build's platform items, or `null` on an OS Tato Studio does not run on: macOS, Linux and Windows only. */
export function tatolabPlatformItemsForThisBuild(): TatolabPlatformItems | null {
  return tatolabPlatformItemsFor(process.platform, process.arch);
}

// Node names the CPU `x64` and `arm64`; a wheel's platform tag, and PEP 508's `platform_machine`
// with it, says `x86_64` on macOS and Linux and `AMD64` on Windows, and `aarch64` for 64-bit ARM on
// Linux, `arm64` on macOS and `ARM64` on Windows.
const PEP_508_LINUX_MACHINE_OF_NODES_ARCHITECTURE: Readonly<Record<string, string>> = { x64: "x86_64", arm64: "aarch64" };
const PEP_508_MACOS_MACHINE_OF_NODES_ARCHITECTURE: Readonly<Record<string, string>> = { x64: "x86_64", arm64: "arm64" };
const PEP_508_WINDOWS_MACHINE_OF_NODES_ARCHITECTURE: Readonly<Record<string, string>> = { x64: "AMD64", arm64: "ARM64" };

/** The platform items for Node's name of an OS and of a CPU, or `null` for an OS Tatolab does not run on. */
export function tatolabPlatformItemsFor(nodePlatformName: string, nodeArchitectureName: string): TatolabPlatformItems | null {
  switch (nodePlatformName) {
    case "darwin":
      return {
        platform: "macos",
        machineModulesInstallOn: { sys_platform: "darwin", platform_machine: PEP_508_MACOS_MACHINE_OF_NODES_ARCHITECTURE[nodeArchitectureName] ?? nodeArchitectureName },
        trayIconImage: MACOS_TRAY_ICON_IMAGE,
        mainWindowChrome: MACOS_MAIN_WINDOW_CHROME,
        fullScreenWindowMechanism: MACOS_FULL_SCREEN_WINDOW_MECHANISM,
        applicationMenu: "macos_menu_bar",
        setDockIconVisible: setMacosDockIconVisible,
        appUserModelIdOfTheBuild: () => null,
        windowsAreDrawnOnTheRuntimesGraphicsCard: false,
        streamlibCommitFileTheAppCarries: streamlibCommitFileTheAppCarriesBeside,
        viewerAddonThePackagedAppCarries: viewerAddonThePackagedAppCarriesInItsFrameworks,
        tatolabPlatformForThisBuild: macosTatolabPlatformForThisBuild,
      };
    case "linux":
      return {
        platform: "linux",
        machineModulesInstallOn: { sys_platform: "linux", platform_machine: PEP_508_LINUX_MACHINE_OF_NODES_ARCHITECTURE[nodeArchitectureName] ?? nodeArchitectureName },
        trayIconImage: LINUX_TRAY_ICON_IMAGE,
        mainWindowChrome: LINUX_MAIN_WINDOW_CHROME,
        fullScreenWindowMechanism: LINUX_FULL_SCREEN_WINDOW_MECHANISM,
        applicationMenu: "none",
        setDockIconVisible: setLinuxDockIconVisible,
        appUserModelIdOfTheBuild: () => null,
        windowsAreDrawnOnTheRuntimesGraphicsCard: false,
        streamlibCommitFileTheAppCarries: (appResourcesDirectory) => runtimeUnitTheLinuxPackageCarries(appResourcesDirectory).streamlibCommitFile,
        viewerAddonThePackagedAppCarries: (appResourcesDirectory) => runtimeUnitTheLinuxPackageCarries(appResourcesDirectory).viewerAddon,
        tatolabPlatformForThisBuild: linuxTatolabPlatformForThisBuild,
      };
    case "win32":
      return {
        platform: "windows",
        machineModulesInstallOn: { sys_platform: "win32", platform_machine: PEP_508_WINDOWS_MACHINE_OF_NODES_ARCHITECTURE[nodeArchitectureName] ?? nodeArchitectureName },
        trayIconImage: WINDOWS_TRAY_ICON_IMAGE,
        mainWindowChrome: WINDOWS_MAIN_WINDOW_CHROME,
        fullScreenWindowMechanism: WINDOWS_FULL_SCREEN_WINDOW_MECHANISM,
        applicationMenu: "none",
        setDockIconVisible: setWindowsDockIconVisible,
        appUserModelIdOfTheBuild: (tatolabAppIdentifier) => tatolabAppIdentifier,
        windowsAreDrawnOnTheRuntimesGraphicsCard: true,
        streamlibCommitFileTheAppCarries: (appResourcesDirectory) => runtimeUnitTheWindowsAppCarries(appResourcesDirectory).streamlibCommitFile,
        viewerAddonThePackagedAppCarries: (appResourcesDirectory) => runtimeUnitTheWindowsAppCarries(appResourcesDirectory).viewerAddon,
        tatolabPlatformForThisBuild: windowsTatolabPlatformForThisBuild,
      };
    default:
      return null;
  }
}
