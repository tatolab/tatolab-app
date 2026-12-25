import { spawn, type ChildProcessByStdio, type SpawnOptionsWithStdioTuple, type StdioNull, type StdioPipe } from "node:child_process";
import type { Readable, Writable } from "node:stream";
import { describeCaughtFailure, succeeded, type Result } from "../result.js";
import type { CarriedRuntime, HowTheCarriedRuntimeIsRun, RuntimeChildProcess, RuntimeChildProcessExit } from "./carried_runtime.js";

/** The shell the runtime is started through, which macOS and Linux both keep at this path. */
const POSIX_SHELL_AT_ITS_SYSTEM_PATH = "/bin/sh";

// A GUI app on macOS starts with a soft limit of 256 open files, far below what a runtime with
// many projects holds; launchd gave the runtime 65536 as a soft limit. The shell raises the soft
// limit as far as the hard one allows, then `exec`s the runtime, so the child the app holds is
// `tatolabd` itself and SIGTERM reaches it.
const RAISE_THE_OPEN_FILE_LIMIT_THEN_EXEC_THE_RUNTIME = 'ulimit -n 65536 2>/dev/null || ulimit -n "$(ulimit -Hn)" 2>/dev/null; exec "$0" "$@"';

// The app holds the write end of the runtime's standard input and never writes to it. However the
// app ends, a quit, a crash, a kill or an update's quit that stopped waiting, the kernel closes it,
// and the runtime ends as a first SIGTERM ends it, so no runtime of an earlier copy outlives it. On
// Windows only a quit gives it that time: Node keeps a child in a job that Windows ends at once with
// an app that crashed or was killed, and the runtime's own job ends its nodes with it.
const RUNTIME_ENDS_WITH_ITS_STANDARD_INPUT_ARGUMENT = "--ends-with-its-standard-input";

// The app opens each project as its window shows it, so its runtime opens none that an earlier run,
// a quit with a project open, a CLI run or a test, left open: nothing runs that no window shows.
const RUNTIME_CLOSES_EVERY_PROJECT_AT_ITS_START_ARGUMENT = "--closes-every-project-at-its-start";

const RUNTIME_ARGUMENTS = [RUNTIME_ENDS_WITH_ITS_STANDARD_INPUT_ARGUMENT, RUNTIME_CLOSES_EVERY_PROJECT_AT_ITS_START_ARGUMENT];

function runtimeProcessStarted({ runtimeExecutable, runtimeIsRunBy }: CarriedRuntime, runtimeEnvironment: Readonly<Record<string, string>>): ChildProcessByStdio<Writable, null, Readable> {
  const spawnOptions: SpawnOptionsWithStdioTuple<StdioPipe, StdioNull, StdioPipe> = {
    env: { ...process.env, ...runtimeEnvironment },
    windowsHide: true,
    stdio: ["pipe", "ignore", "pipe"],
  };
  switch (runtimeIsRunBy) {
    case "a_posix_shell":
      return spawn(POSIX_SHELL_AT_ITS_SYSTEM_PATH, ["-c", RAISE_THE_OPEN_FILE_LIMIT_THEN_EXEC_THE_RUNTIME, runtimeExecutable, ...RUNTIME_ARGUMENTS], spawnOptions);
    case "windows":
      return spawn(runtimeExecutable, RUNTIME_ARGUMENTS, spawnOptions);
  }
}

/** Ask `runtimeProcess` to stop the way its platform lets a program end its own work first. */
function askTheRuntimeProcessToStop(runtimeProcess: ChildProcessByStdio<Writable, null, Readable>, runtimeIsRunBy: HowTheCarriedRuntimeIsRun): void {
  switch (runtimeIsRunBy) {
    case "a_posix_shell":
      runtimeProcess.kill("SIGTERM");
      return;
    case "windows":
      runtimeProcess.stdin.end();
      return;
  }
}

/** The last line of `text` with anything in it, or `null`. */
function lastLineWithWordsIn(text: string): string | null {
  const linesWithWords = text.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  return linesWithWords.at(-1) ?? null;
}

/**
 * Start `tatolabd` as the app's child once its environment is read, ending with its standard input,
 * which the app holds open, its standard output discarded as launchd discarded it, keeping the last line of its standard error for the words it ends with.
 * A runtime asked to stop before it started reads as ended at once and is never started, and one
 * that could not be started is reported as an exit in words.
 */
export function startTheCarriedRuntimeAsAChildProcess(
  carriedRuntime: CarriedRuntime,
  whenItExits: (runtimeChildProcessExit: RuntimeChildProcessExit) => void,
): Result<RuntimeChildProcess, string> {
  let lastStandardErrorLine: string | null = null;
  let exitReported = false;
  let askedToStop = false;
  let runtimeProcess: ChildProcessByStdio<Writable, null, Readable> | null = null;
  const reportTheExitOnce = (runtimeChildProcessExit: RuntimeChildProcessExit) => {
    if (exitReported) return;
    exitReported = true;
    whenItExits(runtimeChildProcessExit);
  };
  const startItWith = (runtimeEnvironment: Readonly<Record<string, string>>) => {
    if (askedToStop) return;
    // spawn throws at once for arguments or an environment it refuses, such as one holding a NUL byte.
    try {
      const startedProcess = runtimeProcessStarted(carriedRuntime, runtimeEnvironment);
      runtimeProcess = startedProcess;
      // A runtime that ends closes its end of the pipe; nothing is ever written, so that is the one error it can raise.
      startedProcess.stdin.on("error", () => {});
      startedProcess.stderr.setEncoding("utf8");
      startedProcess.stderr.on("data", (standardErrorText: string) => {
        lastStandardErrorLine = lastLineWithWordsIn(standardErrorText) ?? lastStandardErrorLine;
      });
      startedProcess.on("error", (startFailure) => {
        reportTheExitOnce({ exitStatus: null, endingSignal: null, lastStandardErrorLine: `the runtime could not be started: ${startFailure.message}` });
      });
      startedProcess.on("close", (exitStatus, endingSignal) => {
        reportTheExitOnce({ exitStatus, endingSignal, lastStandardErrorLine });
      });
    } catch (startFailure) {
      reportTheExitOnce({ exitStatus: null, endingSignal: null, lastStandardErrorLine: `${carriedRuntime.runtimeExecutable} could not be started: ${describeCaughtFailure(startFailure)}` });
    }
  };
  carriedRuntime.runtimeEnvironment.then(startItWith, (environmentFailure: unknown) => {
    reportTheExitOnce({ exitStatus: null, endingSignal: null, lastStandardErrorLine: `the runtime's environment could not be read: ${describeCaughtFailure(environmentFailure)}` });
  });
  return succeeded({
    askItToStop: () => {
      askedToStop = true;
      if (runtimeProcess === null) reportTheExitOnce({ exitStatus: null, endingSignal: "SIGTERM", lastStandardErrorLine: null });
      else askTheRuntimeProcessToStop(runtimeProcess, carriedRuntime.runtimeIsRunBy);
    },
  });
}
