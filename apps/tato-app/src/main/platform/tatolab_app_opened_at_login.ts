// The seam between "Open Tato Studio at login" and the desktop's own login items: the app's login
// item on macOS, its entry among the person's startup apps on Windows, an XDG autostart entry on Linux. It opens the app; the runtime starts at login
// through its own agent either way.

import type { TatolabAppOpenAtLogin } from "../../shared/tatolab_backend_contract.js";
import { failedWith, type Result } from "../result.js";

/** Why an unpackaged app does not offer to open at login: it runs from Electron's own bundle, which is not Tatolab. */
export const UNPACKAGED_APP_OPEN_AT_LOGIN_REFUSAL = "Only a packaged Tato Studio opens at login.";

/** Whether the desktop opens the app at login, and turning it on or off. */
export interface TatolabAppOpenedAtLogin {
  /** What the desktop reports now. */
  readOpenAtLogin(): Promise<TatolabAppOpenAtLogin>;
  /** Have the desktop open the app at login, or stop; refused in the desktop's own words, or with why it is not offered. */
  setOpenAtLogin(openAtLogin: boolean): Promise<Result<void, string>>;
}

/**
 * The app's login item as Electron reads it. `openAtLogin` says whether it is registered. `status` is macOS's alone:
 * `SMAppService.mainApp`'s, spelled `not-registered`, `enabled`, `requires-approval` or `not-found`, absent where Electron gives none.
 */
export interface AppLoginItemReading {
  openAtLogin: boolean;
  status?: string;
  /** Windows' alone: whether it opens a registered app, which it does not while the person has it switched off in Settings › Apps › Startup or Task Manager. */
  executableWillLaunchAtLogin?: boolean;
}

/** Electron's login-item settings for the app itself, which macOS and Windows have. */
export interface AppLoginItemSettings {
  readAppLoginItem(): AppLoginItemReading;
  /** Register or unregister the app's login item, switched on when registered; refused in Electron's words when it throws. */
  setAppOpensAtLogin(openAtLogin: boolean): Result<void, string>;
}

/** Opening at login where the build cannot: it reads and refuses `not_offered`, with why. */
export function tatolabAppNotOpenedAtLogin(reason: string): TatolabAppOpenedAtLogin {
  return {
    readOpenAtLogin: async () => ({ kind: "not_offered", reason }),
    setOpenAtLogin: async () => failedWith(reason),
  };
}
