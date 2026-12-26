import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { ExtensionFolderChecksKept } from "./extension_check_gate.js";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import type { ListedComp, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { TATOLAB_PROJECT_CLOSING_EVENT } from "../shared/tatolab_electron_bridge_contract.js";
import { FakeTatolabElectronAppShell, PROJECTS_WINDOW_CONTENTS_ID } from "./fake_tatolab_electron_app_shell.js";
import { failedWith, succeeded, type Result } from "./result.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";
import type { LanguageServerOfAWindow } from "./python_language_servers.js";
import { TatolabAppWindows } from "./tatolab_app_windows.js";

const STUDIO_WINDOW_CONTENTS_ID = 2;

const foldersToRemove: string[] = [];
afterEach(async () => {
  for (const folder of foldersToRemove.splice(0)) await rm(folder, { recursive: true, force: true });
});

function aStatusListing(projects: ListedComp[]): TatolabStatus {
  return {
    app_version: "0.45.0",
    app_build: null,
    platform: "macos",
    runtime_state: "running",
    runtime_not_running_because: null,
    runtime_of_another_age: null,
    machine_name: "jonathanf-macbook",
    projects,
    projects_not_listed_because: null,
    command_line_tool_link: { kind: "not_linked", path: "/usr/local/bin/tatolab" },
    project_venv_syncs_under_way: [],
    project_venv_syncs_just_ended: [],
    project_action_failures: [],
    app_update: { kind: "not_offered", reason: "a test updates nothing" },
    app_update_channel: "stable",
    app_update_announcement: null,
    local_api_socket: "/tmp/streamlib-501/local-api.sock",
    project_failure_notifications: { enabled: true, shown_by_this_desktop: true },
    developer_mode: false,
    open_at_login: { kind: "off" },
    command_line_tool_version: { kind: "reading" },
    studio_warnings: [],
  };
}

function aCompOf(projectFolder: string, state: string): ListedComp {
  return {
    comp: "night-show-main-0a1b2c",
    project_id: "night-show-main-0a1b2c",
    display_name: "main",
    location: { project_directory: projectFolder, project: "uuid-of-night-show", comp_asset: "asset-of-main" },
    state,
    node_count: state === "running" ? 3 : null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null,
    action: null,
    step: null,
  };
}

/** The windows over a fake shell with the project `night-show` open in its studio window, closing a project as `closeTheProject` answers. */
async function windowsWithNightShowOpen(
  closeTheProject: (projectFolder: string) => Promise<Result<void, string>>,
  whenAWindowStartingLanguageServersClosed: (languageServerOfTheWindow: LanguageServerOfAWindow) => void = () => {},
  openTheProjectOnTheRuntimeThatStarted: () => Promise<Result<boolean, string>> = async () => succeeded(false),
) {
  const projectFolder = await mkdtemp(path.join(os.tmpdir(), "night-show-"));
  foldersToRemove.push(projectFolder);
  await writeFile(path.join(projectFolder, "pyproject.toml"), '[project]\nname = "night-show"\n');
  const fakeShell = new FakeTatolabElectronAppShell();
  const projectsClosed: string[] = [];
  const projectsOpenedOnTheRuntimeThatStarted: string[] = [];
  const appWindows = new TatolabAppWindows({
    mainWindowHostFactory: fakeShell.tatolabElectronAppShell.mainWindowHostFactory,
    platformItems: { mainWindowChrome: { titleBarStyle: "default" }, setDockIconVisible: () => {} },
    dockIconHost: fakeShell.tatolabElectronAppShell.dockIconHost,
    watchFolderEntries: () => null,
    projectReadingsOfTheRuntime: { nameTheProject: async () => failedWith("no runtime answers"), listTheDependencies: async () => failedWith("no runtime answers"), listTheCompsOfAnImport: async () => failedWith("no runtime answers") },
    followOverTheRuntime: () => null,
    extensionFolderChecksKept: new ExtensionFolderChecksKept(),
    runAfter: () => () => {},
    closeTheProjectAsItsWindowCloses: (folder) => {
      projectsClosed.push(folder);
      return closeTheProject(folder);
    },
    openTheProjectOnTheRuntimeThatStarted: (folder) => {
      projectsOpenedOnTheRuntimeThatStarted.push(folder);
      return openTheProjectOnTheRuntimeThatStarted();
    },
    whenAWindowStartingLanguageServersClosed,
    whenAWindowShowingPortViewersClosed: () => {},
    tatolabAppLog: createTatolabAppLog("error", () => {}),
  });
  appWindows.showTheProjectsWindow();
  await appWindows.openTheProjectInItsStudioWindow(projectFolder);
  return { fakeShell, appWindows, projectFolder, projectsClosed, projectsOpenedOnTheRuntimeThatStarted };
}

/** Let the project's close, and what follows the runtime's answer, run. */
async function letTheCloseRun(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) await new Promise((settled) => setImmediate(settled));
}

