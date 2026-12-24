// What the studio's Activity panel lists: each project the runtime prepares, each download and install
// the runtime or the app is doing, and each piece of work a node says it does in the background, with
// its progress, and each install and each piece of such work that has ended, with how it ended.

import type { ProgressMeterPart } from "@tatolab/tato-app-view-sdk/design_system/progress_meter";
import { preparingStepWords } from "@tatolab/tato-app-core-views/shared/comp_preparing_words";
import type { CompGraph, CompGraphNode, ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { moduleUpdateNoticesButtonWordsOf, type ModuleUpdateNotice } from "./module_update_notices_presentation";
import { PROJECT_ACTION_STEP_MAKING_THE_VENV, type FailedProjectAction, type ProjectVenvSyncOfAProjectAction, type ProjectActionVenvSync, type ProjectActionVenvSyncPackage, type TatolabAppUpdateState } from "../../shared/tatolab_backend_contract";


/** How many ended activities the panel keeps, newest first. */
export const ENDED_STUDIO_ACTIVITIES_KEPT = 20;

/** How far one activity has got: a share of its whole when the source says, else only that it is under way. */
export type StudioActivityProgress = { kind: "share_known"; percent: number } | { kind: "share_unknown" };


/** One download, install or piece of a node's background work in the Activity panel, under way or ended. */
export type StudioActivity =
  | { activity_id: string; title: string; kind: "in_progress"; detail: string; progress: StudioActivityProgress; package_lines: readonly ProgressMeterPart[] }
  | {
      activity_id: string;
      title: string;
      kind: "done";
      detail: string;
      package_lines: readonly ProgressMeterPart[];
      /** The project action whose sync ended without uv saying it installed: should the runtime end that action failed, the row ends failed in its words. */
      outcome_awaits_the_action?: string;
    }
  | { activity_id: string; title: string; kind: "failed"; refusal: string };

/** What the Activity panel holds: the activities under way, then the ended ones, newest first. */
export interface StudioActivityLog {
  in_progress: StudioActivity[];
  ended: StudioActivity[];
  /** The actions whose just-ended sync this log has already ended a row for, newest first, so a status sent again ends none twice. */
  sync_actions_ended: readonly string[];
  /** The ended background work the graphs last read still carry, each of which has had its row, so a graph read again ends none twice. */
  background_work_ended: readonly string[];
}

/** The log of a window that has seen no activity yet. */
export const EMPTY_STUDIO_ACTIVITY_LOG: StudioActivityLog = { in_progress: [], ended: [], sync_actions_ended: [], background_work_ended: [] };

/** How many ended sync actions the log remembers, more than a status could ever name at once. */
const SYNC_ACTIONS_ENDED_REMEMBERED = 64;

/** One piece of the background work a node reports, in the words of the runtime's graph. */
type NodeBackgroundWork = NonNullable<CompGraphNode["components"]["background_work"]>[number];

/** One piece of background work, and the node of a loaded comp that reports it. */
export interface BackgroundWorkOfANode {
  comp: string;
  node_id: string;
  node_name: string;
  work: NodeBackgroundWork;
}

/** The background work every node of `graph`, the graph of `comp`, reports; none from a runtime that reports none. */
export function backgroundWorkReportedIn(comp: string, graph: CompGraph): BackgroundWorkOfANode[] {
  return graph.nodes.flatMap((node) => (node.components.background_work ?? []).map((work) => ({ comp, node_id: node.id, node_name: node.name, work })));
}

/** What the Activity panel reads: the runtime's listed comps, each project's sync under way and just ended, each project's latest failed comp action, the background work the loaded comps' nodes report, and the app's update. */
export interface StudioActivitySources {
  listedComps: readonly ListedComp[] | null;
  projectVenvSyncsUnderWay: readonly ProjectVenvSyncOfAProjectAction[];
  projectVenvSyncsJustEnded: readonly ProjectVenvSyncOfAProjectAction[];
  projectActionFailures: readonly FailedProjectAction[];
  backgroundWork: readonly BackgroundWorkOfANode[];
  appUpdate: TatolabAppUpdateState;
}

function projectNameOfTheFolder(projectDirectory: string): string {
  return projectDirectory.split("/").filter((folderName) => folderName !== "").at(-1) ?? projectDirectory;
}

const PREPARING_PROJECT_ACTIVITY_PREFIX = "preparing_project:";
const PYTHON_PACKAGES_ACTIVITY_PREFIX = "python_packages:";
const APP_UPDATE_ACTIVITY_PREFIX = "app_update:";
const BACKGROUND_WORK_ACTIVITY_PREFIX = "background_work:";

const BYTES_PER_MEGABYTE = 1_000_000;

/** `bytes` in megabytes of a million bytes, to one decimal, as "12.3 MB". */
export function megabytesOf(bytes: number): string {
  return `${(bytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
}

const VENV_SYNC_PACKAGE_STATE_WORDS: Readonly<Record<string, string>> = {
  downloading: "Downloading",
  downloaded: "Downloaded",
  building: "Building",
  built: "Built",
  installed: "Installed",
  uninstalled: "Removed",
};

function packageLineOf(venvSyncPackage: ProjectActionVenvSyncPackage): ProgressMeterPart {
  const name = venvSyncPackage.kind === "python_interpreter" ? `Python (${venvSyncPackage.name})` : venvSyncPackage.name;
  const detailParts = [
    venvSyncPackage.version,
    VENV_SYNC_PACKAGE_STATE_WORDS[venvSyncPackage.state] ?? venvSyncPackage.state,
    venvSyncPackage.download_size_bytes === null ? null : megabytesOf(venvSyncPackage.download_size_bytes),
  ];
  return { name, detail: detailParts.filter((detailPart) => detailPart !== null).join(" · ") };
}

/** The sized downloads uv has finished and named so far; uv names each download only as it starts, so the whole is never known ahead. */
function downloadedBytesOf(venvSync: ProjectActionVenvSync): { downloadedBytes: number; namedBytes: number } {
  const sizedPackages = venvSync.packages.filter((venvSyncPackage) => venvSyncPackage.download_size_bytes !== null);
  const namedBytes = sizedPackages.reduce((sum, venvSyncPackage) => sum + (venvSyncPackage.download_size_bytes ?? 0), 0);
  const downloadedBytes = sizedPackages
    .filter((venvSyncPackage) => venvSyncPackage.state !== "downloading")
    .reduce((sum, venvSyncPackage) => sum + (venvSyncPackage.download_size_bytes ?? 0), 0);
  return { downloadedBytes, namedBytes };
}

function packagesCountWords(packageCount: number | null): string {
  if (packageCount === null) return "packages";
  return packageCount === 1 ? "1 package" : `${packageCount} packages`;
}

function detailAndProgressOfTheSync(venvSync: ProjectActionVenvSync): { detail: string; progress: StudioActivityProgress } {
  switch (venvSync.phase) {
    case "resolving":
      return { detail: "Resolving packages…", progress: { kind: "share_unknown" } };
    case "downloading": {
      const { downloadedBytes, namedBytes } = downloadedBytesOf(venvSync);
      if (namedBytes === 0) return { detail: "Downloading…", progress: { kind: "share_unknown" } };
      return {
        detail: `Downloading ${venvSync.downloads_done} of ${venvSync.downloads_started} · ${megabytesOf(downloadedBytes)} of ${megabytesOf(namedBytes)}`,
        progress: { kind: "share_unknown" },
      };
    }
    case "building":
      return { detail: "Building packages…", progress: { kind: "share_unknown" } };
    case "installing":
      return { detail: "Installing packages…", progress: { kind: "share_unknown" } };
    case "installed":
      if (venvSync.packages_installed === 0) return { detail: "Packages already up to date", progress: { kind: "share_known", percent: 100 } };
      return { detail: `Installed ${packagesCountWords(venvSync.packages_installed)}`, progress: { kind: "share_known", percent: 100 } };
    default:
      return { detail: "Downloading and installing…", progress: { kind: "share_unknown" } };
  }
}

function pythonPackagesActivitiesOf(listedComps: readonly ListedComp[] | null, projectVenvSyncsUnderWay: readonly ProjectVenvSyncOfAProjectAction[]): StudioActivity[] {
  const projectFoldersInstalling = new Set(
    (listedComps ?? []).flatMap((listedComp) =>
      listedComp.step === PROJECT_ACTION_STEP_MAKING_THE_VENV && listedComp.location !== null ? [listedComp.location.project_directory] : [],
    ),
  );
  return [...projectFoldersInstalling].map((projectFolder) => {
    const venvSync = projectVenvSyncsUnderWay.find((syncUnderWay) => syncUnderWay.project_directory === projectFolder)?.venv_sync ?? null;
    const { detail, progress } = venvSync === null ? { detail: "Downloading and installing…", progress: { kind: "share_unknown" } as const } : detailAndProgressOfTheSync(venvSync);
    return {
      activity_id: `${PYTHON_PACKAGES_ACTIVITY_PREFIX}${projectFolder}`,
      title: `${projectNameOfTheFolder(projectFolder)}'s Python packages`,
      kind: "in_progress",
      detail,
      progress,
      package_lines: venvSync === null ? [] : venvSync.packages.map(packageLineOf),
    };
  });
}

