import { shell, systemPreferences } from "electron";
import type { AppMediaAccessSettings } from "../platform/system_media_access.js";
import { describeCaughtFailure, failedWith, succeeded } from "../result.js";

/** The app's camera and microphone access through Electron's `systemPreferences`, which reads it on macOS and Windows and asks for it on macOS alone. */
export const ELECTRON_APP_MEDIA_ACCESS_SETTINGS: AppMediaAccessSettings = {
  readMediaAccessStatus: (device) => systemPreferences.getMediaAccessStatus(device),
  askForMediaAccess: async (device) => {
    try {
      return succeeded(await systemPreferences.askForMediaAccess(device));
    } catch (askFailure) {
      return failedWith(describeCaughtFailure(askFailure));
    }
  },
  openExternalUrl: async (url) => {
    try {
      await shell.openExternal(url);
      return succeeded(undefined);
    } catch (openFailure) {
      return failedWith(describeCaughtFailure(openFailure));
    }
  },
};
