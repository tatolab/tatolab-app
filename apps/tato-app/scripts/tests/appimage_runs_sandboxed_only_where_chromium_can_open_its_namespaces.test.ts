// packaging/linux/AppRun, the AppImage's entry, runs the app with Chromium's sandbox only where
// Chromium can open a PID and a network namespace inside an unprivileged user namespace, and with
// --no-sandbox elsewhere: Ubuntu 24.04's AppArmor lets the user namespace open and then refuses
// every capability inside it, where a sandboxed launch dies with SIGTRAP at start. A stand-in
// `unshare` on PATH plays each machine.

import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test } from "vitest";

const TATO_APP_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const APP_RUN = path.join(TATO_APP_ROOT, "packaging", "linux", "AppRun");

type NamespaceMachine = "namespaces_open" | "apparmor_refuses_capabilities_inside" | "user_namespaces_off";

interface AppRunOutcome {
  exitCode: number;
  stdout: string;
  stderr: string;
}

let scratchDirectory: string;

beforeEach(async () => {
  scratchDirectory = await mkdtemp(path.join(tmpdir(), "app-run-"));
  const appDirectory = path.join(scratchDirectory, "AppDir", "usr", "lib", "tatolab");
  await mkdir(appDirectory, { recursive: true });
  await writeFile(path.join(appDirectory, "Tatolab"), '#!/bin/sh\necho "Tatolab $*"\n');
  await chmod(path.join(appDirectory, "Tatolab"), 0o755);
  const standInDirectory = path.join(scratchDirectory, "stand-ins");
  await mkdir(standInDirectory);
  // The outer call opens the user namespace and runs the rest; the inner call opens the PID and network namespaces.
  await writeFile(
    path.join(standInDirectory, "unshare"),
    `#!/bin/sh
case "$1" in
  --user)
    [ "$NAMESPACE_MACHINE" = user_namespaces_off ] && exit 1
    shift 2
    exec "$@" ;;
  --pid)
    [ "$NAMESPACE_MACHINE" = apparmor_refuses_capabilities_inside ] && { echo "unshare failed: Operation not permitted" >&2; exit 1; }
    exit 0 ;;
esac
exit 2
`,
  );
  await chmod(path.join(standInDirectory, "unshare"), 0o755);
});

afterEach(async () => {
  await rm(scratchDirectory, { recursive: true, force: true });
});

function runAppRunOn(namespaceMachine: NamespaceMachine): Promise<AppRunOutcome> {
  return new Promise((resolve) => {
    execFile(
      APP_RUN,
      ["--open", "a project"],
      {
        env: {
          PATH: `${path.join(scratchDirectory, "stand-ins")}:/usr/bin:/bin`,
          APPDIR: path.join(scratchDirectory, "AppDir"),
          NAMESPACE_MACHINE: namespaceMachine,
        },
      },
      (error, stdout, stderr) => {
        resolve({ exitCode: error === null ? 0 : Number(error.code ?? 1), stdout, stderr });
      },
    );
  });
}

test("where Chromium can open its namespaces the app runs sandboxed, with its arguments", async () => {
  const outcome = await runAppRunOn("namespaces_open");
  expect(outcome).toEqual({ exitCode: 0, stdout: "Tatolab --open a project\n", stderr: "" });
});

test("where AppArmor opens the user namespace but refuses capabilities inside, the app runs with --no-sandbox and says so", async () => {
  const outcome = await runAppRunOn("apparmor_refuses_capabilities_inside");
  expect(outcome.exitCode).toBe(0);
  expect(outcome.stdout).toBe("Tatolab --no-sandbox --open a project\n");
  expect(outcome.stderr).toContain("runs with --no-sandbox");
  expect(outcome.stderr).not.toContain("Operation not permitted");
});

test("where user namespaces are off the app runs with --no-sandbox and says so", async () => {
  const outcome = await runAppRunOn("user_namespaces_off");
  expect(outcome.exitCode).toBe(0);
  expect(outcome.stdout).toBe("Tatolab --no-sandbox --open a project\n");
  expect(outcome.stderr).toContain("runs with --no-sandbox");
});
