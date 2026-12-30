// scripts/assemble-tatolab-app-bundle.sh places everything the runtime unit ships: it refuses a
// unit without uv or the video poster frame helper, which tatolabd runs from beside itself, a unit
// without the carried wheels and the uv metadata naming its carried Python, a unit whose bin/ or
// lib/tatolab/ holds something it does not place, a unit without the browser host's app bundle, a unit whose lib/tatolab/imports/ holds anything
// but pure-Python wheels, a unit whose lib/tatolab/samples/ holds no sample project, a unit without the Core Nodes project, and a unit
// built from any streamlib commit but the one the build resolved, a unit carrying one of the TypeScript compiler and the linter without
// the other, a unit whose compiler folder holds native code or a folder beside the compiler, and an extension SDK kit that holds code.
// Every refusal comes before it touches the bundle.

import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import { afterEach, beforeEach, expect, test } from "vitest";
import { anExtensionSdkKitPlantedIn } from "./extension_sdk_kit_planted.ts";

const TATO_APP_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const ASSEMBLE_SCRIPT = path.join(TATO_APP_ROOT, "scripts", "assemble-tatolab-app-bundle.sh");
const PLACED_RUNTIME_UNIT_BINARIES = ["tatolab", "tatolabd", "uv", "tatolab-video-poster-frame", "tatolab-video-codec-host"];
const PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES = ["lend", "imports", "samples", "core-projects", "carried-wheels", "python-downloads", "browser-host"];
const BROWSER_HOST_EXECUTABLE_IN_THE_UNIT = ["lib", "tatolab", "browser-host", "tatolab-browser-host.app", "Contents", "MacOS", "tatolab-browser-host"];
const LEND_DIST_INFO = "streamlib-0.69.178.dist-info";
const PURE_PYTHON_TESTPATTERN_WHEEL = "tatolab_testpattern-0.68.54-py3-none-any.whl";
const RESOLVED_STREAMLIB_COMMIT = "ef5c8b22995a90b1f7ae671e214c96480615c911";
const AN_OLDER_STREAMLIB_COMMIT = "f2ec4338a0d1c2b3e4f5a6b7c8d9e0f1a2b3c4d5";

interface AssembleScriptOutcome {
  exitCode: number;
  stderr: string;
}

function runTheAssembleScript(
  appBundle: string,
  runtimeUnitDirectory: string,
  assembleFlags: string[] = ["--streamlib-commit", RESOLVED_STREAMLIB_COMMIT, "--extension-sdk-kit", plantedExtensionSdkKit],
): Promise<AssembleScriptOutcome> {
  return new Promise((resolveOutcome) => {
    execFile("bash", [ASSEMBLE_SCRIPT, appBundle, runtimeUnitDirectory, ...assembleFlags], { cwd: TATO_APP_ROOT }, (scriptFailure, _stdout, stderr) => {
      const exitCode = scriptFailure === null ? 0 : typeof scriptFailure.code === "number" ? scriptFailure.code : -1;
      resolveOutcome({ exitCode, stderr });
    });
  });
}

let scratchDirectory = "";
let plantedAppBundle = "";
let plantedExtensionSdkKit = "";
beforeEach(async () => {
  scratchDirectory = await mkdtemp(path.join(tmpdir(), "tatolab-assemble-"));
  plantedExtensionSdkKit = await anExtensionSdkKitPlantedIn(scratchDirectory);
  plantedAppBundle = path.join(scratchDirectory, "Tato Studio.app");
  await mkdir(path.join(plantedAppBundle, "Contents", "MacOS"), { recursive: true });
  await writeFile(path.join(plantedAppBundle, "Contents", "MacOS", "Tato Studio"), "");
  await chmod(path.join(plantedAppBundle, "Contents", "MacOS", "Tato Studio"), 0o755);
});

afterEach(async () => {
  await rm(scratchDirectory, { recursive: true, force: true });
});

