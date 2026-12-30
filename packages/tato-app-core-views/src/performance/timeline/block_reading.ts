// Reads the block chosen on a recording's timeline: its facts, every other of its name, and what ran
// while it did.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PerformanceRecordingBlock, PerformanceRecordingBlockAsked, PerformanceRecordingReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useRef, useState } from "react";

/** What was read of a block, and which was asked for. */
export interface BlockRead {
  asked: PerformanceRecordingBlockAsked;
  reading: PerformanceRecordingReading<PerformanceRecordingBlock>;
}

/** The one block `block` is, asked for by itself. */
export function askedByItself({ row, depth }: PerformanceRecordingBlockAsked, beganAfterNs: number): PerformanceRecordingBlockAsked {
  return { row, depth, from_ns: beganAfterNs, to_ns: beganAfterNs };
}

function isOneAnswerFor(read: BlockRead | null, asked: PerformanceRecordingBlockAsked): boolean {
  if (read === null || read.reading.kind === "not_read") return false;
  const { began_after_ns: began } = read.reading.read;
  return read.asked.row === asked.row && read.asked.depth === asked.depth && asked.from_ns === began && asked.to_ns === began;
}

/** The block of `read` when it is the one `asked` names, not one chosen before it; `null` until it is read. */
export function blockReadFor(read: BlockRead | null, asked: PerformanceRecordingBlockAsked | null): PerformanceRecordingBlock | null {
  if (read === null || asked === null || read.reading.kind === "not_read" || read.asked.row !== asked.row || read.asked.depth !== asked.depth) return null;
  const { read: block } = read.reading;
  return block.began_after_ns >= asked.from_ns && block.began_after_ns <= asked.to_ns ? block : null;
}

/**
 * The block `asked` of `recording`; the one read before stays until it is read, and `null` is until the first is.
 * `onFoundAmongSeveral` hears the block found for an `asked` that several began in.
 */
export function useBlockRead(
  connection: TatoAppViewConnection,
  recording: string,
  asked: PerformanceRecordingBlockAsked | null,
  onFoundAmongSeveral: (asked: PerformanceRecordingBlockAsked, block: PerformanceRecordingBlock) => void,
): BlockRead | null {
  const [read, setRead] = useState<BlockRead | null>(null);
  const lastRead = useRef<BlockRead | null>(null);
  const tellFound = useRef(onFoundAmongSeveral);
  useEffect(() => {
    tellFound.current = onFoundAmongSeveral;
  });
  useEffect(() => {
    if (asked === null || isOneAnswerFor(lastRead.current, asked)) return;
    let isStillAsked = true;
    void connection.readABlockOfAPerformanceRecording(recording, asked).then((reading) => {
      if (!isStillAsked) return;
      lastRead.current = { asked, reading };
      setRead(lastRead.current);
      if (reading.kind === "read" && asked.from_ns !== asked.to_ns) tellFound.current(asked, reading.read);
    });
    return () => {
      isStillAsked = false;
    };
  }, [connection, recording, asked]);
  return read;
}
