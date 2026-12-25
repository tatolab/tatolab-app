// "Open Tato Studio at login" on Windows: the app among the person's own startup apps, which
// Electron keeps under their `Run` registry key and Windows lists in Settings › Apps › Startup.

import type { TatolabAppOpenAtLogin } from "../../../shared/tatolab_backend_contract.js";
import { failedWith, succeeded, type Result } from "../../result.js";
import type { AppLoginItemReading, AppLoginItemSettings, TatolabAppOpenedAtLogin } from "../tatolab_app_opened_at_login.js";

/** On only while Windows opens the app: a startup app the person switched off in Settings or Task Manager stays registered. */
function openAtLoginFrom({ openAtLogin, executableWillLaunchAtLogin }: AppLoginItemReading): TatolabAppOpenAtLogin {
  return openAtLogin && executableWillLaunchAtLogin !== false ? { kind: "on" } : { kind: "off" };
}

/** The app among the person's startup apps, through Electron's login-item settings. */
export class StartupAppOfThePerson implements TatolabAppOpenedAtLogin {
  constructor(private readonly appLoginItemSettings: AppLoginItemSettings) {}

  async readOpenAtLogin(): Promise<TatolabAppOpenAtLogin> {
    return openAtLoginFrom(this.appLoginItemSettings.readAppLoginItem());
  }

  async setOpenAtLogin(openAtLogin: boolean): Promise<Result<void, string>> {
    const set = this.appLoginItemSettings.setAppOpensAtLogin(openAtLogin);
    if (!set.ok) return set;
    // Electron reports no registry write that Windows refused, so what is read back is what happened.
    const readBack = openAtLoginFrom(this.appLoginItemSettings.readAppLoginItem());
    if (readBack.kind === (openAtLogin ? "on" : "off")) return succeeded(undefined);
    return failedWith(
      openAtLogin
        ? "Windows did not add Tato Studio to your startup apps. Turn it on in Settings › Apps › Startup."
        : "Windows did not remove Tato Studio from your startup apps. Turn it off in Settings › Apps › Startup.",
    );
  }
}
