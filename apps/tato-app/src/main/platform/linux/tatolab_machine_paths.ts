// Where this build expects the runtime's pieces on Linux: the local API socket, as StreamLib's
// `streamlib-runtime-client-contract` resolves it (`streamlib_runtime_directory.rs`,
// `machine_directories_test_root.rs`); the runtime and CLI the package carries in its resources;
// and the `tatolab` link in the home folder. A local-proof build keeps the socket under its test
// root and links nothing. The machine runtime lock is an abstract socket the runtime binds itself,
// so no path here names it.

import { posix as path } from "node:path";
import { COMMAND_LINE_TOOL_LINK_INSIDE_THE_HOME_FOLDER } from "../command_line_tool_link_in_the_home_folder.js";
import {
  LOCAL_API_SOCKET_FILE_NAME,
  type LocalProofTestMachine,
  localApiSocketUnderALocalProofTestRoot,
  localProofTestMachineFromTheAppEnvironment,
  perUserStreamlibRuntimeDirectoryUnderTmp,
} from "../tatolab_machine_paths.js";
import { runtimeUnitInTheAppResources, type RuntimeUnitInTheAppResources } from "../runtime_unit_in_the_app_resources.js";
import { TATOLAB_APP_BUILD_FEATURES } from "../../tatolab_app_build_features.js";

/** The folder the runtime keeps inside `$XDG_RUNTIME_DIR`. */
const STREAMLIB_FOLDER_INSIDE_XDG_RUNTIME_DIR = "streamlib";

/** Every path this build of the app reads or links on Linux. */
export interface TatolabMachinePathsOnLinux {
  localApiSocket: string;
  /** `~/.local/bin/tatolab`; `null` in a local-proof build, or with no home directory to link in. */
  commandLineToolLink: string | null;
  /** The test root and loopback HTTP port a local-proof build runs its runtime with; `null` for a real build. */
  localProofTestMachine: LocalProofTestMachine | null;
}

/** The paths this build uses for the user with `uid`. */
export function tatolabMachinePathsOnLinuxForThisBuild(uid: number): TatolabMachinePathsOnLinux {
  return TATOLAB_APP_BUILD_FEATURES.machineDirectoriesUnderATestRoot
    ? tatolabMachinePathsOnLinuxUnderALocalProofTestRoot(localProofTestMachineFromTheAppEnvironment(process.env))
    : tatolabMachinePathsOnLinuxForTheRealMachine(process.env["XDG_RUNTIME_DIR"], process.env["HOME"], uid);
}

/**
 * The real machine's paths for the user with `uid`, given `$XDG_RUNTIME_DIR` and `$HOME`: the socket in
 * `$XDG_RUNTIME_DIR/streamlib/` when that is set and not empty, else in `/tmp/streamlib-<uid>/`.
 */
export function tatolabMachinePathsOnLinuxForTheRealMachine(
  xdgRuntimeDir: string | undefined,
  homeDirectory: string | undefined,
  uid: number,
): TatolabMachinePathsOnLinux {
  const runtimeDirectory =
    xdgRuntimeDir === undefined || xdgRuntimeDir === ""
      ? perUserStreamlibRuntimeDirectoryUnderTmp(uid)
      : path.join(xdgRuntimeDir, STREAMLIB_FOLDER_INSIDE_XDG_RUNTIME_DIR);
  const absoluteHomeDirectory = homeDirectory !== undefined && path.isAbsolute(homeDirectory) ? homeDirectory : null;
  return {
    localApiSocket: path.join(runtimeDirectory, LOCAL_API_SOCKET_FILE_NAME),
    commandLineToolLink: absoluteHomeDirectory === null ? null : path.join(absoluteHomeDirectory, COMMAND_LINE_TOOL_LINK_INSIDE_THE_HOME_FOLDER),
    localProofTestMachine: null,
  };
}

/** The paths under `localProofTestMachine`'s root, laid out as StreamLib's test-root build lays them. */
export function tatolabMachinePathsOnLinuxUnderALocalProofTestRoot(localProofTestMachine: LocalProofTestMachine): TatolabMachinePathsOnLinux {
  return {
    localApiSocket: localApiSocketUnderALocalProofTestRoot(localProofTestMachine.testMachineRoot),
    commandLineToolLink: null,
    localProofTestMachine,
  };
}

/** The runtime unit and viewer addon the package carries in `appResourcesDirectory`. */
export function runtimeUnitTheLinuxPackageCarries(appResourcesDirectory: string): RuntimeUnitInTheAppResources {
  return runtimeUnitInTheAppResources(path, appResourcesDirectory, "");
}
