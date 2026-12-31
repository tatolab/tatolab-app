// The last minute of a project as a view shows it, followed while the view shows it and is not paused.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD, type LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import { useEffect, useState } from "react";

/** The last minute of the project in `projectFolder`, or why it is not measured. */
export type LivePerformanceShown = { projectFolder: string } & ({ kind: "measured"; held: LivePerformanceHeld } | { kind: "not_measured"; because: string });

/** The last minute of the project in `projectFolder`, another each second; the last one stays while `isPaused`, when nothing is followed, and carrying on begins with the last minute again. `null` before the first. */
export function useLivePerformance(connection: TatoAppViewConnection, projectFolder: string | null, isPaused: boolean): LivePerformanceShown | null {
  const [shown, setShown] = useState<LivePerformanceShown | null>(null);
  useEffect(() => {
    if (projectFolder === null || isPaused) return;
    // Added to as each reading arrives, as one that is never drawn is still part of the minute.
    let held = NO_LIVE_PERFORMANCE_HELD;
    const notMeasured = (because: string) => setShown({ projectFolder, kind: "not_measured", because });
    return connection.watchLivePerformance(
      projectFolder,
      (reading) => {
        if (reading.kind === "not_measured") return notMeasured(reading.because);
        held = livePerformanceHeldWith(held, reading.measured);
        setShown({ projectFolder, kind: "measured", held });
      },
      notMeasured,
    );
  }, [connection, projectFolder, isPaused]);
  return shown?.projectFolder === projectFolder ? shown : null;
}
