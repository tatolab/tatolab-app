import { Duration, Effect, Stream } from "effect";
import { TestClock } from "effect/testing";
import { expect, test } from "vitest";
import { fakeRuntimeOfConnections, refusedByTheOperation, runOnATestClock, settle, type FakeControlConnection } from "./control_connection_test_support.js";
import { isAJsonObject } from "./json_on_the_wire.js";
import { CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER, controlPushesFollowedForTheWindows, type ControlPushesFeed } from "./control_pushes_followed_for_the_windows.js";

/** Comp graphs followed with one subscribe each, refused for a stream the runtime does not hold loaded, and each `graph_changed` pushed with nothing. */
const COMP_GRAPHS: ControlPushesFeed<null> = {
  subjectAsTheLogNamesIt: "comp graph",
  subscribe: (connection, stream) => connection.call("subscribe_graph_changes", { projects: [stream] }).pipe(Effect.asVoid),
  pushes: (connection) => connection.notifications("graph_changed").pipe(Stream.map((changed) => ({ subject: changed.project_id, pushed: null }))),
};

/** A window recording each stream it is told changed. */
interface WindowRecordingTheChanges {
  readonly compsToldChanged: string[];
}

function windowRecordingTheChanges(): WindowRecordingTheChanges {
  return { compsToldChanged: [] };
}

/** A runtime holding `projectsLoaded`, whose connections subscribe each and refuse any other in the runtime's words, and the comp graphs followed over it. */
function compGraphsFollowedOverAFakeRuntime(projectsLoaded: Set<string>) {
  const runtime = fakeRuntimeOfConnections({
    subscribe_graph_changes: ({ projects }) => projects.every((stream) => projectsLoaded.has(stream))
        ? Effect.succeed({ projects })
        : Effect.fail(refusedByTheOperation("subscribe_graph_changes", `subscribe_graph_changes failed: no stream with the id \`${projects.join(", ")}\` is loaded in this runtime`)),
  });
  const followed = controlPushesFollowedForTheWindows(COMP_GRAPHS, (windowFollowing: WindowRecordingTheChanges, stream) => void windowFollowing.compsToldChanged.push(stream));
  return { ...runtime, followed };
}

/** Each stream `connection` was asked to subscribe, in order. */
function compsSubscribedOn(connection: FakeControlConnection | undefined): string[] {
  return (connection?.callsMade ?? []).flatMap(([, params]) =>
    isAJsonObject(params) && Array.isArray(params["projects"]) ? params["projects"].filter((stream): stream is string => typeof stream === "string") : [],
  );
}

test("two_windows_following_one_comp_share_one_subscription_and_each_is_told_of_its_changes", async () => {
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main"]));
  const studioWindow = windowRecordingTheChanges();
  const poppedOutView = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* compGraphs.follow("main", poppedOutView);
      yield* settle;
      connectionsOpened[0]?.push("graph_changed", { project_id: "main", change: "missed" });
      connectionsOpened[0]?.push("graph_changed", { project_id: "another-stream", change: "missed" });
      yield* settle;
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(compsSubscribedOn(connectionsOpened[0])).toEqual(["main"]);
  expect(studioWindow.compsToldChanged).toEqual(["main", "main"]);
  expect(poppedOutView.compsToldChanged).toEqual(["main", "main"]);
});

