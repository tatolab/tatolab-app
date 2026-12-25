// The main window's Windows looks: the system's own title bar, and no Dock.

import type { DockIconHost, MainWindowChrome } from "../main_window_chrome.js";

/** The system's own title bar and borders, which snap layouts and the window's system menu live on. */
export const WINDOWS_MAIN_WINDOW_CHROME: MainWindowChrome = { titleBarStyle: "default" };

/** Nothing to show or hide: Windows has no Dock, and the window's own taskbar button comes and goes with the window. */
export function setWindowsDockIconVisible(_dockIconHost: DockIconHost, _dockIconVisible: boolean): void {}
