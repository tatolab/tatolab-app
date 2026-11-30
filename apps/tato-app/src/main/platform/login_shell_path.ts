// The PATH a person's terminal has. An app opened from the Dock, Finder or a desktop launcher
// inherits the session's bare PATH, without what a login shell's profile adds (`~/.cargo/bin`,
// Homebrew, `~/.local/bin`), so the runtime it starts finds none of the person's build tools.
// Asking the login shell for its PATH, as terminals and editors do, gives the runtime the same
// tools the person's own `uv sync` finds.

import os from "node:os";
import type { TatolabAppLog } from "../tatolab_app_log.js";
import { failedWith, succeeded, type Result } from "../result.js";
import { programsOwnWordsOrHowItEnded, programSucceeded, runProgramToCompletion, type ProgramRunner } from "./run_program_to_completion.js";

/** Marks where the login shell's PATH begins and ends in its output, which a profile may print around. */
const LOGIN_SHELL_PATH_MARK = "__TATOLAB_LOGIN_SHELL_PATH__";

/** How long a login shell may take to print its PATH; a profile that waits on a prompt is cut off here. */
const LOGIN_SHELL_PATH_TIMEOUT_MILLISECONDS = 10_000;

/** The person's login shell: `$SHELL`, else their account's shell; `null` when neither names one. */
export function theLoginShellOfThisAccount(shellVariable: string | undefined = process.env["SHELL"]): string | null {
  if (shellVariable !== undefined && shellVariable !== "") return shellVariable;
  try {
    const accountShell = os.userInfo().shell;
    return accountShell === null || accountShell === "" ? null : accountShell;
  } catch {
    return null;
  }
}

/** The PATH `loginShell` sets up as a login, interactive shell, read with `printenv` so any shell's syntax prints it; refused in words when it could not be read. */
export async function pathOfTheLoginShell(loginShell: string, runProgram: ProgramRunner = runProgramToCompletion): Promise<Result<string, string>> {
  const printThePathBetweenMarks = `printf '%s' ${LOGIN_SHELL_PATH_MARK}; printenv PATH; printf '%s' ${LOGIN_SHELL_PATH_MARK}`;
  const run = await runProgram(loginShell, ["-l", "-i", "-c", printThePathBetweenMarks], {
    environmentVariablesLeftOut: [],
    timeoutMilliseconds: LOGIN_SHELL_PATH_TIMEOUT_MILLISECONDS,
  });
  if (!run.ok) return run;
  if (!programSucceeded(run.value)) return failedWith(programsOwnWordsOrHowItEnded(loginShell, run.value));
  const [, betweenTheMarks] = run.value.standardOutput.split(LOGIN_SHELL_PATH_MARK);
  const loginShellPath = betweenTheMarks?.trim() ?? "";
  if (loginShellPath === "") return failedWith(`${loginShell} printed no PATH`);
  return succeeded(loginShellPath);
}

/** `loginShellPath`'s folders first, then each folder of `appPath` it does not hold, so nothing the app found goes missing. */
export function loginShellPathBeforeTheAppPath(loginShellPath: string, appPath: string | undefined): string {
  const folders = [...loginShellPath.split(":"), ...(appPath ?? "").split(":")].filter((folder) => folder !== "");
  return [...new Set(folders)].join(":");
}

/** The PATH the runtime is started with: the login shell's ahead of the app's, or nothing beyond the app's own environment when the login shell's could not be read. */
export async function runtimePathFromTheLoginShell(
  tatolabAppLog: TatolabAppLog,
  loginShell: string | null = theLoginShellOfThisAccount(),
  runProgram: ProgramRunner = runProgramToCompletion,
): Promise<Readonly<Record<string, string>>> {
  if (loginShell === null) {
    tatolabAppLog.warn("the runtime keeps the app's PATH: this account names no login shell", {});
    return {};
  }
  const loginShellPath = await pathOfTheLoginShell(loginShell, runProgram);
  if (!loginShellPath.ok) {
    tatolabAppLog.warn("the runtime keeps the app's PATH: the login shell's could not be read", { login_shell: loginShell, failure: loginShellPath.failure });
    return {};
  }
  const runtimePath = loginShellPathBeforeTheAppPath(loginShellPath.value, process.env["PATH"]);
  tatolabAppLog.info("the runtime is started with the login shell's PATH", { login_shell: loginShell, path: runtimePath });
  return { PATH: runtimePath };
}
