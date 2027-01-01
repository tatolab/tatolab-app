// The main window's macOS looks: the hidden title bar the window draws under, and the Dock icon,
// shown only while the window is.

import type { DockIconHost, FullScreenWindowMechanism, MainWindowChrome } from "../main_window_chrome.js";

/** The hidden title bar the window draws under, with the 14 px traffic lights at its left end, centered 20 px down: the middle of the 40 px bars and the midline of the studio's title row. */
export const MACOS_MAIN_WINDOW_CHROME: MainWindowChrome = { titleBarStyle: "hidden", trafficLightPosition: { x: 18, y: 13 } };

/** A borderless window above the menu bar and the Dock, which the system's own full screen would put in a Space of its own. */
export const MACOS_FULL_SCREEN_WINDOW_MECHANISM: FullScreenWindowMechanism = "borderless_above_everything";

/** A regular app with a Dock icon while the window shows, an accessory without one otherwise. */
export function setMacosDockIconVisible(dockIconHost: DockIconHost, dockIconVisible: boolean): void {
  dockIconHost.setActivationPolicy(dockIconVisible ? "regular" : "accessory");
}
