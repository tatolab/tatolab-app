import { expect, test } from "vitest";
import { failedWith, succeeded } from "../../result.js";
import { createTatolabAppLog } from "../../tatolab_app_log.js";
import type { SystemMediaAccessStatus } from "../system_media_access.js";
import { MediaAccessOfDesktopApps } from "./media_access_of_desktop_apps.js";

function mediaAccessWhereWindowsSays(status: SystemMediaAccessStatus) {
  const urlsOpened: string[] = [];
  const mediaAccess = new MediaAccessOfDesktopApps(
    {
      readMediaAccessStatus: () => status,
      askForMediaAccess: async () => {
        throw new Error("Windows has no prompt to show");
      },
      openExternalUrl: async (url) => {
        urlsOpened.push(url);
        return succeeded(undefined);
      },
    },
    createTatolabAppLog("error", () => {}),
  );
  return { mediaAccess, urlsOpened };
}

test("a_device_switched_off_for_desktop_apps_is_refused_with_its_privacy_page_to_open", async () => {
  const { mediaAccess, urlsOpened } = mediaAccessWhereWindowsSays("denied");
  for (const device of ["camera", "microphone"] as const) {
    const answer = await mediaAccess.askAheadFor(device);
    if (answer.kind !== "refused") throw new Error(`${device} was answered ${answer.kind}`);
    expect(answer.settingsAppName).toBe("Windows Settings");
    answer.openWhereThePersonAllowsIt();
  }
  expect(urlsOpened).toEqual(["ms-settings:privacy-webcam", "ms-settings:privacy-microphone"]);
});

test("a_device_switched_on_is_allowed_and_one_windows_says_nothing_of_is_asked_by_no_system", async () => {
  expect(await mediaAccessWhereWindowsSays("granted").mediaAccess.askAheadFor("camera")).toEqual({ kind: "allowed" });
  expect(await mediaAccessWhereWindowsSays("not-determined").mediaAccess.askAheadFor("camera")).toEqual({ kind: "asked_by_no_system" });
});

test("tato_studio_camera_is_allowed_nowhere_on_windows", async () => {
  expect(await mediaAccessWhereWindowsSays("granted").mediaAccess.openWhereTatoStudioCameraIsAllowed()).toEqual(failedWith("Tato Studio Camera is a macOS camera, so Windows has nowhere to allow it"));
});
