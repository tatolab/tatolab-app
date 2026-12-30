// The performance recordings a window follows, pushed by the runtime as `recordings_changed`. Every
// recording is one subject: a push names at most the one that changed, and the window lists them
// all again on it.

import { Effect, Stream } from "effect";
import type { ControlPushesFeed, ControlPushesFollowed } from "./control_pushes_followed_for_the_windows.js";

/** A window that follows the performance recordings: told each time they changed. */
export interface WindowFollowingPerformanceRecordings {
  sendTheWindowThePerformanceRecordingsChanged(): void;
}

/** The performance recordings the app's windows follow, all of them under the one subject `EVERY_PERFORMANCE_RECORDING`. */
export type PerformanceRecordingsFollowedForTheWindows = ControlPushesFollowed<WindowFollowingPerformanceRecordings>;

/** The one subject a window follows the performance recordings under. */
export const EVERY_PERFORMANCE_RECORDING = "every performance recording";

/** The performance recordings as followed on a connection: `subscribe_recording_changes`, and each `recordings_changed`. */
export const PERFORMANCE_RECORDINGS_CHANGED: ControlPushesFeed<null> = {
  subjectAsTheLogNamesIt: "performance recording",
  subscribe: (connection) => connection.call("subscribe_recording_changes", {}).pipe(Effect.asVoid),
  pushes: (connection) => connection.notifications("recordings_changed").pipe(Stream.map(() => ({ subject: EVERY_PERFORMANCE_RECORDING, pushed: null }))),
};

/** Tell `windowFollowing` to list the performance recordings again. */
export function tellTheWindowThePerformanceRecordingsChanged(windowFollowing: WindowFollowingPerformanceRecordings): void {
  windowFollowing.sendTheWindowThePerformanceRecordingsChanged();
}