test("a_project_not_loaded_yet_is_subscribed_again_on_the_schedule_and_its_window_told_once_it_is", async () => {
  const projectsLoaded = new Set<string>();
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(projectsLoaded);
  const studioWindow = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      expect(studioWindow.compsToldChanged).toEqual([]);
      projectsLoaded.add("main");
      yield* TestClock.adjust(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(compsSubscribedOn(connectionsOpened[0])).toEqual(["main", "main"]);
  expect(studioWindow.compsToldChanged).toEqual(["main"]);
});

test("a_connection_the_runtime_closes_is_opened_again_on_the_schedule_and_every_followed_project_subscribed_again", async () => {
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main", "lobby"]));
  const studioWindow = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* compGraphs.follow("lobby", studioWindow);
      yield* settle;
      connectionsOpened[0]?.closeFromTheRuntime();
      yield* settle;
      connectionsOpened[0]?.push("graph_changed", { project_id: "main", change: "missed" });
      expect(connectionsOpened).toHaveLength(1);
      yield* TestClock.adjust(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened[0]?.closedByTheApp).toBe(true);
  expect(connectionsOpened).toHaveLength(2);
  expect(compsSubscribedOn(connectionsOpened[1]).sort()).toEqual(["lobby", "main"]);
  expect(studioWindow.compsToldChanged.sort()).toEqual(["lobby", "lobby", "main", "main"]);
});

test("a_runtime_that_does_not_answer_is_tried_again_on_the_schedule", async () => {
  const { followed, connectionsOpened, runtime, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main"]));
  const studioWindow = windowRecordingTheChanges();
  runtime.answers = false;

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      runtime.answers = true;
      yield* TestClock.adjust(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(studioWindow.compsToldChanged).toEqual(["main"]);
});

test("the_connection_closes_once_no_window_follows_and_a_closed_window_is_told_nothing_more", async () => {
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main", "lobby"]));
  const studioWindow = windowRecordingTheChanges();
  const poppedOutView = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* compGraphs.follow("lobby", poppedOutView);
      yield* settle;
      yield* compGraphs.stopFollowingEverySubjectOf(poppedOutView);
      connectionsOpened[0]?.push("graph_changed", { project_id: "lobby", change: "missed" });
      yield* settle;
      expect(connectionsOpened[0]?.closedByTheApp).toBe(false);
      yield* compGraphs.stopFollowing("main", studioWindow);
      yield* settle;
    }),
    layer,
  );

  expect(poppedOutView.compsToldChanged).toEqual(["lobby"]);
  expect(connectionsOpened[0]?.closedByTheApp).toBe(true);
  expect(connectionsOpened).toHaveLength(1);
});

test("a_project_followed_again_after_the_connection_closed_opens_a_new_one", async () => {
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main"]));
  const studioWindow = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      yield* compGraphs.stopFollowing("main", studioWindow);
      yield* settle;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
    }),
    layer,
  );

  expect(connectionsOpened.map((connection) => connection.closedByTheApp)).toEqual([true, true]);
  expect(studioWindow.compsToldChanged).toEqual(["main", "main"]);
});

test("a_window_that_breaks_on_a_push_closes_the_connection_and_it_is_opened_again_on_the_schedule", async () => {
  const runtime = fakeRuntimeOfConnections({ subscribe_graph_changes: ({ projects }) => Effect.succeed({ projects }) });
  let timesTold = 0;
  const studioWindow = windowRecordingTheChanges();
  const followed = controlPushesFollowedForTheWindows(COMP_GRAPHS, (windowFollowing: WindowRecordingTheChanges, stream) => {
    timesTold += 1;
    if (timesTold === 2) throw new Error("the window could not draw the change");
    windowFollowing.compsToldChanged.push(stream);
  });

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      runtime.connectionsOpened[0]?.push("graph_changed", { project_id: "main", change: "missed" });
      yield* settle;
      expect(runtime.connectionsOpened[0]?.closedByTheApp).toBe(true);
      yield* TestClock.adjust(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER);
      runtime.connectionsOpened[1]?.push("graph_changed", { project_id: "main", change: "missed" });
      yield* settle;
    }),
    runtime.layer,
  );

  expect(runtime.connectionsOpened).toHaveLength(2);
  expect(studioWindow.compsToldChanged).toEqual(["main", "main", "main"]);
});

test("a_connect_that_breaks_is_tried_again_on_the_schedule", async () => {
  const { followed, connectionsOpened, runtime, layer } = compGraphsFollowedOverAFakeRuntime(new Set(["main"]));
  const studioWindow = windowRecordingTheChanges();
  runtime.breaksOnTheNextConnect = true;

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      expect(connectionsOpened).toHaveLength(0);
      yield* TestClock.adjust(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(studioWindow.compsToldChanged).toEqual(["main"]);
});

test("a_comp_unfollowed_before_it_was_subscribed_is_tried_no_more_and_its_window_told_once_it_is_followed_again", async () => {
  const projectsLoaded = new Set<string>(["lobby"]);
  const { followed, connectionsOpened, layer } = compGraphsFollowedOverAFakeRuntime(projectsLoaded);
  const studioWindow = windowRecordingTheChanges();

  await runOnATestClock(
    Effect.gen(function* () {
      const compGraphs = yield* followed;
      yield* compGraphs.follow("lobby", studioWindow);
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
      yield* compGraphs.stopFollowing("main", studioWindow);
      yield* settle;
      yield* TestClock.adjust(Duration.times(CONTROL_PUSHES_SUBSCRIBED_AGAIN_AFTER, 3));
      expect(compsSubscribedOn(connectionsOpened[0]).sort()).toEqual(["lobby", "main"]);
      projectsLoaded.add("main");
      yield* compGraphs.follow("main", studioWindow);
      yield* settle;
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(studioWindow.compsToldChanged.sort()).toEqual(["lobby", "main"]);
});
