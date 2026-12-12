import { readFile } from "node:fs/promises";
import { Deferred, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { expect, test } from "vitest";
import type { ProjectActionDescription } from "../shared/tatolab_backend_contract.js";
import { fakeRuntimeOfConnections, refusedByTheOperation, runOnATestClock, settle, type FakeControlConnection } from "./control_connection_test_support.js";
import { isAJsonObject } from "./json_on_the_wire.js";
import { PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER, ProjectActionsNoticed, projectActionsFollowedForTheStatus } from "./project_action_changes_followed_for_the_status.js";
import { projectActionDescriptionFromTheDescribeProjectActionToolResult } from "./project_action_description.js";
import { tatolabAppLogAsEffectsLogger } from "./studio_runtime.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";
import type { ControlOperationResult } from "./tatolab_runtime_control_operation_call.js";

const SYNCING_ACTION = "Rvxjb0uiacgp6c3o13o9qvzj1-1";

/** The `describe_project_action` answer a recorded tool response carries, read as the app reads one. */
async function recordedProjectActionDescription(fixtureFileName: string): Promise<ProjectActionDescription> {
  const toolResponse: { result: { content: { text: string }[] } } = JSON.parse(await readFile(new URL(`./test-fixtures/${fixtureFileName}`, import.meta.url), "utf8"));
  const described = projectActionDescriptionFromTheDescribeProjectActionToolResult(JSON.parse(toolResponse.result.content[0]?.text ?? "{}"));
  return described.ok ? described.value : expect.unreachable(described.failure);
}

const makingTheVenv = () => recordedProjectActionDescription("local-api-describe-project-action-of-a-new-project-downloading-numpy-and-pillow.json");
const doneAfterItsSync = () => recordedProjectActionDescription("local-api-describe-project-action-of-a-new-project-done-numpy-and-pillow-installed.json");

/** `description` as `describe_project_action` answers it: the same fields, as JSON carries them. */
function describedOnTheWire(description: ProjectActionDescription): ControlOperationResult<"describe_project_action"> {
  return JSON.parse(JSON.stringify(description));
}

/** The followed stream actions over a fake runtime's connections, each describing an action as `describedActions` holds it now, counting each status read asked for and logging to `logLines`. */
function projectActionsFollowedOverAFakeRuntime(options: { subscribeRefusals?: (string | null)[]; actionsUnderWay?: string[]; whenTheRuntimeLetGoOfAProject?: (projectDirectory: string) => void } = {}) {
  const describedActions = new Map<string, ProjectActionDescription>();
  /** What the test has the runtime do before it answers a describe or the subscribe: nothing at the default. */
  const answering: { beforeADescribe: () => Effect.Effect<void>; beforeTheSubscribe: () => void } = { beforeADescribe: () => Effect.void, beforeTheSubscribe: () => {} };
  let subscribesAnswered = 0;
  const runtime = fakeRuntimeOfConnections({
    subscribe_project_action_changes: () => {
      answering.beforeTheSubscribe();
      const refusal = options.subscribeRefusals?.[subscribesAnswered] ?? null;
      subscribesAnswered += 1;
      return refusal === null
        ? Effect.succeed({ actions_under_way: options.actionsUnderWay ?? [] })
        : Effect.fail(refusedByTheOperation("subscribe_project_action_changes", refusal));
    },
    describe_project_action: ({ action }) =>
      Effect.suspend(() => {
        const description = describedActions.get(action);
        return answering
          .beforeADescribe()
          .pipe(
            Effect.andThen(
              description === undefined
                ? Effect.fail(refusedByTheOperation("describe_project_action", `describe_project_action failed: no stream action ${action} is held`))
                : Effect.succeed(describedOnTheWire(description)),
            ),
          );
      }),
  });
  const statusReads = { asked: 0 };
  const logLines: string[] = [];
  const noticed = new ProjectActionsNoticed(options.whenTheRuntimeLetGoOfAProject ?? (() => {}));
  const followed = projectActionsFollowedForTheStatus(noticed, () => {
    statusReads.asked += 1;
  });
  const layer = Layer.merge(runtime.layer, tatolabAppLogAsEffectsLogger(createTatolabAppLog("info", (logLine) => logLines.push(logLine))));
  return { ...runtime, layer, answering, followed, noticed, statusReads, describedActions, logLines };
}

/** Each action `connection` was asked to describe, in order. */
function actionsDescribedOn(connection: FakeControlConnection | undefined): string[] {
  return (connection?.callsMade ?? []).flatMap(([method, params]) => (method === "describe_project_action" && isAJsonObject(params) && typeof params["action"] === "string" ? [params["action"]] : []));
}

/** `project_action_changed` naming `action`, as the runtime pushes one. */
function pushAProjectActionChanged(connection: FakeControlConnection | undefined, action = "Rsome-other-action-1"): void {
  connection?.push("project_action_changed", { change: "changed", action });
}

test("each_project_action_change_reads_the_status_again_and_so_does_the_subscription_itself", async () => {
  const { followed, connectionsOpened, statusReads, layer } = projectActionsFollowedOverAFakeRuntime();

  await runOnATestClock(
    Effect.gen(function* () {
      const projectActions = yield* followed;
      yield* projectActions.follow;
      yield* projectActions.follow;
      yield* settle;
      expect(statusReads.asked).toBe(1);
      pushAProjectActionChanged(connectionsOpened[0]);
      pushAProjectActionChanged(connectionsOpened[0]);
      yield* settle;
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(connectionsOpened[0]?.callsMade.filter(([method]) => method === "subscribe_project_action_changes")).toHaveLength(1);
  expect(statusReads.asked).toBe(3);
});

test("nothing_is_followed_before_follow", async () => {
  const { followed, connectionsOpened, layer } = projectActionsFollowedOverAFakeRuntime();

  await runOnATestClock(
    Effect.gen(function* () {
      yield* followed;
      yield* TestClock.adjust(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened).toEqual([]);
});

test("a_sync_on_its_making_the_venv_step_is_under_way_and_ends_once_with_the_sync_its_ended_action_carries", async () => {
  const { followed, connectionsOpened, describedActions, statusReads, noticed, layer } = projectActionsFollowedOverAFakeRuntime();
  const syncing = await makingTheVenv();
  const done = await doneAfterItsSync();

  const { whileSyncing, statusReadsWhileSyncing, onceDone } = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      describedActions.set(SYNCING_ACTION, syncing);
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      const whileSyncing = noticed.takeTheProjectVenvSyncs();
      const statusReadsWhileSyncing = statusReads.asked;
      describedActions.set(SYNCING_ACTION, done);
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      return { whileSyncing, statusReadsWhileSyncing, onceDone: noticed.takeTheProjectVenvSyncs() };
    }),
    layer,
  );

  expect(whileSyncing.underWay.map((sync) => [sync.action, sync.venv_sync.phase])).toEqual([[SYNCING_ACTION, "downloading"]]);
  expect(whileSyncing.justEnded).toEqual([]);
  expect(statusReadsWhileSyncing).toBe(3);
  expect(onceDone.underWay).toEqual([]);
  expect(onceDone.justEnded.map((sync) => [sync.action, sync.venv_sync.phase])).toEqual([[SYNCING_ACTION, "installed"]]);
  expect(noticed.takeTheProjectVenvSyncs()).toEqual({ underWay: [], justEnded: [] });
});

test("a_sync_no_describe_caught_under_way_still_ends_once_its_action_is_described_done", async () => {
  const { followed, connectionsOpened, describedActions, noticed, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(SYNCING_ACTION, await doneAfterItsSync());

  const justEnded = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      return noticed.takeTheProjectVenvSyncs().justEnded;
    }),
    layer,
  );

  expect(justEnded.map((sync) => sync.action)).toEqual([SYNCING_ACTION]);
});

test("an_action_already_past_its_sync_as_the_subscription_began_hands_over_no_ended_sync", async () => {
  const { followed, describedActions, connectionsOpened, noticed, layer } = projectActionsFollowedOverAFakeRuntime({ actionsUnderWay: [SYNCING_ACTION] });
  describedActions.set(SYNCING_ACTION, { ...(await doneAfterItsSync()), state: "in_progress", step: "starting" });

  const syncs = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      return noticed.takeTheProjectVenvSyncs();
    }),
    layer,
  );

  expect(actionsDescribedOn(connectionsOpened[0])).toEqual([SYNCING_ACTION, SYNCING_ACTION]);
  expect(syncs).toEqual({ underWay: [], justEnded: [] });
});

