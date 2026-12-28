import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL,
  tatolabAppUpdatePackagingOnWindows,
} from "./tatolab_app_update_packaging_on_windows.js";

let installFolder: string;
let appResourcesDirectory: string;

beforeEach(async () => {
  installFolder = await mkdtemp(path.join(os.tmpdir(), "tl-windows-install-"));
  appResourcesDirectory = path.join(installFolder, "resources");
  await mkdir(appResourcesDirectory);
});

afterEach(() => rm(installFolder, { recursive: true, force: true }));

test("an installed app updates through the installer", async () => {
  await writeFile(path.join(installFolder, "Uninstall Tato Studio.exe"), "");
  expect(await tatolabAppUpdatePackagingOnWindows(true, appResourcesDirectory)).toEqual({ kind: "nsis_installer" });
});

test("an app unpacked from a folder, or run from a checkout, updates nothing", async () => {
  expect(await tatolabAppUpdatePackagingOnWindows(true, appResourcesDirectory)).toEqual({ kind: "not_offered", reason: NOT_INSTALLED_BY_THE_INSTALLER_REFUSAL });
  expect(await tatolabAppUpdatePackagingOnWindows(false, appResourcesDirectory)).toEqual({ kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." });
});
