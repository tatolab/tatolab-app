import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test, vi } from "vitest";
import { fakeRuntimeOfConnections } from "./control_connection_test_support.js";
import { projectAndRuntimeProjectCommandHandlersOf } from "./tatolab_project_and_runtime_project_commands.js";
import { controlOperationResultResponse, FakeLocalApiServer } from "./fake_local_api_server.js";
import { FROM_THE_PROJECTS_WINDOW, listedCompOfTheProject, STUDIO_WINDOW_UNDER_TEST, studioServicesLayerForTest } from "./tatolab_commands_test_support.js";
import { CompGraphsFollowed } from "./studio_runtime.js";

const FROM_A_STUDIO_WINDOW = { windowContentsId: STUDIO_WINDOW_UNDER_TEST.windowContentsId };
const disposals: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(disposals.splice(0).map((dispose) => dispose()));
});

/** A studio window recording each comp graph and project log it is told changed. */
function studioWindowFollowingTheRuntime() {
  const compGraphsToldChanged: string[] = [];
  return {
    compGraphsToldChanged,
    sendTheWindowTheCompGraphChanged: (comp: string) => void compGraphsToldChanged.push(comp),
    sendTheWindowTheProjectLogRecordsWritten: () => {},
    sendTheWindowThePerformanceRecordingsChanged: () => {},
    sendTheWindowTheLivePerformanceMeasured: () => {},
    sendTheWindowThePicturesFinished: () => {},
  };
}

/** The window's commands on the runtime's projects, in a Studio whose studio window is `windowFollowing`, following over a fake runtime holding `main`. */
function commandsFollowingOverAFakeRuntime(windowFollowing: ReturnType<typeof studioWindowFollowingTheRuntime>) {
  const runtime = fakeRuntimeOfConnections({
    subscribe_graph_changes: ({ projects }) => Effect.succeed({ projects }),
    subscribe_input_value_changes: ({ projects }) => Effect.succeed({ projects }),
  });
  const studioRuntime = ManagedRuntime.make(studioServicesLayerForTest({ runtimeControlOfThePushes: runtime.layer, windowFollowingTheRuntime: windowFollowing }));
  disposals.push(() => studioRuntime.dispose());
  return { ...runtime, studioRuntime, commands: projectAndRuntimeProjectCommandHandlersOf(studioRuntime) };
}

test("a studio window following a comp's graph is told once it is subscribed and of each change, and stopping closes the connection", async () => {
  const studioWindow = studioWindowFollowingTheRuntime();
  const { commands, connectionsOpened } = commandsFollowingOverAFakeRuntime(studioWindow);

  expect(await commands.follow_comp_graph_changes({ comp: "main" }, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  await vi.waitFor(() => expect(studioWindow.compGraphsToldChanged).toEqual(["main"]));
  connectionsOpened[0]?.push("graph_changed", { project_id: "main", change: "missed" });
  await vi.waitFor(() => expect(studioWindow.compGraphsToldChanged).toEqual(["main", "main"]));
  expect(connectionsOpened[0]?.callsMade.map(([method]) => method)).toEqual(["subscribe_graph_changes", "subscribe_input_value_changes"]);

  expect(await commands.stop_following_comp_graph_changes({ comp: "main" }, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  await vi.waitFor(() => expect(connectionsOpened[0]?.closedByTheApp).toBe(true));
});

test("the Projects window is refused following a comp's graph, and its stop does nothing", async () => {
  const { commands, connectionsOpened } = commandsFollowingOverAFakeRuntime(studioWindowFollowingTheRuntime());

  expect(await commands.follow_comp_graph_changes({ comp: "main" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: false, refusal: "Only a studio window or a popped-out view follows a comp's graph." });
  expect(await commands.stop_following_comp_graph_changes({ comp: "main" }, FROM_THE_PROJECTS_WINDOW)).toEqual({ ok: true, value: null });
  expect(connectionsOpened).toEqual([]);
});

test("a window that closes stops following every comp graph, and the connection closes", async () => {
  const studioWindow = studioWindowFollowingTheRuntime();
  const { commands, connectionsOpened, studioRuntime } = commandsFollowingOverAFakeRuntime(studioWindow);
  await commands.follow_comp_graph_changes({ comp: "main" }, FROM_A_STUDIO_WINDOW);
  await commands.follow_comp_graph_changes({ comp: "lobby" }, FROM_A_STUDIO_WINDOW);
  await vi.waitFor(() => expect(studioWindow.compGraphsToldChanged.sort()).toEqual(["lobby", "main"]));

  await studioRuntime.runPromise(CompGraphsFollowed.use((followed) => followed.stopFollowingEverySubjectOf(studioWindow)));

  await vi.waitFor(() => expect(connectionsOpened[0]?.closedByTheApp).toBe(true));
  expect(connectionsOpened).toHaveLength(1);
});

test("what ran in a tick is asked of the project the window holds, by the id the runtime lists it with, and refused while it is not open", async () => {
  const callsMade: [string, unknown][] = [];
  const ran = { node_id: "n", node: "main/Mix", runs: 1, began_at_us: 5, took_ms: 1.5 };
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => (callsMade.push([method, params]), controlOperationResultResponse({ nodes: [ran] })));
  disposals.push(() => localApi.close());
  const listed = listedCompOfTheProject(STUDIO_WINDOW_UNDER_TEST.projectFolder, "running");
  const commandsWhile = (isOpen: boolean) => {
    const studioRuntime = ManagedRuntime.make(studioServicesLayerForTest({ localApiSocketPath: localApi.localApiSocketPath, compsOfTheProject: () => (isOpen ? [listed] : []) }));
    disposals.push(() => studioRuntime.dispose());
    return projectAndRuntimeProjectCommandHandlersOf(studioRuntime);
  };
  const asked = { project_directory: STUDIO_WINDOW_UNDER_TEST.projectFolder, tick: { tick: 8_412, beat_epoch: 2 } };
  expect(await commandsWhile(true).read_a_project_tick(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: { nodes: [ran] } });
  expect(callsMade).toEqual([["read_project_tick", { project_id: listed.project_id, tick: 8_412, beat_epoch: 2 }]]);
  expect(await commandsWhile(false).read_a_project_tick(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: false, refusal: "The runtime does not have this project open." });
});