test("missed_describes_every_action_followed_again", async () => {
  const { followed, describedActions, connectionsOpened, noticed, layer } = projectActionsFollowedOverAFakeRuntime({ actionsUnderWay: [SYNCING_ACTION] });
  describedActions.set(SYNCING_ACTION, await makingTheVenv());
  const done = await doneAfterItsSync();

  const justEnded = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      describedActions.set(SYNCING_ACTION, done);
      connectionsOpened[0]?.push("project_action_changed", { change: "missed" });
      yield* settle;
      return noticed.takeTheProjectVenvSyncs().justEnded;
    }),
    layer,
  );

  expect(actionsDescribedOn(connectionsOpened[0])).toEqual([SYNCING_ACTION, SYNCING_ACTION]);
  expect(justEnded.map((sync) => sync.venv_sync.phase)).toEqual(["installed"]);
});

test("an_action_the_runtime_no_longer_describes_is_logged_and_shows_no_sync", async () => {
  const { followed, connectionsOpened, logLines, noticed, layer } = projectActionsFollowedOverAFakeRuntime();

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
    }),
    layer,
  );

  expect(noticed.takeTheProjectVenvSyncs()).toEqual({ underWay: [], justEnded: [] });
  expect(logLines.join("\n")).toContain(`no stream action ${SYNCING_ACTION} is held`);
  expect(connectionsOpened).toHaveLength(1);
});

