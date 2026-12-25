import type { CarriedRuntime } from "./carried_runtime.js";
import type { TatolabCommandLineToolLink } from "./command_line_tool_link_in_the_home_folder.js";
import type { AppLoginItemSettings, TatolabAppOpenedAtLogin } from "./tatolab_app_opened_at_login.js";
import type { TatolabAppUpdatePackaging } from "./tatolab_app_update_packaging.js";
import type { TatolabCommandLineTool } from "./tatolab_command_line_tool.js";
import type { TerminalOpenedInAFolder } from "./terminal_opened_in_a_folder.js";
import type { AppMediaAccessSettings, SystemMediaAccess } from "./system_media_access.js";
import type { GraphicsCardOfThisMachine, HowTheWindowReadsFrames } from "./viewer_image_frame_reading.js";

/** What this build's platform hands the app's controller. */
export interface TatolabPlatformForThisBuild {
  /** The runtime the app runs as its child; `null` in an unpackaged app, which carries none. */
  carriedRuntime: CarriedRuntime | null;
  /** `~/.local/bin/tatolab`, linked to the CLI the app carries; not offered on Windows, where making a link takes an administrator. */
  commandLineToolLink: TatolabCommandLineToolLink;
  localApiSocket: string;
  appUpdatePackaging: TatolabAppUpdatePackaging;
  /** The desktop's terminal, which the window's Terminal opens on a project folder. */
  terminalOpenedInAFolder: TerminalOpenedInAFolder;
  /** The `tatolab` CLI the build carries, whose version Settings › Command line reads. */
  tatolabCommandLineTool: TatolabCommandLineTool;
  /** "Open Tato Studio at login": the bundle's login item on macOS, its startup app on Windows, an XDG autostart entry on Linux; not offered by an unpackaged app. */
  tatolabAppOpenedAtLogin: TatolabAppOpenedAtLogin;
  /** The camera and the microphone as the system grants them to the app: TCC on macOS, the privacy switches for desktop apps on Windows, asked by no system on Linux. */
  systemMediaAccess: SystemMediaAccess;
  /** How a viewer reads the runtime's frames: an IOSurface the display imports on macOS; on Linux, imported under Wayland and copied through the CPU in any other session; on Windows, imported where the window is drawn on the runtime's graphics card. Asked as each viewer opens. */
  howTheWindowReadsFramesNow(): HowTheWindowReadsFrames;
  /** Whether signing in to another desktop session would have viewers import their frames instead of copying them: a Linux session outside Wayland. */
  aWaylandSessionWouldShowFramesFaster: boolean;
}

/** What a platform takes from the app around it to build its items. */
export interface TatolabPlatformHostServices {
  /** The person's home folder, under which `tatolab` is linked. */
  homeDirectory: string;
  /** The app binary's path, by which macOS finds its bundle and the runtime in it. */
  appExecutable: string;
  /** Whether the app runs from its own bundle or package; an unpackaged app runs from Electron's and carries no runtime. */
  appIsPackaged: boolean;
  /** The packaged app's resources folder, `process.resourcesPath`, where Linux and Windows find the runtime it carries. */
  appResourcesDirectory: string;
  /** Electron's login-item settings for the app itself, which macOS and Windows have. */
  appLoginItemSettings: AppLoginItemSettings;
  /** Electron's camera and microphone access for the app itself, which macOS and Windows have. */
  appMediaAccessSettings: AppMediaAccessSettings;
  /** The graphics card Chromium was told to draw the windows on; `null` where the platform leaves the choice to Chromium, or no card was found. */
  graphicsCardOfTheWindows: GraphicsCardOfThisMachine | null;
  /** Whether Chromium draws the windows on a graphics card now, rather than in software; known once a window has opened. */
  aGraphicsCardDrawsTheWindows(): boolean;
  /** What Chromium last said of the machine's graphics cards and the one it draws on, as Electron's `app.getGPUInfo("basic")` answers it; `null` until it did, and on a platform that leaves the card to Chromium. */
  chromiumGpuInformationNow(): unknown;
}
