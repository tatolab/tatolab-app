// Reads what a part of a recording holds: what its time went to, or the lines of the project's log; or the late pictures of one of its nodes.

import type { PerformanceRecordingReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";

/** What was read of a part of a recording, and which part. */
interface PartRead<Part, What> {
  part: Part;
  reading: PerformanceRecordingReading<What>;
}

/** What `read` answers for `part`, `null` until it has; asked while `isShown`, and once for as long as the part stays the same. */
export function usePartRead<Part, What>(read: (part: Part) => Promise<PerformanceRecordingReading<What>>, part: Part, isShown: boolean): PerformanceRecordingReading<What> | null {
  const [last, setLast] = useState<PartRead<Part, What> | null>(null);
  const isOfThePart = last !== null && last.part === part;
  useEffect(() => {
    if (!isShown || isOfThePart) return;
    let isStillAsked = true;
    void read(part).then((reading) => isStillAsked && setLast({ part, reading }));
    return () => {
      isStillAsked = false;
    };
  }, [read, part, isShown, isOfThePart]);
  return isOfThePart ? last.reading : null;
}