test("a_change_the_runtime_sends_before_it_answers_the_subscribe_is_described", async () => {
  const { followed, connectionsOpened, answering, describedActions, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(SYNCING_ACTION, await makingTheVenv());
  answering.beforeTheSubscribe = () => pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
    }),
    layer,
  );

  expect(actionsDescribedOn(connectionsOpened[0])).toEqual([SYNCING_ACTION]);
});

test("changes_of_an_action_while_it_is_described_are_described_once_after_it", async () => {
  const { followed, connectionsOpened, answering, describedActions, noticed, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(SYNCING_ACTION, await makingTheVenv());
  const done = await doneAfterItsSync();
  const letTheDescribeAnswer = Deferred.makeUnsafe<void>();

  const justEnded = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      answering.beforeADescribe = () => {
        answering.beforeADescribe = () => Effect.void;
        return Deferred.await(letTheDescribeAnswer);
      };
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      describedActions.set(SYNCING_ACTION, done);
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      yield* Deferred.succeed(letTheDescribeAnswer, undefined);
      yield* settle;
      return noticed.takeTheProjectVenvSyncs().justEnded;
    }),
    layer,
  );

  expect(actionsDescribedOn(connectionsOpened[0])).toEqual([SYNCING_ACTION, SYNCING_ACTION]);
  expect(justEnded.map((sync) => sync.venv_sync.phase)).toEqual(["installed"]);
});

test("a_syncing_action_the_runtime_no_longer_describes_shows_its_sync_no_more_and_reads_the_status_again", async () => {
  const { followed, connectionsOpened, describedActions, noticed, statusReads, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(SYNCING_ACTION, await makingTheVenv());

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      expect(noticed.takeTheProjectVenvSyncs().underWay).toHaveLength(1);
      const statusReadsWhileSyncing = statusReads.asked;
      describedActions.delete(SYNCING_ACTION);
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      expect(statusReads.asked).toBe(statusReadsWhileSyncing + 2);
    }),
    layer,
  );

  expect(noticed.takeTheProjectVenvSyncs().underWay).toEqual([]);
});

