// Places streamlib's generated TypeScript control client, @tatolab/runtime-client, at the
// workspace's node_modules/@tatolab/runtime-client, which the main process is type-checked and
// bundled against. By default it is streamlib's sdk/tatolab-runtime-client/ at the commit
// apps/tato-app/tatolab-runtime-client-pin.json names, fetched once and kept while the pin holds.
// With --from-runtime-unit, a packaged build puts the copy the runtime unit it bundles carries in
// its place, refused when that copy serves another contract version than the pinned one, or when
// the unit was built from a streamlib that does not contain the pinned commit: within one contract
// version a later streamlib adds operations, which an older runtime answers as unknown.
//
// Exits 3 when streamlib cannot be reached. Runs as `npm ci`'s last step, so it imports nothing
// that has to be installed.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const USAGE = `Usage: node place_tatolab_runtime_client.mjs [--from-runtime-unit DIR] [--from-repository URL]
  --from-runtime-unit DIR  place DIR/lib/tatolab/runtime-client/ instead of the pinned copy
  --from-repository URL    fetch from URL instead of https://github.com/tatolab/streamlib.git; for
                           the tests, which fetch from a planted repository`;

const TATO_APP_ROOT = path.resolve(import.meta.dirname, "..");
const WORKSPACE_ROOT = path.resolve(TATO_APP_ROOT, "..", "..");
const PIN_FILE = path.join(TATO_APP_ROOT, "tatolab-runtime-client-pin.json");
const PLACED_PACKAGE = path.join(WORKSPACE_ROOT, "node_modules", "@tatolab", "runtime-client");
const PLACED_FROM_MARKER = path.join(PLACED_PACKAGE, ".placed-from");
const FULL_COMMIT = /^[0-9a-f]{40}$/;

class PlacingRefused extends Error {
  constructor(refusalWords, exitCode = 1) {
    super(refusalWords);
    this.exitCode = exitCode;
  }
}

function textOfTheFileIfPresent(filePath) {
  return existsSync(filePath) ? readFileSync(filePath, "utf8").trim() : "";
}

function parsedJsonFile(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function contractVersionOf(runtimeClientPackage) {
  return String(parsedJsonFile(path.join(runtimeClientPackage, "contract.json")).info?.["x-contract-version"] ?? "");
}

function gitSucceedsIn(repositoryDirectory, gitArguments) {
  const git = spawnSync("git", ["-C", repositoryDirectory, ...gitArguments], { stdio: "ignore" });
  if (git.error !== undefined) throw new PlacingRefused(`git could not be started: ${git.error.message}`);
  return git.status === 0;
}

/** Runs `useTheRepository` on an empty git repository in a temporary folder, removed afterwards. */
function inATemporaryGitRepository(useTheRepository) {
  const repositoryDirectory = mkdtempSync(path.join(tmpdir(), "tatolab-runtime-client-"));
  try {
    if (!gitSucceedsIn(repositoryDirectory, ["init", "-q"])) throw new PlacingRefused(`git could not make a repository in ${repositoryDirectory}`);
    return useTheRepository(repositoryDirectory);
  } finally {
    // Windows holds a file git has just closed for a moment longer.
    rmSync(repositoryDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/** Puts package.json and the files it lists, copied from `sourcePackage`, in the placed package's place. */
function placePackageFilesFrom(sourcePackage, placedFrom) {
  const stagedPackage = `${PLACED_PACKAGE}.staged`;
  rmSync(stagedPackage, { recursive: true, force: true });
  mkdirSync(stagedPackage, { recursive: true });
  for (const packageFile of ["package.json", ...parsedJsonFile(path.join(sourcePackage, "package.json")).files]) {
    const sourceFile = path.join(sourcePackage, packageFile);
    if (!existsSync(sourceFile)) throw new PlacingRefused(`${sourcePackage} lists ${packageFile} in package.json but does not hold it`);
    copyFileSync(sourceFile, path.join(stagedPackage, path.basename(packageFile)));
  }
  writeFileSync(path.join(stagedPackage, ".placed-from"), `${placedFrom}\n`);
  rmSync(PLACED_PACKAGE, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  renameSync(stagedPackage, PLACED_PACKAGE);
}

function placeThePinnedPackage(pinnedStreamlibCommit, streamlibRepositoryUrl) {
  if (textOfTheFileIfPresent(PLACED_FROM_MARKER) === `streamlib ${pinnedStreamlibCommit}`) return;
  inATemporaryGitRepository((fetchDirectory) => {
    if (!gitSucceedsIn(fetchDirectory, ["fetch", "-q", "--depth", "1", streamlibRepositoryUrl, pinnedStreamlibCommit])) {
      throw new PlacingRefused(`streamlib ${pinnedStreamlibCommit} could not be fetched from ${streamlibRepositoryUrl}`, 3);
    }
    if (!gitSucceedsIn(fetchDirectory, ["checkout", "-q", "FETCH_HEAD", "--", "sdk/tatolab-runtime-client"])) {
      throw new PlacingRefused(`streamlib ${pinnedStreamlibCommit} holds no sdk/tatolab-runtime-client`);
    }
    placePackageFilesFrom(path.join(fetchDirectory, "sdk", "tatolab-runtime-client"), `streamlib ${pinnedStreamlibCommit}`);
  });
}

/** Whether streamlib `unitCommit` contains `pinnedCommit`. Only commits are fetched (`tree:0`), so the whole history the check walks stays small. */
function streamlibCommitContainsThePin(pinnedCommit, unitCommit, streamlibRepositoryUrl, runtimeUnitDirectory) {
  return inATemporaryGitRepository((ancestryDirectory) => {
    if (!gitSucceedsIn(ancestryDirectory, ["fetch", "-q", "--filter=tree:0", streamlibRepositoryUrl, unitCommit])) {
      throw new PlacingRefused(`streamlib ${unitCommit}, which runtime unit ${runtimeUnitDirectory} was built from, could not be fetched from ${streamlibRepositoryUrl}`, 3);
    }
    return gitSucceedsIn(ancestryDirectory, ["merge-base", "--is-ancestor", pinnedCommit, unitCommit]);
  });
}

function placeTheRuntimeUnitsPackage(runtimeUnitDirectory, pinnedStreamlibCommit, streamlibRepositoryUrl) {
  const unitPackage = path.join(runtimeUnitDirectory, "lib", "tatolab", "runtime-client");
  if (!existsSync(path.join(unitPackage, "package.json"))) throw new PlacingRefused(`runtime unit ${runtimeUnitDirectory} carries no lib/tatolab/runtime-client`);
  const pinnedContractVersion = contractVersionOf(PLACED_PACKAGE);
  const unitContractVersion = contractVersionOf(unitPackage);
  if (unitContractVersion !== pinnedContractVersion) {
    throw new PlacingRefused(
      `runtime unit ${runtimeUnitDirectory} serves control contract version ${unitContractVersion}; Tato Studio is pinned to version ${pinnedContractVersion} (streamlib ${pinnedStreamlibCommit} in ${PIN_FILE})`,
    );
  }
  const unitStreamlibCommit = textOfTheFileIfPresent(path.join(runtimeUnitDirectory, "streamlib-commit"));
  if (!FULL_COMMIT.test(unitStreamlibCommit)) {
    throw new PlacingRefused(`runtime unit ${runtimeUnitDirectory} names no streamlib commit it was built from in streamlib-commit`);
  }
  if (!streamlibCommitContainsThePin(pinnedStreamlibCommit, unitStreamlibCommit, streamlibRepositoryUrl, runtimeUnitDirectory)) {
    throw new PlacingRefused(
      `runtime unit ${runtimeUnitDirectory} was built from streamlib ${unitStreamlibCommit}, which does not contain streamlib ${pinnedStreamlibCommit} that Tato Studio is pinned to in ${PIN_FILE}: the runtime is older than the one the app's code calls`,
    );
  }
  placePackageFilesFrom(unitPackage, `runtime unit ${runtimeUnitDirectory}`);
}

