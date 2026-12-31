import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import type { LivePerformanceMeasured, LivePerformanceReading } from "../shared/tatolab_backend_contract.js";
import { fakeRuntimeOfConnections } from "./control_connection_test_support.js";
import { livePerformanceSubjectOf, THE_RUNTIME_IS_TOO_OLD_TO_MEASURE } from "./live_performance_followed_for_the_windows.js";
import { RuntimeRefused } from "./runtime_control_failures.js";
import { LivePerformanceFollowed, runtimePushesFollowedLayerOver } from "./studio_runtime.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";

const cleanUps: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0)) await cleanUp();
});

const measuredOf = (projectId: string): LivePerformanceMeasured => ({ project_id: projectId, starts_over: true, wire_lists: [], node_lists: [], step_and_value_lists: [], seconds: [] });

function windowRecordingWhatItIsSent() {
  const sent: [string, LivePerformanceReading][] = [];
  return { sent, sendTheWindowTheLivePerformanceMeasured: (projectDirectory: string, reading: LivePerformanceReading) => void sent.push([projectDirectory, reading]) };
}

/** The live performance followed over a fake runtime with the projects in `projectIds` open, by their folders. */
function followedOverAFakeRuntime(projectIds: ReadonlyMap<string, string>, refusal: RuntimeRefused | null = null) {
  const runtime = fakeRuntimeOfConnections({ subscribe_live_performance: ({ projects }) => (refusal === null ? Effect.succeed({ projects }) : Effect.fail(refusal)) });
  const studioRuntime = ManagedRuntime.make(
    runtimePushesFollowedLayerOver(runtime.layer, createTatolabAppLog("error", () => {}), { projectIdOfTheComp: () => null, projectIdOfTheProjectIn: (folder) => projectIds.get(folder) ?? null }),
  );
  cleanUps.push(() => studioRuntime.dispose());
  const run = (work: (followed: LivePerformanceFollowed["Service"]) => Effect.Effect<void>) => studioRuntime.runPromise(LivePerformanceFollowed.use(work));
  return { ...runtime, run };
}

test("each window is sent the last minute as it starts to follow a project, and only of the project it follows", async () => {
  const { connectionsOpened, run } = followedOverAFakeRuntime(new Map([["/projects/set", "set-1"], ["/projects/hall", "hall-1"]]));
  const [first, second, ofAnother] = [windowRecordingWhatItIsSent(), windowRecordingWhatItIsSent(), windowRecordingWhatItIsSent()];
  await run((followed) => followed.follow(livePerformanceSubjectOf(1, "/projects/set"), first));
  await run((followed) => followed.follow(livePerformanceSubjectOf(3, "/projects/hall"), ofAnother));
  await run((followed) => followed.follow(livePerformanceSubjectOf(2, "/projects/set"), second));
  await expect.poll(() => connectionsOpened[0]?.callsMade.map(([, params]) => params)).toEqual([{ projects: ["set-1"] }, { projects: ["hall-1"] }, { projects: ["set-1"] }]);

  connectionsOpened[0]?.push("live_performance_measured", measuredOf("set-1"));
  const sentOfTheSet = [["/projects/set", { kind: "measured", measured: measuredOf("set-1") }]];
  await expect.poll(() => [first.sent, second.sent]).toEqual([sentOfTheSet, sentOfTheSet]);
  expect(ofAnother.sent).toEqual([]);

  await run((followed) => followed.stopFollowing(livePerformanceSubjectOf(1, "/projects/set"), first));
  connectionsOpened[0]?.push("live_performance_measured", measuredOf("set-1"));
  await expect.poll(() => second.sent).toHaveLength(2);
  expect(first.sent).toHaveLength(1);
});

test("a window is told why nothing is measured: the project is not open, or the runtime is too old", async () => {
  const notOpen = windowRecordingWhatItIsSent();
  await followedOverAFakeRuntime(new Map()).run((followed) => followed.follow(livePerformanceSubjectOf(1, "/projects/set"), notOpen));
  await expect.poll(() => notOpen.sent).toEqual([["/projects/set", { kind: "not_measured", because: "The runtime does not have this project open." }]]);

  const tooOld = windowRecordingWhatItIsSent();
  const refusal = new RuntimeRefused({ operation: "subscribe_live_performance", words: "unknown method", byTheOperation: false, refusal: { refusal_code: "operation_not_found", action: "subscribe_live_performance", runtime_words: "unknown method" } });
  await followedOverAFakeRuntime(new Map([["/projects/set", "set-1"]]), refusal).run((followed) => followed.follow(livePerformanceSubjectOf(1, "/projects/set"), tooOld));
  await expect.poll(() => tooOld.sent).toEqual([["/projects/set", { kind: "not_measured", because: THE_RUNTIME_IS_TOO_OLD_TO_MEASURE }]]);
});

test("a window is told as the runtime closes the connection", async () => {
  const { connectionsOpened, run } = followedOverAFakeRuntime(new Map([["/projects/set", "set-1"]]));
  const studioWindow = windowRecordingWhatItIsSent();
  await run((followed) => followed.follow(livePerformanceSubjectOf(1, "/projects/set"), studioWindow));
  await expect.poll(() => connectionsOpened[0]?.callsMade).toHaveLength(1);
  connectionsOpened[0]?.closeFromTheRuntime();
  await expect.poll(() => studioWindow.sent).toEqual([["/projects/set", { kind: "not_measured", because: "the runtime closed the /control/ws connection" }]]);
});
