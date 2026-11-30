import { expect, test } from "vitest";
import { createTatolabAppLog } from "../tatolab_app_log.js";
import { failedWith, succeeded } from "../result.js";
import type { ProgramCompletion, ProgramRunner, ProgramRunOptions } from "./run_program_to_completion.js";
import { loginShellPathBeforeTheAppPath, pathOfTheLoginShell, runtimePathFromTheLoginShell } from "./login_shell_path.js";

const quietTatolabAppLog = createTatolabAppLog("error", () => {});

function loginShellAnswering(completion: ProgramCompletion) {
  const runs: { programPath: string; programArguments: readonly string[]; programRunOptions: ProgramRunOptions | undefined }[] = [];
  const runProgram: ProgramRunner = async (programPath, programArguments, programRunOptions) => {
    runs.push({ programPath, programArguments, programRunOptions });
    return succeeded(completion);
  };
  return { runs, runProgram };
}

test("a_login_shell_is_asked_for_its_path_as_a_login_interactive_shell_within_a_time_limit", async () => {
  const { runs, runProgram } = loginShellAnswering({
    exitStatus: 0,
    endingSignal: null,
    standardOutput: "Welcome back!\n__TATOLAB_LOGIN_SHELL_PATH__/Users/ada/.cargo/bin:/opt/homebrew/bin:/usr/bin\n__TATOLAB_LOGIN_SHELL_PATH__",
    standardError: "",
  });

  expect(await pathOfTheLoginShell("/bin/zsh", runProgram)).toEqual(succeeded("/Users/ada/.cargo/bin:/opt/homebrew/bin:/usr/bin"));
  expect(runs).toHaveLength(1);
  expect(runs[0]?.programPath).toBe("/bin/zsh");
  expect(runs[0]?.programArguments.slice(0, 3)).toEqual(["-l", "-i", "-c"]);
  expect(runs[0]?.programRunOptions?.timeoutMilliseconds).toBeGreaterThan(0);
});

test("a_login_shell_that_fails_prints_nothing_or_cannot_run_is_refused_in_words", async () => {
  const failing = loginShellAnswering({ exitStatus: 1, endingSignal: null, standardOutput: "", standardError: "zsh: bad option\n" });
  expect(await pathOfTheLoginShell("/bin/zsh", failing.runProgram)).toEqual(failedWith("zsh: bad option"));

  const cutOff = loginShellAnswering({ exitStatus: null, endingSignal: "SIGTERM", standardOutput: "", standardError: "" });
  expect(await pathOfTheLoginShell("/bin/zsh", cutOff.runProgram)).toEqual(failedWith("/bin/zsh ended with signal: 15 (SIGTERM)"));

  const silent = loginShellAnswering({ exitStatus: 0, endingSignal: null, standardOutput: "no marks here", standardError: "" });
  expect(await pathOfTheLoginShell("/bin/zsh", silent.runProgram)).toEqual(failedWith("/bin/zsh printed no PATH"));

  const unstartable: ProgramRunner = async () => failedWith("/bin/gone could not be run: ENOENT");
  expect(await pathOfTheLoginShell("/bin/gone", unstartable)).toEqual(failedWith("/bin/gone could not be run: ENOENT"));
});

test("a_real_login_shell_prints_its_path", async () => {
  const printed = await pathOfTheLoginShell("/bin/sh");
  expect(printed.ok && printed.value.split(":")).toContain("/usr/bin");
});

test("the_login_shell_path_comes_first_and_keeps_each_app_folder_it_lacks_once", () => {
  expect(loginShellPathBeforeTheAppPath("/home/ada/.cargo/bin:/usr/bin:/bin", "/usr/bin:/snap/bin:/bin")).toBe("/home/ada/.cargo/bin:/usr/bin:/bin:/snap/bin");
  expect(loginShellPathBeforeTheAppPath("/usr/bin", undefined)).toBe("/usr/bin");
});

test("the_runtime_is_started_with_the_login_shell_path_or_keeps_the_app_path_when_it_cannot_be_read", async () => {
  const { runProgram } = loginShellAnswering({
    exitStatus: 0,
    endingSignal: null,
    standardOutput: "__TATOLAB_LOGIN_SHELL_PATH__/home/ada/.cargo/bin\n__TATOLAB_LOGIN_SHELL_PATH__",
    standardError: "",
  });
  const runtimePath = await runtimePathFromTheLoginShell(quietTatolabAppLog, "/bin/bash", runProgram);
  expect(runtimePath["PATH"]?.split(":")[0]).toBe("/home/ada/.cargo/bin");

  const unstartable: ProgramRunner = async () => failedWith("/bin/gone could not be run: ENOENT");
  expect(await runtimePathFromTheLoginShell(quietTatolabAppLog, "/bin/gone", unstartable)).toEqual({});
  expect(await runtimePathFromTheLoginShell(quietTatolabAppLog, null, runProgram)).toEqual({});
});
