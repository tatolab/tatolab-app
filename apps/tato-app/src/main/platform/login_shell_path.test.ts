import { expect, test } from "vitest";
import { createTatolabAppLog } from "../tatolab_app_log.js";
import { failedWith, succeeded } from "../result.js";
import { loginShellPathBeforeTheAppPath, runtimeEnvironmentWithTheLoginShellPath, type ReadTheLoginShellPath } from "./login_shell_path.js";

const quietTatolabAppLog = createTatolabAppLog("error", () => {});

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
