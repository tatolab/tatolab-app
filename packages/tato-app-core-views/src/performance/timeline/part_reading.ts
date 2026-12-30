// Reads what a part of a recording holds: what its time went to, or the lines of the project's log.

import type { PerformanceRecordingPart, PerformanceRecordingReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";

/** What was read of a part of a recording, and which part. */
interface PartRead<What> {
  part: PerformanceRecordingPart;
  reading: PerformanceRecordingReading<What>;
}

export interface PartReadSoFar<What> {
  /** What was last read, which may still be of the part shown before; `null` until the first is. */
  reading: PerformanceRecordingReading<What> | null;
  isOfThePart: boolean;
}

/** What `read` answers for `part`, asked while `isShown`; read once for as long as the part stays the same. */
export function usePartRead<What>(read: (part: PerformanceRecordingPart) => Promise<PerformanceRecordingReading<What>>, part: PerformanceRecordingPart, isShown: boolean): PartReadSoFar<What> {
  const [last, setLast] = useState<PartRead<What> | null>(null);
  const isOfThePart = last?.part === part;
  useEffect(() => {
    if (!isShown || isOfThePart) return;
    let isStillAsked = true;
    void read(part).then((reading) => isStillAsked && setLast({ part, reading }));
    return () => {
      isStillAsked = false;
    };
  }, [read, part, isShown, isOfThePart]);
  return { reading: last?.reading ?? null, isOfThePart };
}
