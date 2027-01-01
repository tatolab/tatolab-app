import { contextBridge, ipcRenderer, sharedTexture, webUtils, type IpcRendererEvent } from "electron";
import type { FullScreenOutputsReading, MarketplaceImportProgressed, OpenProjectReading, ProjectTransactionsReading, PortViewerEvent, PortViewerImageFrameFacts, PythonLanguageServerEvent, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import {
  TATOLAB_COMMAND_NAMES,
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
  TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT,
  TATOLAB_WINDOW_DREW_ITS_FIRST_STATUS_NOTICE,
  isAModuleManagerSectionAsked,
  isAProjectClosing,
  isACompGraphChanged,
  isALivePerformanceMeasuredOfAProject,
  isPicturesFinishedByANode,
  isAProjectLogRecordsWritten,
  isASystemMenuBarEntryChosen,
  isATatolabCompPageRequest,
  isPortViewerImageFrameFacts,
  type PortViewerVideoFrame,
  type TatolabElectronBridge,
} from "../shared/tatolab_electron_bridge_contract.js";

/** Whether the main process answered in the contract's shape: `{ ok: true, value }`, or `{ ok: false, refusal }` with the refusal in words. */
function isATatolabCommandAnswer(mainProcessAnswer: unknown): boolean {
  if (typeof mainProcessAnswer !== "object" || mainProcessAnswer === null || !("ok" in mainProcessAnswer)) return false;
  if (mainProcessAnswer.ok === true) return "value" in mainProcessAnswer;
  return mainProcessAnswer.ok === false && "refusal" in mainProcessAnswer && typeof mainProcessAnswer.refusal === "string";
}

const portViewerImageFrameListeners = new Set<(videoFrame: PortViewerVideoFrame, frameFacts: PortViewerImageFrameFacts) => void>();

// Each listener gets a VideoFrame of its own to close; the imported texture is released at once, since the VideoFrames hold it.
sharedTexture.setSharedTextureReceiver(async ({ importedSharedTexture }, frameFacts: unknown) => {
  const videoFrame = importedSharedTexture.getVideoFrame();
  importedSharedTexture.release();
  const listeners = [...portViewerImageFrameListeners];
  if (!isPortViewerImageFrameFacts(frameFacts) || listeners.length === 0) {
    videoFrame.close();
    return;
  }
  for (const listener of listeners.slice(1)) listener(videoFrame.clone(), frameFacts);
  listeners[0]?.(videoFrame, frameFacts);
});

const tatolabElectronBridge: TatolabElectronBridge = {
  invokeTatolabCommand: async (commandName, commandArguments) => {
    if (!TATOLAB_COMMAND_NAMES.includes(commandName)) return { ok: false, refusal: `${commandName} is not a command Tatolab answers` };
    try {
      const mainProcessAnswer = await ipcRenderer.invoke(commandName, commandArguments);
      return isATatolabCommandAnswer(mainProcessAnswer)
        ? mainProcessAnswer
        : { ok: false, refusal: `${commandName} answered something the window cannot read` };
    } catch (invokeFailure) {
      return { ok: false, refusal: invokeFailure instanceof Error ? invokeFailure.message : `${commandName} ended without an answer` };
    }
  },
  onTatolabStatusChanged: (listener) => {
    const statusChangedListener = (_statusChangedEvent: IpcRendererEvent, status: TatolabStatus) => listener(status);
    ipcRenderer.on(TATOLAB_STATUS_CHANGED_EVENT, statusChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_STATUS_CHANGED_EVENT, statusChangedListener);
    };
  },
  onCompPageRequested: (listener) => {
    const compPageRequestedListener = (_compPageRequestedEvent: IpcRendererEvent, compPageRequest: unknown) => {
      if (isATatolabCompPageRequest(compPageRequest)) listener(compPageRequest.comp);
    };
    ipcRenderer.on(TATOLAB_COMP_PAGE_REQUESTED_EVENT, compPageRequestedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_COMP_PAGE_REQUESTED_EVENT, compPageRequestedListener);
    };
  },
  onCompGraphChanged: (listener) => {
    const compGraphChangedListener = (_compGraphChangedEvent: IpcRendererEvent, compGraphChanged: unknown) => {
      if (isACompGraphChanged(compGraphChanged)) listener(compGraphChanged.comp, compGraphChanged.input_value_changed);
    };
    ipcRenderer.on(TATOLAB_COMP_GRAPH_CHANGED_EVENT, compGraphChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_COMP_GRAPH_CHANGED_EVENT, compGraphChangedListener);
    };
  },
  onProjectLogRecordsWritten: (listener) => {
    const projectLogRecordsWrittenListener = (_projectLogRecordsWrittenEvent: IpcRendererEvent, projectLogRecordsWritten: unknown) => {
      if (isAProjectLogRecordsWritten(projectLogRecordsWritten)) listener(projectLogRecordsWritten.project_directory, projectLogRecordsWritten.pushed);
    };
    ipcRenderer.on(TATOLAB_PROJECT_LOG_RECORDS_WRITTEN_EVENT, projectLogRecordsWrittenListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PROJECT_LOG_RECORDS_WRITTEN_EVENT, projectLogRecordsWrittenListener);
    };
  },
  onPerformanceRecordingsChanged: (listener) => {
    const performanceRecordingsChangedListener = () => listener();
    ipcRenderer.on(TATOLAB_PERFORMANCE_RECORDINGS_CHANGED_EVENT, performanceRecordingsChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PERFORMANCE_RECORDINGS_CHANGED_EVENT, performanceRecordingsChangedListener);
    };
  },
  onLivePerformanceMeasured: (listener) => {
    const livePerformanceMeasuredListener = (_livePerformanceMeasuredEvent: IpcRendererEvent, measured: unknown) => {
      if (isALivePerformanceMeasuredOfAProject(measured)) listener(measured.project_directory, measured.reading);
    };
    ipcRenderer.on(TATOLAB_LIVE_PERFORMANCE_MEASURED_EVENT, livePerformanceMeasuredListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_LIVE_PERFORMANCE_MEASURED_EVENT, livePerformanceMeasuredListener);
    };
  },
  onPicturesFinished: (listener) => {
    const picturesFinishedListener = (_picturesFinishedEvent: IpcRendererEvent, finished: unknown) => {
      if (isPicturesFinishedByANode(finished)) listener(finished.project_directory, finished.node, finished.reading);
    };
    ipcRenderer.on(TATOLAB_PICTURES_FINISHED_EVENT, picturesFinishedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PICTURES_FINISHED_EVENT, picturesFinishedListener);
    };
  },
  onOpenProjectChanged: (listener) => {
    const openProjectChangedListener = (_openProjectChangedEvent: IpcRendererEvent, reading: OpenProjectReading) => listener(reading);
    ipcRenderer.on(TATOLAB_OPEN_PROJECT_CHANGED_EVENT, openProjectChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_OPEN_PROJECT_CHANGED_EVENT, openProjectChangedListener);
    };
  },
  onFullScreenOutputsChanged: (listener) => {
    const fullScreenOutputsChangedListener = (_fullScreenOutputsChangedEvent: IpcRendererEvent, reading: FullScreenOutputsReading) => listener(reading);
    ipcRenderer.on(TATOLAB_FULL_SCREEN_OUTPUTS_CHANGED_EVENT, fullScreenOutputsChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_FULL_SCREEN_OUTPUTS_CHANGED_EVENT, fullScreenOutputsChangedListener);
    };
  },
  onModuleManagerSectionAsked: (listener) => {
    const moduleManagerSectionAskedListener = (_moduleManagerSectionAskedEvent: IpcRendererEvent, sectionAsked: unknown) => {
      if (isAModuleManagerSectionAsked(sectionAsked)) listener(sectionAsked);
    };
    ipcRenderer.on(TATOLAB_MODULE_MANAGER_SECTION_ASKED_EVENT, moduleManagerSectionAskedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_MODULE_MANAGER_SECTION_ASKED_EVENT, moduleManagerSectionAskedListener);
    };
  },
  onProjectClosing: (listener) => {
    const projectClosingListener = (_projectClosingEvent: IpcRendererEvent, closing: unknown) => {
      if (isAProjectClosing(closing)) listener(closing);
    };
    ipcRenderer.on(TATOLAB_PROJECT_CLOSING_EVENT, projectClosingListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PROJECT_CLOSING_EVENT, projectClosingListener);
    };
  },
  onMarketplaceImportProgressed: (listener) => {
    const marketplaceImportProgressedListener = (_marketplaceImportProgressedEvent: IpcRendererEvent, progressed: MarketplaceImportProgressed) => listener(progressed);
    ipcRenderer.on(TATOLAB_MARKETPLACE_IMPORT_PROGRESSED_EVENT, marketplaceImportProgressedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_MARKETPLACE_IMPORT_PROGRESSED_EVENT, marketplaceImportProgressedListener);
    };
  },
  onProjectTransactionsChanged: (listener) => {
    const projectTransactionsChangedListener = (_projectTransactionsChangedEvent: IpcRendererEvent, reading: ProjectTransactionsReading) => listener(reading);
    ipcRenderer.on(TATOLAB_PROJECT_TRANSACTIONS_CHANGED_EVENT, projectTransactionsChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PROJECT_TRANSACTIONS_CHANGED_EVENT, projectTransactionsChangedListener);
    };
  },
  onProjectFilesChanged: (listener) => {
    const projectFilesChangedListener = () => listener();
    ipcRenderer.on(TATOLAB_PROJECT_FILES_CHANGED_EVENT, projectFilesChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PROJECT_FILES_CHANGED_EVENT, projectFilesChangedListener);
    };
  },
  onProjectNodeTypesChanged: (listener) => {
    const projectNodeTypesChangedListener = () => listener();
    ipcRenderer.on(TATOLAB_PROJECT_NODE_TYPES_CHANGED_EVENT, projectNodeTypesChangedListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PROJECT_NODE_TYPES_CHANGED_EVENT, projectNodeTypesChangedListener);
    };
  },
  onPythonLanguageServerEvent: (listener) => {
    const pythonLanguageServerEventListener = (_pythonLanguageServerEvent: IpcRendererEvent, event: PythonLanguageServerEvent) => listener(event);
    ipcRenderer.on(TATOLAB_PYTHON_LANGUAGE_SERVER_EVENT, pythonLanguageServerEventListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PYTHON_LANGUAGE_SERVER_EVENT, pythonLanguageServerEventListener);
    };
  },
  onPortViewerEvent: (listener) => {
    const portViewerEventListener = (_portViewerEvent: IpcRendererEvent, event: PortViewerEvent) => listener(event);
    ipcRenderer.on(TATOLAB_PORT_VIEWER_EVENT, portViewerEventListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_PORT_VIEWER_EVENT, portViewerEventListener);
    };
  },
  onPortViewerImageFrame: (listener) => {
    portViewerImageFrameListeners.add(listener);
    return () => {
      portViewerImageFrameListeners.delete(listener);
    };
  },
  onSystemMenuBarEntryChosen: (listener) => {
    const systemMenuBarEntryChosenListener = (_systemMenuBarEntryChosenEvent: IpcRendererEvent, entryChosen: unknown) => {
      if (isASystemMenuBarEntryChosen(entryChosen)) listener(entryChosen.entry_id);
    };
    ipcRenderer.on(TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT, systemMenuBarEntryChosenListener);
    return () => {
      ipcRenderer.removeListener(TATOLAB_SYSTEM_MENU_BAR_ENTRY_CHOSEN_EVENT, systemMenuBarEntryChosenListener);
    };
  },
  tellTheAppTheWindowDrewItsFirstStatus: () => {
    ipcRenderer.send(TATOLAB_WINDOW_DREW_ITS_FIRST_STATUS_NOTICE);
  },
  // A sandboxed renderer's `File` carries no path; only the preload's `webUtils` reads one.
  pathOfADroppedFile: (droppedFile) => webUtils.getPathForFile(droppedFile),
};

contextBridge.exposeInMainWorld("tatolabElectronBridge", tatolabElectronBridge);
