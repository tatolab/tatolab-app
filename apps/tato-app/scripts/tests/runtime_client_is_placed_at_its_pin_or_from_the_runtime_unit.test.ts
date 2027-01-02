// scripts/place_tatolab_runtime_client.mjs places @tatolab/runtime-client in the workspace's
// node_modules: the files its package.json lists, fetched from streamlib at the pinned commit and
// kept while the pin holds, or a runtime unit's own copy when that copy serves the pinned contract
// version and the unit was built from a streamlib holding the pinned commit. Each test copies the script into a scratch workspace and fetches from a planted streamlib.

import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Each test runs up to ten git and node processes, and a busy Windows machine can take seconds to start them.
vi.setConfig({ testTimeout: 60_000 });

const PLACE_RUNTIME_CLIENT_SCRIPT = fileURLToPath(new URL("../place_tatolab_runtime_client.mjs", import.meta.url));
const GIT_IDENTITY_ENVIRONMENT = {
  GIT_AUTHOR_NAME: "streamlib stand-in",
  GIT_AUTHOR_EMAIL: "stand-in@example.invalid",
  GIT_COMMITTER_NAME: "streamlib stand-in",
  GIT_COMMITTER_EMAIL: "stand-in@example.invalid",
};

interface ProgramOutcome {
  exitCode: number;
  stdout: string;
  stderr: string;
}

let scratchDirectory = "";
let scratchWorkspace = "";
let plantedStreamlib = "";

function runProgram(program: string, programArguments: string[], workingDirectory: string): Promise<ProgramOutcome> {
  return new Promise((resolveOutcome) => {
    execFile(program, programArguments, { cwd: workingDirectory, env: { ...process.env, ...GIT_IDENTITY_ENVIRONMENT } }, (programFailure, stdout, stderr) => {
      const exitCode = programFailure === null ? 0 : typeof programFailure.code === "number" ? programFailure.code : 1;
      resolveOutcome({ exitCode, stdout, stderr });
    });
  });
}

/** Writes a runtime client package serving `contractVersion` into `packageDirectory`, with one file its package.json does not list. */
async function writeRuntimeClientPackage(packageDirectory: string, contractVersion: number, clientSourceText: string): Promise<void> {
  await mkdir(packageDirectory, { recursive: true });
  await writeFile(path.join(packageDirectory, "package.json"), JSON.stringify({ name: "@tatolab/runtime-client", files: ["index.js", "contract.json"] }));
  await writeFile(path.join(packageDirectory, "index.js"), clientSourceText);
  await writeFile(path.join(packageDirectory, "contract.json"), JSON.stringify({ openrpc: "1.3.2", info: { "x-contract-version": contractVersion } }));
  await writeFile(path.join(packageDirectory, "unlisted_test_helper.mjs"), "not placed");
}

/** Commits a runtime client package in the planted streamlib and pins the scratch workspace to that commit. */
async function commitAndPinARuntimeClient(contractVersion: number, clientSourceText: string): Promise<string> {
  await writeRuntimeClientPackage(path.join(plantedStreamlib, "sdk", "tatolab-runtime-client"), contractVersion, clientSourceText);
  await runProgram("git", ["add", "-A"], plantedStreamlib);
  await runProgram("git", ["commit", "-q", "-m", `runtime client ${clientSourceText}`], plantedStreamlib);
  const commit = (await runProgram("git", ["rev-parse", "HEAD"], plantedStreamlib)).stdout.trim();
  await writeFile(path.join(scratchWorkspace, "apps", "tato-app", "tatolab-runtime-client-pin.json"), JSON.stringify({ streamlib_commit: commit }));
  return commit;
}

/** Commits a change in the planted streamlib that leaves the runtime client alone, answering the commit. */
async function commitAnotherStreamlibChange(changeName: string): Promise<string> {
  await writeFile(path.join(plantedStreamlib, `${changeName}.txt`), changeName);
  await runProgram("git", ["add", "-A"], plantedStreamlib);
  await runProgram("git", ["commit", "-q", "-m", changeName], plantedStreamlib);
  return (await runProgram("git", ["rev-parse", "HEAD"], plantedStreamlib)).stdout.trim();
}

/** Writes a runtime unit built from streamlib `streamlibCommit`, carrying a runtime client serving `contractVersion`. */
async function writeRuntimeUnitBuiltFrom(streamlibCommit: string, contractVersion: number, clientSourceText: string): Promise<string> {
  const runtimeUnit = path.join(scratchDirectory, "tatolab-runtime");
  await writeRuntimeClientPackage(path.join(runtimeUnit, "lib", "tatolab", "runtime-client"), contractVersion, clientSourceText);
  await writeFile(path.join(runtimeUnit, "streamlib-commit"), `${streamlibCommit}\n`);
  return runtimeUnit;
}

function placeTheRuntimeClient(...placeArguments: string[]): Promise<ProgramOutcome> {
  return runProgram(process.execPath, [path.join(scratchWorkspace, "apps", "tato-app", "scripts", "place_tatolab_runtime_client.mjs"), ...placeArguments], scratchWorkspace);
}

const placedPackage = () => path.join(scratchWorkspace, "node_modules", "@tatolab", "runtime-client");

