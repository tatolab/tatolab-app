// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createElectronTatolabBackend } from "./electron_tatolab_backend";
import { createMockTatolabBackend } from "../../../mock/mock_tatolab_backend";
import { readMockTatolabOptions } from "../../../mock/mock_tatolab_options";
import { describeBackendRejection } from "./tatolab_backend";
import type { OpenProjectReading, TatolabStatus } from "../../shared/tatolab_backend_contract";
import type {
  TatolabCommandAnswerTo,
  TatolabCommandName,
  TatolabCommandSignatures,
  TatolabElectronBridge,
} from "../../shared/tatolab_electron_bridge_contract";

type FakeCommandAnswers = Partial<{ [CommandName in TatolabCommandName]: TatolabCommandAnswerTo<CommandName> }>;

function fakeTatolabElectronBridge(fakeCommandAnswers: FakeCommandAnswers) {
  const invokedCommands: [TatolabCommandName, unknown][] = [];
  const statusListeners = new Set<(status: TatolabStatus) => void>();
  const compPageRequestListeners = new Set<(compId: string) => void>();
  const openProjectListeners = new Set<(reading: OpenProjectReading) => void>();
  const tatolabElectronBridge: TatolabElectronBridge = {
    async invokeTatolabCommand<CommandName extends TatolabCommandName>(
      commandName: CommandName,
      commandArguments: TatolabCommandSignatures[CommandName]["commandArguments"],
    ): Promise<TatolabCommandAnswerTo<CommandName>> {
      invokedCommands.push([commandName, commandArguments]);
      return fakeCommandAnswers[commandName] ?? { ok: false, refusal: `the fake bridge has no answer for ${commandName}` };
    },
    onTatolabStatusChanged(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    onCompPageRequested(listener) {
      compPageRequestListeners.add(listener);
      return () => compPageRequestListeners.delete(listener);
    },
    onOpenProjectChanged(listener) {
      openProjectListeners.add(listener);
      return () => openProjectListeners.delete(listener);
    },
    onModuleManagerSectionAsked() {
      return () => undefined;
    },
    onProjectClosing() {
      return () => undefined;
    },
    onMarketplaceImportProgressed() {
      return () => undefined;
    },
    onProjectTransactionsChanged() {
      return () => undefined;
    },
    onProjectFilesChanged() {
      return () => undefined;
    },
    onProjectNodeTypesChanged() {
      return () => undefined;
    },
    onPythonLanguageServerEvent() {
      return () => undefined;
    },
    onPortViewerEvent() {
      return () => undefined;
    },
    onCompGraphChanged() {
      return () => undefined;
    },
    onPerformanceRecordingsChanged() {
      return () => undefined;
    },
    onLivePerformanceMeasured() {
      return () => undefined;
    },
    onPicturesFinished() {
      return () => undefined;
    },
    onProjectLogRecordsWritten() {
      return () => undefined;
    },
    onPortViewerImageFrame() {
      return () => undefined;
    },
    onSystemMenuBarEntryChosen() {
      return () => undefined;
    },
    tellTheAppTheWindowDrewItsFirstStatus() {},
    pathOfADroppedFile: () => "",
  };
  return { tatolabElectronBridge, invokedCommands, statusListeners, compPageRequestListeners, openProjectListeners };
}

async function aTatolabStatus(): Promise<TatolabStatus> {
  return createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams())).getTatolabStatus();
}

