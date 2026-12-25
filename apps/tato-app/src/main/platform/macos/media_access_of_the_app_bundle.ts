// The camera and the microphone on macOS: TCC grants them to the app bundle, asking through its
// privacy prompt with the bundle's NSCameraUsageDescription and NSMicrophoneUsageDescription words.
// Tato Studio Camera, the Camera Extension the runtime helper carries, is allowed in Login Items &
// Extensions instead.

import type { TatolabAppLog } from "../../tatolab_app_log.js";
import type { Result } from "../../result.js";
import type { AppMediaAccessSettings, SystemMediaAccess, SystemMediaAccessAnswer, SystemMediaDevice } from "../system_media_access.js";

/** Privacy & Security's pane for each device, as System Settings opens it by URL. */
export const PRIVACY_PANE_URL_OF_THE_DEVICE: Readonly<Record<SystemMediaDevice, string>> = {
  camera: "x-apple.systempreferences:com.apple.preference.security?Privacy_Camera",
  microphone: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
};

/** Login Items & Extensions, where the person allows Tato Studio Camera under Camera Extensions, as System Settings opens it by URL. */
export const CAMERA_EXTENSIONS_PANE_URL = "x-apple.systempreferences:com.apple.LoginItems-Settings.extension";

/** The bundle's camera and microphone access, through Electron's media access. */
export class MediaAccessOfTheAppBundle implements SystemMediaAccess {
  constructor(
    private readonly appMediaAccessSettings: AppMediaAccessSettings,
    private readonly tatolabAppLog: TatolabAppLog,
  ) {}

  async askAheadFor(device: SystemMediaDevice): Promise<SystemMediaAccessAnswer> {
    const status = this.appMediaAccessSettings.readMediaAccessStatus(device);
    if (status === "granted") return { kind: "allowed" };
    if (status === "not-determined") {
      const asked = await this.appMediaAccessSettings.askForMediaAccess(device);
      if (asked.ok && asked.value) return { kind: "allowed" };
      if (!asked.ok) this.tatolabAppLog.warn("macOS did not ask for a device a view declares", { device, failure: asked.failure });
    }
    return { kind: "refused", settingsAppName: "System Settings", openWhereThePersonAllowsIt: () => void this.openThePrivacyPaneOf(device) };
  }

  async openWhereTatoStudioCameraIsAllowed(): Promise<Result<void, string>> {
    const opened = await this.appMediaAccessSettings.openExternalUrl(CAMERA_EXTENSIONS_PANE_URL);
    if (!opened.ok) this.tatolabAppLog.warn("System Settings did not open on Login Items & Extensions", { failure: opened.failure });
    return opened;
  }

  private async openThePrivacyPaneOf(device: SystemMediaDevice): Promise<void> {
    const opened = await this.appMediaAccessSettings.openExternalUrl(PRIVACY_PANE_URL_OF_THE_DEVICE[device]);
    if (!opened.ok) this.tatolabAppLog.warn("System Settings did not open on the privacy pane", { device, failure: opened.failure });
  }
}
