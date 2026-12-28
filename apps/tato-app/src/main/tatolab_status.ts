// The tray's reading of the status the window also shows: each open project and how it runs, not
// how many projects the runtime remembers. The status's own types are the window's contract.

import path from "node:path";
import type { ListedComp, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { projectAsListed, theRuntimeHoldsTheProjectOpen, type ProjectRunning } from "../shared/project_as_listed.js";
import { isInTheFolderOfProjectsBeforeAChange } from "./projects_before_a_change_shown.js";

/** The tray's line while the runtime holds no project open. */
export const NO_PROJECT_OPEN_TRAY_LINE = "No project open";

/** One open project as the tray shows it: its folder, the name it goes by and the words for how it runs. */
export interface OpenProjectInTheTray {
  readonly projectFolder: string;
  readonly name: string;
  readonly status: string;
}

/** What the tray shows: each open project, or one line for the runtime while no project is open or it does not answer. */
export type TrayStatus = { kind: "open_projects"; openProjects: readonly OpenProjectInTheTray[] } | { kind: "line"; line: string };

const PROJECT_RUNNING_WORDS: Readonly<Record<Exclude<ProjectRunning, "closed">, string>> = { loading: "Loading", running: "Running" };

/** The project folders `listedComps` hold open, in the order the runtime lists them, without those the app opened to show a project before a change. */
function projectFoldersHeldOpen(listedComps: readonly ListedComp[]): string[] {
  const folders = listedComps.filter(theRuntimeHoldsTheProjectOpen).flatMap((listedComp) => listedComp.location?.project_directory ?? []);
  return [...new Set(folders)].filter((folder) => !isInTheFolderOfProjectsBeforeAChange(folder));
}

/**
 * The open project in `projectFolder` as the tray shows it: its folder's name, and whether it is loading or running, or "Failed" when one
 * of its projects failed. Every folder the tray lists is held open, so none reads `closed`.
 */
function openProjectInTheTray(listedComps: readonly ListedComp[], projectFolder: string): OpenProjectInTheTray {
  const { running, a_project_has_failed } = projectAsListed(listedComps, projectFolder);
  const status = a_project_has_failed ? "Failed" : PROJECT_RUNNING_WORDS[running === "closed" ? "loading" : running];
  return { projectFolder, name: path.basename(projectFolder), status };
}

/** What the tray shows for `status`. */
export function trayStatus(status: TatolabStatus): TrayStatus {
  switch (status.runtime_state) {
    case "running": {
      const listedComps = status.projects ?? [];
      const openProjects = projectFoldersHeldOpen(listedComps).map((projectFolder) => openProjectInTheTray(listedComps, projectFolder));
      return openProjects.length === 0 ? { kind: "line", line: NO_PROJECT_OPEN_TRAY_LINE } : { kind: "open_projects", openProjects };
    }
    case "starting":
      return { kind: "line", line: "Starting…" };
    case "not_running":
      return { kind: "line", line: "Runtime stopped" };
  }
}
