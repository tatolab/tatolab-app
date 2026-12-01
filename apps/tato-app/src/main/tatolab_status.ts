// The tray's reading of the status the window also shows: each open project and how it runs, not
// how many streams the runtime remembers. The status's own types are the window's contract.

import path from "node:path";
import type { ListedStream, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { projectPlaybackAsListed, type ProjectPlayback } from "../shared/project_playback.js";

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

const PROJECT_PLAYBACK_WORDS: Readonly<Record<Exclude<ProjectPlayback, "closed">, string>> = {
  playing: "Playing",
  paused: "Paused",
  stopped: "Stopped",
  preparing: "Loading",
  stopping: "Stopping",
};

/** Whether the runtime holds `listedStream` loaded, or is loading or unloading it; a runtime that lists no condition holds every stream not closed. */
function isHeldOpen(listedStream: ListedStream): boolean {
  if (listedStream.condition === null) return listedStream.state !== "closed";
  return listedStream.condition.load !== "not_loaded";
}

/** The project folders `listedStreams` hold open, in the order the runtime lists them. */
function projectFoldersHeldOpen(listedStreams: readonly ListedStream[]): string[] {
  const folders = listedStreams.filter(isHeldOpen).flatMap((listedStream) => listedStream.location?.project_directory ?? []);
  return [...new Set(folders)];
}

/** The open project in `projectFolder` as the tray shows it: its folder's name, and its playback, or "Failed" when one of its streams failed. */
function openProjectInTheTray(listedStreams: readonly ListedStream[], projectFolder: string): OpenProjectInTheTray {
  const { playback, a_stream_has_failed } = projectPlaybackAsListed(listedStreams, projectFolder);
  const status = a_stream_has_failed ? "Failed" : PROJECT_PLAYBACK_WORDS[playback === "closed" ? "stopped" : playback];
  return { projectFolder, name: path.basename(projectFolder), status };
}

/** What the tray shows for `status`. */
export function trayStatus(status: TatolabStatus): TrayStatus {
  switch (status.runtime_state) {
    case "running": {
      const listedStreams = status.streams ?? [];
      const openProjects = projectFoldersHeldOpen(listedStreams).map((projectFolder) => openProjectInTheTray(listedStreams, projectFolder));
      return openProjects.length === 0 ? { kind: "line", line: NO_PROJECT_OPEN_TRAY_LINE } : { kind: "open_projects", openProjects };
    }
    case "starting":
      return { kind: "line", line: "Starting…" };
    case "not_running":
      return { kind: "line", line: "Runtime stopped" };
  }
}