/** What the studio window was told of its project closing, in order. */
function projectClosingToldTheStudioWindow(fakeShell: FakeTatolabElectronAppShell) {
  return fakeShell.records.flatMap((fakeShellRecord) =>
    fakeShellRecord.asked === "send_window_event" && fakeShellRecord.eventChannel === TATOLAB_PROJECT_CLOSING_EVENT && fakeShellRecord.windowContentsId === STUDIO_WINDOW_CONTENTS_ID ? [fakeShellRecord.eventPayload] : [],
  );
}

test("closing a running project's window asks nothing: it closes the project, never only stopping it, the window told the close is under way, then the window", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));

  expect(fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID)).toBe("keep_it_open");
  await letTheCloseRun();

  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([{ kind: "closing" }]);
  expect(projectsClosed).toEqual([projectFolder]);
  expect(fakeShell.studioWindowsOpen()).toEqual([]);
});

test("a studio window whose project is open closes its project first, even with a comp failed or preparing, since an open project runs", async () => {
  for (const state of ["failed", "preparing"]) {
    const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
    appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, state)]));

    expect(fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID)).toBe("keep_it_open");
    await letTheCloseRun();
    expect(projectsClosed).toEqual([projectFolder]);
    expect(fakeShell.studioWindowsOpen()).toEqual([]);
  }
});

test("the window stays open, showing the close under way, until the runtime has closed its project", async () => {
  let answerTheClose: (closed: Result<void, string>) => void = () => {};
  const { fakeShell, appWindows, projectFolder } = await windowsWithNightShowOpen(() => new Promise((answered) => (answerTheClose = answered)));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));

  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  await letTheCloseRun();
  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([{ kind: "closing" }]);
  expect(fakeShell.studioWindowsOpen()).toHaveLength(1);

  answerTheClose(succeeded(undefined));
  await letTheCloseRun();
  expect(fakeShell.studioWindowsOpen()).toEqual([]);
});

test("a studio window whose project the runtime holds closed closes at once and closes nothing", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  await letTheCloseRun();

  expect(fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID)).toBe("let_it_close");
  await letTheCloseRun();
  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([]);
  expect(projectsClosed).toEqual([]);
});

test("the window of a project the runtime deleted closes as main closes it, closing nothing, though the last status still lists its comps running", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));

  appWindows.studioWindowOfTheProjectIn(projectFolder)?.tatolabMainWindow.close();
  await letTheCloseRun();

  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([]);
  expect(projectsClosed).toEqual([]);
  expect(fakeShell.studioWindowsOpen()).toEqual([]);
});

test("the window of a project another client closed, removed or deleted closes closing nothing, and the Projects window comes back", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));
  fakeShell.requestTheCloseOfTheWindow(PROJECTS_WINDOW_CONTENTS_ID);

  appWindows.closeTheStudioWindowOfAProjectTheRuntimeLetGoOf(path.join(os.tmpdir(), "some-other-project"));
  expect(fakeShell.studioWindowsOpen()).toHaveLength(1);
  appWindows.closeTheStudioWindowOfAProjectTheRuntimeLetGoOf(projectFolder);
  await letTheCloseRun();

  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([]);
  expect(projectsClosed).toEqual([]);
  expect(fakeShell.studioWindowsOpen()).toEqual([]);
  expect(fakeShell.mainWindowShowing).toBe(true);
});