async function runtimeUnitPlantedWith(
  binaryNames: string[],
  libraryDirectoryNames: string[],
  builtFromStreamlibCommit: string | null = RESOLVED_STREAMLIB_COMMIT,
): Promise<string> {
  const runtimeUnitDirectory = path.join(scratchDirectory, "tatolab-runtime");
  await mkdir(path.join(runtimeUnitDirectory, "bin"), { recursive: true });
  if (builtFromStreamlibCommit !== null) await writeFile(path.join(runtimeUnitDirectory, "streamlib-commit"), `${builtFromStreamlibCommit}\n`);
  for (const libraryDirectoryName of libraryDirectoryNames) {
    await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", libraryDirectoryName), { recursive: true });
  }
  if (libraryDirectoryNames.includes("lend")) {
    await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "lend", "tatolab", "runtime"), { recursive: true });
    await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "lend", LEND_DIST_INFO), { recursive: true });
    await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "lend", LEND_DIST_INFO, "METADATA"), "Metadata-Version: 2.4\nName: streamlib\nRequires-Python: >=3.12\n");
  }
  if (libraryDirectoryNames.includes("python-downloads")) {
    await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "python-downloads", "uv-python-downloads.json"), "{}");
  }
  if (libraryDirectoryNames.includes("samples")) {
    await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "samples", "camera-display"), { recursive: true });
    await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "samples", "camera-display", "tatolab-project.json"), "{}");
  }
  if (libraryDirectoryNames.includes("core-projects")) {
    await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "core-projects", "tatolab-core-nodes"), { recursive: true });
    await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "core-projects", "tatolab-core-nodes", "tatolab-project.json"), "{}");
  }
  if (libraryDirectoryNames.includes("browser-host")) {
    await mkdir(path.join(runtimeUnitDirectory, ...BROWSER_HOST_EXECUTABLE_IN_THE_UNIT.slice(0, -1)), { recursive: true });
    await writeFile(path.join(runtimeUnitDirectory, ...BROWSER_HOST_EXECUTABLE_IN_THE_UNIT), "");
  }
  if (libraryDirectoryNames.includes("imports")) {
    await plantAWheelInTheUnitsImports(runtimeUnitDirectory, PURE_PYTHON_TESTPATTERN_WHEEL, [PURE_PYTHON_WHEEL_MEMBER]);
  }
  for (const binaryName of binaryNames) {
    await writeFile(path.join(runtimeUnitDirectory, "bin", binaryName), "");
    await chmod(path.join(runtimeUnitDirectory, "bin", binaryName), 0o755);
  }
  return runtimeUnitDirectory;
}

// A stored (uncompressed) zip of `wheelMembers`, so the tests need no zip tool of the machine's.
function storedZipArchiveOf(wheelMembers: { memberPath: string; memberBytes: Buffer }[]): Buffer {
  const localFileRecords: Buffer[] = [];
  const centralDirectoryRecords: Buffer[] = [];
  let localFileRecordOffset = 0;
  for (const { memberPath, memberBytes } of wheelMembers) {
    const memberPathBytes = Buffer.from(memberPath, "utf8");
    const memberCrc32 = crc32(memberBytes);
    const localFileHeader = Buffer.alloc(30);
    localFileHeader.writeUInt32LE(0x04034b50, 0);
    localFileHeader.writeUInt16LE(20, 4);
    localFileHeader.writeUInt32LE(memberCrc32, 14);
    localFileHeader.writeUInt32LE(memberBytes.length, 18);
    localFileHeader.writeUInt32LE(memberBytes.length, 22);
    localFileHeader.writeUInt16LE(memberPathBytes.length, 26);
    const centralDirectoryHeader = Buffer.alloc(46);
    centralDirectoryHeader.writeUInt32LE(0x02014b50, 0);
    centralDirectoryHeader.writeUInt16LE(20, 4);
    centralDirectoryHeader.writeUInt16LE(20, 6);
    centralDirectoryHeader.writeUInt32LE(memberCrc32, 16);
    centralDirectoryHeader.writeUInt32LE(memberBytes.length, 20);
    centralDirectoryHeader.writeUInt32LE(memberBytes.length, 24);
    centralDirectoryHeader.writeUInt16LE(memberPathBytes.length, 28);
    centralDirectoryHeader.writeUInt32LE(localFileRecordOffset, 42);
    localFileRecords.push(localFileHeader, memberPathBytes, memberBytes);
    centralDirectoryRecords.push(centralDirectoryHeader, memberPathBytes);
    localFileRecordOffset += localFileHeader.length + memberPathBytes.length + memberBytes.length;
  }
  const centralDirectory = Buffer.concat(centralDirectoryRecords);
  const endOfCentralDirectory = Buffer.alloc(22);
  endOfCentralDirectory.writeUInt32LE(0x06054b50, 0);
  endOfCentralDirectory.writeUInt16LE(wheelMembers.length, 8);
  endOfCentralDirectory.writeUInt16LE(wheelMembers.length, 10);
  endOfCentralDirectory.writeUInt32LE(centralDirectory.length, 12);
  endOfCentralDirectory.writeUInt32LE(localFileRecordOffset, 16);
  return Buffer.concat([...localFileRecords, centralDirectory, endOfCentralDirectory]);
}

