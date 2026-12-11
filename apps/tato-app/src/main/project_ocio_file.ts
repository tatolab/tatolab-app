// The OpenColorIO setup file a person chooses for a project to take its colour from: an `.ocio`
// chosen in the desktop's open dialog, opened at the project's folder, named as the runtime's
// `set_project_ocio` takes it, by its `/`-separated path inside the project. A file outside the
// project is refused here, as the runtime refuses it: a setup reads its LUTs from beside it, so it
// is put in the project with them, not copied in alone.

import { realpath } from "node:fs/promises";
import path from "node:path";
import { Effect } from "effect";
import { ProjectDialogs } from "./studio_runtime.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { fromResult } from "./result_as_effect.js";
import { CommandRefused } from "./window_command.js";
import { isInsideTheFolder, slashSeparated } from "./paths_inside_a_folder.js";

/** `file`, an absolute path, as the `/`-separated path inside the project in `projectFolder` that `set_project_ocio` takes, or why it is not one. */
export function ocioFilePathInTheProject(projectFolder: string, file: string): Result<string, string> {
  if (!isInsideTheFolder(path.resolve(file), path.resolve(projectFolder))) {
    return failedWith(`${path.basename(file)} is not inside the project. Put the OCIO config, and the LUTs it reads, in the project folder, then choose it there.`);
  }
  return succeeded(slashSeparated(path.relative(path.resolve(projectFolder), path.resolve(file))));
}

/** The OpenColorIO setup file the person chooses for the project in `projectFolder`, the dialog opened there, by its path inside the project; `null` when they cancel. Refused for a file outside the project. */
export const chooseOcioFileOfTheProject = Effect.fn("chooseOcioFileOfTheProject")(function* (projectFolder: string) {
  const chosen = yield* (yield* ProjectDialogs).chooseAnOcioFile(projectFolder);
  if (chosen === null) return null;
  // The dialog may answer a file by its real path where the project is opened through a symbolic link, as macOS's /var is.
  const [realProjectFolder, realChosen] = yield* Effect.promise(() => Promise.all([realPathOrAsGiven(projectFolder), realPathOrAsGiven(chosen)]));
  return yield* fromResult(ocioFilePathInTheProject(realProjectFolder, realChosen), (because) => new CommandRefused({ words: because }));
});

/** `fileSystemPath` with every symbolic link in it followed, or as given where it cannot be followed. */
function realPathOrAsGiven(fileSystemPath: string): Promise<string> {
  return realpath(fileSystemPath).catch(() => fileSystemPath);
}
