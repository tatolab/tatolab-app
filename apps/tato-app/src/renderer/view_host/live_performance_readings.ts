// Each project's live performance as the host serves it to its views: followed once however many
// views watch it, only while one does and the window is shown. The last minute of it is held for a
// view that starts watching after the others.

import { allThatIsHeldOf, livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD, type LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceReading } from "../../shared/tatolab_backend_contract";
import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import type { StopWatching } from "./studio_view_contract";

/** What the host follows projects' live performance through. */
type LivePerformanceBackend = Pick<TatolabBackend, "followLivePerformance" | "stopFollowingLivePerformance" | "onLivePerformanceMeasured">;

type LivePerformanceListener = (reading: LivePerformanceReading) => void;

/** One project's live performance, and the last minute of it. */
class OneProjectsLivePerformance {
  private readonly listeners = new Set<LivePerformanceListener>();
  private held: LivePerformanceHeld = NO_LIVE_PERFORMANCE_HELD;
  /** What a view that starts watching now is given; `null` before the runtime sent anything. */
  private readingForAnotherView: (() => LivePerformanceReading) | null = null;
  private isFollowed = false;

  constructor(
    private readonly projectFolder: string,
    private readonly backend: LivePerformanceBackend,
  ) {}

  get isWatched(): boolean {
    return this.listeners.size > 0;
  }

  watch(listener: LivePerformanceListener): StopWatching {
    const listenerOfThisWatch: LivePerformanceListener = (reading) => listener(reading);
    this.listeners.add(listenerOfThisWatch);
    if (this.readingForAnotherView !== null) listenerOfThisWatch(this.readingForAnotherView());
    return () => void this.listeners.delete(listenerOfThisWatch);
  }

  /** Follow it while `isToBeFollowed`, letting go of what is held once it is not. */
  setFollowed(isToBeFollowed: boolean): void {
    if (isToBeFollowed === this.isFollowed) return;
    this.isFollowed = isToBeFollowed;
    if (isToBeFollowed) {
      void this.backend.followLivePerformance(this.projectFolder).catch((rejection: unknown) => this.take({ kind: "not_measured", because: describeBackendRejection(rejection) }));
      return;
    }
    this.held = NO_LIVE_PERFORMANCE_HELD;
    this.readingForAnotherView = null;
    void this.backend.stopFollowingLivePerformance(this.projectFolder).catch(() => undefined);
  }

  take(reading: LivePerformanceReading): void {
    if (!this.isFollowed) return;
    if (reading.kind === "measured") {
      // One sent to who followed before is in the order of lists this follower was not sent.
      if (!reading.measured.starts_over && this.held.seconds.length === 0) return;
      this.held = livePerformanceHeldWith(this.held, reading.measured);
      this.readingForAnotherView = () => ({ kind: "measured", measured: allThatIsHeldOf(reading.measured.project_id, this.held) });
    } else this.readingForAnotherView = () => reading;
    for (const listener of [...this.listeners]) listener(reading);
  }
}

/** Every watched project's live performance, followed through `backend`. */
export class LivePerformanceReadings {
  private readonly projectsByFolder = new Map<string, OneProjectsLivePerformance>();
  private isReadingAllowed = true;

  constructor(private readonly backend: LivePerformanceBackend) {
    backend.onLivePerformanceMeasured((projectFolder, reading) => this.projectsByFolder.get(projectFolder)?.take(reading));
  }

  /** Follow them only while the window is shown. */
  setReadingAllowed(isAllowed: boolean): void {
    this.isReadingAllowed = isAllowed;
    for (const project of this.projectsByFolder.values()) this.updateWhetherItIsFollowed(project);
  }

  readonly watchLivePerformance = (projectFolder: string, listener: LivePerformanceListener): StopWatching => {
    const project = this.projectsByFolder.get(projectFolder) ?? new OneProjectsLivePerformance(projectFolder, this.backend);
    this.projectsByFolder.set(projectFolder, project);
    const stopTheListener = project.watch(listener);
    this.updateWhetherItIsFollowed(project);
    return () => {
      stopTheListener();
      this.updateWhetherItIsFollowed(project);
    };
  };

  private updateWhetherItIsFollowed(project: OneProjectsLivePerformance): void {
    project.setFollowed(this.isReadingAllowed && project.isWatched);
  }
}
