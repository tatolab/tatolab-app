import { spawn } from "node:child_process";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "../result.js";

/** Why a program could not be started: its errno code, such as `ENOENT`, and Node's words. */
export interface ProgramStartFailure {
  errorCode: string | null;
  description: string;
}

/** Starts a program left running on its own, in `workingFolder`; a test's fake in its tests. */
export type DetachedProgramStart = (programName: string, workingFolder: string, programArguments?: readonly string[], environmentAdded?: Readonly<Record<string, string>>) => Promise<Result<void, ProgramStartFailure>>;

/** `programName`, a path or a name on the PATH, started in `workingFolder` with `environmentAdded` to the app's own environment, detached and unwatched, settling once it has started or could not. Windows looks for a bare name in `workingFolder` first. */
export function startADetachedProgram(programName: string, workingFolder: string, programArguments: readonly string[] = [], environmentAdded: Readonly<Record<string, string>> = {}): Promise<Result<void, ProgramStartFailure>> {
  return new Promise((settle) => {
    try {
      const startedProgram = spawn(programName, programArguments, { cwd: workingFolder, env: { ...process.env, ...environmentAdded }, detached: true, stdio: "ignore" });
      startedProgram.once("spawn", () => {
        startedProgram.unref();
        settle(succeeded(undefined));
      });
      startedProgram.once("error", (startFailure: NodeJS.ErrnoException) => {
        settle(failedWith({ errorCode: startFailure.code ?? null, description: describeCaughtFailure(startFailure) }));
      });
    } catch (startFailure) {
      settle(failedWith({ errorCode: null, description: describeCaughtFailure(startFailure) }));
    }
  });
}
