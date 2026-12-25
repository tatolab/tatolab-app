import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import type { RuntimeChildProcessExit } from "./carried_runtime.js";
import { startTheCarriedRuntimeAsAChildProcess } from "./carried_runtime_child_process.js";

/** `runtimeExecutable` started the Windows way, with a promise of how it ends. */
function startedTheWindowsWay(runtimeExecutable: string) {
  let reportExit: (runtimeChildProcessExit: RuntimeChildProcessExit) => void = () => {};
  const exited = new Promise<RuntimeChildProcessExit>((settle) => {
    reportExit = settle;
  });
  const started = startTheCarriedRuntimeAsAChildProcess({ runtimeExecutable, runtimeIsRunBy: "windows", runtimeEnvironment: Promise.resolve({}) }, reportExit);
  if (!started.ok) throw new Error(started.failure);
  return { exited, askItToStop: started.value.askItToStop };
}

test("a_missing_runtime_ends_in_the_words_of_the_failed_start", async () => {
  const ended = await startedTheWindowsWay(path.join(os.tmpdir(), "no-such-tatolabd.exe")).exited;
  expect(ended.exitStatus).toBeNull();
  expect(ended.lastStandardErrorLine).toContain("no-such-tatolabd.exe");
});

// The command prompt stands in for the runtime: it passes over the runtime's arguments and runs until its standard input closes.
test.runIf(process.platform === "win32")("closing_its_standard_input_lets_the_runtime_end_by_itself", async () => {
  const runtime = startedTheWindowsWay(process.env["ComSpec"] ?? "C:\\Windows\\System32\\cmd.exe");
  expect(await Promise.race([runtime.exited, new Promise((settle) => setTimeout(() => settle("still running"), 500))])).toBe("still running");
  runtime.askItToStop();
  expect(await runtime.exited).toEqual({ exitStatus: 0, endingSignal: null, lastStandardErrorLine: null });
});
