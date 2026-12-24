import { expect, test } from "vitest";
import { describeHowTheProgramEnded, runProgramToCompletion } from "./run_program_to_completion.js";

test("a program's exit status and standard error come back, and one that cannot start is refused", async () => {
  expect(await runProgramToCompletion(process.execPath, ["-e", "process.stdout.write('out'); process.stderr.write('err'); process.exitCode = 113"])).toEqual({
    ok: true,
    value: { exitStatus: 113, endingSignal: null, standardOutput: "out", standardError: "err" },
  });

  const unstartable = await runProgramToCompletion("/nonexistent/launchctl", ["kickstart"]);
  expect(unstartable.ok ? "" : unstartable.failure).toMatch(/^\/nonexistent\/launchctl could not be run: .*ENOENT/);

  const refusedArgument = await runProgramToCompletion(process.execPath, ["-e", "true\u0000"]);
  expect(refusedArgument.ok ? "" : refusedArgument.failure.startsWith(`${process.execPath} could not be run: `)).toBe(true);
});

// A Windows program that is ended has an exit status and no signal.
test.skipIf(process.platform === "win32")("the signal that ended a program comes back", async () => {
  const signaled = await runProgramToCompletion(process.execPath, ["-e", "process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000)"]);
  expect(signaled.ok && describeHowTheProgramEnded(signaled.value)).toBe("signal: 15 (SIGTERM)");
});

test("a program is started without the environment variables it is asked to leave out, and with every other", async () => {
  process.env["TATOLAB_APP_TEST_LEFT_OUT"] = "left out";
  process.env["TATOLAB_APP_TEST_KEPT"] = "kept";
  try {
    const printed = await runProgramToCompletion(process.execPath, ["-e", "process.stdout.write(`${process.env.TATOLAB_APP_TEST_LEFT_OUT ?? 'unset'}|${process.env.TATOLAB_APP_TEST_KEPT ?? 'unset'}`)"], {
      environmentVariablesLeftOut: ["TATOLAB_APP_TEST_LEFT_OUT"],
    });
    expect(printed.ok && printed.value.standardOutput).toBe("unset|kept");
  } finally {
    delete process.env["TATOLAB_APP_TEST_LEFT_OUT"];
    delete process.env["TATOLAB_APP_TEST_KEPT"];
  }
});
