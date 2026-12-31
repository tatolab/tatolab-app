// Reads two performance recordings beside each other, and the pictures of the node compared in each.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PerformanceRecordingsCompared, PicturesOfANodeTogether } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useState } from "react";
import type { PicturesOfEachSide } from "./recordings_compared";

/** What has been read of the two recordings compared so far. */
export type RecordingsComparedReading = { kind: "reading" } | { kind: "not_read"; because: string } | { kind: "read"; compared: PerformanceRecordingsCompared; pictures: PicturesOfEachSide };

/** The two recordings compared, by their ids. */
export type RecordingsToCompare = readonly [a: string, b: string];

async function readTheTwo(connection: TatoAppViewConnection, [a, b]: RecordingsToCompare): Promise<RecordingsComparedReading> {
  const comparing = await connection.compareTwoPerformanceRecordings(a, b);
  if (comparing.kind === "not_read") return comparing;
  const picturesOf = async (recording: string, together: PicturesOfANodeTogether | null) => (together === null ? null : connection.readThePicturesOfAPerformanceRecording(recording, together.row));
  const [ofA, ofB] = await Promise.all([picturesOf(a, comparing.read.pictures.a), picturesOf(b, comparing.read.pictures.b)]);
  if (ofA?.kind === "not_read") return ofA;
  if (ofB?.kind === "not_read") return ofB;
  return { kind: "read", compared: comparing.read, pictures: { a: ofA?.read ?? null, b: ofB?.read ?? null } };
}

/** What is read of the recordings `toCompare`, each two of them once for as long as they stay the same ones; `null` for none. */
export function useRecordingsCompared(connection: TatoAppViewConnection, toCompare: RecordingsToCompare | null): RecordingsComparedReading | null {
  const [last, setLast] = useState<{ toCompare: RecordingsToCompare; reading: RecordingsComparedReading } | null>(null);
  useEffect(() => {
    if (toCompare === null) return;
    let isStillAsked = true;
    void readTheTwo(connection, toCompare).then((reading) => isStillAsked && setLast({ toCompare, reading }));
    return () => {
      isStillAsked = false;
    };
  }, [connection, toCompare]);
  if (toCompare === null) return null;
  return last?.toCompare === toCompare ? last.reading : { kind: "reading" };
}
