import type { ListedStream } from "./tatolab_backend_contract.js";

/** The state the runtime lists each stream of a closed project in: unloaded until `open_project`. */
const STREAM_STATE_OF_A_CLOSED_PROJECT = "closed";

/**
 * How a project runs as the runtime lists its streams: `closed` while the runtime holds none open, `loading` while none is `running`
 * and one is `preparing` or loading, else `running`, since an open project runs.
 */
export type ProjectRunning = "closed" | "loading" | "running";

/** How a project runs as the runtime lists its streams, whether one of them failed, and whether its time is held. */
export interface ProjectAsListed {
  readonly running: ProjectRunning;
  readonly a_stream_has_failed: boolean;
  /** Whether the runtime holds the time of every stream of it it holds loaded, its nodes running all the while; `null` while it holds none of them loaded. */
  readonly time_held: boolean | null;
}

/** The streams of `listedStreams` whose project lives in `projectDirectory`. */
export function streamsOfTheProjectIn(listedStreams: readonly ListedStream[], projectDirectory: string): ListedStream[] {
  return listedStreams.filter((listedStream) => listedStream.location?.project_directory === projectDirectory);
}

/**
 * Whether the runtime holds `listedStream` open: loaded, or loading under an `open_project` whose stream still lists `closed`, and not
 * unloading as its project closes; a runtime that lists no condition holds every stream not `closed`.
 */
export function theRuntimeHoldsTheStreamOpen(listedStream: ListedStream): boolean {
  const load = listedStream.condition?.load;
  if (load === undefined) return listedStream.state !== STREAM_STATE_OF_A_CLOSED_PROJECT;
  return load === "loading" || load === "loaded";
}

/** Whether the runtime holds `listedStream` loaded, so its time can be held or released; a runtime that lists no condition holds a `running` one loaded. */
export function theRuntimeHoldsTheStreamLoaded(listedStream: ListedStream): boolean {
  const load = listedStream.condition?.load;
  return load === undefined ? listedStream.state === "running" : load === "loaded";
}

/** The streams of `streamsOfTheProject` whose time is not as `held` says, among those the runtime holds loaded: the ones holding or releasing their project's time changes. */
export function loadedStreamsWhoseTimeIsNot(streamsOfTheProject: readonly ListedStream[], held: boolean): ListedStream[] {
  return streamsOfTheProject.filter((listedStream) => theRuntimeHoldsTheStreamLoaded(listedStream) && listedStream.time_held !== held);
}

/** Whether the runtime holds any of `streamsOfTheProject` loaded, so their project's time can be held or released. */
export function aStreamOfTheProjectIsLoaded(streamsOfTheProject: readonly ListedStream[]): boolean {
  return streamsOfTheProject.some(theRuntimeHoldsTheStreamLoaded);
}

/** Whether the time of the project `streamsOfTheProject` list is held: the runtime holds the time of every one of them it holds loaded; `null` while it holds none loaded. */
function projectTimeHeldOfTheStreams(streamsOfTheProject: readonly ListedStream[]): boolean | null {
  if (!aStreamOfTheProjectIsLoaded(streamsOfTheProject)) return null;
  return loadedStreamsWhoseTimeIsNot(streamsOfTheProject, true).length === 0;
}

/** Whether `streamsOfTheProject` list their project open: the runtime holds any one of them open. */
export function theStreamsListTheProjectOpen(streamsOfTheProject: readonly ListedStream[]): boolean {
  return streamsOfTheProject.some(theRuntimeHoldsTheStreamOpen);
}

function aStreamOfTheProjectIsIn(streamsOfTheProject: readonly ListedStream[], states: ReadonlySet<string>): boolean {
  return streamsOfTheProject.some((listedStream) => states.has(listedStream.state));
}

const PREPARING: ReadonlySet<string> = new Set(["preparing"]);
const RUNNING: ReadonlySet<string> = new Set(["running"]);
const FAILED: ReadonlySet<string> = new Set(["failed"]);

function projectRunningOfTheStreams(streamsOfTheProject: readonly ListedStream[]): ProjectRunning {
  if (!theStreamsListTheProjectOpen(streamsOfTheProject)) return "closed";
  if (aStreamOfTheProjectIsIn(streamsOfTheProject, RUNNING)) return "running";
  if (aStreamOfTheProjectIsIn(streamsOfTheProject, PREPARING) || streamsOfTheProject.some((listedStream) => listedStream.condition?.load === "loading")) return "loading";
  return "running";
}

/** The project in `projectDirectory` as `listedStreams` list it. */
export function projectAsListed(listedStreams: readonly ListedStream[], projectDirectory: string): ProjectAsListed {
  const streamsOfTheProject = streamsOfTheProjectIn(listedStreams, projectDirectory);
  return {
    running: projectRunningOfTheStreams(streamsOfTheProject),
    a_stream_has_failed: aStreamOfTheProjectIsIn(streamsOfTheProject, FAILED),
    time_held: projectTimeHeldOfTheStreams(streamsOfTheProject),
  };
}