function preparingProjectActivitiesOf(listedComps: readonly ListedComp[] | null): StudioActivity[] {
  const stepByProjectFolder = new Map<string, string | null>();
  for (const listedComp of listedComps ?? []) {
    if (listedComp.state !== "preparing" || listedComp.location === null) continue;
    const projectFolder = listedComp.location.project_directory;
    if (listedComp.step === PROJECT_ACTION_STEP_MAKING_THE_VENV || stepByProjectFolder.get(projectFolder) === PROJECT_ACTION_STEP_MAKING_THE_VENV) {
      stepByProjectFolder.set(projectFolder, PROJECT_ACTION_STEP_MAKING_THE_VENV);
    } else if (listedComp.step !== null || !stepByProjectFolder.has(projectFolder)) {
      stepByProjectFolder.set(projectFolder, listedComp.step);
    }
  }
  return [...stepByProjectFolder].flatMap(([projectFolder, step]) =>
    step === PROJECT_ACTION_STEP_MAKING_THE_VENV
      ? []
      : [
          {
            activity_id: `${PREPARING_PROJECT_ACTIVITY_PREFIX}${projectFolder}`,
            title: `Preparing ${projectNameOfTheFolder(projectFolder)}`,
            kind: "in_progress",
            detail: preparingStepWords(step),
            progress: { kind: "share_unknown" },
            package_lines: [],
          },
        ],
  );
}