const MACH_O_64_BIT_MAGIC_BYTES = Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0x0c, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00]);

async function plantAWheelInTheUnitsImports(
  runtimeUnitDirectory: string,
  wheelFileName: string,
  wheelMembers: { memberPath: string; memberBytes: Buffer }[],
): Promise<void> {
  const importsDirectory = path.join(runtimeUnitDirectory, "lib", "tatolab", "imports");
  await mkdir(importsDirectory, { recursive: true });
  await writeFile(path.join(importsDirectory, wheelFileName), storedZipArchiveOf(wheelMembers));
}

const PURE_PYTHON_WHEEL_MEMBER = { memberPath: "tatolab/testpattern/__init__.py", memberBytes: Buffer.from("") };

test("a unit without uv, the video poster frame helper or the video codec host is refused and the bundle is untouched", async () => {
  for (const missingBinaryName of ["uv", "tatolab-video-poster-frame", "tatolab-video-codec-host"]) {
    await rm(path.join(scratchDirectory, "tatolab-runtime"), { recursive: true, force: true });
    const runtimeUnitDirectory = await runtimeUnitPlantedWith(
      PLACED_RUNTIME_UNIT_BINARIES.filter((binaryName) => binaryName !== missingBinaryName),
      PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES,
    );
    const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
    expect(assembleOutcome.exitCode).toBe(1);
    expect(assembleOutcome.stderr).toContain(`is missing bin/${missingBinaryName}`);
    expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
  }
});

test("a unit whose bin/ holds a binary the bundle does not place is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith([...PLACED_RUNTIME_UNIT_BINARIES, "tatolab-something-new"], PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("bin/tatolab-something-new");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit whose lib/tatolab/ holds something the bundle does not place is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, [...PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES, "something-new"]);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("lib/tatolab/something-new");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit built from another streamlib commit is refused, naming both commits, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES, AN_OLDER_STREAMLIB_COMMIT);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain(AN_OLDER_STREAMLIB_COMMIT);
  expect(assembleOutcome.stderr).toContain(RESOLVED_STREAMLIB_COMMIT);
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit that names no streamlib commit is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES, null);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("names no streamlib commit");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("assembling without the streamlib commit the build resolved is a usage error", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory, []);
  expect(assembleOutcome.exitCode).toBe(2);
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit built from the resolved commit passes the commit check", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  // The test-root marker makes assemble stop at its next refusal, so the bundle is never built from planted files.
  await writeFile(path.join(runtimeUnitDirectory, "machine-directories-under-a-test-root"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("refusing to ship a test-root runtime unit");
  expect(assembleOutcome.stderr).not.toContain("streamlib");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});


