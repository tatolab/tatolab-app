// Where this build expects the runtime's pieces on Windows: the named pipe the runtime serves its
// local API on, as StreamLib's `streamlib-runtime-client-contract` names it
// (`streamlib_runtime_directory`, `windows_named_pipe`), and the runtime and CLI the app carries in
// its resources. A local-proof build's pipe is named for the runtime directory under its test root.
// They are Windows paths, spelled the same whichever OS runs the tests.

import { win32 as path } from "node:path";
import { isAWindowsPath } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { runtimeUnitInTheAppResources, type RuntimeUnitInTheAppResources } from "../runtime_unit_in_the_app_resources.js";
import { TATOLAB_APP_BUILD_FEATURES } from "../../tatolab_app_build_features.js";
import { localProofRuntimeLoopbackHttpPortFromTheAppEnvironment, type LocalProofTestMachine } from "../tatolab_machine_paths.js";

/** The local API's named pipe, before the fingerprint of the runtime directory it is for. */
const LOCAL_API_NAMED_PIPE_BEFORE_ITS_FINGERPRINT = "\\\\.\\pipe\\tatolab-local-api-";

/** The runtime directory inside `%LOCALAPPDATA%`. */
const RUNTIME_DIRECTORY_INSIDE_LOCAL_APPLICATION_DATA = "Tatolab\\run";

/** The folder a local-proof build keeps every machine directory under, in the temporary folder, when its own environment names none. */
const LOCAL_PROOF_TEST_MACHINE_ROOT_INSIDE_THE_TEMPORARY_FOLDER = "tatolab-proof";

/** Every path this build of the app reads on Windows. */
export interface TatolabMachinePathsOnWindows {
  /** The named pipe the runtime serves its local API on. */
  localApiSocket: string;
  /** The test root and loopback HTTP port a local-proof build runs its runtime with; `null` for a real build. */
  localProofTestMachine: LocalProofTestMachine | null;
}

/** The paths this build uses for the user whose home folder is `homeDirectory`, with `temporaryDirectory` for a local-proof build. */
export function tatolabMachinePathsOnWindowsForThisBuild(appEnvironment: NodeJS.ProcessEnv, homeDirectory: string, temporaryDirectory: string): TatolabMachinePathsOnWindows {
  return TATOLAB_APP_BUILD_FEATURES.machineDirectoriesUnderATestRoot
    ? tatolabMachinePathsOnWindowsUnderALocalProofTestRoot(localProofTestMachineOnWindows(appEnvironment, temporaryDirectory))
    : tatolabMachinePathsOnWindowsForTheRealMachine(localApplicationDataFolder(appEnvironment["LOCALAPPDATA"], homeDirectory));
}

/** The real machine's paths for the user whose own application data is in `localApplicationData`. */
export function tatolabMachinePathsOnWindowsForTheRealMachine(localApplicationData: string): TatolabMachinePathsOnWindows {
  return {
    localApiSocket: localApiNamedPipeOfTheRuntimeDirectory(pathUnder(localApplicationData, RUNTIME_DIRECTORY_INSIDE_LOCAL_APPLICATION_DATA)),
    localProofTestMachine: null,
  };
}

/** The paths under `localProofTestMachine`'s root, laid out as StreamLib's test-root build lays them. */
export function tatolabMachinePathsOnWindowsUnderALocalProofTestRoot(localProofTestMachine: LocalProofTestMachine): TatolabMachinePathsOnWindows {
  return { localApiSocket: localApiNamedPipeOfTheRuntimeDirectory(pathUnder(localProofTestMachine.testMachineRoot, "run")), localProofTestMachine };
}

/** The test machine a local-proof build uses, from the app's own `TATOLAB_TEST_MACHINE_ROOT` when it is a full path, else a folder in `temporaryDirectory`. */
export function localProofTestMachineOnWindows(appEnvironment: NodeJS.ProcessEnv, temporaryDirectory: string): LocalProofTestMachine {
  const testMachineRoot = appEnvironment["TATOLAB_TEST_MACHINE_ROOT"];
  return {
    testMachineRoot: testMachineRoot !== undefined && isAWindowsPath(testMachineRoot) ? testMachineRoot : path.join(temporaryDirectory, LOCAL_PROOF_TEST_MACHINE_ROOT_INSIDE_THE_TEMPORARY_FOLDER),
    runtimeLoopbackHttpPort: localProofRuntimeLoopbackHttpPortFromTheAppEnvironment(appEnvironment["TATOLAB_TEST_LOOPBACK_HTTP_PORT"]),
  };
}

/** `%LOCALAPPDATA%` when it is a full path, else where Windows keeps it in `homeDirectory`. */
export function localApplicationDataFolder(localApplicationData: string | undefined, homeDirectory: string): string {
  return localApplicationData !== undefined && isAWindowsPath(localApplicationData) ? localApplicationData : path.join(homeDirectory, "AppData", "Local");
}

/** The named pipe of the runtime whose runtime directory is `runtimeDirectory`, told apart from another's by the FNV-1a 64-bit hash of that path in UTF-8. */
export function localApiNamedPipeOfTheRuntimeDirectory(runtimeDirectory: string): string {
  return `${LOCAL_API_NAMED_PIPE_BEFORE_ITS_FINGERPRINT}${fnv1a64(Buffer.from(runtimeDirectory, "utf8")).toString(16).padStart(16, "0")}`;
}

function fnv1a64(bytes: Uint8Array): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash;
}

// The pipe's name is a hash of the runtime directory's exact spelling, so the folder is left as the
// environment spells it, as Rust's `Path::join` leaves it, where `path.join` would respell it.
function pathUnder(folder: string, pathInTheFolder: string): string {
  return /[\\/]$/.test(folder) ? `${folder}${pathInTheFolder}` : `${folder}\\${pathInTheFolder}`;
}

/** The runtime unit and viewer addon the app carries in `appResourcesDirectory`. */
export function runtimeUnitTheWindowsAppCarries(appResourcesDirectory: string): RuntimeUnitInTheAppResources {
  return runtimeUnitInTheAppResources(path, appResourcesDirectory, ".exe");
}