function appUpdateActivitiesOf(appUpdate: TatolabAppUpdateState): StudioActivity[] {
  if (appUpdate.kind !== "downloading") return [];
  return [
    {
      activity_id: `${APP_UPDATE_ACTIVITY_PREFIX}${appUpdate.version}`,
      title: `Tato Studio ${appUpdate.version}`,
      kind: "in_progress",
      detail: `Downloading · ${Math.round(appUpdate.percent)}%`,
      progress: { kind: "share_known", percent: appUpdate.percent },
      package_lines: [],
    },
  ];
}

function activityIdOfTheBackgroundWork({ comp, node_id: nodeId, work }: BackgroundWorkOfANode): string {
  return `${BACKGROUND_WORK_ACTIVITY_PREFIX}${comp}:${nodeId}:${work.name}`;
}

function backgroundWorkActivitiesOf(backgroundWork: readonly BackgroundWorkOfANode[]): StudioActivity[] {
  return backgroundWork.flatMap((reported) => {
    if (reported.work.state !== "under_way") return [];
    const percent = typeof reported.work.share_done === "number" ? reported.work.share_done * 100 : null;
    return [
      {
        activity_id: activityIdOfTheBackgroundWork(reported),
        title: reported.work.name,
        kind: "in_progress",
        detail: percent === null ? reported.node_name : `${reported.node_name} · ${Math.round(percent)}%`,
        progress: percent === null ? { kind: "share_unknown" } : { kind: "share_known", percent },
        package_lines: [],
      },
    ];
  });
}

