import path from "node:path";
import { isAFileOnThisMachine } from "../../file_system_entries_on_this_machine.js";
import { UNPACKAGED_APP_UPDATE_REFUSAL, type TatolabAppUpdatePackaging } from "../tatolab_app_update_packaging.js";

/** Why a packaged app the installer did not install offers no updates. */
export const NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL = "Only a Tato Studio its installer installed updates itself. Download the installer from tatolab.com.";

/**
 * How a Windows build whose resources are in `appResourcesDirectory` updates itself: the newer version's installer, whose SHA-512
 * the update feed names; not offered without the uninstaller the installer puts beside the app.
 */
export async function tatolabAppUpdatePackagingOnWindows(appIsPackaged: boolean, appResourcesDirectory: string): Promise<TatolabAppUpdatePackaging> {
  if (!appIsPackaged) return { kind: "not_offered", reason: UNPACKAGED_APP_UPDATE_REFUSAL };
  const theInstallerInstalledTheApp = await isAFileOnThisMachine(path.join(path.dirname(appResourcesDirectory), "Uninstall Tato Studio.exe"));
  if (!theInstallerInstalledTheApp) return { kind: "not_offered", reason: NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL };
  return { kind: "nsis_installer" };
}