test("a close the runtime refuses keeps the window open and tells it the refusal in the runtime's own words", async () => {
  const refusal = "Runtime error: the project's removal is queued ahead of this close";
  const { fakeShell, appWindows, projectFolder } = await windowsWithNightShowOpen(async () => failedWith(refusal));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));

  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  await letTheCloseRun();

  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([{ kind: "closing" }, { kind: "refused", because: refusal }]);
  expect(fakeShell.studioWindowsOpen()).toHaveLength(1);
});

test("a second close while the project is closing closes it once", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(() => new Promise(() => {}));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));

  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  await letTheCloseRun();

  expect(projectsClosed).toEqual([projectFolder]);
  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([{ kind: "closing" }]);
});

test("a project whose window is open is opened on each runtime that starts answering, and not again while that one answers", async () => {
  const { appWindows, projectFolder, projectsOpenedOnTheRuntimeThatStarted } = await windowsWithNightShowOpen(async () => succeeded(undefined));

  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));
  expect(projectsOpenedOnTheRuntimeThatStarted).toEqual([projectFolder]);

  appWindows.sendEveryWindowTheStatus({ ...aStatusListing([]), runtime_state: "starting", projects: null });
  expect(projectsOpenedOnTheRuntimeThatStarted).toEqual([projectFolder]);
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  expect(projectsOpenedOnTheRuntimeThatStarted).toEqual([projectFolder, projectFolder]);
});

test("a project whose window is closing it is not opened on the runtime that starts answering, nor any as the app quits", async () => {
  const { fakeShell, appWindows, projectFolder, projectsOpenedOnTheRuntimeThatStarted } = await windowsWithNightShowOpen(() => new Promise(() => {}));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));
  projectsOpenedOnTheRuntimeThatStarted.splice(0);
  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  await letTheCloseRun();
  appWindows.sendEveryWindowTheStatus({ ...aStatusListing([]), runtime_state: "starting", projects: null });
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  expect(projectsOpenedOnTheRuntimeThatStarted).toEqual([]);

  const quitting = await windowsWithNightShowOpen(async () => succeeded(undefined));
  quitting.appWindows.letEveryWindowCloseAsTheAppQuits();
  quitting.appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(quitting.projectFolder, "closed")]));
  expect(quitting.projectsOpenedOnTheRuntimeThatStarted).toEqual([]);
});

test("a project whose window is still opening as a runtime starts answering is opened on it", async () => {
  const { appWindows, projectFolder, projectsOpenedOnTheRuntimeThatStarted } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  const folderOpening = await mkdtemp(path.join(os.tmpdir(), "matinee-"));
  foldersToRemove.push(folderOpening);

  const opening = appWindows.openTheProjectInItsStudioWindow(folderOpening);
  appWindows.sendEveryWindowTheStatus(aStatusListing([]));
  await opening;

  expect(projectsOpenedOnTheRuntimeThatStarted).toEqual([projectFolder, folderOpening]);
});

test.each([
  { howItAnswered: "opened it", answered: succeeded(true), closes: 1 },
  { howItAnswered: "left it closed", answered: succeeded(false), closes: 0 },
  { howItAnswered: "refused", answered: failedWith("no runtime answers"), closes: 0 },
])("a window closed while its project opens on the runtime that started waits for the runtime, which $howItAnswered, before it closes", async ({ answered, closes }) => {
  let answerTheOpen: (opened: Result<boolean, string>) => void = () => {};
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(
    async () => succeeded(undefined),
    () => {},
    () => new Promise((answer) => (answerTheOpen = answer)),
  );
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));

  expect(fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID)).toBe("keep_it_open");
  await letTheCloseRun();
  expect(projectsClosed).toEqual([]);

  answerTheOpen(answered);
  await letTheCloseRun();
  expect(projectsClosed).toHaveLength(closes);
  expect(fakeShell.studioWindowsOpen()).toEqual([]);
});

