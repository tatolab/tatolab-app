import { describe, expect, it } from "vitest";
import { aCompGraph, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import {
  backgroundWorkReportedIn,
  EMPTY_STUDIO_ACTIVITY_LOG,
  ENDED_STUDIO_ACTIVITIES_KEPT,
  nextStudioActivityLog,
  opensTheActivityPanelAsItStarts,
  studioActivityButtonWordsOf,
  studioActivityLogWithTheEndedCleared,
  studioActivityPanelEmptyWordsOf,
  type BackgroundWorkOfANode,
  type StudioActivityLog,
  type StudioActivitySources,
} from "./studio_activity_presentation";
import type { ModuleUpdateNotice } from "./module_update_notices_presentation";

const NIGHT_SHOW_MAIN: ListedComp = {
  comp: "night-show-main-ba4886",
  project_id: "night-show-main-ba4886",
  display_name: "main",
  location: { project_directory: "/Users/jonathanf/Documents/Tato Studio/Night Show", project: "ab4b415c-debc-454f-8514-c9b6993459d7", comp_asset: "666895f1-e258-4587-8c62-ed07c0cc70db" },
  state: "preparing",
  node_count: null,
  failed_because: null,
  capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
  action: "Riioiuiuj7n1z3ghkm7s9n1xi-6",
  step: "making_the_venv",
};
const NIGHT_SHOW_LIGHTS: ListedComp = { ...NIGHT_SHOW_MAIN, comp: "night-show-lights-91be20", display_name: "lights" };
const LOBBY_MAIN: ListedComp = {
  ...NIGHT_SHOW_MAIN,
  comp: "lobby-main-0c1f77",
  location: { project_directory: "/Users/jonathanf/projects/lobby/", project: "f9b6ea1b-77f8-4c8b-9f4f-8c2b0e3c6a10", comp_asset: "5a1bfe8f-0f37-4d2d-a6a4-26c4f0a5f6e3" },
};
const UV_REFUSAL = "`uv sync` failed for /Users/jonathanf/Documents/Tato Studio/Night Show/.venv: it exited with exit status: 1.";

const NOTHING_UNDER_WAY: StudioActivitySources = { listedComps: [], projectVenvSyncsUnderWay: [], projectVenvSyncsJustEnded: [], projectActionFailures: [], backgroundWork: [], appUpdate: { kind: "up_to_date" } };
const NIGHT_SHOW_FOLDER = "/Users/jonathanf/Documents/Tato Studio/Night Show";
const NIGHT_SHOW_SYNC_ACTION = "Riioiuiuj7n1z3ghkm7s9n1xi-6";

describe("the studio's Activity panel", () => {
  it("lists one Python packages install per project the runtime makes an environment for, with no known share, and the app update's download by its percent", () => {
    const log = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, {
      ...NOTHING_UNDER_WAY,
      listedComps: [NIGHT_SHOW_MAIN, NIGHT_SHOW_LIGHTS, LOBBY_MAIN, { ...NIGHT_SHOW_MAIN, comp: "pattern-main-1", location: null }],
      appUpdate: { kind: "downloading", version: "0.68.69", percent: 41.6 },
    });
    expect(log.in_progress).toEqual([
      {
        activity_id: "python_packages:/Users/jonathanf/Documents/Tato Studio/Night Show",
        title: "Night Show's Python packages",
        kind: "in_progress",
        detail: "Downloading and installing…",
        progress: { kind: "share_unknown" },
        package_lines: [],
      },
      {
        activity_id: "python_packages:/Users/jonathanf/projects/lobby/",
        title: "lobby's Python packages",
        kind: "in_progress",
        detail: "Downloading and installing…",
        progress: { kind: "share_unknown" },
        package_lines: [],
      },
      { activity_id: "app_update:0.68.69", title: "Tato Studio 0.68.69", kind: "in_progress", detail: "Downloading · 42%", progress: { kind: "share_known", percent: 41.6 }, package_lines: [] },
    ]);
    expect(log.ended).toEqual([]);
  });

  it("names a project whose comps are preparing on any other step by its step, which opens no panel by itself and leaves no row once its comps move on", () => {
    const waiting = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, step: null }, { ...LOBBY_MAIN, step: "reading_the_graph_documents" }] });
    expect(waiting.in_progress.map((activity) => [activity.title, activity.kind === "in_progress" ? activity.detail : null])).toEqual([
      ["Preparing Night Show", "Waiting for the project's other project actions to finish…"],
      ["Preparing lobby", "Reading the comp's graph…"],
    ]);
    expect(waiting.in_progress.some(opensTheActivityPanelAsItStarts)).toBe(false);
    const starting = nextStudioActivityLog(waiting, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, step: "starting" }, { ...NIGHT_SHOW_LIGHTS, step: null }] });
    expect(studioActivityButtonWordsOf(starting, [])).toBe("Preparing Night Show · Starting its nodes…");
    expect(studioActivityPanelEmptyWordsOf(starting, [], null)).toBeNull();
    const running = nextStudioActivityLog(starting, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "running", action: null, step: null }] });
    expect(running).toEqual(EMPTY_STUDIO_ACTIVITY_LOG);
    expect(studioActivityButtonWordsOf(running, [])).toBe("Activity");
    expect(studioActivityPanelEmptyWordsOf(running, [], null)).toBe("Nothing is under way.");
  });

  it("names a project making its Python environment only by its install, which opens the panel by itself", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN, { ...NIGHT_SHOW_LIGHTS, step: null }] });
    expect(installing.in_progress.map((activity) => activity.title)).toEqual(["Night Show's Python packages"]);
    expect(installing.in_progress.every(opensTheActivityPanelAsItStarts)).toBe(true);
  });

  it("ends an install as installed once its project's comps move on, or failed in the runtime's words when one fails, newest first", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN, LOBBY_MAIN] });
    const lobbyDone = nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN, { ...LOBBY_MAIN, step: "starting" }] });
    expect(lobbyDone.ended).toEqual([{ activity_id: "python_packages:/Users/jonathanf/projects/lobby/", title: "lobby's Python packages", kind: "done", detail: "Installed", package_lines: [] }]);
    const nightShowFailed = nextStudioActivityLog(lobbyDone, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "failed", action: null, step: null, failed_because: UV_REFUSAL }] });
    expect(nightShowFailed.in_progress).toEqual([]);
    expect(nightShowFailed.ended.map((activity) => activity.kind)).toEqual(["failed", "done"]);
    expect(nightShowFailed.ended[0]).toEqual({ activity_id: "python_packages:/Users/jonathanf/Documents/Tato Studio/Night Show", title: "Night Show's Python packages", kind: "failed", refusal: UV_REFUSAL });
  });

  it("ends the app update's download as ready to restart, or failed in the updater's words", () => {
    const downloading = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, appUpdate: { kind: "downloading", version: "0.68.69", percent: 90 } });
    expect(nextStudioActivityLog(downloading, { ...NOTHING_UNDER_WAY, appUpdate: { kind: "ready_to_restart", version: "0.68.69" } }).ended).toEqual([
      { activity_id: "app_update:0.68.69", title: "Tato Studio 0.68.69", kind: "done", detail: "Downloaded · ready to restart", package_lines: [] },
    ]);
    expect(nextStudioActivityLog(downloading, { ...NOTHING_UNDER_WAY, appUpdate: { kind: "failed", refusal: "net::ERR_INTERNET_DISCONNECTED" } }).ended).toEqual([
      { activity_id: "app_update:0.68.69", title: "Tato Studio 0.68.69", kind: "failed", refusal: "net::ERR_INTERNET_DISCONNECTED" },
    ]);
  });

  it("answers the same log while nothing changes, keeps only the newest ended activities, and clears the ended ones", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    expect(nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] })).toBe(installing);
    let log = EMPTY_STUDIO_ACTIVITY_LOG;
    for (let downloadNumber = 0; downloadNumber < ENDED_STUDIO_ACTIVITIES_KEPT + 3; downloadNumber += 1) {
      log = nextStudioActivityLog(log, { ...NOTHING_UNDER_WAY, appUpdate: { kind: "downloading", version: `0.68.${downloadNumber}`, percent: 50 } });
    }
    log = nextStudioActivityLog(log, NOTHING_UNDER_WAY);
    expect(log.ended).toHaveLength(ENDED_STUDIO_ACTIVITIES_KEPT);
    expect(log.ended[0]?.title).toBe(`Tato Studio 0.68.${ENDED_STUDIO_ACTIVITIES_KEPT + 2}`);
    expect(studioActivityLogWithTheEndedCleared(log)).toEqual(EMPTY_STUDIO_ACTIVITY_LOG);
  });

  it("words the status bar's button by what is under way, then by how many failed, and shows none for an empty log", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    expect(studioActivityButtonWordsOf(installing, [])).toBe("Night Show's Python packages · Downloading and installing…");
    expect(studioActivityButtonWordsOf(nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN, LOBBY_MAIN] }), [])).toBe("2 downloads and installs…");
    expect(studioActivityButtonWordsOf(nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "running", action: null, step: null }] }), [])).toBe("Activity");
    expect(studioActivityButtonWordsOf(nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "failed", step: null, failed_because: UV_REFUSAL }] }), [])).toBe(
      "Activity · 1 failed",
    );
    expect(studioActivityButtonWordsOf(EMPTY_STUDIO_ACTIVITY_LOG, [])).toBe("Activity");
  });

  it("words the button by what is under way, then by how many failed, then by the module update notices, and lists no empty line beside a notice or a refused check for one", () => {
    const cameraNotice: ModuleUpdateNotice = { project: "uuid-of-camera", release: { catalog_entry_name: "tatolab-camera", title: "Camera", version_downloaded: "0.71.28", version_listed: "0.72.0" } };
    const notices = [cameraNotice];
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    expect(studioActivityButtonWordsOf(installing, notices)).toBe("Night Show's Python packages · Downloading and installing…");
    const failed = nextStudioActivityLog(installing, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "failed", step: null, failed_because: UV_REFUSAL }] });
    expect(studioActivityButtonWordsOf(failed, notices)).toBe("Activity · 1 failed");
    expect(studioActivityButtonWordsOf(studioActivityLogWithTheEndedCleared(failed), notices)).toBe("Module update available");
    expect(studioActivityButtonWordsOf(EMPTY_STUDIO_ACTIVITY_LOG, [cameraNotice, { ...cameraNotice, project: "uuid-of-microphone" }])).toBe("2 module updates available");
    expect(studioActivityPanelEmptyWordsOf(EMPTY_STUDIO_ACTIVITY_LOG, notices, null)).toBeNull();
    expect(studioActivityPanelEmptyWordsOf(EMPTY_STUDIO_ACTIVITY_LOG, [], "list_dependencies failed: no runtime answers")).toBeNull();
    expect(studioActivityPanelEmptyWordsOf(EMPTY_STUDIO_ACTIVITY_LOG, [], null)).toBe("Nothing is under way.");
  });

  it("follows a project's sync phase by phase, naming each package: resolving, downloading by the bytes uv has finished of those it named with no known share, since uv names each download only as it starts, then installing and installed", () => {
    const syncOfNightShow = (venv_sync: StudioActivitySources["projectVenvSyncsUnderWay"][number]["venv_sync"]): StudioActivitySources => ({
      ...NOTHING_UNDER_WAY,
      listedComps: [NIGHT_SHOW_MAIN],
      projectVenvSyncsUnderWay: [{ action: "Riioiuiuj7n1z3ghkm7s9n1xi-6", project_directory: "/Users/jonathanf/Documents/Tato Studio/Night Show", venv_sync }],
    });
    const resolving = nextStudioActivityLog(
      EMPTY_STUDIO_ACTIVITY_LOG,
      syncOfNightShow({ phase: "resolving", packages_resolved: null, packages_prepared: null, packages_installed: null, downloads_started: 0, downloads_done: 0, packages: [] }),
    );
    expect(resolving.in_progress[0]).toMatchObject({ detail: "Resolving packages…", progress: { kind: "share_unknown" }, package_lines: [] });

    const downloading = nextStudioActivityLog(
      resolving,
      syncOfNightShow({
        phase: "downloading",
        packages_resolved: 8,
        packages_prepared: null,
        packages_installed: null,
        downloads_started: 3,
        downloads_done: 1,
        packages: [
          { name: "numpy", version: null, kind: "distribution", state: "downloaded", download_size_bytes: 16_000_000 },
          { name: "pillow", version: null, kind: "distribution", state: "downloading", download_size_bytes: 4_000_000 },
          { name: "cpython-3.12.12-macos-aarch64-none", version: null, kind: "python_interpreter", state: "downloading", download_size_bytes: null },
        ],
      }),
    );
    expect(downloading.in_progress[0]).toMatchObject({
      detail: "Downloading 1 of 3 · 16.0 MB of 20.0 MB",
      progress: { kind: "share_unknown" },
      package_lines: [
        { name: "numpy", detail: "Downloaded · 16.0 MB" },
        { name: "pillow", detail: "Downloading · 4.0 MB" },
        { name: "Python (cpython-3.12.12-macos-aarch64-none)", detail: "Downloading" },
      ],
    });

    const installing = nextStudioActivityLog(
      downloading,
      syncOfNightShow({ phase: "installing", packages_resolved: 8, packages_prepared: 8, packages_installed: null, downloads_started: 3, downloads_done: 3, packages: [] }),
    );
    expect(installing.in_progress[0]).toMatchObject({ detail: "Installing packages…", progress: { kind: "share_unknown" } });

    const installed = nextStudioActivityLog(
      installing,
      syncOfNightShow({
        phase: "installed",
        packages_resolved: 8,
        packages_prepared: 8,
        packages_installed: 1,
        downloads_started: 3,
        downloads_done: 3,
        packages: [{ name: "numpy", version: "2.3.4", kind: "distribution", state: "installed", download_size_bytes: 16_000_000 }],
      }),
    );
    expect(installed.in_progress[0]).toMatchObject({
      detail: "Installed 1 package",
      progress: { kind: "share_known", percent: 100 },
      package_lines: [{ name: "numpy", detail: "2.3.4 · Installed · 16.0 MB" }],
    });
  });

  it("says downloading while no download uv names has a size, an install with nothing to install as up to date, and a phase newer than this app as downloading and installing", () => {
    const syncOf = (phase: string): StudioActivitySources => ({
      ...NOTHING_UNDER_WAY,
      listedComps: [NIGHT_SHOW_MAIN],
      projectVenvSyncsUnderWay: [
        {
          action: "Riioiuiuj7n1z3ghkm7s9n1xi-6",
          project_directory: "/Users/jonathanf/Documents/Tato Studio/Night Show",
          venv_sync: { phase, packages_resolved: 2, packages_prepared: null, packages_installed: 0, downloads_started: 0, downloads_done: 0, packages: [] },
        },
      ],
    });
    expect(nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, syncOf("downloading")).in_progress[0]).toMatchObject({ detail: "Downloading…", progress: { kind: "share_unknown" } });
    expect(nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, syncOf("installed")).in_progress[0]).toMatchObject({ detail: "Packages already up to date", progress: { kind: "share_known", percent: 100 } });
    expect(nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, syncOf("verifying")).in_progress[0]).toMatchObject({ detail: "Downloading and installing…", progress: { kind: "share_unknown" } });
  });

  it("ends a sync that finished between two statuses with its last count and package lines, read from the sync that just ended", () => {
    const nightShowFolder = "/Users/jonathanf/Documents/Tato Studio/Night Show";
    const caughtOnlyBeforeUvStarted = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    expect(caughtOnlyBeforeUvStarted.in_progress[0]).toMatchObject({ detail: "Downloading and installing…", package_lines: [] });

    const endingSources: StudioActivitySources = {
      ...NOTHING_UNDER_WAY,
      listedComps: [{ ...NIGHT_SHOW_MAIN, step: "starting" }],
      projectVenvSyncsJustEnded: [
        {
          action: "Riioiuiuj7n1z3ghkm7s9n1xi-6",
          project_directory: nightShowFolder,
          venv_sync: {
            phase: "installed",
            packages_resolved: 8,
            packages_prepared: 8,
            packages_installed: 2,
            downloads_started: 0,
            downloads_done: 0,
            packages: [
              { name: "numpy", version: "2.3.4", kind: "distribution", state: "installed", download_size_bytes: null },
              { name: "pillow", version: "12.0.0", kind: "distribution", state: "installed", download_size_bytes: null },
            ],
          },
        },
      ],
    };
    const ended = nextStudioActivityLog(caughtOnlyBeforeUvStarted, endingSources);
    expect(nextStudioActivityLog(ended, endingSources)).toBe(ended);

    expect(ended.in_progress.map((activity) => activity.title)).toEqual(["Preparing Night Show"]);
    expect(ended.ended).toEqual([
      {
        activity_id: `python_packages:${nightShowFolder}`,
        title: "Night Show's Python packages",
        kind: "done",
        detail: "Installed 2 packages",
        package_lines: [
          { name: "numpy", detail: "2.3.4 · Installed" },
          { name: "pillow", detail: "12.0.0 · Installed" },
        ],
      },
    ]);
  });

  it("ends a sync that just ended with nothing to install as up to date, and one whose last phase is not installed as ended, claiming no install", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    const endedAt = (phase: string): StudioActivitySources => ({
      ...NOTHING_UNDER_WAY,
      listedComps: [{ ...NIGHT_SHOW_MAIN, step: "starting" }],
      projectVenvSyncsJustEnded: [
        {
          action: NIGHT_SHOW_SYNC_ACTION,
          project_directory: NIGHT_SHOW_FOLDER,
          venv_sync: { phase, packages_resolved: 2, packages_prepared: null, packages_installed: 0, downloads_started: 0, downloads_done: 0, packages: [] },
        },
      ],
    });
    expect(nextStudioActivityLog(installing, endedAt("installed")).ended[0]).toMatchObject({ kind: "done", detail: "Packages already up to date", package_lines: [] });
    expect(nextStudioActivityLog(installing, endedAt("installing")).ended[0]).toMatchObject({ kind: "done", detail: "Ended", package_lines: [] });
  });

  it("ends a sync whose action the runtime ends failed in the runtime's words, whether the failure comes with the sync's end or after it", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    const uvsWords = "`uv sync` failed for /Users/jonathanf/Documents/Tato Studio/Night Show/.venv: error: Failed to build `tatolab-camera`";
    const failure = { action: NIGHT_SHOW_SYNC_ACTION, project_directory: NIGHT_SHOW_FOLDER, kind: "open", failed_because: uvsWords };
    const syncEndedBuilding: StudioActivitySources = {
      ...NOTHING_UNDER_WAY,
      listedComps: [{ ...NIGHT_SHOW_MAIN, step: "starting" }],
      projectVenvSyncsJustEnded: [
        {
          action: NIGHT_SHOW_SYNC_ACTION,
          project_directory: NIGHT_SHOW_FOLDER,
          venv_sync: { phase: "building", packages_resolved: 10, packages_prepared: null, packages_installed: null, downloads_started: 0, downloads_done: 0, packages: [] },
        },
      ],
    };
    const failedRow = { activity_id: `python_packages:${NIGHT_SHOW_FOLDER}`, title: "Night Show's Python packages", kind: "failed", refusal: uvsWords };

    expect(nextStudioActivityLog(installing, { ...syncEndedBuilding, projectActionFailures: [failure] }).ended).toEqual([failedRow]);

    const endedWhileStillLoading = nextStudioActivityLog(installing, syncEndedBuilding);
    expect(endedWhileStillLoading.ended[0]).toMatchObject({ kind: "done", detail: "Ended" });
    const actionFailedLater = nextStudioActivityLog(endedWhileStillLoading, { ...NOTHING_UNDER_WAY, listedComps: [{ ...NIGHT_SHOW_MAIN, state: "failed", action: null, step: null }], projectActionFailures: [failure] });
    expect(actionFailedLater.ended).toEqual([failedRow]);
    expect(studioActivityButtonWordsOf(actionFailedLater, [])).toBe("Activity · 1 failed");
  });

  it("keeps a sync that ended installed as installed when its action later fails for another reason", () => {
    const installing = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, { ...NOTHING_UNDER_WAY, listedComps: [NIGHT_SHOW_MAIN] });
    const installed = nextStudioActivityLog(installing, {
      ...NOTHING_UNDER_WAY,
      listedComps: [{ ...NIGHT_SHOW_MAIN, step: "starting" }],
      projectVenvSyncsJustEnded: [
        {
          action: NIGHT_SHOW_SYNC_ACTION,
          project_directory: NIGHT_SHOW_FOLDER,
          venv_sync: { phase: "installed", packages_resolved: 2, packages_prepared: 1, packages_installed: 1, downloads_started: 0, downloads_done: 0, packages: [] },
        },
      ],
    });

    const later = nextStudioActivityLog(installed, { ...NOTHING_UNDER_WAY, projectActionFailures: [{ action: NIGHT_SHOW_SYNC_ACTION, project_directory: NIGHT_SHOW_FOLDER, kind: "open", failed_because: "a node raised" }] });

    expect(later.ended[0]).toMatchObject({ kind: "done", detail: "Installed 1 package" });
  });

  it("adds an ended row for a sync that started and ended between two statuses, which no status showed under way, and adds none when that status is sent again", () => {
    const lobbyFolder = "/Users/jonathanf/projects/lobby/";
    const sources: StudioActivitySources = {
      ...NOTHING_UNDER_WAY,
      listedComps: [{ ...LOBBY_MAIN, state: "running", action: null, step: null }],
      projectVenvSyncsJustEnded: [
        {
          action: "Rlobby-1",
          project_directory: lobbyFolder,
          venv_sync: {
            phase: "installed",
            packages_resolved: 9,
            packages_prepared: 4,
            packages_installed: 1,
            downloads_started: 0,
            downloads_done: 0,
            packages: [{ name: "numpy", version: "2.5.4", kind: "distribution", state: "installed", download_size_bytes: null }],
          },
        },
      ],
    };
    const log = nextStudioActivityLog(EMPTY_STUDIO_ACTIVITY_LOG, sources);
    expect(nextStudioActivityLog(log, sources)).toBe(log);
    expect(log.in_progress).toEqual([]);
    expect(log.ended).toEqual([
      { activity_id: `python_packages:${lobbyFolder}`, title: "lobby's Python packages", kind: "done", detail: "Installed 1 package", package_lines: [{ name: "numpy", detail: "2.5.4 · Installed" }] },
    ]);
  });

  describe("the background work nodes report", () => {
    const COMPILING: BackgroundWorkOfANode = { comp: "night-show-main-ba4886", node_id: "n7", node_name: "Depth", work: { name: "Compiling the model for this GPU", state: "under_way", share_done: 0.426 } };
    const COMPILED: BackgroundWorkOfANode = { ...COMPILING, work: { name: COMPILING.work.name, state: "done" } };
    const REFUSED: BackgroundWorkOfANode = { ...COMPILING, work: { name: COMPILING.work.name, state: "failed", failed_because: "the GPU has no memory left" } };
    const logAfter = (previousLog: StudioActivityLog, ...backgroundWork: BackgroundWorkOfANode[]) => nextStudioActivityLog(previousLog, { ...NOTHING_UNDER_WAY, backgroundWork });
    const underWay = logAfter(EMPTY_STUDIO_ACTIVITY_LOG, COMPILING);
    const activityId = "background_work:night-show-main-ba4886:n7:Compiling the model for this GPU";
    const doneRow = { activity_id: activityId, title: "Compiling the model for this GPU", kind: "done", detail: "Depth · Done", package_lines: [] };

    it("are read from any node that reports them, and none from a runtime whose nodes carry none", () => {
      const graph = aCompGraph([aGraphNode("Camera"), aGraphNode("Depth", { id: "n7", components: { background_work: [COMPILING.work] } })], []);
      expect(backgroundWorkReportedIn("night-show-main-ba4886", graph)).toEqual([COMPILING]);
    });

    it("show under way in the node's words with its name, with a share only where the node tells one, and open no panel by themselves", () => {
      const { share_done: _, ...workWithNoShare } = COMPILING.work;
      const log = logAfter(EMPTY_STUDIO_ACTIVITY_LOG, COMPILING, { ...COMPILING, node_id: "n8", node_name: "Mask", work: workWithNoShare });
      expect(log.in_progress).toEqual([
        { activity_id: activityId, title: "Compiling the model for this GPU", kind: "in_progress", detail: "Depth · 43%", progress: { kind: "share_known", percent: 42.6 }, package_lines: [] },
        { activity_id: activityId.replace(":n7:", ":n8:"), title: "Compiling the model for this GPU", kind: "in_progress", detail: "Mask", progress: { kind: "share_unknown" }, package_lines: [] },
      ]);
      expect(log.in_progress.some(opensTheActivityPanelAsItStarts)).toBe(false);
      expect(studioActivityButtonWordsOf(underWay, [])).toBe("Compiling the model for this GPU · Depth · 43%");
      expect(studioActivityButtonWordsOf(log, [])).toBe("2 under way…");
    });

    it("end done or failed with the node's reason, once however often the graph is read again, and stay cleared", () => {
      const done = logAfter(underWay, COMPILED);
      expect(done.in_progress).toEqual([]);
      expect(done.ended).toEqual([doneRow]);
      expect(logAfter(done, COMPILED)).toBe(done);
      expect(logAfter(studioActivityLogWithTheEndedCleared(done), COMPILED).ended).toEqual([]);
      expect(logAfter(underWay, REFUSED).ended).toEqual([{ activity_id: activityId, title: "Compiling the model for this GPU", kind: "failed", refusal: "Depth: the GPU has no memory left" }]);
    });

    it("show as ended when they ended before any reading showed them under way, and again when they run again", () => {
      const done = logAfter(EMPTY_STUDIO_ACTIVITY_LOG, COMPILED);
      expect(done.ended).toEqual([doneRow]);
      expect(logAfter(logAfter(done, COMPILING), COMPILED).ended).toEqual([doneRow, doneRow]);
      expect(logAfter(done, REFUSED).ended.map((activity) => activity.kind)).toEqual(["failed", "done"]);
    });

    it("leave no row when their node stopped before they ended", () => {
      expect(logAfter(underWay)).toEqual(EMPTY_STUDIO_ACTIVITY_LOG);
    });
  });
});