test("a_connection_the_runtime_closes_drops_its_syncs_under_way_and_is_followed_again_on_the_schedule", async () => {
  const { followed, connectionsOpened, describedActions, statusReads, noticed, logLines, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(SYNCING_ACTION, await makingTheVenv());

  const statusReadsBeforeTheClose = await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], SYNCING_ACTION);
      yield* settle;
      const statusReadsBeforeTheClose = statusReads.asked;
      connectionsOpened[0]?.closeFromTheRuntime();
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0]);
      expect(noticed.takeTheProjectVenvSyncs().underWay).toEqual([]);
      expect(statusReads.asked).toBe(statusReadsBeforeTheClose + 1);
      expect(connectionsOpened).toHaveLength(1);
      yield* TestClock.adjust(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
      pushAProjectActionChanged(connectionsOpened[1]);
      yield* settle;
      return statusReadsBeforeTheClose;
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(2);
  expect(connectionsOpened[0]?.closedByTheApp).toBe(true);
  expect(statusReads.asked).toBe(statusReadsBeforeTheClose + 3);
  expect(logLines.join("\n")).toContain("will follow the project actions again");
});

test("a_runtime_that_does_not_answer_or_refuses_the_subscription_is_followed_again_on_the_schedule", async () => {
  const { followed, connectionsOpened, statusReads, runtime, layer } = projectActionsFollowedOverAFakeRuntime({ subscribeRefusals: ["subscribe_project_action_changes failed: not now"] });
  runtime.answers = false;

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      runtime.answers = true;
      yield* TestClock.adjust(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
      expect(connectionsOpened[0]?.closedByTheApp).toBe(true);
      yield* TestClock.adjust(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(2);
  expect(statusReads.asked).toBe(1);
});

test("a_connect_that_breaks_is_logged_and_followed_again_on_the_schedule", async () => {
  const { followed, connectionsOpened, runtime, logLines, layer } = projectActionsFollowedOverAFakeRuntime();
  runtime.breaksOnTheNextConnect = true;

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      yield* TestClock.adjust(PROJECT_ACTIONS_FOLLOWED_AGAIN_AFTER);
    }),
    layer,
  );

  expect(connectionsOpened).toHaveLength(1);
  expect(logLines.join("\n")).toContain("following the project actions broke");
});

test("closing_the_scope_closes_the_connection_and_reads_the_status_no_more", async () => {
  const { followed, connectionsOpened, statusReads, layer } = projectActionsFollowedOverAFakeRuntime();

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
    }),
    layer,
  );
  pushAProjectActionChanged(connectionsOpened[0]);

  expect(connectionsOpened[0]?.closedByTheApp).toBe(true);
  expect(statusReads.asked).toBe(1);
});

const OPEN_ACTION = "Rvxjb0uiacgp6c3o13o9qvzj1-2";
const RELOAD_ACTION = "Rvxjb0uiacgp6c3o13o9qvzj1-3";
const EARLIER_RECORD_REFUSAL = "stream p-main-0a1b2c is held by a record an earlier runtime wrote";

async function anOpenThatFailed(): Promise<ProjectActionDescription> {
  const done = await doneAfterItsSync();
  return { ...done, action: OPEN_ACTION, kind: "open", state: "failed", step: null, projects: [], failed_because: EARLIER_RECORD_REFUSAL, venv_sync: null };
}

test("an_action_that_failed_holds_its_projects_failure_in_the_runtimes_words_until_another_action_of_the_project_is_described", async () => {
  const { followed, connectionsOpened, describedActions, statusReads, noticed, layer } = projectActionsFollowedOverAFakeRuntime();
  const openThatFailed = await anOpenThatFailed();
  describedActions.set(OPEN_ACTION, openThatFailed);
  const failureHeld = { action: OPEN_ACTION, project_directory: openThatFailed.project_directory, kind: "open", failed_because: EARLIER_RECORD_REFUSAL };

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      const statusReadsBeforeTheFailure = statusReads.asked;
      pushAProjectActionChanged(connectionsOpened[0], OPEN_ACTION);
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], OPEN_ACTION);
      yield* settle;
      expect(noticed.projectActionFailuresNow()).toEqual([failureHeld]);
      expect(statusReads.asked).toBe(statusReadsBeforeTheFailure + 3);
      describedActions.set(RELOAD_ACTION, { ...openThatFailed, action: RELOAD_ACTION, kind: "load", state: "queued", failed_because: null });
      pushAProjectActionChanged(connectionsOpened[0], RELOAD_ACTION);
      yield* settle;
    }),
    layer,
  );

  expect(noticed.projectActionFailuresNow()).toEqual([]);
});