test("a unit that carries the TypeScript control client is not refused for it", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, [...PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES, "runtime-client"]);
  // The test-root marker makes assemble stop at its next refusal, so the bundle is never built from planted files.
  await writeFile(path.join(runtimeUnitDirectory, "machine-directories-under-a-test-root"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("refusing to ship a test-root runtime unit");
  expect(assembleOutcome.stderr).not.toContain("runtime-client");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit with no carried wheels, or no uv metadata naming its carried Python, is refused and the bundle is untouched", async () => {
  for (const [presentLibraryDirectories, missingEntry] of [
    [["lend", "imports", "samples", "core-projects", "python-downloads"], "lib/tatolab/carried-wheels"],
    [["lend", "imports", "samples", "core-projects", "carried-wheels"], "lib/tatolab/python-downloads/uv-python-downloads.json"],
    [["lend", "imports", "core-projects", "carried-wheels", "python-downloads"], "lib/tatolab/samples"],
    [["lend", "imports", "samples", "carried-wheels", "python-downloads"], "lib/tatolab/core-projects/tatolab-core-nodes/tatolab-project.json"],
  ] as const) {
    await rm(path.join(scratchDirectory, "tatolab-runtime"), { recursive: true, force: true });
    const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, [...presentLibraryDirectories]);
    const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
    expect(assembleOutcome.exitCode).toBe(1);
    expect(assembleOutcome.stderr).toContain(`is missing ${missingEntry}`);
    expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
  }
});

test("a unit with no lib/tatolab/imports is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, ["lend", "samples", "core-projects", "carried-wheels", "python-downloads"]);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("is missing lib/tatolab/imports");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit whose lib/tatolab/imports holds no wheel is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, ["lend", "samples", "core-projects", "carried-wheels", "python-downloads", "browser-host"]);
  await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "imports"));
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("carries no first-party module wheel");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit whose lib/tatolab/samples holds no sample project is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, ["lend", "imports", "core-projects", "carried-wheels", "python-downloads", "browser-host"]);
  await mkdir(path.join(runtimeUnitDirectory, "lib", "tatolab", "samples"));
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("carries no sample project in lib/tatolab/samples");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit whose lib/tatolab/imports holds something but wheels is refused and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "imports", "tatolab-ops"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("lib/tatolab/imports/tatolab-ops, which is not a wheel");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a first-party module wheel carrying native code is refused, naming the member, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await plantAWheelInTheUnitsImports(runtimeUnitDirectory, "tatolab_compositor-0.68.54-cp312-cp312-macosx_26_0_arm64.whl", [
    PURE_PYTHON_WHEEL_MEMBER,
    { memberPath: "tatolab/compositor/_native.cpython-312-darwin.so", memberBytes: Buffer.from("") },
  ]);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("tatolab/compositor/_native.cpython-312-darwin.so is native code");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a first-party module wheel carrying a Mach-O under any name is refused, naming the member, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await plantAWheelInTheUnitsImports(runtimeUnitDirectory, "tatolab_ops-0.68.54-py3-none-any.whl", [
    PURE_PYTHON_WHEEL_MEMBER,
    { memberPath: "tatolab_ops-0.68.54.data/scripts/helper", memberBytes: MACH_O_64_BIT_MAGIC_BYTES },
  ]);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("tatolab_ops-0.68.54.data/scripts/helper is native code");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a hidden entry in lib/tatolab/imports is refused, since the copy would carry it", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "imports", ".DS_Store"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("lib/tatolab/imports/.DS_Store, which is not a wheel");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit without the browser host is refused, naming it, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(
    PLACED_RUNTIME_UNIT_BINARIES,
    PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES.filter((libraryDirectoryName) => libraryDirectoryName !== "browser-host"),
  );
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("is missing lib/tatolab/browser-host/tatolab-browser-host.app/Contents/MacOS/tatolab-browser-host");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a browser host directory holding anything but the host's app bundle is refused, naming it, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await writeFile(path.join(runtimeUnitDirectory, "lib", "tatolab", "browser-host", "libcef.so"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("ships lib/tatolab/browser-host/libcef.so, which this script does not place in the bundle");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

/** Plants the code checkers a unit carries beside tatolabd: oxlint, and tsc with `compilerFolderFiles` beside it. */
async function plantTheCodeCheckers(runtimeUnitDirectory: string, compilerFolderFiles: Record<string, string | Buffer>, plantTheLinter = true): Promise<void> {
  const compilerFolder = path.join(runtimeUnitDirectory, "bin", "typescript");
  await mkdir(compilerFolder, { recursive: true });
  for (const [fileName, contents] of Object.entries(compilerFolderFiles)) await writeFile(path.join(compilerFolder, fileName), contents);
  if (plantTheLinter) {
    await writeFile(path.join(runtimeUnitDirectory, "bin", "oxlint"), "");
    await chmod(path.join(runtimeUnitDirectory, "bin", "oxlint"), 0o755);
  }
}

