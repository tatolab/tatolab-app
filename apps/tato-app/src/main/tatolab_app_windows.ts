// The app's windows: one Projects window, one studio window per open project, and the views
// popped out of a studio window and its Module manager window, all sharing the one runtime. Opening a
// project that already has a window brings that window forward. Closing a studio window closes it
// and the windows it opened, first closing its project while the runtime holds it open, the window showing the close under way; closing
// the Projects window hides it; with every window gone the app stays in the tray. On macOS the Dock icon shows while any window is on screen.

import type { ExtensionFolderChecksKept } from "./extension_check_gate.js";
import path from "node:path";
import type { OpenProjectReading, PoppedOutView, PythonLanguageServerEvent, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import type { ModuleManagerSectionAsked } from "../shared/tatolab_electron_bridge_contract.js";
import { projectAsListed } from "../shared/project_as_listed.js";
import { OpenProjectOfAStudioWindow, type FolderEntriesWatch, type ProjectReadingsOfTheRuntime } from "./open_project.js";
import { ProjectTransactionsFeedOfAStudioWindow, type ProjectTransactionsFeedOfAStudioWindowSources } from "./project_transactions_feed.js";
import type { DockIconHost } from "./platform/main_window_chrome.js";
import type { TatolabPlatformItems } from "./platform/tatolab_platform_items.js";
import type { LanguageServerOfAWindow } from "./python_language_servers.js";
import { succeeded, type Result } from "./result.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";
import { TatolabMainWindow, type MainWindowHostFactory } from "./tatolab_main_window.js";

/** The Projects window's title. */
export const PROJECTS_WINDOW_TITLE = "Tato Studio";

/** A project's studio window: the window, the project it shows, its change feed, and the language servers it started. */
export interface StudioWindowOfAProject {
  readonly tatolabMainWindow: TatolabMainWindow;
  readonly openProject: OpenProjectOfAStudioWindow;
  /** The project's change feed, followed while the window is open. */
  readonly projectTransactionsFeed: ProjectTransactionsFeedOfAStudioWindow;
  /** Where language servers this window starts send their events, and which folders they may serve. */
  readonly languageServerOfTheWindow: LanguageServerOfAWindow;
  /** The views popped out of this window, by the view type and what each is pinned to. */
  readonly poppedOutViews: Map<string, PoppedOutViewWindow>;
}

/** A view popped out of a studio window into a window of its own, what it is pinned to, and where the language servers it starts send their events. */
export interface PoppedOutViewWindow {
  readonly tatolabMainWindow: TatolabMainWindow;
  readonly target: PoppedOutView;
  readonly languageServerOfTheWindow: LanguageServerOfAWindow;
}

/** A studio window's Module manager window and the section, and page, it was last asked to show. */
interface ModuleManagerWindowOfAStudioWindow {
  readonly tatolabMainWindow: TatolabMainWindow;
  sectionLastAsked: ModuleManagerSectionAsked;
}

/** What the windows reach: how a window is made, the platform's window chrome and Dock, a folder watch and a timer for each project, and what a closed window stops. */
export interface TatolabAppWindowsSources {
  mainWindowHostFactory: MainWindowHostFactory;
  platformItems: Pick<TatolabPlatformItems, "mainWindowChrome" | "setDockIconVisible">;
  dockIconHost: DockIconHost;
  watchFolderEntries: FolderEntriesWatch;
  /** The runtime's list of what a project imports. */
  projectReadingsOfTheRuntime: ProjectReadingsOfTheRuntime;
  /** What runs each studio window's following of its project's change feed over the runtime. */
  followOverTheRuntime: ProjectTransactionsFeedOfAStudioWindowSources["followOverTheRuntime"];
  /** What the extension check gate keeps of each folder, forgotten as the runtime names a file of it as changed. */
  extensionFolderChecksKept: ExtensionFolderChecksKept;
  /** Runs `work` once after `delayMs`; the answer cancels it. */
  runAfter: (delayMs: number, work: () => void) => () => void;
  /** Close the project in `projectFolder` on the runtime as its window closes, which ends and unloads its projects, answering once it has; refused in the runtime's own words. */
  closeTheProjectAsItsWindowCloses: (projectFolder: string) => Promise<Result<void, string>>;
  /** Open the project in `projectFolder` on a runtime that just started answering, answering whether it is open or opening then: one failed for crashing the runtime is left closed. Refused in the runtime's own words. */
  openTheProjectOnTheRuntimeThatStarted: (projectFolder: string) => Promise<Result<boolean, string>>;
  /** A studio window or a popped-out view closed: stop the language servers its page started. */
  whenAWindowStartingLanguageServersClosed: (languageServerOfTheWindow: LanguageServerOfAWindow) => void;
  /** A studio window or a popped-out view closed: close the port viewers its page opened. */
  whenAWindowShowingPortViewersClosed: (tatolabMainWindow: TatolabMainWindow) => void;
  tatolabAppLog: TatolabAppLog;
}

/** The Projects window and every project's studio window. */
export class TatolabAppWindows {
  readonly projectsWindow: TatolabMainWindow;
  private readonly studioWindowsByProjectFolder = new Map<string, StudioWindowOfAProject>();
  private readonly studioWindowsOpening = new Map<string, Promise<void>>();
  private readonly moduleManagerWindowsByStudioWindow = new Map<StudioWindowOfAProject, ModuleManagerWindowOfAStudioWindow>();
  private lastStatusSent: TatolabStatus | null = null;
  private readonly studioWindowsClosingTheirProject = new Set<StudioWindowOfAProject>();
  /** The projects asked to open on the runtime that started, by folder, until a status lists each open; each answers whether the runtime holds it open or was asked to. */
  private readonly projectsOpeningOnTheRuntimeThatStarted = new Map<string, Promise<boolean>>();
  private isTheAppQuitting = false;

  constructor(private readonly sources: TatolabAppWindowsSources) {
    this.projectsWindow = new TatolabMainWindow(
      sources.mainWindowHostFactory,
      sources.platformItems.mainWindowChrome,
      "projects",
      PROJECTS_WINDOW_TITLE,
      { whenItCameOnScreenOrWentOff: () => this.showTheDockIconWhileAWindowIsShown(), answerItsCloseRequest: () => "let_it_close", whenItClosed: () => {} },
      sources.tatolabAppLog,
    );
  }

  /** Show the Projects window and bring it forward. */
  showTheProjectsWindow(): void {
    this.projectsWindow.show();
  }

  /** Show the Projects window unless it or a studio window is on screen, so the update dialog the Projects and studio windows show has a window to show in. */
  showAWindowForTheUpdateDialog(): void {
    if (this.projectsWindow.isShowing()) return;
    for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
      if (studioWindow.tatolabMainWindow.isShowing()) return;
    }
    this.showTheProjectsWindow();
  }

  /** Whether a studio window of the project in `projectFolder` is open or opening, so `openTheProjectInItsStudioWindow` brings it forward or waits for it rather than opening one. */
  aStudioWindowIsOpenOrOpeningFor(projectFolder: string): boolean {
    return this.studioWindowsByProjectFolder.has(projectFolder) || this.studioWindowsOpening.has(projectFolder);
  }

  /** Open the project in `projectFolder` in its own studio window, reading it first, or bring its window forward when one is open; answers once the window shows it. */
  async openTheProjectInItsStudioWindow(projectFolder: string): Promise<void> {
    const studioWindowOpen = this.studioWindowsByProjectFolder.get(projectFolder);
    if (studioWindowOpen !== undefined) {
      studioWindowOpen.tatolabMainWindow.show();
      return;
    }
    const opening = this.studioWindowsOpening.get(projectFolder) ?? this.openANewStudioWindow(projectFolder);
    this.studioWindowsOpening.set(projectFolder, opening);
    await opening;
  }

  /** Show the page of the project `compId` in the studio window of its project in `projectFolder`, opening that window when none is; the Projects window when the comp's project is not known. */
  async showTheCompsPageInItsProjectsWindow(compId: string, projectFolder: string | null): Promise<void> {
    if (projectFolder === null) {
      this.showTheProjectsWindow();
      return;
    }
    await this.openTheProjectInItsStudioWindow(projectFolder);
    this.studioWindowOfTheProjectIn(projectFolder)?.tatolabMainWindow.showTheCompsPage(compId);
  }

  /** The studio window whose page is `windowContentsId`; `null` for the Projects window or a window that has closed. */
  studioWindowWithContents(windowContentsId: number): StudioWindowOfAProject | null {
    for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
      if (studioWindow.tatolabMainWindow.isTheWindowWithContents(windowContentsId)) return studioWindow;
    }
    return null;
  }

  /** The studio window whose page is `windowContentsId`, or that the popped-out view whose page it is came from, with that view; `null` for any other window. */
  private studioWindowAndPoppedOutViewWithContents(windowContentsId: number): { studioWindow: StudioWindowOfAProject; poppedOutView: PoppedOutViewWindow | null } | null {
    for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
      if (studioWindow.tatolabMainWindow.isTheWindowWithContents(windowContentsId)) return { studioWindow, poppedOutView: null };
      for (const poppedOutView of studioWindow.poppedOutViews.values()) {
        if (poppedOutView.tatolabMainWindow.isTheWindowWithContents(windowContentsId)) return { studioWindow, poppedOutView };
      }
    }
    return null;
  }

  /** The studio window whose project the page `windowContentsId` reads: the studio window's own page, or a view popped out of it; `null` for any other window. */
  studioWindowServingTheContents(windowContentsId: number): StudioWindowOfAProject | null {
    return this.studioWindowAndPoppedOutViewWithContents(windowContentsId)?.studioWindow ?? null;
  }

  /** Where the language servers the page `windowContentsId` starts send their events, a studio window's or a popped-out view's; `null` for any other window. */
  languageServerOfTheWindowWithContents(windowContentsId: number): LanguageServerOfAWindow | null {
    const windows = this.studioWindowAndPoppedOutViewWithContents(windowContentsId);
    if (windows === null) return null;
    return (windows.poppedOutView ?? windows.studioWindow).languageServerOfTheWindow;
  }

  /** Whether a studio window holds the project in `projectFolder` open, as the runtime named its folder. */
  aStudioWindowHoldsTheProjectIn(projectFolder: string): boolean {
    for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
      const reading = studioWindow.openProject.readOpenProject();
      if (reading.kind === "read" && reading.open_project.project.folder === projectFolder) return true;
    }
    return false;
  }

  /** The studio window of the project in `projectFolder`; `null` when none is open. */
  studioWindowOfTheProjectIn(projectFolder: string): StudioWindowOfAProject | null {
    return this.studioWindowsByProjectFolder.get(projectFolder) ?? null;
  }

  /** Pop the view `target` names out of `studioWindow` into a window of its own, or bring forward the one already pinned the same way. */
  popOutTheViewOf(studioWindow: StudioWindowOfAProject, target: PoppedOutView): void {
    const pinKey = poppedOutViewPinKeyOf(target);
    const poppedOutViewOpen = studioWindow.poppedOutViews.get(pinKey);
    if (poppedOutViewOpen !== undefined) {
      poppedOutViewOpen.tatolabMainWindow.show();
      return;
    }
    let poppedOutViewOnceMade: PoppedOutViewWindow | null = null;
    const tatolabMainWindow = new TatolabMainWindow(
      this.sources.mainWindowHostFactory,
      this.sources.platformItems.mainWindowChrome,
      "popped_out_view",
      target.window_title,
      {
        whenItCameOnScreenOrWentOff: () => this.showTheDockIconWhileAWindowIsShown(),
        answerItsCloseRequest: () => "let_it_close",
        whenItClosed: () => {
          if (poppedOutViewOnceMade !== null && studioWindow.poppedOutViews.get(pinKey) === poppedOutViewOnceMade) studioWindow.poppedOutViews.delete(pinKey);
          if (poppedOutViewOnceMade === null) return;
          this.sources.whenAWindowShowingPortViewersClosed(poppedOutViewOnceMade.tatolabMainWindow);
          this.sources.whenAWindowStartingLanguageServersClosed(poppedOutViewOnceMade.languageServerOfTheWindow);
        },
      },
      this.sources.tatolabAppLog,
      () => studioWindow.projectTransactionsFeed.projectFolder,
    );
    const poppedOutView: PoppedOutViewWindow = {
      tatolabMainWindow,
      target,
      languageServerOfTheWindow: {
        projectFolderOfTheOpenProject: (folder) => studioWindow.languageServerOfTheWindow.projectFolderOfTheOpenProject(folder),
        sendTheWindowALanguageServerEvent: (event: PythonLanguageServerEvent) => tatolabMainWindow.sendTheWindowALanguageServerEvent(event),
      },
    };
    poppedOutViewOnceMade = poppedOutView;
    studioWindow.poppedOutViews.set(pinKey, poppedOutView);
    this.sources.tatolabAppLog.info("popped a view out into its own window", { view_type_id: target.view_type_id });
    tatolabMainWindow.show();
    if (this.lastStatusSent !== null) tatolabMainWindow.sendTheWindowTheStatus(this.lastStatusSent);
  }

  /** Open `studioWindow`'s Module manager window on the section, and page, `asked` names, its project the workspace imports go into, or bring it forward and have it show them when it is open. */
  openTheModuleManagerWindowOf(studioWindow: StudioWindowOfAProject, asked: ModuleManagerSectionAsked): void {
    const moduleManagerWindowOpen = this.moduleManagerWindowsByStudioWindow.get(studioWindow);
    if (moduleManagerWindowOpen !== undefined) {
      moduleManagerWindowOpen.sectionLastAsked = asked;
      moduleManagerWindowOpen.tatolabMainWindow.show();
      moduleManagerWindowOpen.tatolabMainWindow.askTheWindowToShowTheModuleManagerSection(asked);
      return;
    }
    let moduleManagerWindowOnceMade: TatolabMainWindow | null = null;
    const moduleManagerWindow = new TatolabMainWindow(
      this.sources.mainWindowHostFactory,
      this.sources.platformItems.mainWindowChrome,
      "module_manager",
      `Modules and Marketplace · ${studioWindowTitleOf(studioWindow.openProject.readOpenProject(), studioWindow.openProject.projectFolder)}`,
      {
        whenItCameOnScreenOrWentOff: () => this.showTheDockIconWhileAWindowIsShown(),
        answerItsCloseRequest: () => "let_it_close",
        whenItClosed: () => {
          if (moduleManagerWindowOnceMade !== null && this.moduleManagerWindowsByStudioWindow.get(studioWindow)?.tatolabMainWindow === moduleManagerWindowOnceMade) this.moduleManagerWindowsByStudioWindow.delete(studioWindow);
        },
      },
      this.sources.tatolabAppLog,
      () => studioWindow.projectTransactionsFeed.projectFolder,
    );
    moduleManagerWindowOnceMade = moduleManagerWindow;
    this.moduleManagerWindowsByStudioWindow.set(studioWindow, { tatolabMainWindow: moduleManagerWindow, sectionLastAsked: asked });
    moduleManagerWindow.show();
    if (this.lastStatusSent !== null) moduleManagerWindow.sendTheWindowTheStatus(this.lastStatusSent);
  }

  /** The section, and page, the Module manager window whose page is `windowContentsId` was last asked to show; `null` for any other window. */
  moduleManagerSectionLastAskedOfTheWindowWithContents(windowContentsId: number): ModuleManagerSectionAsked | null {
    for (const moduleManagerWindow of this.moduleManagerWindowsByStudioWindow.values()) {
      if (moduleManagerWindow.tatolabMainWindow.isTheWindowWithContents(windowContentsId)) return moduleManagerWindow.sectionLastAsked;
    }
    return null;
  }

  /** The studio window whose Module manager window's page is `windowContentsId`; `null` for any other window. */
  studioWindowOfTheModuleManagerWindowWithContents(windowContentsId: number): StudioWindowOfAProject | null {
    for (const [studioWindow, moduleManagerWindow] of this.moduleManagerWindowsByStudioWindow) {
      if (moduleManagerWindow.tatolabMainWindow.isTheWindowWithContents(windowContentsId)) return studioWindow;
    }
    return null;
  }

  /** The studio window or popped-out view whose page is `windowContentsId`, the windows that show port viewers; `null` for any other window. */
  windowShowingPortViewersWithContents(windowContentsId: number): TatolabMainWindow | null {
    const windows = this.studioWindowAndPoppedOutViewWithContents(windowContentsId);
    if (windows === null) return null;
    return (windows.poppedOutView ?? windows.studioWindow).tatolabMainWindow;
  }

  /** What the popped-out view whose page is `windowContentsId` is pinned to; `null` for the Projects window, a studio window, or a window that has closed. */
  poppedOutViewOfTheWindowWithContents(windowContentsId: number): PoppedOutView | null {
    return this.studioWindowAndPoppedOutViewWithContents(windowContentsId)?.poppedOutView?.target ?? null;
  }

  /** The window whose page is `windowContentsId`, whatever it is; `null` for a window that has closed. */
  windowWithContents(windowContentsId: number): TatolabMainWindow | null {
    return this.everyWindow().find((tatolabMainWindow) => tatolabMainWindow.isTheWindowWithContents(windowContentsId)) ?? null;
  }

  /** Whether `windowContentsId` is the Projects window's page. */
  isTheProjectsWindow(windowContentsId: number): boolean {
    return this.projectsWindow.isTheWindowWithContents(windowContentsId);
  }

  /** Send every window `status`, and any window opened later the last one sent. */
  sendEveryWindowTheStatus(status: TatolabStatus): void {
    const theRuntimeStartedAnswering = status.runtime_state === "running" && this.lastStatusSent?.runtime_state !== "running";
    this.lastStatusSent = status;
    this.forgetTheProjectsNoLongerOpeningOnTheRuntimeThatStarted(status);
    if (theRuntimeStartedAnswering) {
      for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
        void studioWindow.openProject.readAgain();
        studioWindow.projectTransactionsFeed.followAgain();
      }
      this.openEveryStudioWindowsProjectOnTheRuntimeThatStarted(status);
    }
    for (const tatolabMainWindow of this.everyWindow()) tatolabMainWindow.sendTheWindowTheStatus(status);
  }

  /** Open the project of each studio window, open or opening, on the runtime that just started answering, but for one `status` lists open and one whose window is closing it. */
  private openEveryStudioWindowsProjectOnTheRuntimeThatStarted(status: TatolabStatus): void {
    if (this.isTheAppQuitting) return;
    for (const projectFolder of new Set([...this.studioWindowsByProjectFolder.keys(), ...this.studioWindowsOpening.keys()])) {
      const studioWindow = this.studioWindowsByProjectFolder.get(projectFolder);
      if (studioWindow !== undefined && this.studioWindowsClosingTheirProject.has(studioWindow)) continue;
      if (projectAsListed(status.projects ?? [], projectFolder).running !== "closed") continue;
      const opening = this.sources.openTheProjectOnTheRuntimeThatStarted(projectFolder).then((opened) => {
        if (!opened.ok) this.sources.tatolabAppLog.warn("a window's project was not opened on the runtime that started", { project_folder: projectFolder, refusal: opened.failure });
        const isOpen = opened.ok && opened.value;
        if (!isOpen && this.projectsOpeningOnTheRuntimeThatStarted.get(projectFolder) === opening) this.projectsOpeningOnTheRuntimeThatStarted.delete(projectFolder);
        return isOpen;
      });
      this.projectsOpeningOnTheRuntimeThatStarted.set(projectFolder, opening);
    }
  }

  private forgetTheProjectsNoLongerOpeningOnTheRuntimeThatStarted(status: TatolabStatus): void {
    for (const projectFolder of [...this.projectsOpeningOnTheRuntimeThatStarted.keys()]) {
      if (status.runtime_state !== "running" || projectAsListed(status.projects ?? [], projectFolder).running !== "closed") this.projectsOpeningOnTheRuntimeThatStarted.delete(projectFolder);
    }
  }

  /** Close the studio window of the project in `projectFolder`, without asking, as the runtime has closed, removed or deleted the project, whichever client asked; nothing when none is open. */
  closeTheStudioWindowOfAProjectTheRuntimeLetGoOf(projectFolder: string): void {
    const studioWindow = this.studioWindowsByProjectFolder.get(projectFolder);
    if (studioWindow === undefined) return;
    this.sources.tatolabAppLog.info("the runtime let go of a project whose window is open, so its window closes", { project_folder: projectFolder });
    studioWindow.tatolabMainWindow.close();
  }

  /** Let every window close, rather than hide, from here on: the app is quitting. */
  letEveryWindowCloseAsTheAppQuits(): void {
    this.isTheAppQuitting = true;
    for (const tatolabMainWindow of this.everyWindow()) tatolabMainWindow.letTheWindowCloseAsTheAppQuits();
  }

  /** Stop watching every studio window's project, as the app quits. */
  stopWatchingEveryProject(): void {
    for (const studioWindow of this.studioWindowsByProjectFolder.values()) {
      studioWindow.openProject.stopWatching();
      studioWindow.projectTransactionsFeed.stopFollowing();
    }
  }

  private everyWindow(): TatolabMainWindow[] {
    return [
      this.projectsWindow,
      ...[...this.studioWindowsByProjectFolder.values()].flatMap((studioWindow) => [
        studioWindow.tatolabMainWindow,
        ...[...studioWindow.poppedOutViews.values()].map((poppedOutView) => poppedOutView.tatolabMainWindow),
        ...[this.moduleManagerWindowsByStudioWindow.get(studioWindow)?.tatolabMainWindow].filter((moduleManagerWindow) => moduleManagerWindow !== undefined),
      ]),
    ];
  }

  private async openANewStudioWindow(projectFolder: string): Promise<void> {
    let windowOfTheProject: TatolabMainWindow | null = null;
    let studioWindowOnceMade: StudioWindowOfAProject | null = null;
    const openProject = new OpenProjectOfAStudioWindow(projectFolder, {
      watchFolderEntries: this.sources.watchFolderEntries,
      projectReadingsOfTheRuntime: this.sources.projectReadingsOfTheRuntime,
      runAfter: this.sources.runAfter,
      sendTheWindowTheOpenProject: (reading) => {
        windowOfTheProject?.sendTheWindowTheOpenProject(reading);
        if (studioWindowOnceMade === null) return;
        this.moduleManagerWindowsByStudioWindow.get(studioWindowOnceMade)?.tatolabMainWindow.sendTheWindowTheOpenProject(reading);
        for (const poppedOutView of studioWindowOnceMade.poppedOutViews.values()) poppedOutView.tatolabMainWindow.sendTheWindowTheOpenProject(reading);
      },
    });
    await openProject.readAndWatch();
    const tatolabMainWindow = new TatolabMainWindow(
      this.sources.mainWindowHostFactory,
      this.sources.platformItems.mainWindowChrome,
      "studio",
      studioWindowTitleOf(openProject.readOpenProject(), projectFolder),
      {
        whenItCameOnScreenOrWentOff: () => this.showTheDockIconWhileAWindowIsShown(),
        answerItsCloseRequest: () => (studioWindowOnceMade === null ? "let_it_close" : this.answerTheCloseRequestOfTheStudioWindow(studioWindowOnceMade)),
        whenItClosed: () => {
          if (studioWindowOnceMade !== null) this.forgetTheClosedStudioWindow(studioWindowOnceMade);
        },
      },
      this.sources.tatolabAppLog,
      () => studioWindowOnceMade?.projectTransactionsFeed.projectFolder ?? projectFolder,
    );
    windowOfTheProject = tatolabMainWindow;
    const openedProject = openProject.readOpenProject();
    const projectTransactionsFeed = new ProjectTransactionsFeedOfAStudioWindow(openedProject.kind === "read" ? openedProject.open_project.project.folder : projectFolder, {
      followOverTheRuntime: this.sources.followOverTheRuntime,
      sendTheWindowTheProjectTransactions: (reading) => {
        tatolabMainWindow.sendTheWindowTheProjectTransactions(reading);
        for (const poppedOutView of studioWindowOnceMade?.poppedOutViews.values() ?? []) poppedOutView.tatolabMainWindow.sendTheWindowTheProjectTransactions(reading);
      },
      noticeTheProjectFilesChanged: (changedFiles) => this.sources.extensionFolderChecksKept.forgetTheFoldersHolding(projectTransactionsFeed.projectFolder, changedFiles),
      tellTheWindowTheProjectFilesChanged: () => {
        tatolabMainWindow.tellTheWindowTheProjectFilesChanged();
        for (const poppedOutView of studioWindowOnceMade?.poppedOutViews.values() ?? []) poppedOutView.tatolabMainWindow.tellTheWindowTheProjectFilesChanged();
      },
      tellTheWindowTheProjectNodeTypesChanged: () => {
        tatolabMainWindow.tellTheWindowTheProjectNodeTypesChanged();
        for (const poppedOutView of studioWindowOnceMade?.poppedOutViews.values() ?? []) poppedOutView.tatolabMainWindow.tellTheWindowTheProjectNodeTypesChanged();
      },
    });
    const studioWindow: StudioWindowOfAProject = {
      tatolabMainWindow,
      openProject,
      projectTransactionsFeed,
      languageServerOfTheWindow: {
        projectFolderOfTheOpenProject: (folder) => openProject.projectFolderOfTheOpenProject(folder),
        sendTheWindowALanguageServerEvent: (event: PythonLanguageServerEvent) => tatolabMainWindow.sendTheWindowALanguageServerEvent(event),
      },
      poppedOutViews: new Map(),
    };
    studioWindowOnceMade = studioWindow;
    this.studioWindowsByProjectFolder.set(projectFolder, studioWindow);
    this.studioWindowsOpening.delete(projectFolder);
    this.sources.tatolabAppLog.info("opened a project in its own window", { project_folder: projectFolder });
    tatolabMainWindow.show();
    if (this.lastStatusSent !== null) tatolabMainWindow.sendTheWindowTheStatus(this.lastStatusSent);
    projectTransactionsFeed.follow();
  }

  /** Close a studio window whose project the runtime holds closed; for one it holds open, or was asked to open as it started, keep it open until its project has closed. */
  private answerTheCloseRequestOfTheStudioWindow(studioWindow: StudioWindowOfAProject): "let_it_close" | "keep_it_open" {
    const projectFolder = studioWindow.openProject.projectFolder;
    if (this.runtimeListsClosed(projectFolder) && !this.projectsOpeningOnTheRuntimeThatStarted.has(projectFolder)) return "let_it_close";
    if (!this.studioWindowsClosingTheirProject.has(studioWindow)) {
      this.studioWindowsClosingTheirProject.add(studioWindow);
      void this.closeTheProjectThenItsWindow(studioWindow).finally(() => this.studioWindowsClosingTheirProject.delete(studioWindow));
    }
    return "keep_it_open";
  }

  /** Whether the last status sent lists the project in `projectFolder` closed. */
  private runtimeListsClosed(projectFolder: string): boolean {
    return projectAsListed(this.lastStatusSent?.projects ?? [], projectFolder).running === "closed";
  }

  /** The window's project closed, the window showing the close under way, then the window; when the runtime refuses, the window stays open and shows why. */
  private async closeTheProjectThenItsWindow(studioWindow: StudioWindowOfAProject): Promise<void> {
    const projectFolder = studioWindow.openProject.projectFolder;
    studioWindow.tatolabMainWindow.tellTheWindowItsProjectIsClosing({ kind: "closing" });
    const opening = this.projectsOpeningOnTheRuntimeThatStarted.get(projectFolder);
    const isOpen = await (opening ?? true);
    const closed = isOpen ? await this.sources.closeTheProjectAsItsWindowCloses(projectFolder) : succeeded(undefined);
    // A project asked to open as its runtime started, still listed closed, whose close is refused never opened, so no close is left to wait for.
    const itNeverOpened = opening !== undefined && this.runtimeListsClosed(projectFolder);
    if (closed.ok || itNeverOpened) {
      studioWindow.tatolabMainWindow.close();
      return;
    }
    this.sources.tatolabAppLog.warn("a project did not close as its window closed", { project_folder: projectFolder, refusal: closed.failure });
    studioWindow.tatolabMainWindow.tellTheWindowItsProjectIsClosing({ kind: "refused", because: closed.failure });
  }

  private forgetTheClosedStudioWindow(studioWindow: StudioWindowOfAProject): void {
    const projectFolder = studioWindow.openProject.projectFolder;
    if (this.studioWindowsByProjectFolder.get(projectFolder) !== studioWindow) return;
    this.studioWindowsByProjectFolder.delete(projectFolder);
    this.projectsOpeningOnTheRuntimeThatStarted.delete(projectFolder);
    studioWindow.openProject.stopWatching();
    studioWindow.projectTransactionsFeed.stopFollowing();
    for (const poppedOutView of [...studioWindow.poppedOutViews.values()]) poppedOutView.tatolabMainWindow.close();
    studioWindow.poppedOutViews.clear();
    this.moduleManagerWindowsByStudioWindow.get(studioWindow)?.tatolabMainWindow.close();
    this.moduleManagerWindowsByStudioWindow.delete(studioWindow);
    this.sources.whenAWindowStartingLanguageServersClosed(studioWindow.languageServerOfTheWindow);
    this.sources.whenAWindowShowingPortViewersClosed(studioWindow.tatolabMainWindow);
    this.sources.tatolabAppLog.info("closed a project's window", { project_folder: projectFolder });
    if (!this.isTheAppQuitting && this.studioWindowsByProjectFolder.size === 0 && this.studioWindowsOpening.size === 0) this.showTheProjectsWindow();
  }

  private showTheDockIconWhileAWindowIsShown(): void {
    this.sources.platformItems.setDockIconVisible(
      this.sources.dockIconHost,
      this.everyWindow().some((tatolabMainWindow) => tatolabMainWindow.isShownNow()),
    );
  }
}

/** A studio window's title: its project's name, or its folder's when the project doesn't read. */
function studioWindowTitleOf(reading: OpenProjectReading, projectFolder: string): string {
  return reading.kind === "read" ? reading.open_project.project.name : path.basename(projectFolder);
}

/** The key a popped-out view is kept under in its studio window: its view type and its window's title, which names the project and node it shows. */
function poppedOutViewPinKeyOf(target: PoppedOutView): string {
  return JSON.stringify([target.view_type_id, target.window_title]);
}

/** The reading a window with no project of its own is answered: the Projects window's. */
export const NO_PROJECT_OPEN_IN_THE_WINDOW: OpenProjectReading = { kind: "none_open" };
