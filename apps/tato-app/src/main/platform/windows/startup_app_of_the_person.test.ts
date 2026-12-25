import { expect, test } from "vitest";
import { failedWith, succeeded } from "../../result.js";
import type { AppLoginItemReading, AppLoginItemSettings } from "../tatolab_app_opened_at_login.js";
import { StartupAppOfThePerson } from "./startup_app_of_the_person.js";

/** Login-item settings holding `appLoginItem`, which a set changes as Electron does unless Windows refuses the write. */
function startupAppRegisteredAs(appLoginItem: AppLoginItemReading, windowsRefusesTheWrite = false): StartupAppOfThePerson {
  let appLoginItemNow = appLoginItem;
  const appLoginItemSettings: AppLoginItemSettings = {
    readAppLoginItem: () => appLoginItemNow,
    setAppOpensAtLogin: (openAtLogin) => {
      if (!windowsRefusesTheWrite) appLoginItemNow = { openAtLogin, executableWillLaunchAtLogin: openAtLogin };
      return succeeded(undefined);
    },
  };
  return new StartupAppOfThePerson(appLoginItemSettings);
}

test("a_startup_app_the_person_switched_off_in_task_manager_reads_as_off_and_turning_it_on_switches_it_back", async () => {
  const switchedOffInTaskManager = startupAppRegisteredAs({ openAtLogin: true, executableWillLaunchAtLogin: false });
  expect(await switchedOffInTaskManager.readOpenAtLogin()).toEqual({ kind: "off" });
  expect(await switchedOffInTaskManager.setOpenAtLogin(true)).toEqual(succeeded(undefined));
  expect(await switchedOffInTaskManager.readOpenAtLogin()).toEqual({ kind: "on" });
  expect(await switchedOffInTaskManager.setOpenAtLogin(false)).toEqual(succeeded(undefined));
  expect(await switchedOffInTaskManager.readOpenAtLogin()).toEqual({ kind: "off" });
});

test("a_change_windows_did_not_make_is_refused_with_where_to_make_it", async () => {
  expect(await startupAppRegisteredAs({ openAtLogin: false }, true).setOpenAtLogin(true)).toEqual(failedWith("Windows did not add Tato Studio to your startup apps. Turn it on in Settings › Apps › Startup."));
  expect(await startupAppRegisteredAs({ openAtLogin: true }, true).setOpenAtLogin(false)).toEqual(failedWith("Windows did not remove Tato Studio from your startup apps. Turn it off in Settings › Apps › Startup."));
});

test("a_refusal_in_electrons_words_is_kept", async () => {
  const startupApp = new StartupAppOfThePerson({ readAppLoginItem: () => ({ openAtLogin: false }), setAppOpensAtLogin: () => failedWith("the registry is read-only") });
  expect(await startupApp.setOpenAtLogin(true)).toEqual(failedWith("the registry is read-only"));
});
