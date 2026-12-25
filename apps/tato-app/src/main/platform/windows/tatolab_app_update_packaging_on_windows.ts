import { readFile } from "node:fs/promises";
import path from "node:path";
import { isAFileOnThisMachine } from "../../file_system_entries_on_this_machine.js";
import { UNPACKAGED_APP_UPDATE_REFUSAL, type TatolabAppUpdatePackaging } from "../tatolab_app_update_packaging.js";

/** Why a packaged app the installer did not install offers no updates. */
export const NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL = "Only a Tato Studio its installer installed updates itself. Download the installer from tatolab.com.";

/** Why an app that names no publisher offers no updates: electron-updater would install one anybody signed, or nobody. */
export const NO_PUBLISHER_TO_CHECK_AN_UPDATE_AGAINST_REFUSAL = "This Tato Studio is not a signed release, so it can't check who signed an update. Download the newer version from tatolab.com.";

// A quoted name alone counts: electron-updater checks no signature when the file reads as a null name, as `~` or a comment does.
/**
 * How a Windows build whose resources are in `appResourcesDirectory` updates itself: the newer version's installer, once it is
 * signed by the publisher `app-update.yml` names there; not offered without that name, or without the uninstaller the installer
 * puts beside the app.
 */
export async function tatolabAppUpdatePackagingOnWindows(appIsPackaged: boolean, appResourcesDirectory: string): Promise<TatolabAppUpdatePackaging> {
  if (!appIsPackaged) return { kind: "not_offered", reason: UNPACKAGED_APP_UPDATE_REFUSAL };
  const theInstallerInstalledTheApp = await isAFileOnThisMachine(path.join(path.dirname(appResourcesDirectory), "Uninstall Tato Studio.exe"));
  if (!theInstallerInstalledTheApp) return { kind: "not_offered", reason: NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL };
  const updaterConfig = await readFile(path.join(appResourcesDirectory, "app-update.yml"), "utf8").catch(() => "");
  if (!/^publisherName: "[^"\r\n]+"\r?$/m.test(updaterConfig)) return { kind: "not_offered", reason: NO_PUBLISHER_TO_CHECK_AN_UPDATE_AGAINST_REFUSAL };
  return { kind: "nsis_installer" };
}