/** Every project being prepared, every download and install, and every piece of a node's background work under way, in `sources`. */
export function studioActivitiesInProgressOf(sources: StudioActivitySources): StudioActivity[] {
  return [
    ...preparingProjectActivitiesOf(sources.listedComps),
    ...pythonPackagesActivitiesOf(sources.listedComps, sources.projectVenvSyncsUnderWay),
    ...backgroundWorkActivitiesOf(sources.backgroundWork),
    ...appUpdateActivitiesOf(sources.appUpdate),
  ];
}

/** Whether `activity` opens the Activity panel by itself as it starts: a download or install does, preparing a project and a node's background work do not. */
export function opensTheActivityPanelAsItStarts(activity: StudioActivity): boolean {
  return !activity.activity_id.startsWith(PREPARING_PROJECT_ACTIVITY_PREFIX) && !activity.activity_id.startsWith(BACKGROUND_WORK_ACTIVITY_PREFIX);
}

function endOfThePythonPackagesActivity(activity: StudioActivity, projectFolder: string, sources: StudioActivitySources): StudioActivity {
  const failedProject = (sources.listedComps ?? []).find((listedComp) => listedComp.location?.project_directory === projectFolder && listedComp.state === "failed");
  if (failedProject !== undefined) {
    return { activity_id: activity.activity_id, title: activity.title, kind: "failed", refusal: failedProject.failed_because ?? `${failedProject.display_name} failed.` };
  }
  const syncJustEnded = sources.projectVenvSyncsJustEnded.find((syncJustEnded) => syncJustEnded.project_directory === projectFolder) ?? null;
  const endedSync = syncJustEnded === null ? null : { ...syncJustEnded.venv_sync, action: syncJustEnded.action };
  if (endedSync === null) {
    return { activity_id: activity.activity_id, title: activity.title, kind: "done", detail: "Installed", package_lines: [] };
  }
  if (endedSync.phase !== "installed") {
    return endedInTheWordsOfItsActionsFailure(
      { activity_id: activity.activity_id, title: activity.title, kind: "done", detail: "Ended", package_lines: endedSync.packages.map(packageLineOf), outcome_awaits_the_action: endedSync.action },
      sources.projectActionFailures,
    );
  }
  return { activity_id: activity.activity_id, title: activity.title, kind: "done", detail: detailAndProgressOfTheSync(endedSync).detail, package_lines: endedSync.packages.map(packageLineOf) };
}

/** `activity`, ended failed in the runtime's words once the action its outcome awaits is among `failures`; as it is otherwise. */
function endedInTheWordsOfItsActionsFailure(activity: StudioActivity, failures: readonly FailedProjectAction[]): StudioActivity {
  if (activity.kind !== "done" || activity.outcome_awaits_the_action === undefined) return activity;
  const failure = failures.find((failedAction) => failedAction.action === activity.outcome_awaits_the_action);
  return failure === undefined ? activity : { activity_id: activity.activity_id, title: activity.title, kind: "failed", refusal: failure.failed_because };
}

/** A row for each sync that started and ended between two statuses, so no status showed it under way. */
function syncsThatEndedUnseenOf(sources: StudioActivitySources, previouslyInProgressIds: ReadonlySet<string>, stillInProgressIds: ReadonlySet<string>): StudioActivity[] {
  return sources.projectVenvSyncsJustEnded.flatMap((syncJustEnded) => {
    const activityId = `${PYTHON_PACKAGES_ACTIVITY_PREFIX}${syncJustEnded.project_directory}`;
    if (previouslyInProgressIds.has(activityId) || stillInProgressIds.has(activityId)) return [];
    const unseenActivity: StudioActivity = { activity_id: activityId, title: `${projectNameOfTheFolder(syncJustEnded.project_directory)}'s Python packages`, kind: "done", detail: "", package_lines: [] };
    return [endOfThePythonPackagesActivity(unseenActivity, syncJustEnded.project_directory, sources)];
  });
}