beforeEach(async () => {
  scratchDirectory = await mkdtemp(path.join(tmpdir(), "place-runtime-client-"));
  scratchWorkspace = path.join(scratchDirectory, "workspace");
  plantedStreamlib = path.join(scratchDirectory, "streamlib");
  await mkdir(path.join(scratchWorkspace, "apps", "tato-app", "scripts"), { recursive: true });
  await copyFile(PLACE_RUNTIME_CLIENT_SCRIPT, path.join(scratchWorkspace, "apps", "tato-app", "scripts", "place_tatolab_runtime_client.mjs"));
  await mkdir(plantedStreamlib);
  await runProgram("git", ["init", "-q"], plantedStreamlib);
});

afterEach(async () => {
  await rm(scratchDirectory, { recursive: true, force: true });
});

test("the pinned commit's package is placed with only the files its package.json lists, and kept without a fetch while the pin holds", async () => {
  const pinnedCommit = await commitAndPinARuntimeClient(2, "pinned client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib);

  expect(placed.exitCode, placed.stderr).toBe(0);
  expect((await readdir(placedPackage())).sort()).toEqual([".placed-from", "contract.json", "index.js", "package.json"]);
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("pinned client");
  expect(await readFile(path.join(placedPackage(), ".placed-from"), "utf8")).toBe(`streamlib ${pinnedCommit}\n`);

  const placedAgain = await placeTheRuntimeClient("--from-repository", path.join(scratchDirectory, "no-streamlib-here"));
  expect(placedAgain.exitCode, placedAgain.stderr).toBe(0);
});

test("a new pin is fetched over the package an earlier pin placed", async () => {
  await commitAndPinARuntimeClient(2, "earlier client");
  await placeTheRuntimeClient("--from-repository", plantedStreamlib);
  await commitAndPinARuntimeClient(2, "later client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib);

  expect(placed.exitCode, placed.stderr).toBe(0);
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("later client");
});

test("a runtime unit's copy serving the pinned contract version, built from a later streamlib, takes the pinned copy's place", async () => {
  await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = await writeRuntimeUnitBuiltFrom(await commitAnotherStreamlibChange("a later operation"), 2, "the unit's client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode, placed.stderr).toBe(0);
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("the unit's client");
  expect(await readFile(path.join(placedPackage(), ".placed-from"), "utf8")).toBe(`runtime unit ${runtimeUnit}\n`);
});

test("a runtime unit built from the pinned commit itself is placed", async () => {
  const pinnedCommit = await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = await writeRuntimeUnitBuiltFrom(pinnedCommit, 2, "the unit's client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode, placed.stderr).toBe(0);
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("the unit's client");
});

test("a runtime unit built from a streamlib older than the pin is refused naming both commits, though it serves the pinned contract version", async () => {
  const olderStreamlibCommit = await commitAnotherStreamlibChange("before the operation the app calls");
  const pinnedCommit = await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = await writeRuntimeUnitBuiltFrom(olderStreamlibCommit, 2, "an older unit's client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode).toBe(1);
  expect(placed.stderr).toContain(
    `runtime unit ${runtimeUnit} was built from streamlib ${olderStreamlibCommit}, which does not contain streamlib ${pinnedCommit} that Tato Studio is pinned to`,
  );
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("pinned client");
});

test("a runtime unit naming no streamlib commit is refused", async () => {
  await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = path.join(scratchDirectory, "tatolab-runtime");
  await writeRuntimeClientPackage(path.join(runtimeUnit, "lib", "tatolab", "runtime-client"), 2, "the unit's client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode).toBe(1);
  expect(placed.stderr).toContain(`runtime unit ${runtimeUnit} names no streamlib commit it was built from in streamlib-commit`);
});

test("a runtime unit serving another contract version is refused naming both, and the pinned copy stays", async () => {
  const pinnedCommit = await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = path.join(scratchDirectory, "tatolab-runtime");
  await writeRuntimeClientPackage(path.join(runtimeUnit, "lib", "tatolab", "runtime-client"), 3, "a later unit's client");

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode).toBe(1);
  expect(placed.stderr).toContain(`runtime unit ${runtimeUnit} serves control contract version 3; Tato Studio is pinned to version 2 (streamlib ${pinnedCommit}`);
  expect(await readFile(path.join(placedPackage(), "index.js"), "utf8")).toBe("pinned client");
});

test("a runtime unit carrying no runtime client is refused", async () => {
  await commitAndPinARuntimeClient(2, "pinned client");
  const runtimeUnit = path.join(scratchDirectory, "tatolab-runtime");
  await mkdir(path.join(runtimeUnit, "lib", "tatolab"), { recursive: true });

  const placed = await placeTheRuntimeClient("--from-repository", plantedStreamlib, "--from-runtime-unit", runtimeUnit);

  expect(placed.exitCode).toBe(1);
  expect(placed.stderr).toContain(`runtime unit ${runtimeUnit} carries no lib/tatolab/runtime-client`);
});

test("a streamlib that cannot be reached exits 3 naming the pinned commit, placing nothing", async () => {
  const pinnedCommit = await commitAndPinARuntimeClient(2, "pinned client");

  const placed = await placeTheRuntimeClient("--from-repository", path.join(scratchDirectory, "no-streamlib-here"));

  expect(placed.exitCode).toBe(3);
  expect(placed.stderr).toContain(`streamlib ${pinnedCommit} could not be fetched`);
  await expect(readdir(placedPackage())).rejects.toThrow();
});
