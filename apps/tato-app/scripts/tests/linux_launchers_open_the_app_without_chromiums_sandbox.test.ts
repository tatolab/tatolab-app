// Tato Studio runs on Linux without Chromium's sandbox. The AppImage's entry,
// packaging/linux/AppRun, opens the app with --no-sandbox ahead of the arguments it was given.

import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";

const TATO_APP_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const APP_RUN = path.join(TATO_APP_ROOT, "packaging", "linux", "AppRun");

let appDirectory: string;

beforeEach(async () => {
  appDirectory = await mkdtemp(path.join(tmpdir(), "app-run-"));
  const appBinaryDirectory = path.join(appDirectory, "usr", "lib", "tatolab");
  await mkdir(appBinaryDirectory, { recursive: true });
  await writeFile(path.join(appBinaryDirectory, "Tatolab"), '#!/bin/sh\nfor argument in "$@"; do echo "$argument"; done\n');
  await chmod(path.join(appBinaryDirectory, "Tatolab"), 0o755);
});

afterEach(async () => {
  await rm(appDirectory, { recursive: true, force: true });
});

test("the AppImage opens the app with --no-sandbox and every argument it was given", async () => {
  const stdout = await new Promise<string>((resolve, reject) => {
    execFile(APP_RUN, ["--open", "a project"], { env: { PATH: "/usr/bin:/bin", APPDIR: appDirectory } }, (error, output) => {
      if (error === null) resolve(output);
      else reject(error);
    });
  });
  expect(stdout).toBe("--no-sandbox\n--open\na project\n");
});
