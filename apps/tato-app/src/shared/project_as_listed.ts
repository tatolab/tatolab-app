import type { ListedStream } from "./tatolab_backend_contract.js";

/** The state the runtime lists each stream of a closed project in: unloaded until `open_project`. */
const STREAM_STATE_OF_A_CLOSED_PROJECT = "closed";

/** The states of contract 5 a stream is held in, not running, by a `stop_playback` or `pause_playback` some other client asked for; closing and opening the project runs it. */
const STREAM_STATES_HELD_BY_ANOTHER_CLIENT: ReadonlySet<string> = new Set(["stopped", "paused"]);

/**
 * How a project runs as the runtime lists its streams: `closed` while none is loaded, `loading` while one is `preparing` and none is
 * `running` yet, else `running`, since an open project runs.
 */
export type ProjectRunning = "closed" | "loading" | "running";

/** How a project runs as the runtime lists its streams, whether one of them failed, and whether one is held, not running, by another client. */
export interface ProjectAsListed {
  readonly running: ProjectRunning;
  readonly a_stream_has_failed: boolean;
  readonly a_stream_is_held_by_another_client: boolean;
}

/** The streams of `listedStreams` whose project lives in `projectDirectory`. */
export function streamsOfTheProjectIn(listedStreams: readonly ListedStream[], projectDirectory: string): ListedStream[] {
  return listedStreams.filter((listedStream) => listedStream.location?.project_directory === projectDirectory);
}

/** Whether `streamsOfTheProject` list their project open: any one of them in a state other than `closed`. */
export function theStreamsListTheProjectOpen(streamsOfTheProject: readonly ListedStream[]): boolean {
  return streamsOfTheProject.some((listedStream) => listedStream.state !== STREAM_STATE_OF_A_CLOSED_PROJECT);
}

function aStreamOfTheProjectIsIn(streamsOfTheProject: readonly ListedStream[], states: ReadonlySet<string>): boolean {
  return streamsOfTheProject.some((listedStream) => states.has(listedStream.state));
}

const PREPARING: ReadonlySet<string> = new Set(["preparing"]);
const RUNNING: ReadonlySet<string> = new Set(["running"]);
const FAILED: ReadonlySet<string> = new Set(["failed"]);

function projectRunningOfTheStreams(streamsOfTheProject: readonly ListedStream[]): ProjectRunning {
  if (!theStreamsListTheProjectOpen(streamsOfTheProject)) return "closed";
  if (aStreamOfTheProjectIsIn(streamsOfTheProject, PREPARING) && !aStreamOfTheProjectIsIn(streamsOfTheProject, RUNNING)) return "loading";
  return "running";
}

/** The project in `projectDirectory` as `listedStreams` list it. */
export function projectAsListed(listedStreams: readonly ListedStream[], projectDirectory: string): ProjectAsListed {
  const streamsOfTheProject = streamsOfTheProjectIn(listedStreams, projectDirectory);
  return {
    running: projectRunningOfTheStreams(streamsOfTheProject),
    a_stream_has_failed: aStreamOfTheProjectIsIn(streamsOfTheProject, FAILED),
    a_stream_is_held_by_another_client: aStreamOfTheProjectIsIn(streamsOfTheProject, STREAM_STATES_HELD_BY_ANOTHER_CLIENT),
  };
}
