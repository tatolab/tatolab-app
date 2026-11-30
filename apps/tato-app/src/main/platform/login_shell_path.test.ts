import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { createTatolabAppLog } from "../tatolab_app_log.js";
import { failedWith, succeeded } from "../result.js";
import { loginShellPathBeforeTheAppPath, pathOfTheLoginShell, runtimeEnvironmentWithTheLoginShellPath, type ReadTheLoginShellPath } from "./login_shell_path.js";

const quietTatolabAppLog = createTatolabAppLog("error", () => {});
const scratchHome = path.join(os.tmpdir(), `tl-login-shell-${randomUUID()}`);

afterEach(async () => {
  await rm(scratchHome, { recursive: true, force: true });
});

/** A home folder whose login profile is `profile`, and an environment that reads only it. */
async function homeWithTheProfile(profile: string): Promise<NodeJS.ProcessEnv> {
  await mkdir(scratchHome, { recursive: true });
  await writeFile(path.join(scratchHome, ".profile"), profile);
  return { HOME: scratchHome, PATH: "/usr/bin:/bin", LD_LIBRARY_PATH: "/tmp/appimage/usr/lib" };
}

test("a_login_shell_prints_the_path_its_profile_sets_up_and_what_the_profile_prints_around_it_is_left_out", async () => {
  const shellEnvironment = await homeWithTheProfile('echo "Welcome back!"\nexport PATH="$HOME/.cargo/bin:$PATH"\n');

  const printed = await pathOfTheLoginShell("/bin/sh", shellEnvironment);
  expect(printed.ok && printed.value.split(":")[0]).toBe(`${scratchHome}/.cargo/bin`);
  expect(printed.ok && printed.value).not.toContain("Welcome");
});

test("a_login_shell_is_started_without_the_apps_library_path", async () => {
  const shellEnvironment = await homeWithTheProfile('export PATH="${LD_LIBRARY_PATH:-no-library-path}:$PATH"\n');

  const printed = await pathOfTheLoginShell("/bin/sh", shellEnvironment);
  expect(printed.ok && printed.value.split(":")[0]).toBe("no-library-path");
});

test("a_profile_that_reads_input_meets_its_end_at_once", async () => {
  const shellEnvironment = await homeWithTheProfile('read answer\nexport PATH="/after/read:$PATH"\n');

  const printed = await pathOfTheLoginShell("/bin/sh", shellEnvironment, 5_000);
  expect(printed.ok && printed.value.split(":")[0]).toBe("/after/read");
});

/** Whether a process with `pid` still runs. */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("a_profile_that_ignores_sigterm_and_leaves_something_holding_the_output_is_cut_off_within_the_limit_and_killed_with_all_it_started", async () => {
  const shellEnvironment = await homeWithTheProfile('trap "" TERM\necho $$ > "$HOME/shell.pid"\nsleep 30 &\necho $! > "$HOME/job.pid"\nsleep 30\n');
  const startedAtMs = Date.now();

  expect(await pathOfTheLoginShell("/bin/sh", shellEnvironment, 500)).toEqual(failedWith("/bin/sh did not print its PATH within 500 ms"));
  expect(Date.now() - startedAtMs).toBeLessThan(3_000);
  const pids = await Promise.all(["shell.pid", "job.pid"].map(async (pidFile) => Number((await readFile(path.join(scratchHome, pidFile), "utf8")).trim())));
  await expect.poll(() => pids.filter(isRunning), { timeout: 2_000 }).toEqual([]);
});

test("a_login_shell_that_fails_or_cannot_start_is_refused_in_words", async () => {
  const shellEnvironment = await homeWithTheProfile('echo "profile broke" >&2\nexit 4\n');

  expect(await pathOfTheLoginShell("/bin/sh", shellEnvironment)).toEqual(failedWith("profile broke"));
  const unstartable = await pathOfTheLoginShell(path.join(scratchHome, "no-such-shell"), shellEnvironment);
  expect(unstartable.ok ? "" : unstartable.failure).toMatch(/no-such-shell could not be run: .*ENOENT/);
});

test("the_login_shell_path_comes_first_and_keeps_each_app_folder_it_lacks_once", () => {
  expect(loginShellPathBeforeTheAppPath("/home/ada/.cargo/bin:/usr/bin:/bin", "/usr/bin:/snap/bin:/bin")).toBe("/home/ada/.cargo/bin:/usr/bin:/bin:/snap/bin");
  expect(loginShellPathBeforeTheAppPath("/usr/bin", undefined)).toBe("/usr/bin");
});

test("the_runtime_environment_holds_the_login_shell_path_under_the_local_proof_variables_or_keeps_the_app_path", async () => {
  const readsTheCargoFolder: ReadTheLoginShellPath = async () => succeeded("/home/ada/.cargo/bin");
  const localProof = { TATOLAB_TEST_MACHINE_ROOT: "/tmp/tatolab-proof" };

  const runtimeEnvironment = await runtimeEnvironmentWithTheLoginShellPath(localProof, quietTatolabAppLog, "/bin/bash", readsTheCargoFolder);
  expect(runtimeEnvironment["PATH"]?.split(":")[0]).toBe("/home/ada/.cargo/bin");
  expect(runtimeEnvironment["TATOLAB_TEST_MACHINE_ROOT"]).toBe("/tmp/tatolab-proof");

  const unreadable: ReadTheLoginShellPath = async () => failedWith("/bin/gone could not be run: ENOENT");
  expect(await runtimeEnvironmentWithTheLoginShellPath(localProof, quietTatolabAppLog, "/bin/gone", unreadable)).toEqual(localProof);
  expect(await runtimeEnvironmentWithTheLoginShellPath({}, quietTatolabAppLog, null, readsTheCargoFolder)).toEqual({});
});