test("a unit that carries the TypeScript compiler, its library files and the linter is not refused for them", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await plantTheCodeCheckers(runtimeUnitDirectory, { tsc: "", "lib.d.ts": "/// lib", LICENSE: "Apache-2.0", "NOTICE.txt": "notices" });
  // The test-root marker makes assemble stop at its next refusal, so the bundle is never built from planted files.
  await writeFile(path.join(runtimeUnitDirectory, "machine-directories-under-a-test-root"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("refusing to ship a test-root runtime unit");
  expect(assembleOutcome.stderr).not.toContain("typescript");
  expect(assembleOutcome.stderr).not.toContain("oxlint");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("a unit that carries Perfetto's trace processor is not refused for it", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith([...PLACED_RUNTIME_UNIT_BINARIES, "trace_processor_shell"], PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  // The test-root marker makes assemble stop at its next refusal, so the bundle is never built from planted files.
  await writeFile(path.join(runtimeUnitDirectory, "machine-directories-under-a-test-root"), "");
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("refusing to ship a test-root runtime unit");
  expect(assembleOutcome.stderr).not.toContain("trace_processor_shell");
});

test("a unit that carries one code checker without the other is refused, naming the missing one, and the bundle is untouched", async () => {
  for (const [compilerFolderFiles, plantTheLinter, missingEntry] of [
    [{ "lib.d.ts": "/// lib" }, true, "bin/typescript/tsc"],
    [{ tsc: "", "lib.d.ts": "/// lib" }, false, "bin/oxlint"],
  ] as const) {
    await rm(path.join(scratchDirectory, "tatolab-runtime"), { recursive: true, force: true });
    const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
    await plantTheCodeCheckers(runtimeUnitDirectory, compilerFolderFiles, plantTheLinter);
    const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
    expect(assembleOutcome.exitCode).toBe(1);
    expect(assembleOutcome.stderr).toContain(`is missing ${missingEntry}`);
    expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
  }
});

test("a unit whose compiler folder holds native code or a folder beside the compiler is refused, since Resources/typescript holds data only", async () => {
  for (const [plantedEntry, plant] of [
    ["bin/typescript/helper.dylib", (compilerFolder: string) => writeFile(path.join(compilerFolder, "helper.dylib"), MACH_O_64_BIT_MAGIC_BYTES)],
    ["bin/typescript/nested", (compilerFolder: string) => mkdir(path.join(compilerFolder, "nested"))],
  ] as const) {
    await rm(path.join(scratchDirectory, "tatolab-runtime"), { recursive: true, force: true });
    const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
    await plantTheCodeCheckers(runtimeUnitDirectory, { tsc: "", "lib.d.ts": "/// lib" });
    await plant(path.join(runtimeUnitDirectory, "bin", "typescript"));
    const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
    expect(assembleOutcome.exitCode).toBe(1);
    expect(assembleOutcome.stderr).toContain(`ships ${plantedEntry}, which Resources/typescript cannot carry`);
    expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
  }
});

test("an extension SDK kit that holds code is refused, naming the file, and the bundle is untouched", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  await writeFile(path.join(plantedExtensionSdkKit, "declarations", "helper.dylib"), MACH_O_64_BIT_MAGIC_BYTES);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory);
  expect(assembleOutcome.exitCode).toBe(1);
  expect(assembleOutcome.stderr).toContain("holds declarations/helper.dylib, which is code");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});

test("assemble without an extension SDK kit is refused with its usage", async () => {
  const runtimeUnitDirectory = await runtimeUnitPlantedWith(PLACED_RUNTIME_UNIT_BINARIES, PLACED_RUNTIME_UNIT_LIBRARY_DIRECTORIES);
  const assembleOutcome = await runTheAssembleScript(plantedAppBundle, runtimeUnitDirectory, ["--streamlib-commit", RESOLVED_STREAMLIB_COMMIT]);
  expect(assembleOutcome.exitCode).toBe(2);
  expect(assembleOutcome.stderr).toContain("--extension-sdk-kit DIR");
  expect(await readdir(path.join(plantedAppBundle, "Contents"))).toEqual(["MacOS"]);
});