function endOfTheAppUpdateActivity(activity: StudioActivity, appUpdate: TatolabAppUpdateState): StudioActivity {
  if (appUpdate.kind === "failed") return { activity_id: activity.activity_id, title: activity.title, kind: "failed", refusal: appUpdate.refusal };
  return { activity_id: activity.activity_id, title: activity.title, kind: "done", detail: appUpdate.kind === "ready_to_restart" ? "Downloaded · ready to restart" : "Downloaded", package_lines: [] };
}

/** The row of background work that has ended, or `null` while it is under way. */
function endOfTheBackgroundWork(reported: BackgroundWorkOfANode): StudioActivity | null {
  const { state, name, failed_because: failedBecause } = reported.work;
  if (state === "under_way") return null;
  const activityId = activityIdOfTheBackgroundWork(reported);
  if (state === "failed") return { activity_id: activityId, title: name, kind: "failed", refusal: `${reported.node_name}: ${failedBecause ?? "it failed."}` };
  return { activity_id: activityId, title: name, kind: "done", detail: `${reported.node_name} · Done`, package_lines: [] };
}

/** What names one ended piece of background work, by how it ended: work that failed after it was done has ended anew. */
function endedBackgroundWorkKeyOf(reported: BackgroundWorkOfANode): string {
  return `${reported.work.state}:${activityIdOfTheBackgroundWork(reported)}`;
}

/** A row for each piece of background work that has ended and was never seen under way. */
function backgroundWorkThatEndedUnseenOf(ended: readonly BackgroundWorkOfANode[], previousLog: StudioActivityLog): StudioActivity[] {
  const seenUnderWayIds = new Set(previousLog.in_progress.map((activity) => activity.activity_id));
  return ended
    .filter((reported) => !seenUnderWayIds.has(activityIdOfTheBackgroundWork(reported)) && !previousLog.background_work_ended.includes(endedBackgroundWorkKeyOf(reported)))
    .flatMap((reported) => endOfTheBackgroundWork(reported) ?? []);
}

/** How `activity` ended, or `null` for one that leaves no row: a project's preparing, whose outcome its projects show, and background work whose node stopped before it ended. */
function endOfTheActivity(activity: StudioActivity, sources: StudioActivitySources): StudioActivity | null {
  if (activity.activity_id.startsWith(PREPARING_PROJECT_ACTIVITY_PREFIX)) return null;
  if (activity.activity_id.startsWith(PYTHON_PACKAGES_ACTIVITY_PREFIX)) {
    return endOfThePythonPackagesActivity(activity, activity.activity_id.slice(PYTHON_PACKAGES_ACTIVITY_PREFIX.length), sources);
  }
  if (activity.activity_id.startsWith(BACKGROUND_WORK_ACTIVITY_PREFIX)) {
    const reported = sources.backgroundWork.find((each) => activityIdOfTheBackgroundWork(each) === activity.activity_id);
    return reported === undefined ? null : endOfTheBackgroundWork(reported);
  }
  return endOfTheAppUpdateActivity(activity, sources.appUpdate);
}

