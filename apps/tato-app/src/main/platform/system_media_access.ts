// The system's own say over the camera and the microphone, which it gives the whole app once rather
// than any one view: macOS asks the person through its privacy prompt; Windows asks nobody and has one switch for every
// desktop app; Linux asks nobody. And where
// the person allows Tato Studio Camera, the virtual camera the carried runtime turns on, on macOS.

import type { Result } from "../result.js";

/** The devices a view may declare among its `capabilities` that the system guards. */
export const SYSTEM_MEDIA_DEVICES = ["camera", "microphone"] as const;

/** A device the system guards. */
export type SystemMediaDevice = (typeof SYSTEM_MEDIA_DEVICES)[number];

/** What the system answered for a device: allowed, refused with the settings app the person can allow it in, or that it asks nobody. */
export type SystemMediaAccessAnswer =
  | { kind: "allowed" }
  | { kind: "refused"; settingsAppName: string; openWhereThePersonAllowsIt: () => void }
  | { kind: "asked_by_no_system" };

/** The system's status for a device, as Electron spells it. */
export type SystemMediaAccessStatus = "not-determined" | "granted" | "denied" | "restricted" | "unknown";

/** Electron's media access for the app itself, which macOS and Windows have. */
export interface AppMediaAccessSettings {
  readMediaAccessStatus(device: SystemMediaDevice): SystemMediaAccessStatus;
  /** Show macOS's prompt for `device`, answering whether the person allowed it; macOS shows it only while the status is `not-determined`, and no other system has one. */
  askForMediaAccess(device: SystemMediaDevice): Promise<Result<boolean, string>>;
  /** Open `url` with the app the system hands it to, as its settings app for a settings URL. */
  openExternalUrl(url: string): Promise<Result<void, string>>;
}

/** The system's access to the camera and the microphone, asked for ahead of any use. */
export interface SystemMediaAccess {
  /** Ask for `device` now: the system prompts only while the person has not answered it, and answers at once after. */
  askAheadFor(device: SystemMediaDevice): Promise<SystemMediaAccessAnswer>;
  /** Open where the person allows Tato Studio Camera; refused where the system has no such place. */
  openWhereTatoStudioCameraIsAllowed(): Promise<Result<void, string>>;
}
