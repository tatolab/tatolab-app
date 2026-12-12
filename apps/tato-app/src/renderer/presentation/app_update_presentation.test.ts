import { describe, expect, it } from "vitest";
import { APP_UPDATE_SCHEDULE_EXPLANATION, presentTatolabAppUpdate, presentTatolabAppUpdateAnnouncement, presentTatolabAppUpdateMenuEntry } from "./app_update_presentation";

describe("presentTatolabAppUpdate", () => {
  it("offers a check while nothing is under way, and says when it checks and that it downloads in the background", () => {
    expect(presentTatolabAppUpdate({ kind: "not_checked" })).toEqual({
      description: APP_UPDATE_SCHEDULE_EXPLANATION,
      action: { label: "Check for Updates…", command: "check_for_updates", isEnabled: true },
      checkAgainLabel: null,
      failure: null,
    });
    expect(presentTatolabAppUpdate({ kind: "up_to_date" }).description).toBe("Tato Studio is up to date.");
  });

  it("waits while a check, a download or an install is under way", () => {
    expect(presentTatolabAppUpdate({ kind: "checking" }).action?.isEnabled).toBe(false);
    expect(presentTatolabAppUpdate({ kind: "downloading", version: "0.47.0", percent: 42 })).toMatchObject({
      description: "Downloading Tato Studio 0.47.0… 42%",
      action: { isEnabled: false },
    });
    expect(presentTatolabAppUpdate({ kind: "installing", version: "0.47.0" })).toMatchObject({
      description: "Installing Tato Studio 0.47.0. Tato Studio reopens when it's done.",
      action: { isEnabled: false },
    });
  });

  it("offers Restart to Update once a newer version is staged", () => {
    expect(presentTatolabAppUpdate({ kind: "ready_to_restart", version: "0.47.0" })).toEqual({
      description: "Tato Studio 0.47.0 is ready. Restart to Update installs it.",
      action: { label: "Restart to Update", command: "take_the_newer_version", isEnabled: true },
      checkAgainLabel: "Check Again",
      failure: null,
    });
  });

  it("offers to download a newer version that did not download in the background, or a .deb's download through the browser", () => {
    expect(presentTatolabAppUpdate({ kind: "available", version: "0.47.0", delivery: "install_and_relaunch" })).toMatchObject({
      description: "Tato Studio 0.47.0 is available.",
      action: { label: "Download Update", command: "take_the_newer_version", isEnabled: true },
    });
    expect(presentTatolabAppUpdate({ kind: "available", version: "0.47.0", delivery: "open_the_download" })).toMatchObject({
      description: "Tato Studio 0.47.0 is available. Download Update downloads its .deb in your browser, for your package manager to install.",
      action: { label: "Download Update", command: "take_the_newer_version", isEnabled: true },
    });
  });

  it("names a failed check beside a version found or staged, which stays offered", () => {
    expect(presentTatolabAppUpdate({ kind: "ready_to_restart", version: "0.47.0", last_check_refusal: "HttpError: 503" })).toMatchObject({
      action: { label: "Restart to Update" },
      failure: "Couldn't check for a newer Tato Studio: HttpError: 503",
    });
    expect(presentTatolabAppUpdate({ kind: "available", version: "0.47.0", delivery: "open_the_download", last_check_refusal: "HttpError: 503" }).failure).toBe(
      "Couldn't check for a newer Tato Studio: HttpError: 503",
    );
  });

  it("offers Check Again beside the update control only while a version is found or staged", () => {
    expect(presentTatolabAppUpdate({ kind: "available", version: "0.47.0", delivery: "open_the_download" }).checkAgainLabel).toBe("Check Again");
    expect(presentTatolabAppUpdate({ kind: "available", version: "0.47.0", delivery: "install_and_relaunch" }).checkAgainLabel).toBe("Check Again");
    expect(presentTatolabAppUpdate({ kind: "ready_to_restart", version: "0.47.0" }).checkAgainLabel).toBe("Check Again");
    for (const appUpdate of [
      { kind: "not_checked" },
      { kind: "checking" },
      { kind: "up_to_date" },
      { kind: "downloading", version: "0.47.0", percent: 42 },
      { kind: "installing", version: "0.47.0" },
      { kind: "failed", refusal: "HttpError: 404" },
    ] as const) {
      expect(presentTatolabAppUpdate(appUpdate).checkAgainLabel).toBeNull();
    }
  });

  it("shows a failure in the updater's own words and offers the check again", () => {
    expect(presentTatolabAppUpdate({ kind: "failed", refusal: "net::ERR_NAME_NOT_RESOLVED" })).toEqual({
      description: APP_UPDATE_SCHEDULE_EXPLANATION,
      action: { label: "Check for Updates…", command: "check_for_updates", isEnabled: true },
      checkAgainLabel: null,
      failure: "Couldn't update Tato Studio: net::ERR_NAME_NOT_RESOLVED",
    });
  });

  it("shows why an app that cannot update itself offers no check", () => {
    expect(presentTatolabAppUpdate({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." })).toEqual({
      description: "Only a packaged Tato Studio updates itself.",
      action: null,
      checkAgainLabel: null,
      failure: null,
    });
  });
});

describe("presentTatolabAppUpdateMenuEntry", () => {
  it("names the version a restart installs, and otherwise reads as Settings' control", () => {
    expect(presentTatolabAppUpdateMenuEntry({ kind: "ready_to_restart", version: "0.47.0" })).toEqual({
      label: "Restart to Update to 0.47.0",
      command: "take_the_newer_version",
      isEnabled: true,
    });
    expect(presentTatolabAppUpdateMenuEntry({ kind: "up_to_date" })).toEqual({ label: "Check for Updates…", command: "check_for_updates", isEnabled: true });
    expect(presentTatolabAppUpdateMenuEntry({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." })).toBeNull();
  });
});

describe("presentTatolabAppUpdateAnnouncement", () => {
  it("asks whether to install a staged version, with Cancel, and names the version the app is now with Release Notes or OK", () => {
    expect(presentTatolabAppUpdateAnnouncement({ kind: "update_ready", version: "0.69.0" })).toEqual({
      title: "Tato Studio 0.69.0 is ready to install",
      explanation: "Installing it restarts Tato Studio, which stops every project it runs until you run it again.",
      confirmWords: "Install Update",
    });
    expect(presentTatolabAppUpdateAnnouncement({ kind: "update_landed", version: "0.69.0", release_notes_url: "https://github.com/tatolab/tatolab-app/releases/tag/v0.69.0" })).toEqual({
      title: "Tato Studio is now version 0.69.0",
      explanation: "Each project's dependencies are brought up to date automatically the next time it runs.",
      confirmWords: "Release Notes",
      dismissWords: "OK",
    });
  });
});