test("a window whose project was asked to open on the runtime that started, and never did, closes though the runtime refuses to close the project", async () => {
  const { fakeShell, appWindows, projectFolder } = await windowsWithNightShowOpen(
    async () => failedWith("the project is not open, so there is none to close"),
    () => {},
    async () => succeeded(true),
  );
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));

  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  await letTheCloseRun();

  expect(fakeShell.studioWindowsOpen()).toEqual([]);
});

test("closing the last project's window brings back the Projects window, and closing one as the app quits does not", async () => {
  const { fakeShell, projectFolder, appWindows } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  await letTheCloseRun();
  fakeShell.requestTheCloseOfTheWindow(PROJECTS_WINDOW_CONTENTS_ID);
  expect(fakeShell.mainWindowShowing).toBe(false);

  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  expect(fakeShell.mainWindowShowing).toBe(true);

  const quitting = await windowsWithNightShowOpen(async () => succeeded(undefined));
  quitting.fakeShell.requestTheCloseOfTheWindow(PROJECTS_WINDOW_CONTENTS_ID);
  quitting.appWindows.letEveryWindowCloseAsTheAppQuits();
  quitting.fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  expect(quitting.fakeShell.mainWindowShowing).toBe(false);
});

test("a window closing as the app quits closes nothing", async () => {
  const { fakeShell, appWindows, projectFolder, projectsClosed } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "running")]));
  appWindows.letEveryWindowCloseAsTheAppQuits();

  expect(fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID)).toBe("let_it_close");
  expect(projectClosingToldTheStudioWindow(fakeShell)).toEqual([]);
  expect(projectsClosed).toEqual([]);
});

test("a popped-out view's language servers send it their events, and stop as it closes", async () => {
  const languageServersStopped: LanguageServerOfAWindow[] = [];
  const { fakeShell, appWindows } = await windowsWithNightShowOpen(async () => succeeded(undefined), (languageServerOfTheWindow) => languageServersStopped.push(languageServerOfTheWindow));
  const studioWindow = appWindows.studioWindowWithContents(STUDIO_WINDOW_CONTENTS_ID) ?? expect.unreachable("no studio window");
  appWindows.popOutTheViewOf(studioWindow, { view_type_id: "code", window_title: "night-show · Code", pinned_to: null });
  const poppedOutWindowContentsId = STUDIO_WINDOW_CONTENTS_ID + 1;
  const languageServerOfThePoppedOutView = appWindows.languageServerOfTheWindowWithContents(poppedOutWindowContentsId) ?? expect.unreachable("no language server for the popped-out view");
  expect(languageServerOfThePoppedOutView).not.toBe(studioWindow.languageServerOfTheWindow);
  expect(appWindows.studioWindowServingTheContents(poppedOutWindowContentsId)).toBe(studioWindow);

  languageServerOfThePoppedOutView.sendTheWindowALanguageServerEvent({ session: "language-server-1", kind: "ended", because: "stopped" });
  expect(fakeShell.records).toContainEqual(expect.objectContaining({ asked: "send_window_event", windowContentsId: poppedOutWindowContentsId }));

  expect(fakeShell.requestTheCloseOfTheWindow(poppedOutWindowContentsId)).toBe("let_it_close");
  expect(languageServersStopped).toEqual([languageServerOfThePoppedOutView]);
});

test("the update dialog leaves the window on screen as it is, and shows the Projects window when none is", async () => {
  const { fakeShell, appWindows, projectFolder } = await windowsWithNightShowOpen(async () => succeeded(undefined));
  fakeShell.forgetTheRecords();
  appWindows.showAWindowForTheUpdateDialog();
  expect(fakeShell.records).toEqual([]);

  appWindows.sendEveryWindowTheStatus(aStatusListing([aCompOf(projectFolder, "closed")]));
  await letTheCloseRun();
  fakeShell.requestTheCloseOfTheWindow(STUDIO_WINDOW_CONTENTS_ID);
  fakeShell.requestTheCloseOfTheWindow(PROJECTS_WINDOW_CONTENTS_ID);
  expect(fakeShell.mainWindowShowing).toBe(false);
  appWindows.showAWindowForTheUpdateDialog();
  expect(fakeShell.mainWindowShowing).toBe(true);
});
