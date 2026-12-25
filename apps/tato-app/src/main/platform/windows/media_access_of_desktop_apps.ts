// The camera and the microphone on Windows: no prompt asks for a desktop app. One switch in the
// privacy settings allows each device to every desktop app, and the person may have it off.

import { failedWith, type Result } from "../../result.js";
import type { TatolabAppLog } from "../../tatolab_app_log.js";
import type { AppMediaAccessSettings, SystemMediaAccess, SystemMediaAccessAnswer, SystemMediaDevice } from "../system_media_access.js";

/** The privacy page of each device, as Windows Settings opens it by URL. */
export const WINDOWS_PRIVACY_PAGE_URL_OF_THE_DEVICE: Readonly<Record<SystemMediaDevice, string>> = {
  camera: "ms-settings:privacy-webcam",
  microphone: "ms-settings:privacy-microphone",
};

/** What Windows' privacy switches say of the devices, through Electron's media access. */
export class MediaAccessOfDesktopApps implements SystemMediaAccess {
  constructor(
    private readonly appMediaAccessSettings: AppMediaAccessSettings,
    private readonly tatolabAppLog: TatolabAppLog,
  ) {}

  async askAheadFor(device: SystemMediaDevice): Promise<SystemMediaAccessAnswer> {
    switch (this.appMediaAccessSettings.readMediaAccessStatus(device)) {
      case "granted":
        return { kind: "allowed" };
      case "denied":
      case "restricted":
        return { kind: "refused", settingsAppName: "Windows Settings", openWhereThePersonAllowsIt: () => void this.openThePrivacyPageOf(device) };
      case "not-determined":
      case "unknown":
        return { kind: "asked_by_no_system" };
    }
  }

  async openWhereTatoStudioCameraIsAllowed(): Promise<Result<void, string>> {
    return failedWith("Tato Studio Camera is a macOS camera, so Windows has nowhere to allow it");
  }

  private async openThePrivacyPageOf(device: SystemMediaDevice): Promise<void> {
    const opened = await this.appMediaAccessSettings.openExternalUrl(WINDOWS_PRIVACY_PAGE_URL_OF_THE_DEVICE[device]);
    if (!opened.ok) this.tatolabAppLog.warn("Windows Settings did not open on the privacy page", { device, failure: opened.failure });
  }
}
