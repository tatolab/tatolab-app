// Where a Linux or a Windows package carries the runtime unit in its resources, laid out as
// `package_tatolab_electron_app.mjs` and the platform's build script place it. The macOS bundle has a
// layout of its own.

import type { PlatformPath } from "node:path";
import { RUNTIME_VIEWER_FRAME_IMPORT_ADDON_FILE_NAME } from "../runtime_viewer_frame_import_addon.js";

/** The runtime unit's folder in the app's resources: streamlib's `bin/`, `lib/` and `streamlib-commit`. */
const CARRIED_RUNTIME_UNIT_FOLDER_NAME = "tatolab-runtime";

/** The pieces a package carries in its resources folder. */
export interface RuntimeUnitInTheAppResources {
  /** `tatolabd`, which the app runs as its child. */
  runtimeExecutable: string;
  /** The `tatolab` CLI. */
  commandLineTool: string;
  /** The file naming the streamlib commit the unit was built from. */
  streamlibCommitFile: string;
  /** The viewer addon beside the asar, since a native module loads only from a plain file. */
  viewerAddon: string;
}

/** The pieces carried in `appResourcesDirectory`, a path spelled as `path` spells one, whose programs end in `executableSuffix`. */
export function runtimeUnitInTheAppResources(path: PlatformPath, appResourcesDirectory: string, executableSuffix: "" | ".exe"): RuntimeUnitInTheAppResources {
  const carriedRuntimeUnit = path.join(appResourcesDirectory, CARRIED_RUNTIME_UNIT_FOLDER_NAME);
  return {
    runtimeExecutable: path.join(carriedRuntimeUnit, "bin", `tatolabd${executableSuffix}`),
    commandLineTool: path.join(carriedRuntimeUnit, "bin", `tatolab${executableSuffix}`),
    streamlibCommitFile: path.join(carriedRuntimeUnit, "streamlib-commit"),
    viewerAddon: path.join(appResourcesDirectory, "app.asar.unpacked", "out", "native", RUNTIME_VIEWER_FRAME_IMPORT_ADDON_FILE_NAME),
  };
}