function placeAsAsked() {
  let asked;
  try {
    asked = parseArgs({ options: { "from-runtime-unit": { type: "string" }, "from-repository": { type: "string" } } }).values;
  } catch {
    throw new PlacingRefused(USAGE, 2);
  }
  const streamlibRepositoryUrl = asked["from-repository"] ?? "https://github.com/tatolab/streamlib.git";
  const pinnedStreamlibCommit = parsedJsonFile(PIN_FILE).streamlib_commit ?? "";
  if (!FULL_COMMIT.test(pinnedStreamlibCommit)) throw new PlacingRefused(`${PIN_FILE} names no full streamlib commit: ${pinnedStreamlibCommit}`);

  placeThePinnedPackage(pinnedStreamlibCommit, streamlibRepositoryUrl);
  if (asked["from-runtime-unit"] !== undefined) placeTheRuntimeUnitsPackage(asked["from-runtime-unit"], pinnedStreamlibCommit, streamlibRepositoryUrl);
  console.log(`${PLACED_PACKAGE}: ${textOfTheFileIfPresent(PLACED_FROM_MARKER)}`);
}

try {
  placeAsAsked();
} catch (failure) {
  console.error(failure instanceof PlacingRefused ? failure.message : failure);
  process.exitCode = failure instanceof PlacingRefused ? failure.exitCode : 1;
}
