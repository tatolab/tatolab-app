// Each project's live performance as the host serves it to its views, the last minute of it held for a
// view that starts watching after the others.

import { allThatIsHeldOf, livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD, type LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceReading } from "../../shared/tatolab_backend_contract";
import type { TatolabBackend } from "../backend/tatolab_backend";
import { ReadingsFollowedWhileWatched } from "./readings_followed_while_watched";
import type { StopWatching } from "./studio_view_contract";

/** What the host follows projects' live performance through. */
type LivePerformanceBackend = Pick<TatolabBackend, "followLivePerformance" | "stopFollowingLivePerformance" | "onLivePerformanceMeasured">;

/** What is held of one project: the last minute, or why it is not measured, with that minute for a second that follows. */
type HeldOfAProject = { kind: "measured"; projectId: string; minute: LivePerformanceHeld } | { kind: "not_measured"; because: string; minute: LivePerformanceHeld };

/** What is held once `reading` came; `null` for one sent to who followed before, in the order of lists this follower was not sent. */
function heldWith(held: HeldOfAProject | null, reading: LivePerformanceReading): HeldOfAProject | null {
  const minute = held?.minute ?? NO_LIVE_PERFORMANCE_HELD;
  if (reading.kind === "not_measured") return { ...reading, minute };
  if (!reading.measured.starts_over && minute.seconds.length === 0) return null;
  return { kind: "measured", projectId: reading.measured.project_id, minute: livePerformanceHeldWith(minute, reading.measured) };
}

/** Every watched project's live performance, followed through `backend`. */
export class LivePerformanceReadings {
  private readonly projects: ReadingsFollowedWhileWatched<string, LivePerformanceReading, HeldOfAProject>;

  constructor(backend: LivePerformanceBackend) {
    this.projects = new ReadingsFollowedWhileWatched<string, LivePerformanceReading, HeldOfAProject>((projectFolder) => projectFolder, {
      follow: (projectFolder) => backend.followLivePerformance(projectFolder),
      stopFollowing: (projectFolder) => backend.stopFollowingLivePerformance(projectFolder),
      readingWhenRefused: (because) => ({ kind: "not_measured", because }),
      heldWith,
      readingOfAllHeld: (held) => (held.kind === "measured" ? { kind: "measured", measured: allThatIsHeldOf(held.projectId, held.minute) } : { kind: "not_measured", because: held.because }),
    });
    backend.onLivePerformanceMeasured((projectFolder, reading) => this.projects.take(projectFolder, reading));
  }

  /** Follow them only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.projects.setReadingAllowed(isAllowed);
  }

  readonly watchLivePerformance = (projectFolder: string, listener: (reading: LivePerformanceReading) => void): StopWatching => this.projects.watch(projectFolder, listener);
}
