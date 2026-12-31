// The last minute of a project as a view shows it, followed while the view shows it and is not paused.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD, type LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import { useEffect, useState } from "react";

/** The last minute of the project in `projectFolder`, or why it is not measured. */
export type LivePerformanceShown = { projectFolder: string } & ({ kind: "measured"; held: LivePerformanceHeld } | { kind: "not_measured"; because: string });

/** How long without another second, which the runtime sends each second a project plays, until it is said that none comes. */
const NO_LONGER_MEASURED_AFTER_MS = 3_000;
const NOTHING_COMES = "No figures are coming. The runtime measures a project while it plays.";

/** Whether `shown` reaches the moment `atMs` of the machine's clock, or never will. */
function reaches(shown: LivePerformanceShown | null, atMs: number): boolean {
  if (shown?.kind !== "measured") return shown !== null;
  return Number(shown.held.seconds.at(-1)?.measured_at_us ?? 0) / 1000 >= atMs;
}

/**
 * The last minute of the project in `projectFolder`, another each second; the last one stays while `isPaused`, when nothing
 * is followed once it reaches `pausedAtMs` of the machine's clock, where that is given, and carrying on begins with the last
 * minute again. `null` before the first.
 */
export function useLivePerformance(connection: Pick<TatoAppViewConnection, "watchLivePerformance">, projectFolder: string | null, isPaused: boolean, pausedAtMs: number | null = null): LivePerformanceShown | null {
  const [shown, setShown] = useState<LivePerformanceShown | null>(null);
  const isFollowed = !isPaused || (pausedAtMs !== null && !reaches(shown, pausedAtMs));
  useEffect(() => {
    if (projectFolder === null || !isFollowed) return;
    // Added to as each reading arrives, as one that is never drawn is still part of the minute.
    let held = NO_LIVE_PERFORMANCE_HELD;
    const notMeasured = (because: string) => {
      clearTimeout(waitsForTheNext);
      setShown({ projectFolder, kind: "not_measured", because });
    };
    const waitForTheNext = () => setTimeout(() => notMeasured(NOTHING_COMES), NO_LONGER_MEASURED_AFTER_MS);
    let waitsForTheNext = waitForTheNext();
    const stopWatching = connection.watchLivePerformance(
      projectFolder,
      (reading) => {
        if (reading.kind === "not_measured") return notMeasured(reading.because);
        clearTimeout(waitsForTheNext);
        waitsForTheNext = waitForTheNext();
        held = livePerformanceHeldWith(held, reading.measured);
        setShown({ projectFolder, kind: "measured", held });
      },
      notMeasured,
    );
    return () => {
      clearTimeout(waitsForTheNext);
      stopWatching();
    };
  }, [connection, projectFolder, isFollowed]);
  return shown?.projectFolder === projectFolder ? shown : null;
}
