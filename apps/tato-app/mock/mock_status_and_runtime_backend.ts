import { pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { mockPicturePlayedBy } from "./mock_scene_render_stand_in";
import { isAnOutputOfAValueSource, mockMessageOnTheOutputOfAValueSource } from "./mock_value_sources";
import { mockGraphNodeIdOf } from "./mock_comp_fixtures";
import { everyNodeAmong, graphWithEachNodeChanged } from "@tatolab/tato-app-view-sdk/contents_of_nodes_held";
import { jsonTextOf } from "@tatolab/tato-app-view-sdk/studio_readings";
import { MockPythonLanguageServer } from "./mock_python_language_server";
import { MOCK_RECORDED_AUDIO_CAPTURE_DEVICES, MOCK_RECORDED_VIDEO_CAPTURE_DEVICES } from "./mock_recordings";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { PoppedOutView, RuntimeDescription } from "../src/shared/tatolab_backend_contract";
import { MOCK_RUNTIME_VERSION, POPPED_OUT_VIEW_QUERY_PARAMETER } from "./mock_tatolab_options";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { mockPageUrlWith, sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";

/** How long the mock takes to link the `tatolab` command. */
const MOCK_COMMAND_LINE_TOOL_LINK_MILLISECONDS = 400;

const MOCK_RUNTIME_BUILD_ID = "0.55.2+ec6adf522d2bf3a42b3ee9878bdc2717e9388d7a.eecdc9dbaa1025c25565ca507699ed60";

/** How long the mock takes to stop its runtime for a restart. */
const MOCK_RUNTIME_RESTART_MILLISECONDS = 700;

/** The mock page's address with `target` as the view it pops out, every other query parameter kept, so the tab opens with the same scenario. */
export function mockPoppedOutViewPageUrl(pageUrl: string, target: PoppedOutView): string {
  return mockPageUrlWith(pageUrl, POPPED_OUT_VIEW_QUERY_PARAMETER, JSON.stringify(target));
}

/** How long after the window listens the mock's notification click arrives. */
const MOCK_NOTIFICATION_CLICK_MILLISECONDS = 1200;
/** How long after the window listens its project starts closing with `?closing=`, and how long the runtime takes to refuse it with `?closing=refused`. */
const MOCK_PROJECT_CLOSE_STARTS_AFTER_MILLISECONDS = 300;
const MOCK_PROJECT_CLOSE_REFUSED_AFTER_MILLISECONDS = 2500;
/** The runtime's words refusing the close with `?closing=refused`. */
const MOCK_PROJECT_CLOSE_REFUSAL = "Runtime error: the project's removal is queued ahead of this close.";

/** The mock backend's status and runtime methods over `simulation`. */
export function mockStatusAndRuntimeBackendOf(simulation: MockTatolabSimulation): Pick<TatolabBackend, "getTatolabStatus" | "linkCommandLineTool" | "quitTatolabApp" | "readProjectLogRecords" | "followProjectLogRecords" | "stopFollowingProjectLogRecords" | "onProjectLogRecordsWritten" | "describeCompGraph" | "readNodeContents" | "followCompGraphChanges" | "stopFollowingCompGraphChanges" | "onCompGraphChanged" | "describeRuntime" | "listAudioCaptureDevices" | "listVideoCaptureDevices" | "restartRuntime" | "openRuntimeLogFolder" | "onCompPageRequested" | "onProjectClosing" | "showTheProjectsWindow" | "showTheMenusInTheSystemMenuBar" | "onSystemMenuBarEntryChosen" | "popOutView" | "readPoppedOutView" | "pathOfADroppedFile" | "onTatolabStatusChanged" | "startPythonLanguageServer" | "sendToPythonLanguageServer" | "stopPythonLanguageServer" | "onPythonLanguageServerEvent" | "openPortViewer" | "closePortViewer" | "tellTheAppPicturePixelsWereTaken" | "tellTheAppThePortViewersWindowIsOnScreen" | "reportPortViewerPresentation" | "onPortViewerEvent" | "onPortViewerImageFrame"> {
  const { fixtures, statusListeners, openProjectListeners, menusKeptForTheSystemMenuBar, chooseTheSystemMenuBarEntryOnceOffered, mockProjectFiles, languageServerEventListeners, mockLanguageServersBySession, mockPortViewers, refuseWithoutAnOpenProject, compsWhoseGraphsAreFollowed, compGraphChangedListeners, projectsWhoseLogsAreFollowed, projectLogRecordsWrittenListeners, publishStatus, listComps, takeRuntimeDown, startRuntime, noRuntimeAnswersRefusal, loadedProjectOfTheId, readMockProjectLog, graphOfTheComp, doesTheRuntimeKeepNoOwnLog, isTheRuntimeRestartRefused, compPageRequestedByANotification, mockTatolabOptions } = simulation;
  return {
    getTatolabStatus: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return structuredClone(simulation.mockStatus);
    },
    linkCommandLineTool: async () => {
      await sleep(MOCK_COMMAND_LINE_TOOL_LINK_MILLISECONDS);
      const commandLineToolLink = simulation.mockStatus.command_line_tool_link;
      if (commandLineToolLink.kind === "not_offered") throw commandLineToolLink.reason;
      if (commandLineToolLink.kind === "taken_by_something_else") throw `${commandLineToolLink.path} is not a link to Tatolab, so Tato Studio left it alone.`;
      publishStatus({ command_line_tool_link: { kind: "linked", path: commandLineToolLink.path } });
    },
    quitTatolabApp: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
    },
    readProjectLogRecords: async (projectDirectory, narrowing, after, until) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const isTheOpenProject = simulation.openProjectReading.kind === "read" && simulation.openProjectReading.open_project.project.folder === projectDirectory;
      if (!isTheOpenProject && !(listComps() ?? []).some((listing) => listing.location?.project_directory === projectDirectory)) throw `The runtime lists no project from ${projectDirectory}.`;
      return readMockProjectLog(projectDirectory, narrowing, after, until);
    },
    followProjectLogRecords: async (projectDirectory) => {
      projectsWhoseLogsAreFollowed.add(projectDirectory);
    },
    stopFollowingProjectLogRecords: async (projectDirectory) => {
      projectsWhoseLogsAreFollowed.delete(projectDirectory);
    },
    onProjectLogRecordsWritten: (listener) => {
      projectLogRecordsWrittenListeners.add(listener);
      return () => {
        projectLogRecordsWrittenListeners.delete(listener);
      };
    },
    describeCompGraph: async (compId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return graphWithEachNodeChanged(graphOfTheComp(compId), (node) => {
        const { contents, ...components } = node.components;
        return contents == null ? node : { ...node, components: { ...components, contents_held: { rows: contents.length, revision: jsonTextOf(contents) } } };
      });
    },
    readNodeContents: async (projectId, nodeId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const graphs = (listComps() ?? []).filter((listed) => listed.project_id === projectId).map((listed) => graphOfTheComp(listed.comp));
      const contents = graphs.flatMap((graph) => everyNodeAmong(graph.nodes)).find((node) => node.id === nodeId)?.components.contents ?? null;
      return { revision: contents === null ? null : jsonTextOf(contents), contents: contents ?? [] };
    },
    followCompGraphChanges: async (compId) => {
      compsWhoseGraphsAreFollowed.add(compId);
    },
    stopFollowingCompGraphChanges: async (compId) => {
      compsWhoseGraphsAreFollowed.delete(compId);
    },
    onCompGraphChanged: (listener) => {
      compGraphChangedListeners.add(listener);
      return () => {
        compGraphChangedListeners.delete(listener);
      };
    },
    listAudioCaptureDevices: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return MOCK_RECORDED_AUDIO_CAPTURE_DEVICES;
    },
    listVideoCaptureDevices: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return MOCK_RECORDED_VIDEO_CAPTURE_DEVICES;
    },
    describeRuntime: async (): Promise<RuntimeDescription> => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return {
        version: MOCK_RUNTIME_VERSION,
        build_id: MOCK_RUNTIME_BUILD_ID,
        up_for_ms: Date.now() - simulation.runtimeEngineStartedAtMilliseconds,
        runtime_log_directory: doesTheRuntimeKeepNoOwnLog ? null : fixtures.machine.runtimeLogDirectory,
      };
    },
    restartRuntime: async () => {
      await sleep(MOCK_RUNTIME_RESTART_MILLISECONDS);
      if (isTheRuntimeRestartRefused) throw "The runtime running now was not started by Tato Studio, so Tato Studio leaves it alone.";
      takeRuntimeDown({ runtime_state: "starting" });
      startRuntime();
    },
    openRuntimeLogFolder: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      if (doesTheRuntimeKeepNoOwnLog) throw "The runtime keeps no log of its own, so there is no folder to open.";
    },
    onCompPageRequested: (compPageRequestListener) => {
      if (compPageRequestedByANotification === null) return () => {};
      const notificationClickTimer = window.setTimeout(() => compPageRequestListener(compPageRequestedByANotification), MOCK_NOTIFICATION_CLICK_MILLISECONDS);
      return () => window.clearTimeout(notificationClickTimer);
    },
    onProjectClosing: (projectClosingListener) => {
      if (mockTatolabOptions.projectClosingScenario === "none") return () => {};
      const closeStartTimer = window.setTimeout(() => projectClosingListener({ kind: "closing" }), MOCK_PROJECT_CLOSE_STARTS_AFTER_MILLISECONDS);
      const closeRefusalTimer =
        mockTatolabOptions.projectClosingScenario === "refused" ? window.setTimeout(() => projectClosingListener({ kind: "refused", because: MOCK_PROJECT_CLOSE_REFUSAL }), MOCK_PROJECT_CLOSE_REFUSED_AFTER_MILLISECONDS) : undefined;
      return () => {
        window.clearTimeout(closeStartTimer);
        window.clearTimeout(closeRefusalTimer);
      };
    },
    showTheProjectsWindow: async () => {
      simulation.openProjectReading = { kind: "none_open" };
      for (const openProjectListener of openProjectListeners) openProjectListener(structuredClone(simulation.openProjectReading));
    },
    // A page in a browser has no system menu bar: the mock keeps the menus as the app would, and only `?system_menu_entry=` chooses from them.
    showTheMenusInTheSystemMenuBar: async (menus) => {
      menusKeptForTheSystemMenuBar.splice(0, menusKeptForTheSystemMenuBar.length, ...structuredClone(menus));
      chooseTheSystemMenuBarEntryOnceOffered();
    },
    onSystemMenuBarEntryChosen: (entryChosenListener) => {
      simulation.systemMenuBarEntryChosenListener = entryChosenListener;
      chooseTheSystemMenuBarEntryOnceOffered();
      return () => {
        simulation.systemMenuBarEntryChosenListener = null;
      };
    },
    popOutView: async (target) => {
      window.open(mockPoppedOutViewPageUrl(window.location.href, target), "_blank");
    },
    readPoppedOutView: async () => structuredClone(mockTatolabOptions.poppedOutView),
    pathOfADroppedFile: (droppedFile) => pathInsideTheFolder(fixtures.machine.homeDirectory, `projects/${droppedFile.name}`),
    onTatolabStatusChanged: async (statusListener) => {
      statusListeners.add(statusListener);
      return () => statusListeners.delete(statusListener);
    },
    startPythonLanguageServer: async (projectFolder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      mockProjectFiles.list(projectFolder);
      simulation.languageServerSessionCount += 1;
      const session = `python-language-server-${simulation.languageServerSessionCount}`;
      mockLanguageServersBySession.set(
        session,
        new MockPythonLanguageServer((message) => {
          window.setTimeout(() => {
            if (!mockLanguageServersBySession.has(session)) return;
            for (const listener of languageServerEventListeners) listener({ session, kind: "message", message });
          }, MOCK_COMMAND_LATENCY_MILLISECONDS);
        }),
      );
      return session;
    },
    sendToPythonLanguageServer: async (session, message) => {
      const mockLanguageServer = mockLanguageServersBySession.get(session);
      if (mockLanguageServer === undefined) throw `The language server ${session} has ended.`;
      mockLanguageServer.receive(message);
    },
    stopPythonLanguageServer: async (session) => {
      mockLanguageServersBySession.delete(session);
    },
    onPythonLanguageServerEvent: (listener) => {
      languageServerEventListeners.add(listener);
      return () => languageServerEventListeners.delete(listener);
    },
    openPortViewer: async (target) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const node = loadedProjectOfTheId(target.comp).fixture.graph.nodes.find((graphNode) => mockGraphNodeIdOf(target.comp, graphNode) === target.node_id);
      if (node === undefined) throw `no node with the id \`${target.node_id}\` in comp \`${target.comp}\``;
      const outputPort = node.output_ports.find((port) => port.name === target.port);
      if (outputPort === undefined) throw `\`${node.name}\` has no output port named \`${target.port}\``;
      const pinType = outputPort.pin?.pin_type ?? null;
      if (target.display_view !== undefined && mockTatolabOptions.isADisplayViewRefused) {
        throw `open_viewer failed: the project's OpenColorIO setup has no view \`${target.display_view.view}\` onto the display \`${target.display_view.display}\`; its views onto it are \`Un-tone-mapped\` and \`Video (colorimetric)\``;
      }
      if (isAnOutputOfAValueSource(node, target.port)) return mockPortViewers.openOnAValueSource(target, pinType, mockMessageOnTheOutputOfAValueSource(node, target.port));
      return mockPortViewers.open(target, node.name, outputPort.family, pinType, node.not_ready_because !== undefined, mockPicturePlayedBy(node.type, target.port));
    },
    closePortViewer: async (portViewer) => {
      mockPortViewers.close(portViewer);
    },
    tellTheAppPicturePixelsWereTaken: async () => undefined,
    tellTheAppThePortViewersWindowIsOnScreen: async () => undefined,
    reportPortViewerPresentation: async () => "not_driven_by_presenters",
    onPortViewerEvent: (listener) => mockPortViewers.onEvent(listener),
    onPortViewerImageFrame: (listener) => mockPortViewers.onImageFrame(listener),
  };
}
