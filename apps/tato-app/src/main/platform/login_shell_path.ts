// The PATH a person's terminal has. An app opened from the Dock, Finder or a desktop launcher
// inherits the session's bare PATH, without what a login shell's profile adds (`~/.cargo/bin`,
// Homebrew, `~/.local/bin`), so the runtime it starts finds none of the person's build tools.
// Asking the login shell for its PATH, as terminals and editors do, gives the runtime the same
// tools the person's own `uv sync` finds.

import { spawn } from "node:child_process";
import os from "node:os";
import type { TatolabAppLog } from "../tatolab_app_log.js";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "../result.js";

/** Marks where the login shell's PATH begins and ends in its output, which a profile may print around. */
const LOGIN_SHELL_PATH_MARK = "__TATOLAB_LOGIN_SHELL_PATH__";

/** How long a login shell may take to print its PATH; a profile that waits on something is cut off here. */
export const LOGIN_SHELL_PATH_TIMEOUT_MILLISECONDS = 10_000;

/** The app's own variables a login shell is started without: an AppImage's library path would reach every tool the profile runs. */
const VARIABLES_THE_LOGIN_SHELL_IS_STARTED_WITHOUT: readonly string[] = ["LD_LIBRARY_PATH", "LD_PRELOAD"];

/** Reads the PATH a login shell sets up; a test's fake answers as the shell would. */
export type ReadTheLoginShellPath = (loginShell: string) => Promise<Result<string, string>>;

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

/**
 * The PATH `loginShell` sets up as a login, interactive shell, read with `printenv` so any shell's
 * syntax prints it; refused in the last words it wrote when it could not be read. The shell runs in its own process
 * group with no standard input, so a profile that reads input meets its end at once, and once
 * `timeoutMilliseconds` pass the whole group is killed and the read refused, even when an
 * interactive shell ignores SIGTERM or something the profile started still holds its output.
 */
export function pathOfTheLoginShell(
  loginShell: string,
  shellEnvironment: NodeJS.ProcessEnv = process.env,
  timeoutMilliseconds: number = LOGIN_SHELL_PATH_TIMEOUT_MILLISECONDS,
): Promise<Result<string, string>> {
  const printThePathBetweenMarks = `printf '%s' ${LOGIN_SHELL_PATH_MARK}; printenv PATH; printf '%s' ${LOGIN_SHELL_PATH_MARK}`;
  const environment = Object.fromEntries(Object.entries(shellEnvironment).filter(([variableName]) => !VARIABLES_THE_LOGIN_SHELL_IS_STARTED_WITHOUT.includes(variableName)));
  return new Promise((settle) => {
    let settled = false;
    const settleOnce = (result: Result<string, string>) => {
      if (settled) return;
      settled = true;
      clearTimeout(cutOff);
      settle(result);
    };
    let standardOutput = "";
    let standardError = "";
    let loginShellProcess: ReturnType<typeof spawn>;
    try {
      loginShellProcess = spawn(loginShell, ["-l", "-i", "-c", printThePathBetweenMarks], { stdio: ["ignore", "pipe", "pipe"], env: environment, detached: true });
    } catch (startFailure) {
      settle(failedWith(`${loginShell} could not be run: ${describeCaughtFailure(startFailure)}`));
      return;
    }
    // Killed once, while the shell may still lead it: after that its group id may name another group.
    let processGroupKilled = false;
    const killTheLoginShellsProcessGroup = () => {
      if (processGroupKilled || loginShellProcess.pid === undefined) return;
      processGroupKilled = true;
      try {
        process.kill(-loginShellProcess.pid, "SIGKILL");
      } catch {
        // The group has already ended.
      }
    };
    const cutOff = setTimeout(() => {
      killTheLoginShellsProcessGroup();
      settleOnce(failedWith(`${loginShell} did not print its PATH within ${timeoutMilliseconds} ms`));
    }, timeoutMilliseconds);
    loginShellProcess.stdout?.setEncoding("utf8").on("data", (text: string) => (standardOutput += text));
    loginShellProcess.stderr?.setEncoding("utf8").on("data", (text: string) => (standardError += text));
    loginShellProcess.on("error", (startFailure) => settleOnce(failedWith(`${loginShell} could not be run: ${startFailure.message}`)));
    loginShellProcess.on("exit", (exitStatus, endingSignal) => {
      // Whatever the profile left running in the group goes with the shell, so its pipes close.
      killTheLoginShellsProcessGroup();
      if (exitStatus !== 0) {
        const howItEnded = exitStatus === null ? `signal ${endingSignal ?? "unknown"}` : `exit status ${exitStatus}`;
        const lastStandardErrorLine = standardError.split("\n").map((line) => line.trim()).filter((line) => line !== "").at(-1);
        settleOnce(failedWith(lastStandardErrorLine ?? `${loginShell} ended with ${howItEnded}`));
      }
    });
    loginShellProcess.on("close", () => {
      const [, betweenTheMarks] = standardOutput.split(LOGIN_SHELL_PATH_MARK);
      const loginShellPath = betweenTheMarks?.trim() ?? "";
      settleOnce(loginShellPath === "" ? failedWith(`${loginShell} printed no PATH`) : succeeded(loginShellPath));
    });
  });
}

/** `loginShellPath`'s folders first, then each folder of `appPath` it does not hold, so nothing the app found goes missing. */
export function loginShellPathBeforeTheAppPath(loginShellPath: string, appPath: string | undefined): string {
  const folders = [...loginShellPath.split(":"), ...(appPath ?? "").split(":")].filter((folder) => folder !== "");
  return [...new Set(folders)].join(":");
}

/** What the runtime is started with beyond the app's own environment: the login shell's PATH ahead of the app's, unless it could not be read, then `runtimeEnvironment` over it. */
export async function runtimeEnvironmentWithTheLoginShellPath(
  runtimeEnvironment: Readonly<Record<string, string>>,
  tatolabAppLog: TatolabAppLog,
  loginShell: string | null = theLoginShellOfThisAccount(),
  readTheLoginShellPath: ReadTheLoginShellPath = pathOfTheLoginShell,
): Promise<Readonly<Record<string, string>>> {
  if (loginShell === null) {
    tatolabAppLog.warn("the runtime keeps the app's PATH: this account names no login shell", {});
    return runtimeEnvironment;
  }
  const loginShellPath = await readTheLoginShellPath(loginShell);
  if (!loginShellPath.ok) {
    tatolabAppLog.warn("the runtime keeps the app's PATH: the login shell's could not be read", { login_shell: loginShell, failure: loginShellPath.failure });
    return runtimeEnvironment;
  }
  const runtimePath = loginShellPathBeforeTheAppPath(loginShellPath.value, process.env["PATH"]);
  tatolabAppLog.info("the runtime is started with the login shell's PATH", { login_shell: loginShell, path: runtimePath });
  return { PATH: runtimePath, ...runtimeEnvironment };
}
