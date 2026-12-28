// A comp of one project. A project and a copy of it hold comps of the same assets, so with both open a
// comp's asset alone says neither which of them runs it nor which of them an edit is to. The app holds a
// comp with the folder of its project, and names it to the runtime as `<project id>/<comp asset>` while
// two projects hold it.

import { Effect } from "effect";
import type { ListedComp } from "../shared/tatolab_backend_contract.js";
import { ProjectsBeforeAChange } from "./projects_before_a_change_shown.js";
import { ListedComps, StudioWindows } from "./studio_runtime.js";
import type { TatolabCommandFromWindow } from "./tatolab_command_answers.js";

/** The entry of `listedComps` for the comp `comp` of the project in `projectFolder`; for no folder, or one that lists no such comp, the first project's that does; `null` when none does. */
export function theCompListedIn(listedComps: readonly ListedComp[], comp: string, projectFolder: string | null): ListedComp | null {
  const listedAsTheComp = listedComps.filter((listedComp) => listedComp.comp === comp);
  return listedAsTheComp.find((listedComp) => listedComp.location?.project_directory === projectFolder) ?? listedAsTheComp[0] ?? null;
}

/** What a call to the runtime names the comp `comp` of the project in `projectFolder`: its asset, with its project's id before it while another project of `listedComps` holds a comp of that asset too. */
export function theNameTheRuntimeTakes(listedComps: readonly ListedComp[], comp: string, projectFolder: string | null): string {
  const listedComp = theCompListedIn(listedComps, comp, projectFolder);
  const isInAnotherProjectToo = listedComps.some((another) => another.comp === comp && another.project_id !== listedComp?.project_id);
  return listedComp !== null && isInAnotherProjectToo ? `${listedComp.project_id}/${comp}` : comp;
}

/**
 * The folder of the project whose comp the window a command came from means by `comp`: its own project's, or that of one from before a
 * change it shows; for a comp of neither, the project the runtime lists it in, and the window's own while the runtime lists nothing from it yet.
 */
export const projectFolderOfTheCompAWindowNames = Effect.fn("projectFolderOfTheCompAWindowNames")(function* (comp: string, commandFromWindow: TatolabCommandFromWindow) {
  const listedComps = yield* ListedComps;
  const windowsProjectFolder = (yield* StudioWindows).projectFolderServingTheWindow(commandFromWindow);
  const foldersBeforeAChange = (yield* ProjectsBeforeAChange).foldersShownTo(commandFromWindow.windowContentsId);
  const folderHoldingIt = [...(windowsProjectFolder === null ? [] : [windowsProjectFolder]), ...foldersBeforeAChange].find((folder) => listedComps.namesACompOfTheProject(folder, comp));
  if (folderHoldingIt !== undefined) return folderHoldingIt;
  if (windowsProjectFolder !== null && !listedComps.aCompIsListedFrom(windowsProjectFolder)) return windowsProjectFolder;
  return listedComps.listedComp(comp, null)?.location?.project_directory ?? windowsProjectFolder;
});

/** What a call to the runtime names the comp the window a command came from means by `comp`. */
export const theNameTheRuntimeTakesForTheCompAWindowNames = Effect.fn("theNameTheRuntimeTakesForTheCompAWindowNames")(function* (comp: string, commandFromWindow: TatolabCommandFromWindow) {
  const projectFolder = yield* projectFolderOfTheCompAWindowNames(comp, commandFromWindow);
  return (yield* ListedComps).nameTheRuntimeTakes(comp, projectFolder);
});
