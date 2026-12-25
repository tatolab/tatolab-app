import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { HeldRememberedSetting, RememberedSettingFile, X11_WARNING_DIALOG_SHOWN_FILE_NAME } from "./remembered_setting_file.js";
import { StudioWarningsOfThisRun } from "./studio_warnings.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";

let appConfigDirectory: string;

beforeEach(async () => {
  appConfigDirectory = await mkdtemp(path.join(os.tmpdir(), "studio-warnings-"));
});

afterEach(async () => {
  await rm(appConfigDirectory, { recursive: true, force: true });
});

async function x11WarningDialogShownSwitch(): Promise<HeldRememberedSetting<boolean>> {
  return HeldRememberedSetting.load(RememberedSettingFile.x11WarningDialogShownInAppConfigDirectory(appConfigDirectory, createTatolabAppLog("error", () => {})));
}

test("a session no Wayland session would be faster than holds no warning", async () => {
  expect(new StudioWarningsOfThisRun(false, await x11WarningDialogShownSwitch()).warningsNow()).toEqual([]);
});

test("a session a Wayland one would be faster than holds the X11 warning, whose dialog is due until it is shown once on this machine", async () => {
  const warnings = new StudioWarningsOfThisRun(true, await x11WarningDialogShownSwitch());
  expect(warnings.warningsNow()).toEqual([{ kind: "viewer_frames_copied_on_x11", first_open_dialog_due: true, detail: null }]);

  expect(await warnings.rememberTheDialogWasShown("viewer_frames_copied_on_x11")).toEqual({ ok: true, value: undefined });
  expect(warnings.warningsNow()).toEqual([{ kind: "viewer_frames_copied_on_x11", first_open_dialog_due: false, detail: null }]);
  expect(JSON.parse(await readFile(path.join(appConfigDirectory, X11_WARNING_DIALOG_SHOWN_FILE_NAME), "utf8"))).toEqual({ x11_warning_dialog_shown: true });

  const nextRun = new StudioWarningsOfThisRun(true, await x11WarningDialogShownSwitch());
  expect(nextRun.warningsNow()).toEqual([{ kind: "viewer_frames_copied_on_x11", first_open_dialog_due: false, detail: null }]);
});

test("Tato Studio Camera waiting for the person holds its warning, whose dialog shows again each time it starts holding", async () => {
  const warnings = new StudioWarningsOfThisRun(false, await x11WarningDialogShownSwitch());
  warnings.keepTheTatoStudioCameraState({ state: "running" });
  expect(warnings.warningsNow()).toEqual([]);

  warnings.keepTheTatoStudioCameraState({ state: "waiting_for_approval" });
  expect(warnings.warningsNow()).toEqual([{ kind: "tato_studio_camera_waiting_for_approval", first_open_dialog_due: true, detail: null }]);
  expect(await warnings.rememberTheDialogWasShown("tato_studio_camera_waiting_for_approval")).toEqual({ ok: true, value: undefined });
  warnings.keepTheTatoStudioCameraState({ state: "waiting_for_approval" });
  expect(warnings.warningsNow()).toEqual([{ kind: "tato_studio_camera_waiting_for_approval", first_open_dialog_due: false, detail: null }]);

  warnings.keepTheTatoStudioCameraState({ state: "not_running" });
  expect(warnings.warningsNow()).toEqual([{ kind: "tato_studio_camera_not_running", first_open_dialog_due: true, detail: null }]);

  warnings.keepTheTatoStudioCameraState({ state: "waiting_for_restart" });
  expect(warnings.warningsNow()).toEqual([{ kind: "tato_studio_camera_waiting_for_restart", first_open_dialog_due: true, detail: null }]);

  warnings.keepTheTatoStudioCameraState({ state: "refused", because: "Move Tato Studio to the Applications folder and open it again" });
  expect(warnings.warningsNow()).toEqual([
    { kind: "tato_studio_camera_refused", first_open_dialog_due: true, detail: "Move Tato Studio to the Applications folder and open it again" },
  ]);

  warnings.keepTheTatoStudioCameraState(null);
  expect(warnings.warningsNow()).toEqual([]);
});
