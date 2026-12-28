import type { ListedComp, TatolabStatus } from "./tatolab_backend_contract.js";

/** The state the runtime lists each project of a closed project in: unloaded until `open_project`. */
const PROJECT_STATE_OF_A_CLOSED_PROJECT = "closed";

/**
 * How a project runs as the runtime lists its projects: `closed` while the runtime holds none open, `loading` while none is `running`
 * and one is `preparing` or loading, else `running`, since an open project runs.
 */
export type ProjectRunning = "closed" | "loading" | "running";

/**
 * Whether the runtime holds a project's time: of every comp of it it holds loaded (`held`), of some of them but not all, as when an
 * agent held one project's time or one refused (`partly_held`), or of none (`not_held`). Its nodes run all the while.
 */
export type ProjectTimeHeld = "held" | "partly_held" | "not_held";

/** How a project runs as the runtime lists its projects, whether one of them failed, and whether its time is held. */
export interface ProjectAsListed {
  readonly running: ProjectRunning;
  readonly a_project_has_failed: boolean;
  /** Whether the runtime holds its time, over the projects of it it holds loaded; `null` while it holds none of them loaded. */
  readonly time_held: ProjectTimeHeld | null;
}

/** The projects of `listedComps` whose project lives in `projectDirectory`. */
export function compsOfTheProjectIn(listedComps: readonly ListedComp[], projectDirectory: string): ListedComp[] {
  return listedComps.filter((listedComp) => listedComp.location?.project_directory === projectDirectory);
}

/** `status` with the comps of the project in `projectDirectory` listed first, so a window looking a comp up finds its own project's before that of an open copy, which holds the same comps. */
export function statusListingTheProjectFirst<Status extends Pick<TatolabStatus, "projects">>(status: Status, projectDirectory: string | null): Status {
  if (status.projects === null || projectDirectory === null) return status;
  const isOfTheProject = (listedComp: ListedComp) => listedComp.location?.project_directory === projectDirectory;
  return { ...status, projects: [...status.projects.filter(isOfTheProject), ...status.projects.filter((listedComp) => !isOfTheProject(listedComp))] };
}

/**
 * Whether the runtime holds `listedComp` open: loaded, or loading under an `open_project` whose comp still lists `closed`, and not
 * unloading as its project closes; a runtime that lists no condition holds every project not `closed`.
 */
export function theRuntimeHoldsTheProjectOpen(listedComp: ListedComp): boolean {
  const load = listedComp.condition?.load;
  if (load === undefined) return listedComp.state !== PROJECT_STATE_OF_A_CLOSED_PROJECT;
  return load === "loading" || load === "loaded";
}

/** Whether the runtime holds `listedComp` loaded, so its time can be held or released; a runtime that lists no condition holds a `running` one loaded. */
export function theRuntimeHoldsTheProjectLoaded(listedComp: ListedComp): boolean {
  const load = listedComp.condition?.load;
  return load === undefined ? listedComp.state === "running" : load === "loaded";
}

/** Whether the runtime failed the project of `listedComp` for crashing it too often in a row. */
export function theProjectKeepsCrashingTheRuntime(listedComp: ListedComp): boolean {
  return listedComp.condition?.diagnostics.some((diagnostic) => diagnostic.kind === "keeps_crashing_the_runtime") ?? false;
}

/** The comps of `compsOfTheProject` whose time is not as `held` says, among those the runtime holds loaded: the ones holding or releasing their project's time changes. */
export function loadedProjectsWhoseTimeIsNot(compsOfTheProject: readonly ListedComp[], held: boolean): ListedComp[] {
  return compsOfTheProject.filter((listedComp) => theRuntimeHoldsTheProjectLoaded(listedComp) && listedComp.time_held !== held);
}

/** Whether the runtime holds any of `compsOfTheProject` loaded, so their project's time can be held or released. */
export function aProjectOfTheProjectIsLoaded(compsOfTheProject: readonly ListedComp[]): boolean {
  return compsOfTheProject.some(theRuntimeHoldsTheProjectLoaded);
}

/** Whether the runtime holds the time of the project `compsOfTheProject` list, over the ones it holds loaded; `null` while it holds none loaded. */
function projectTimeHeldOfTheProjects(compsOfTheProject: readonly ListedComp[]): ProjectTimeHeld | null {
  if (!aProjectOfTheProjectIsLoaded(compsOfTheProject)) return null;
  if (loadedProjectsWhoseTimeIsNot(compsOfTheProject, true).length === 0) return "held";
  return loadedProjectsWhoseTimeIsNot(compsOfTheProject, false).length === 0 ? "not_held" : "partly_held";
}

/** Whether `compsOfTheProject` list their project open: the runtime holds any one of them open. */
export function theCompsListTheProjectOpen(compsOfTheProject: readonly ListedComp[]): boolean {
  return compsOfTheProject.some(theRuntimeHoldsTheProjectOpen);
}

function aCompOfTheProjectIsIn(compsOfTheProject: readonly ListedComp[], states: ReadonlySet<string>): boolean {
  return compsOfTheProject.some((listedComp) => states.has(listedComp.state));
}

const PREPARING: ReadonlySet<string> = new Set(["preparing"]);
const RUNNING: ReadonlySet<string> = new Set(["running"]);
const FAILED: ReadonlySet<string> = new Set(["failed"]);

function projectRunningOfTheProjects(compsOfTheProject: readonly ListedComp[]): ProjectRunning {
  if (!theCompsListTheProjectOpen(compsOfTheProject)) return "closed";
  if (aCompOfTheProjectIsIn(compsOfTheProject, RUNNING)) return "running";
  if (aCompOfTheProjectIsIn(compsOfTheProject, PREPARING) || compsOfTheProject.some((listedComp) => listedComp.condition?.load === "loading")) return "loading";
  return "running";
}

/** The project in `projectDirectory` as `listedComps` list it. */
export function projectAsListed(listedComps: readonly ListedComp[], projectDirectory: string): ProjectAsListed {
  const compsOfTheProject = compsOfTheProjectIn(listedComps, projectDirectory);
  return {
    running: projectRunningOfTheProjects(compsOfTheProject),
    a_project_has_failed: aCompOfTheProjectIsIn(compsOfTheProject, FAILED),
    time_held: projectTimeHeldOfTheProjects(compsOfTheProject),
  };
}
