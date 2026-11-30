import { execFile } from "node:child_process";
import os from "node:os";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "../result.js";

/** How a program that ran ended, and what it wrote. */
export interface ProgramCompletion {
  /** Its exit status; `null` when a signal ended it. */
  exitStatus: number | null;
  /** The signal that ended it; `null` when it exited. */
  endingSignal: string | null;
  standardOutput: string;
  standardError: string;
}

/** Whether the program exited with status 0. */
export function programSucceeded(programCompletion: ProgramCompletion): boolean {
  return programCompletion.exitStatus === 0;
}

/** How the program ended, as Rust's `ExitStatus` prints it: `exit status: 1` or `signal: 15 (SIGTERM)`. */
export function describeHowTheProgramEnded(programCompletion: ProgramCompletion): string {
  if (programCompletion.exitStatus !== null) return `exit status: ${programCompletion.exitStatus}`;
  const endingSignal = programCompletion.endingSignal ?? "unknown";
  const endingSignalNumber = Object.entries(os.constants.signals).find(([signalName]) => signalName === endingSignal)?.[1];
  return endingSignalNumber === undefined ? `signal: ${endingSignal}` : `signal: ${endingSignalNumber} (${endingSignal})`;
}

/** What a program that failed said, in its own words: its standard error, else how it ended after `programName`. */
export function programsOwnWordsOrHowItEnded(programName: string, programCompletion: ProgramCompletion): string {
  const standardError = programCompletion.standardError.trim();
  return standardError === "" ? `${programName} ended with ${describeHowTheProgramEnded(programCompletion)}` : standardError;
}

/** How a program runs beyond its arguments: the app's own environment variables it is started without, any it is started with besides, and how long it may run before SIGTERM ends it. */
export interface ProgramRunOptions {
  readonly environmentVariablesLeftOut: readonly string[];
  readonly environmentVariablesAdded?: Readonly<Record<string, string>>;
  readonly timeoutMilliseconds?: number;
}

/** Runs a program to its end, as `runProgramToCompletion` does; a test's fake answers as the program would. */
export type ProgramRunner = (
  programPath: string,
  programArguments: readonly string[],
  programRunOptions?: ProgramRunOptions,
) => Promise<Result<ProgramCompletion, string>>;

/** The app's environment without `environmentVariablesLeftOut`. */
function environmentWithout(environmentVariablesLeftOut: readonly string[]): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([variableName]) => !environmentVariablesLeftOut.includes(variableName)));
}

/** Run `programPath` with `programArguments`, never through a shell, until it ends; refused only when it could not be started or run to its end. */
export function runProgramToCompletion(
  programPath: string,
  programArguments: readonly string[],
  programRunOptions: ProgramRunOptions = { environmentVariablesLeftOut: [] },
): Promise<Result<ProgramCompletion, string>> {
  return new Promise((settle) => {
    // execFile throws at once for arguments it refuses, such as one holding a NUL byte, and for a
    // spawn failure outside the few it reports through the callback.
    try {
      const environment = { ...environmentWithout(programRunOptions.environmentVariablesLeftOut), ...programRunOptions.environmentVariablesAdded };
      execFile(programPath, programArguments, { encoding: "utf8", env: environment, timeout: programRunOptions.timeoutMilliseconds ?? 0 }, (executionFailure, standardOutput, standardError) => {
        if (executionFailure === null) {
          settle(succeeded({ exitStatus: 0, endingSignal: null, standardOutput, standardError }));
          return;
        }
        // execFile reports a nonzero exit as a failure whose `code` is the exit status, and a program
        // it could not start, or whose output outran the buffer, as one whose `code` is a name such
        // as `ENOENT`.
        if (typeof executionFailure.code === "number" || executionFailure.signal) {
          settle(
            succeeded({
              exitStatus: typeof executionFailure.code === "number" ? executionFailure.code : null,
              endingSignal: executionFailure.signal ?? null,
              standardOutput,
              standardError,
            }),
          );
          return;
        }
        settle(failedWith(`${programPath} could not be run: ${executionFailure.message}`));
      });
    } catch (startFailure) {
      settle(failedWith(`${programPath} could not be run: ${describeCaughtFailure(startFailure)}`));
    }
  });
}
