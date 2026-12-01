// The tray's reading of the status the window also shows: what is open, not how many streams the
// runtime remembers. The status's own types are the window's contract.

import path from "node:path";
import type { ListedStream, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { projectPlaybackAsListed, type ProjectPlayback } from "../shared/project_playback.js";

/** The tray's line while the runtime holds no project open. */
export const NO_PROJECT_OPEN_TRAY_LINE = "No project open";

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

/** One open project's tray line: its folder's name and its playback, or "Failed" when one of its streams failed. */
function openProjectTrayLine(listedStreams: readonly ListedStream[], projectFolder: string): string {
  const { playback, a_stream_has_failed } = projectPlaybackAsListed(listedStreams, projectFolder);
  const playbackWords = a_stream_has_failed ? "Failed" : PROJECT_PLAYBACK_WORDS[playback === "closed" ? "stopped" : playback];
  return `${path.basename(projectFolder)} · ${playbackWords}`;
}

/** The tray's status lines, the disabled first items of its menu: a line per open project, or one line for the runtime's state. */
export function trayStatusLines(status: TatolabStatus): string[] {
  switch (status.runtime_state) {
    case "running": {
      const listedStreams = status.streams ?? [];
      const openProjectFolders = projectFoldersHeldOpen(listedStreams);
      if (openProjectFolders.length === 0) return [NO_PROJECT_OPEN_TRAY_LINE];
      return openProjectFolders.map((projectFolder) => openProjectTrayLine(listedStreams, projectFolder));
    }
    case "starting":
      return ["Starting…"];
    case "not_running":
      return ["Runtime stopped"];
  }
}
