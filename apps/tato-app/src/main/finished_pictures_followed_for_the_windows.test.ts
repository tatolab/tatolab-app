import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import type { FinishedPicturesReading, PicturesFinished } from "../shared/tatolab_backend_contract.js";
import { fakeRuntimeOfConnections } from "./control_connection_test_support.js";
import { ANOTHER_WINDOW_SHOWS_ANOTHER_NODE, finishedPicturesSubjectOf } from "./finished_pictures_followed_for_the_windows.js";
import { THE_RUNTIME_IS_TOO_OLD_TO_MEASURE } from "./live_performance_followed_for_the_windows.js";
import { RuntimeRefused } from "./runtime_control_failures.js";
import { FinishedPicturesFollowed, runtimePushesFollowedLayerOver } from "./studio_runtime.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";

const cleanUps: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0)) await cleanUp();
});

const FOLDER = "/projects/a set";

const finishedOf = (node: string, starts_over: boolean): PicturesFinished => ({ project_id: "set-1", node, starts_over, pictures: { finished_at_us: [], tick: [], beat_epoch: [], while_held: [] }, untimed: 0 });

function windowRecordingWhatItIsSent() {
  const sent: [string, string, FinishedPicturesReading][] = [];
  return { sent, sendTheWindowThePicturesFinished: (projectDirectory: string, node: string, reading: FinishedPicturesReading) => void sent.push([projectDirectory, node, reading]) };
}

function followedOverAFakeRuntime(isOpen: boolean, refusal: RuntimeRefused | null = null) {
  const runtime = fakeRuntimeOfConnections({ subscribe_finished_pictures: (asked) => (refusal === null ? Effect.succeed(asked) : Effect.fail(refusal)) });
  const studioRuntime = ManagedRuntime.make(
    runtimePushesFollowedLayerOver(runtime.layer, createTatolabAppLog("error", () => {}), { projectIdOfTheComp: () => null, projectIdOfTheProjectIn: (folder) => (isOpen && folder === FOLDER ? "set-1" : null) }),
  );
  cleanUps.push(() => studioRuntime.dispose());
  return { ...runtime, run: (work: (followed: FinishedPicturesFollowed["Service"]) => Effect.Effect<void>) => studioRuntime.runPromise(FinishedPicturesFollowed.use(work)) };
}

test("a window is sent the pictures of the node it follows, until another window follows another node of the project", async () => {
  const { connectionsOpened, run } = followedOverAFakeRuntime(true);
  const [first, second] = [windowRecordingWhatItIsSent(), windowRecordingWhatItIsSent()];
  await run((followed) => followed.follow(finishedPicturesSubjectOf(1, FOLDER, "mix"), first));
  await expect.poll(() => connectionsOpened[0]?.callsMade.map(([, params]) => params)).toEqual([{ project_id: "set-1", node: "mix" }]);
  connectionsOpened[0]?.push("pictures_finished", finishedOf("mix", true));
  await expect.poll(() => first.sent).toEqual([[FOLDER, "mix", { kind: "finished", finished: finishedOf("mix", true) }]]);

  await run((followed) => followed.follow(finishedPicturesSubjectOf(2, FOLDER, "render"), second));
  await expect.poll(() => connectionsOpened[0]?.callsMade).toHaveLength(2);
  connectionsOpened[0]?.push("pictures_finished", finishedOf("render", true));
  connectionsOpened[0]?.push("pictures_finished", finishedOf("render", false));
  await expect.poll(() => second.sent).toHaveLength(2);
  expect(first.sent.slice(1)).toEqual([[FOLDER, "mix", { kind: "not_told", because: ANOTHER_WINDOW_SHOWS_ANOTHER_NODE }]]);

  await run((followed) => followed.stopFollowing(finishedPicturesSubjectOf(1, FOLDER, "mix"), first));
  await run((followed) => followed.follow(finishedPicturesSubjectOf(1, FOLDER, "mix"), first));
  await expect.poll(() => connectionsOpened[0]?.callsMade).toHaveLength(3);
  connectionsOpened[0]?.push("pictures_finished", finishedOf("mix", true));
  await expect.poll(() => first.sent.at(-1)).toEqual([FOLDER, "mix", { kind: "finished", finished: finishedOf("mix", true) }]);
  expect(second.sent.at(-1)).toEqual([FOLDER, "render", { kind: "not_told", because: ANOTHER_WINDOW_SHOWS_ANOTHER_NODE }]);
});

test("a window is told why no pictures are: the project is not open, or the runtime is too old", async () => {
  const [notOpen, tooOld] = [windowRecordingWhatItIsSent(), windowRecordingWhatItIsSent()];
  await followedOverAFakeRuntime(false).run((followed) => followed.follow(finishedPicturesSubjectOf(1, FOLDER, "mix"), notOpen));
  await expect.poll(() => notOpen.sent).toEqual([[FOLDER, "mix", { kind: "not_told", because: "The runtime does not have this project open." }]]);

  const operation = "subscribe_finished_pictures";
  const refusal = new RuntimeRefused({ operation, words: "unknown method", byTheOperation: false, refusal: { refusal_code: "operation_not_found", action: operation, runtime_words: "unknown method" } });
  await followedOverAFakeRuntime(true, refusal).run((followed) => followed.follow(finishedPicturesSubjectOf(1, FOLDER, "mix"), tooOld));
  await expect.poll(() => tooOld.sent).toEqual([[FOLDER, "mix", { kind: "not_told", because: THE_RUNTIME_IS_TOO_OLD_TO_MEASURE }]]);
});
