// One of the app's windows: the Projects window, which closing hides while the app keeps running
// in the tray, or a project's studio window or a view popped out of one, which closing closes.
// `TatolabAppWindows` holds them all and shows the Dock icon on macOS while any is on screen.

import type { FullScreenOutputsReading, MarketplaceImportProgressed, OpenProjectReading, ProjectTransactionsReading, PortViewerEvent, PortViewerImageFrameFacts, LivePerformanceReading, FinishedPicturesReading, ProjectLogRecordsPushed, PythonLanguageServerEvent, CompGraphInputValueChange, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import {
  TATOLAB_FULL_SCREEN_OUTPUTS_CHANGED_EVENT,
  TATOLAB_MARKETPLACE_IMPORT_PROGRESSED_EVENT,
  TATOLAB_MODULE_MANAGER_SECTION_ASKED_EVENT,
  TATOLAB_OPEN_PROJECT_CHANGED_EVENT,
  TATOLAB_PROJECT_CLOSING_EVENT,
  TATOLAB_PROJECT_FILES_CHANGED_EVENT,
  TATOLAB_PROJECT_NODE_TYPES_CHANGED_EVENT,
  TATOLAB_PROJECT_TRANSACTIONS_CHANGED_EVENT,
  TATOLAB_PORT_VIEWER_EVENT,
  TATOLAB_PYTHON_LANGUAGE_SERVER_EVENT,
  TATOLAB_STATUS_CHANGED_EVENT,
  TATOLAB_COMP_GRAPH_CHANGED_EVENT,
  TATOLAB_LIVE_PERFORMANCE_MEASURED_EVENT,
  TATOLAB_PICTURES_FINISHED_EVENT,
  TATOLAB_PERFORMANCE_RECORDINGS_CHANGED_EVENT,
  TATOLAB_PROJECT_LOG_RECORDS_WRITTEN_EVENT,
  TATOLAB_COMP_PAGE_REQUESTED_EVENT,
  type LivePerformanceMeasuredOfAProject,
  type PicturesFinishedByANode,
  TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT,
  type ModuleManagerSectionAsked,
  type ProjectClosing,
  type CompGraphChanged,
  type ProjectLogRecordsWritten,
  type SystemMenuBarEntryChosen,
  type TatolabCompPageRequest,
} from "../shared/tatolab_electron_bridge_contract.js";
import { statusListingTheProjectFirst } from "../shared/project_as_listed.js";
import { failedWith, type Result } from "./result.js";
import type { ImageFrameNotHandedOver, WindowShowingPortViewers } from "./runtime_port_viewer_reads.js";
import type { SharedTextureImportOfARuntimeViewerFrame } from "./runtime_viewer_image_frame_import.js";
import type { WindowFollowingCompGraphs } from "./comp_graph_changes_followed_for_the_windows.js";
import type { WindowFollowingProjectLogs } from "./project_log_records_followed_for_the_windows.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";
import type { FullScreenWindowMechanism, MainWindowChrome } from "./platform/main_window_chrome.js";

/** Where a display lies on the desktop, in the desktop's own units rather than the display's pixels. */
export interface DisplayBoundsOnTheDesktop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How a window that fills a display opens: which display, how the platform fills it, and whether it takes the keyboard focus as it first shows. */
export interface FullScreenWindowOpening {
  displayBounds: DisplayBoundsOnTheDesktop;
  mechanism: FullScreenWindowMechanism;
  takesTheFocus: boolean;
}

/** The main window's title, sizes and title bar. */
export interface MainWindowSpecification {
  title: string;
  width: number;
  height: number;
  minimumWidth: number;
  minimumHeight: number;
  /** Whether it first shows maximized on its screen, `width` and `height` being the size it is restored to. */
  opensMaximized: boolean;
  chrome: MainWindowChrome;
  /** Set for a window that fills a display with nothing of the window's own on it, which closes on Escape and uses neither the sizes nor the chrome; `null` for every other window. */
  fullScreen: FullScreenWindowOpening | null;
}

/** Whether a close request closes the window, hides it instead, or keeps it open while the app closes its project first. */
export type MainWindowCloseRequestAnswer = "hide_instead" | "let_it_close" | "keep_it_open";

/** The window as the platform shows it. */
export interface MainWindowHost {
  /** The id the window's page sends its commands under, Electron's `webContents.id`. */
  readonly windowContentsId: number;
  unminimize(): void;
  show(): void;
  focus(): void;
  hide(): void;
  /** Close the window for good; its close request is not asked. */
  close(): void;
  /** Fill the display at `displayBounds`, for a window opened with `fullScreen`. */
  fillTheDisplay(displayBounds: DisplayBoundsOnTheDesktop): void;
  /** Whether the window is on screen: shown and not minimized. */
  isShowing(): boolean;
  /** Send the window's page `eventPayload` on `eventChannel`; a page still loading misses it. */
  sendTheWindowAnEvent(eventChannel: string, eventPayload: unknown): void;
  /** Import `sharedTextureImport` and hand it to the window's page with `frameFacts` beside it; `whenEveryReferenceIsReleased` is called once no process holds it, whether or not it reached the page. */
  sendTheWindowASharedTexture(
    sharedTextureImport: SharedTextureImportOfARuntimeViewerFrame,
    frameFacts: PortViewerImageFrameFacts,
    whenEveryReferenceIsReleased: () => void,
  ): Promise<Result<void, ImageFrameNotHandedOver>>;
}

/** What creates a window, hidden, asking `answerCloseRequest` at each close request whether to close it, and calling `whenClosed` once it has closed. */
export interface MainWindowHostFactory {
  createMainWindowHost(
    mainWindowSpecification: MainWindowSpecification,
    answerCloseRequest: () => MainWindowCloseRequestAnswer,
    whenClosed: () => void,
  ): Result<MainWindowHost, string>;
}

/** What a window is: the one Projects window, the studio window of one project, a view popped out of a studio window, or a studio window's Module manager window. */
export type TatolabWindowRole = "projects" | "studio" | "popped_out_view" | "module_manager";

/**
 * A window's size when created, and the smallest it can be made: a popped-out view is small enough to sit on a second monitor's corner, Module manager is wide
 * enough for four of its Marketplace's cards in a row, every other window is the Projects window's size. A project's studio window, where the work happens,
 * first shows maximized, that size being the one it is restored to.
 */
export function mainWindowSizesOf(windowRole: TatolabWindowRole): Pick<MainWindowSpecification, "width" | "height" | "minimumWidth" | "minimumHeight" | "opensMaximized"> {
  if (windowRole === "popped_out_view") return { width: 720, height: 450, minimumWidth: 320, minimumHeight: 200, opensMaximized: false };
  if (windowRole === "module_manager") return { width: 1240, height: 800, minimumWidth: 880, minimumHeight: 580, opensMaximized: false };
  return { width: 1040, height: 700, minimumWidth: 860, minimumHeight: 580, opensMaximized: windowRole === "studio" };
}

/** What a window tells the windows around it: that it came on screen or went off it, that the person asked to close it, and that it closed for good. */
export interface TatolabMainWindowListeners {
  whenItCameOnScreenOrWentOff(): void;
  /** Whether a close request the window does not hide on closes it now, or keeps it open while the person is asked. */
  answerItsCloseRequest(): "let_it_close" | "keep_it_open";
  whenItClosed(): void;
}

/** One window of the app, created the first time it is shown. */
export class TatolabMainWindow implements WindowShowingPortViewers, WindowFollowingCompGraphs, WindowFollowingProjectLogs {
  private mainWindowHost: MainWindowHost | null = null;
  private theAppIsQuitting = false;
  private isShownByTheApp = false;

  constructor(
    private readonly mainWindowHostFactory: MainWindowHostFactory,
    private readonly mainWindowChrome: MainWindowChrome,
    private readonly windowRole: TatolabWindowRole,
    private readonly windowTitle: string,
    private readonly listeners: TatolabMainWindowListeners,
    private readonly tatolabAppLog: TatolabAppLog,
    /** The folder of the project the window shows, whose comps its status lists first; `null` for the Projects window. */
    private readonly projectFolderItShows: () => string | null = () => null,
    private readonly fullScreen: FullScreenWindowOpening | null = null,
  ) {}

  /** Show the window, creating it the first time, and bring it forward. */
  show(): void {
    this.isShownByTheApp = true;
    this.listeners.whenItCameOnScreenOrWentOff();
    const mainWindowHost = this.mainWindowHost ?? this.createMainWindowHost();
    if (mainWindowHost === null) {
      this.isShownByTheApp = false;
      this.listeners.whenItCameOnScreenOrWentOff();
      return;
    }
    mainWindowHost.unminimize();
    mainWindowHost.show();
    if (this.fullScreen?.takesTheFocus !== false) mainWindowHost.focus();
  }

  /** Fill the display at `displayBounds`, for a window that fills one. */
  fillTheDisplay(displayBounds: DisplayBoundsOnTheDesktop): void {
    this.mainWindowHost?.fillTheDisplay(displayBounds);
  }

  /** Hide the window, keeping it for the next show. */
  hide(): void {
    if (this.mainWindowHost === null) return;
    this.mainWindowHost.hide();
    this.isShownByTheApp = false;
    this.listeners.whenItCameOnScreenOrWentOff();
  }

  /** Close the window for good. */
  close(): void {
    this.mainWindowHost?.close();
  }

  /** Whether the app has the window shown: shown and neither hidden nor closed since. */
  isShownNow(): boolean {
    return this.isShownByTheApp;
  }

  /** Whether the window is on screen; not before it is first shown. */
  isShowing(): boolean {
    return this.mainWindowHost?.isShowing() ?? false;
  }

  /** Whether `windowContentsId` is this window's page. */
  isTheWindowWithContents(windowContentsId: number): boolean {
    return this.mainWindowHost?.windowContentsId === windowContentsId;
  }

  /** Send the window `status`, its own project's comps first, as `tatolab-status-changed`; nothing, before the window is first shown. */
  sendTheWindowTheStatus(status: TatolabStatus): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_STATUS_CHANGED_EVENT, statusListingTheProjectFirst(status, this.projectFolderItShows()));
  }

  /** Send the window `reading` as `tatolab-open-project-changed`; nothing, before the window is first shown, which reads its project when it opens. */
  sendTheWindowTheOpenProject(reading: OpenProjectReading): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_OPEN_PROJECT_CHANGED_EVENT, reading);
  }

  /** Send the window `reading` as `tatolab-full-screen-outputs-changed`; nothing, before the window is first shown, which reads them when it opens. */
  sendTheWindowTheFullScreenOutputs(reading: FullScreenOutputsReading): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_FULL_SCREEN_OUTPUTS_CHANGED_EVENT, reading);
  }

  /** Ask the Module manager window to show the section, and page, `asked` names as `tatolab-module-manager-section-asked`; nothing, before the window is first shown, which reads the section last asked when it opens. */
  askTheWindowToShowTheModuleManagerSection(asked: ModuleManagerSectionAsked): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_MODULE_MANAGER_SECTION_ASKED_EVENT, asked);
  }

  /** Tell the window its project is closing as it closes, or that the runtime refused to close it, as `tatolab-project-closing`; nothing, before the window is first shown. */
  tellTheWindowItsProjectIsClosing(closing: ProjectClosing): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PROJECT_CLOSING_EVENT, closing);
  }

  /** Tell the window how far an add of a Marketplace package it asked for has come, as `tatolab-marketplace-import-progressed`; nothing, before the window is first shown. */
  tellTheWindowTheMarketplaceImportProgressed(progressed: MarketplaceImportProgressed): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_MARKETPLACE_IMPORT_PROGRESSED_EVENT, progressed);
  }

  /** Send the window `reading` as `tatolab-project-transactions-changed`; nothing, before the window is first shown, which reads the feed when it opens. */
  sendTheWindowTheProjectTransactions(reading: ProjectTransactionsReading): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PROJECT_TRANSACTIONS_CHANGED_EVENT, reading);
  }

  /** Tell the window its project's files changed, as `tatolab-project-files-changed`; nothing, before the window is first shown, which lists the project when it opens. */
  tellTheWindowTheProjectFilesChanged(): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PROJECT_FILES_CHANGED_EVENT, null);
  }

  /** Tell the window the node types its project offers changed, as `tatolab-project-node-types-changed`; nothing, before the window is first shown, which lists them when it opens. */
  tellTheWindowTheProjectNodeTypesChanged(): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PROJECT_NODE_TYPES_CHANGED_EVENT, null);
  }

  /** Send the window `event` as `tatolab-python-language-server-event`; nothing, before the window is first shown. */
  sendTheWindowALanguageServerEvent(event: PythonLanguageServerEvent): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PYTHON_LANGUAGE_SERVER_EVENT, event);
  }

  /** Send the window `event` as `tatolab-port-viewer-event`; nothing, before the window is first shown. */
  sendTheWindowAPortViewerEvent(event: PortViewerEvent): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PORT_VIEWER_EVENT, event);
  }

  /** Send the window `project` and the change of what one of its inputs reads, or `null` to read its graph again, as `tatolab-comp-graph-changed`; nothing, before the window is first shown, which reads each graph it follows when it opens. */
  sendTheWindowTheCompGraphChanged(compId: string, inputValueChange: CompGraphInputValueChange | null): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_COMP_GRAPH_CHANGED_EVENT, { comp: compId, input_value_changed: inputValueChange } satisfies CompGraphChanged);
  }

  /** Send the window `projectDirectory` and the records pushed of its log, or `null` to read on from its cursor, as `tatolab-project-log-records-written`; nothing, before the window is first shown, which reads each log it follows when it opens. */
  sendTheWindowTheProjectLogRecordsWritten(projectDirectory: string, pushed: ProjectLogRecordsPushed | null): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PROJECT_LOG_RECORDS_WRITTEN_EVENT, { project_directory: projectDirectory, pushed } satisfies ProjectLogRecordsWritten);
  }

  /** Tell the window the performance recordings changed, as `tatolab-performance-recordings-changed`; nothing, before the window is first shown. */
  sendTheWindowThePerformanceRecordingsChanged(): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PERFORMANCE_RECORDINGS_CHANGED_EVENT, null);
  }

  /** Tell the window what the project in `projectDirectory` did in the seconds not sent before, or why it is not measured, as `tatolab-live-performance-measured`; nothing, before the window is first shown. */
  sendTheWindowTheLivePerformanceMeasured(projectDirectory: string, reading: LivePerformanceReading): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_LIVE_PERFORMANCE_MEASURED_EVENT, { project_directory: projectDirectory, reading } satisfies LivePerformanceMeasuredOfAProject);
  }

  /** Tell the window the pictures `node` of the project in `projectDirectory` finished that were not sent before, or why they are not told, as `tatolab-pictures-finished`; nothing, before the window is first shown. */
  sendTheWindowThePicturesFinished(projectDirectory: string, node: string, reading: FinishedPicturesReading): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_PICTURES_FINISHED_EVENT, { project_directory: projectDirectory, node, reading } satisfies PicturesFinishedByANode);
  }

  /** Send the window the system menu bar entry `entryId` the person chose from its menus, as `tatolab-system-menu-bar-entry-chosen`. */
  sendTheWindowTheChosenSystemMenuBarEntry(entryId: string): void {
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT, { entry_id: entryId } satisfies SystemMenuBarEntryChosen);
  }

  /** Hand the window `imageFrame` as a shared texture; refused, and let go of at once, when the window is not open. */
  sendTheWindowAnImageFrame(
    imageFrame: SharedTextureImportOfARuntimeViewerFrame,
    frameFacts: PortViewerImageFrameFacts,
    whenTheWindowLetsGo: () => void,
  ): Promise<Result<void, ImageFrameNotHandedOver>> {
    if (this.mainWindowHost === null) {
      whenTheWindowLetsGo();
      return Promise.resolve(failedWith({ kind: "the_window_did_not_take_it", words: "the window is not open" }));
    }
    return this.mainWindowHost.sendTheWindowASharedTexture(imageFrame, frameFacts, whenTheWindowLetsGo);
  }

  /** Show the window on the page of the project whose id is `compId`, as a click on its failure notification asks. */
  showTheCompsPage(compId: string): void {
    this.show();
    this.mainWindowHost?.sendTheWindowAnEvent(TATOLAB_COMP_PAGE_REQUESTED_EVENT, { comp: compId } satisfies TatolabCompPageRequest);
  }

  /** Let the window close, rather than hide, from here on: the app is quitting. */
  letTheWindowCloseAsTheAppQuits(): void {
    this.theAppIsQuitting = true;
  }

  private createMainWindowHost(): MainWindowHost | null {
    const createdMainWindowHost = this.mainWindowHostFactory.createMainWindowHost(
      {
        title: this.windowTitle,
        ...mainWindowSizesOf(this.windowRole),
        chrome: this.mainWindowChrome,
        fullScreen: this.fullScreen,
      },
      () => this.answerCloseRequest(),
      () => this.noticeItClosed(),
    );
    if (!createdMainWindowHost.ok) {
      this.tatolabAppLog.error("a Tato Studio window could not be created", { window_role: this.windowRole, failure: createdMainWindowHost.failure });
      return null;
    }
    this.mainWindowHost = createdMainWindowHost.value;
    return this.mainWindowHost;
  }

  private answerCloseRequest(): MainWindowCloseRequestAnswer {
    if (this.theAppIsQuitting) return "let_it_close";
    if (this.windowRole !== "projects") return this.listeners.answerItsCloseRequest();
    this.hide();
    return "hide_instead";
  }

  private noticeItClosed(): void {
    this.mainWindowHost = null;
    this.isShownByTheApp = false;
    this.listeners.whenItCameOnScreenOrWentOff();
    this.listeners.whenItClosed();
  }
}