test("a_lost_connection_forgets_every_projects_failure", async () => {
  const { followed, connectionsOpened, describedActions, noticed, layer } = projectActionsFollowedOverAFakeRuntime();
  describedActions.set(OPEN_ACTION, await anOpenThatFailed());

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      pushAProjectActionChanged(connectionsOpened[0], OPEN_ACTION);
      yield* settle;
      expect(noticed.projectActionFailuresNow()).toHaveLength(1);
      connectionsOpened[0]?.closeFromTheRuntime();
      yield* settle;
    }),
    layer,
  );

  expect(noticed.projectActionFailuresNow()).toEqual([]);
});

test("a close, a removal or a deletion described as done, whoever asked for it, tells of the project it let go of, and no other action does", async () => {
  const projectsLetGoOf: string[] = [];
  const { followed, connectionsOpened, describedActions, layer } = projectActionsFollowedOverAFakeRuntime({ whenTheRuntimeLetGoOfAProject: (projectDirectory) => projectsLetGoOf.push(projectDirectory) });
  const done = { ...(await anOpenThatFailed()), state: "done", failed_because: null };
  const actions: ProjectActionDescription[] = [
    { ...done, action: "Rnight-show-1", kind: "open" },
    { ...done, action: "Rnight-show-2", kind: "load" },
    { ...done, action: "Rnight-show-3", kind: "close", state: "in_progress" },
    { ...done, action: "Rnight-show-4", kind: "close", state: "failed", failed_because: "the runtime could not unload a stream" },
    { ...done, action: "Rnight-show-5", kind: "close", project_directory: "/projects/closed-from-the-cli" },
    { ...done, action: "Rnight-show-6", kind: "remove", project_directory: "/projects/removed-over-mcp" },
    { ...done, action: "Rnight-show-7", kind: "delete", project_directory: "/projects/deleted-in-the-trash" },
  ];
  for (const description of actions) describedActions.set(description.action, description);

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      for (const description of actions) {
        pushAProjectActionChanged(connectionsOpened[0], description.action);
        yield* settle;
      }
    }),
    layer,
  );

  expect(projectsLetGoOf).toEqual(["/projects/closed-from-the-cli", "/projects/removed-over-mcp", "/projects/deleted-in-the-trash"]);
});

test("a close that ends done once the project is opened again behind it, or that is described done again, tells of no project let go of", async () => {
  const projectsLetGoOf: string[] = [];
  const { followed, connectionsOpened, describedActions, layer } = projectActionsFollowedOverAFakeRuntime({ whenTheRuntimeLetGoOfAProject: (projectDirectory) => projectsLetGoOf.push(projectDirectory) });
  const done = { ...(await anOpenThatFailed()), state: "done", failed_because: null, project_directory: "/projects/night-show" };
  const close = { ...done, action: "Rnight-show-8", kind: "close" };
  const openBehindIt = { ...done, action: "Rnight-show-9", kind: "open", state: "queued" };
  const describeAndSettle = (description: ProjectActionDescription) =>
    Effect.gen(function* () {
      describedActions.set(description.action, description);
      pushAProjectActionChanged(connectionsOpened[0], description.action);
      yield* settle;
    });

  await runOnATestClock(
    Effect.gen(function* () {
      yield* (yield* followed).follow;
      yield* settle;
      yield* describeAndSettle({ ...close, state: "in_progress" });
      yield* describeAndSettle(openBehindIt);
      yield* describeAndSettle(close);
      expect(projectsLetGoOf).toEqual([]);
      yield* describeAndSettle({ ...openBehindIt, state: "done" });
      const closedAgain = { ...done, action: "Rnight-show-10", kind: "close" };
      yield* describeAndSettle(closedAgain);
      yield* describeAndSettle(closedAgain);
    }),
    layer,
  );

  expect(projectsLetGoOf).toEqual(["/projects/night-show"]);
});
