// Reads the block chosen on a recording's timeline: its facts, every other of its name, and what ran
// while it did.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PerformanceRecordingBlock, PerformanceRecordingBlockAsked, PerformanceRecordingReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";

/** The block `asked` of `recording`; the one read before stays until it is read, and `null` is until the first is. */
export function useBlockRead(connection: TatoAppViewConnection, recording: string, asked: PerformanceRecordingBlockAsked): PerformanceRecordingReading<PerformanceRecordingBlock> | null {
  const [reading, setReading] = useState<PerformanceRecordingReading<PerformanceRecordingBlock> | null>(null);
  const { row, depth, from_ns, to_ns } = asked;
  useEffect(() => {
    let isStillAsked = true;
    void connection.readABlockOfAPerformanceRecording(recording, { row, depth, from_ns, to_ns }).then((answer) => isStillAsked && setReading(answer));
    return () => {
      isStillAsked = false;
    };
  }, [connection, recording, row, depth, from_ns, to_ns]);
  return reading;
}