/** The log after a status reading `sources`: what is under way now, and each activity that was under way and no longer is, ended as the status says. */
export function nextStudioActivityLog(previousLog: StudioActivityLog, sourcesAsSent: StudioActivitySources): StudioActivityLog {
  const syncsNotEndedYet = sourcesAsSent.projectVenvSyncsJustEnded.filter((syncJustEnded) => !previousLog.sync_actions_ended.includes(syncJustEnded.action));
  const sources: StudioActivitySources = { ...sourcesAsSent, projectVenvSyncsJustEnded: syncsNotEndedYet };
  const inProgress = studioActivitiesInProgressOf(sources);
  const stillInProgressIds = new Set(inProgress.map((activity) => activity.activity_id));
  const justEnded = previousLog.in_progress
    .filter((activity) => !stillInProgressIds.has(activity.activity_id))
    .flatMap((activity) => endOfTheActivity(activity, sources) ?? []);
  const previouslyInProgressIds = new Set(previousLog.in_progress.map((activity) => activity.activity_id));
  justEnded.push(...syncsThatEndedUnseenOf(sources, previouslyInProgressIds, stillInProgressIds));
  const backgroundWorkEnded = sources.backgroundWork.filter((reported) => reported.work.state !== "under_way");
  justEnded.push(...backgroundWorkThatEndedUnseenOf(backgroundWorkEnded, previousLog));
  const backgroundWorkEndedKeys = backgroundWorkEnded.map(endedBackgroundWorkKeyOf);
  const isTheSameBackgroundWorkEnded = backgroundWorkEndedKeys.length === previousLog.background_work_ended.length && backgroundWorkEndedKeys.every((key, index) => key === previousLog.background_work_ended[index]);
  const endedBefore = previousLog.ended.map((activity) => endedInTheWordsOfItsActionsFailure(activity, sources.projectActionFailures));
  const anEndedRowFailedSince = endedBefore.some((activity, index) => activity !== previousLog.ended[index]);
  if (justEnded.length === 0 && !anEndedRowFailedSince && isTheSameBackgroundWorkEnded && inProgress.length === previousLog.in_progress.length && inProgress.every((activity, index) => sameActivity(activity, previousLog.in_progress[index]))) {
    return previousLog;
  }
  return {
    in_progress: inProgress,
    ended: [...justEnded, ...endedBefore].slice(0, ENDED_STUDIO_ACTIVITIES_KEPT),
    sync_actions_ended: [...syncsNotEndedYet.map((syncJustEnded) => syncJustEnded.action), ...previousLog.sync_actions_ended].slice(0, SYNC_ACTIONS_ENDED_REMEMBERED),
    background_work_ended: backgroundWorkEndedKeys,
  };
}

function sameActivity(activity: StudioActivity, other: StudioActivity | undefined): boolean {
  return other !== undefined && JSON.stringify(activity) === JSON.stringify(other);
}

/** The log with its ended activities cleared, as Clear does. */
export function studioActivityLogWithTheEndedCleared(log: StudioActivityLog): StudioActivityLog {
  return { ...log, ended: [] };
}

/** What the Activity panel says while its log holds nothing, no module update notice is listed and no refused check for one is said, or null while it holds something to list. */
export function studioActivityPanelEmptyWordsOf(log: StudioActivityLog, moduleUpdateNotices: readonly ModuleUpdateNotice[], moduleUpdateCheckRefusal: string | null): string | null {
  return log.in_progress.length === 0 && log.ended.length === 0 && moduleUpdateNotices.length === 0 && moduleUpdateCheckRefusal === null ? "Nothing is under way." : null;
}

/**
 * What the status bar's Activity button says: what is under way, else how many have ended and failed, else that `moduleUpdateNotices` wait, or just Activity
 * while there is nothing to say, since the button is always there.
 */
export function studioActivityButtonWordsOf(log: StudioActivityLog, moduleUpdateNotices: readonly ModuleUpdateNotice[]): string {
  const [onlyInProgress, ...otherInProgress] = log.in_progress;
  if (onlyInProgress !== undefined) {
    if (otherInProgress.length > 0) {
      const doesANodeWork = log.in_progress.some((activity) => activity.activity_id.startsWith(BACKGROUND_WORK_ACTIVITY_PREFIX));
      return doesANodeWork ? `${log.in_progress.length} under way…` : `${log.in_progress.length} downloads and installs…`;
    }
    return onlyInProgress.kind === "in_progress" ? `${onlyInProgress.title} · ${onlyInProgress.detail}` : onlyInProgress.title;
  }
  const failedCount = log.ended.filter((activity) => activity.kind === "failed").length;
  if (failedCount > 0) return `Activity · ${failedCount} failed`;
  return moduleUpdateNotices.length > 0 ? moduleUpdateNoticesButtonWordsOf(moduleUpdateNotices) : "Activity";
}
