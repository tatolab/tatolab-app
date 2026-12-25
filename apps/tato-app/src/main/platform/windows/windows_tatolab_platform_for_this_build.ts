// Windows: the app runs the runtime unit it carries in its resources as its own child, and Windows
// Terminal or PowerShell opens a project.

import os from "node:os";
import type { TatolabAppLog } from "../../tatolab_app_log.js";
import { CommandLineToolLinkInTheHomeFolder } from "../command_line_tool_link_in_the_home_folder.js";
import { tatolabAppNotOpenedAtLogin, UNPACKAGED_APP_OPEN_AT_LOGIN_REFUSAL } from "../tatolab_app_opened_at_login.js";
import { UNPACKAGED_APP_UPDATE_REFUSAL } from "../tatolab_app_update_packaging.js";
import { NO_TATOLAB_COMMAND_LINE_TOOL_REFUSAL, tatolabCommandLineToolAt } from "../tatolab_command_line_tool.js";
import { localProofRuntimeEnvironment } from "../tatolab_machine_paths.js";
import type { TatolabPlatformForThisBuild, TatolabPlatformHostServices } from "../tatolab_platform_for_this_build.js";
import { howTheWindowReadsFramesOnWindows } from "./how_the_window_reads_frames_on_windows.js";
import { MediaAccessOfDesktopApps } from "./media_access_of_desktop_apps.js";
import { StartupAppOfThePerson } from "./startup_app_of_the_person.js";
import {
  runtimeUnitTheWindowsAppCarries,
  localApplicationDataFolder,
  tatolabMachinePathsOnWindowsForThisBuild,
} from "./tatolab_machine_paths.js";
import { WindowsTerminalOrPowershell } from "./windows_terminal_or_powershell.js";

/** Why a packaged app on Windows offers no updates of its own. */
export const WINDOWS_APP_UPDATE_REFUSAL = "On Windows, a newer Tato Studio is downloaded from tatolab.com and installed over this one.";

/** What runs the `tatolab` command on Windows, where the app links none: making a link there takes an administrator. */
export function howToRunTheCommandLineToolOnWindows(carriedCommandLineTool: string): string {
  return `Run ${carriedCommandLineTool}, or add its folder to your Path to type tatolab in any terminal.`;
}

/** The runtime unit the app carries, run as the app's child, and the Windows side of its terminal, startup app and privacy settings. */
export async function windowsTatolabPlatformForThisBuild(
  tatolabAppLog: TatolabAppLog,
  { appIsPackaged, appResourcesDirectory, homeDirectory, appLoginItemSettings, appMediaAccessSettings, graphicsCardOfTheWindows, aGraphicsCardDrawsTheWindows, chromiumGpuInformationNow }: TatolabPlatformHostServices,
): Promise<TatolabPlatformForThisBuild> {
  const machinePaths = tatolabMachinePathsOnWindowsForThisBuild(process.env, homeDirectory, os.tmpdir());
  const carriedRuntimeUnit = appIsPackaged ? runtimeUnitTheWindowsAppCarries(appResourcesDirectory) : null;
  const carriedCommandLineTool = carriedRuntimeUnit?.commandLineTool ?? null;
  tatolabAppLog.info("Tatolab app paths", {
    local_api_socket: machinePaths.localApiSocket,
    carried_runtime_in: appIsPackaged ? appResourcesDirectory : null,
    local_proof_test_machine_root: machinePaths.localProofTestMachine?.testMachineRoot ?? null,
    local_proof_runtime_loopback_http_port: machinePaths.localProofTestMachine?.runtimeLoopbackHttpPort ?? null,
  });
  return {
    carriedRuntime: carriedRuntimeUnit !== null
      ? {
          runtimeExecutable: carriedRuntimeUnit.runtimeExecutable,
          runtimeIsRunBy: "windows",
          // An app opened from the Start menu already has the Path a terminal has.
          runtimeEnvironment: Promise.resolve(localProofRuntimeEnvironment(machinePaths.localProofTestMachine)),
        }
      : null,
    commandLineToolLink: CommandLineToolLinkInTheHomeFolder.notOffered(
      carriedCommandLineTool === null ? NO_TATOLAB_COMMAND_LINE_TOOL_REFUSAL : howToRunTheCommandLineToolOnWindows(carriedCommandLineTool),
    ),
    localApiSocket: machinePaths.localApiSocket,
    appUpdatePackaging: { kind: "not_offered", reason: appIsPackaged ? WINDOWS_APP_UPDATE_REFUSAL : UNPACKAGED_APP_UPDATE_REFUSAL },
    terminalOpenedInAFolder: new WindowsTerminalOrPowershell({
      systemRoot: process.env["SystemRoot"] ?? "C:\\Windows",
      localApplicationData: localApplicationDataFolder(process.env["LOCALAPPDATA"], homeDirectory),
    }),
    tatolabCommandLineTool: tatolabCommandLineToolAt(carriedCommandLineTool),
    tatolabAppOpenedAtLogin: appIsPackaged ? new StartupAppOfThePerson(appLoginItemSettings) : tatolabAppNotOpenedAtLogin(UNPACKAGED_APP_OPEN_AT_LOGIN_REFUSAL),
    systemMediaAccess: new MediaAccessOfDesktopApps(appMediaAccessSettings, tatolabAppLog),
    howTheWindowReadsFramesNow: () => howTheWindowReadsFramesOnWindows(graphicsCardOfTheWindows, aGraphicsCardDrawsTheWindows(), chromiumGpuInformationNow()),
    aWaylandSessionWouldShowFramesFaster: false,
  };
}
