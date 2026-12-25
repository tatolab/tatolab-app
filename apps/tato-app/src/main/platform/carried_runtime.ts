import type { Result } from "../result.js";

/**
 * How the runtime is started and asked to stop. `a_posix_shell` raises its open-file limit first and stops it with SIGTERM;
 * `windows` starts it with no console window and stops it by closing its standard input, since Windows has no signal but a kill.
 */
export type HowTheCarriedRuntimeIsRun = "a_posix_shell" | "windows";

/** The runtime a packaged app carries, which it runs as its own child process for as long as it runs. */
export interface CarriedRuntime {
  /** `tatolabd` inside the app: in the runtime helper bundle on macOS, in the app's resources on Linux and Windows. */
  runtimeExecutable: string;
  /** How this platform starts and stops a program. */
  runtimeIsRunBy: HowTheCarriedRuntimeIsRun;
  /** What the runtime is run with beyond the app's own environment, read once as the app starts and awaited only by a start: the login shell's PATH on macOS and Linux, and a local-proof build's test root and ports. */
  runtimeEnvironment: Promise<Readonly<Record<string, string>>>;
}

/** How a runtime the app started ended. */
export interface RuntimeChildProcessExit {
  /** Its exit status; `null` when a signal ended it. */
  exitStatus: number | null;
  /** The signal that ended it; `null` when it exited. */
  endingSignal: string | null;
  /** The last line it wrote to its standard error, which names a refusal in its own words; `null` when it wrote none. */
  lastStandardErrorLine: string | null;
}

/** A runtime the app started, while it runs. */
export interface RuntimeChildProcess {
  /** Send it SIGTERM, or on Windows close its standard input; `tatolabd` answers either by ending its nodes and exiting. */
  askItToStop(): void;
}

/** Starts `carriedRuntime` as a child of the app, calling `whenItExits` once it ends, or once a start that could not happen is known; refused in words only when it is refused before anything is tried. */
export type StartTheCarriedRuntimeAsAChildProcess = (
  carriedRuntime: CarriedRuntime,
  whenItExits: (runtimeChildProcessExit: RuntimeChildProcessExit) => void,
) => Result<RuntimeChildProcess, string>;