describe("createElectronTatolabBackend", () => {
  it("lists the open project's views by asking the app for them, and passes the app's refusal on in its words", async () => {
    const fakeBridge = fakeTatolabElectronBridge({ list_studio_views_of_the_open_project: { ok: false, refusal: "No project is open in this window." } });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);

    await expect(backend.listStudioViewsOfTheOpenProject()).rejects.toBe("No project is open in this window.");
    expect(fakeBridge.invokedCommands.map((invokedCommand) => invokedCommand[0])).toEqual(["list_studio_views_of_the_open_project"]);
  });

  it("sends each command under its name with its arguments", async () => {
    const fakeBridge = fakeTatolabElectronBridge({
      link_command_line_tool: { ok: true, value: null },
      quit_tatolab_app: { ok: true, value: null },
      read_project_log_records: { ok: true, value: { project_directory: "/p", records: [], next_after: "1:90", records_no_longer_held: false } },
      describe_comp_graph: { ok: true, value: { project_id: "camera", machine: "studio-machine", nodes: [], links: [] } },
      open_comp_project_folder: { ok: true, value: null },
      open_terminal_at_comp_project: { ok: true, value: null },
      open_project_log_folder: { ok: true, value: null },
    });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);

    await backend.linkCommandLineTool();
    await backend.quitTatolabApp();
    await backend.readProjectLogRecords("/p", { project_id: "camera", action: null }, "1:40", "1:90");
    await backend.describeCompGraph("camera");
    await backend.openCompProjectFolder("camera");
    await backend.openTerminalAtCompProject("camera");
    await backend.openProjectLogFolder("camera");

    expect(fakeBridge.invokedCommands).toEqual([
      ["link_command_line_tool", undefined],
      ["quit_tatolab_app", undefined],
      ["read_project_log_records", { project_directory: "/p", project_id: "camera", action: null, after: "1:40", until: "1:90" }],
      ["describe_comp_graph", { comp: "camera" }],
      ["open_comp_project_folder", { comp: "camera" }],
      ["open_terminal_at_comp_project", { comp: "camera" }],
      ["open_project_log_folder", { comp: "camera" }],
    ]);
  });

  it("sends the runtime's commands under their names, answering the runtime's description as it came", async () => {
    const runtimeDescription = { version: "0.55.2", build_id: "0.55.2+ec6adf522.7f3a91", up_for_ms: 4_000, runtime_log_directory: null };
    const fakeBridge = fakeTatolabElectronBridge({
      describe_runtime: { ok: true, value: runtimeDescription },
      restart_runtime: { ok: true, value: null },
      open_runtime_log_folder: { ok: false, refusal: "The runtime keeps no log of its own, so there is no folder to open." },
    });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);

    expect(await backend.describeRuntime()).toEqual(runtimeDescription);
    await backend.restartRuntime();
    await expect(backend.openRuntimeLogFolder()).rejects.toBe("The runtime keeps no log of its own, so there is no folder to open.");
    expect(fakeBridge.invokedCommands).toEqual([
      ["describe_runtime", undefined],
      ["restart_runtime", undefined],
      ["open_runtime_log_folder", undefined],
    ]);
  });

  it("sends each queued action under its command, rejecting a refusal in the main process's words", async () => {
    const fakeBridge = fakeTatolabElectronBridge({
      remove_project: { ok: false, refusal: "Resource not found: this runtime holds no comp of the project in /q, so there is none to remove. Loaded: none. Recorded: none" },
    });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);

    await expect(backend.removeProject("/q")).rejects.toContain("none to remove");
    expect(fakeBridge.invokedCommands).toEqual([["remove_project", { project_directory: "/q" }]]);
  });

  it("asks for a recording that counts the graphics card's work when it is to", async () => {
    const fakeBridge = fakeTatolabElectronBridge({ start_a_performance_recording_of_the_open_project: { ok: true, value: null } });
    await createElectronTatolabBackend(fakeBridge.tatolabElectronBridge).startAPerformanceRecordingOfTheOpenProject({ counts_graphics_work: true, counts_each_mesh: true });
    expect(fakeBridge.invokedCommands).toEqual([["start_a_performance_recording_of_the_open_project", { counts_graphics_work: true, counts_each_mesh: true }]]);
  });

  it("sends each command that adds a project under its name, answering what the main process answered", async () => {
    const creationQueued = { action: "R1-7", project_id: "kind-butte-project-e51c2f", project_directory: "/Users/someone/projects/kind-butte" };
    const runQueued = { action: "R1-3", project_directory: "/Users/someone/code/hallways" };
    const notHeld = { kind: "not_held" as const, words: "Invalid configuration: the project action `R1-999` is not held" };
    const fakeBridge = fakeTatolabElectronBridge({
      choose_comp_project_folder: { ok: true, value: "/Users/someone/code/hallways" },
      create_comp_project: { ok: true, value: creationQueued },
      open_comp_project: { ok: true, value: runQueued },
      describe_project_action: { ok: true, value: notHeld },
    });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);

    expect(await backend.chooseCompProjectFolder("project_to_open")).toBe("/Users/someone/code/hallways");
    expect(await backend.createCompProject(null)).toEqual(creationQueued);
    expect(await backend.openCompProject("/Users/someone/code/hallways")).toEqual(runQueued);
    expect(await backend.describeProjectAction("R1-999")).toEqual(notHeld);

    expect(fakeBridge.invokedCommands).toEqual([
      ["choose_comp_project_folder", { chosen_for: "project_to_open" }],
      ["create_comp_project", { folder: null }],
      ["open_comp_project", { folder: "/Users/someone/code/hallways" }],
      ["describe_project_action", { action: "R1-999" }],
    ]);
  });

  it("answers with what the main process answered", async () => {
    const tatolabStatus = await aTatolabStatus();
    const backend = createElectronTatolabBackend(
      fakeTatolabElectronBridge({ get_tatolab_status: { ok: true, value: tatolabStatus } }).tatolabElectronBridge,
    );

    expect(await backend.getTatolabStatus()).toEqual(tatolabStatus);
  });

  it("rejects with a refusal in the main process's own words", async () => {
    const runtimeRefusal = "comp `camera` is not loaded";
    const backend = createElectronTatolabBackend(
      fakeTatolabElectronBridge({ describe_comp_graph: { ok: false, refusal: runtimeRefusal } }).tatolabElectronBridge,
    );

    const rejection: unknown = await backend.describeCompGraph("camera").catch((caughtRejection: unknown) => caughtRejection);

    expect(rejection).toBe(runtimeRefusal);
    expect(describeBackendRejection(rejection)).toBe(runtimeRefusal);
  });

  it("hands each status the main process sends to the listener until it stops listening", async () => {
    const tatolabStatus = await aTatolabStatus();
    const fakeBridge = fakeTatolabElectronBridge({});
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);
    const heardStatuses: TatolabStatus[] = [];

    const stopListening = await backend.onTatolabStatusChanged((status) => heardStatuses.push(status));
    fakeBridge.statusListeners.forEach((statusListener) => statusListener(tatolabStatus));
    stopListening();
    fakeBridge.statusListeners.forEach((statusListener) => statusListener(tatolabStatus));

    expect(heardStatuses).toEqual([tatolabStatus]);
  });

  it("sends the comp-failure notifications and open-at-login switches, and hands each comp page request to the listener until it stops listening", async () => {
    const fakeBridge = fakeTatolabElectronBridge({
      set_project_failure_notifications: { ok: true, value: null },
      set_open_tatolab_at_login: { ok: true, value: null },
    });
    const backend = createElectronTatolabBackend(fakeBridge.tatolabElectronBridge);
    const requestedComps: string[] = [];

    await backend.setProjectFailureNotifications(false);
    await backend.setOpenTatolabAtLogin(true);
    const stopListening = backend.onCompPageRequested((compId) => requestedComps.push(compId));
    fakeBridge.compPageRequestListeners.forEach((compPageRequestListener) => compPageRequestListener("camera"));
    stopListening();
    fakeBridge.compPageRequestListeners.forEach((compPageRequestListener) => compPageRequestListener("main"));

    expect(fakeBridge.invokedCommands).toEqual([
      ["set_project_failure_notifications", { enabled: false }],
      ["set_open_tatolab_at_login", { enabled: true }],
    ]);
    expect(requestedComps).toEqual(["camera"]);
  });
});
