import { app } from "electron";
import type { AppLoginItemSettings } from "../platform/tatolab_app_opened_at_login.js";
import { describeCaughtFailure, failedWith, succeeded } from "../result.js";

/** The app's own login item through Electron: `SMAppService.mainApp` on macOS 13 and later, and on Windows its value under the person's `Run` registry key, named by the AppUserModelID. */
export const ELECTRON_APP_LOGIN_ITEM_SETTINGS: AppLoginItemSettings = {
  readAppLoginItem: () => {
    const loginItemSettings = app.getLoginItemSettings({ type: "mainAppService" });
    return { openAtLogin: loginItemSettings.openAtLogin, status: loginItemSettings.status, executableWillLaunchAtLogin: loginItemSettings.executableWillLaunchAtLogin };
  },
  setAppOpensAtLogin: (openAtLogin) => {
    try {
      app.setLoginItemSettings({ openAtLogin, type: "mainAppService" });
      return succeeded(undefined);
    } catch (loginItemFailure) {
      return failedWith(describeCaughtFailure(loginItemFailure));
    }
  },
};
