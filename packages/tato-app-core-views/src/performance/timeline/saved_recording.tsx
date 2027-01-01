import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { PerformanceRecordingPictures, SavedRecordingOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useRef, useState } from "react";
import { stretchByLane, type StretchByLane } from "./recorded_lanes";
import { RecordingTimeline } from "./recording_timeline";
import { PIXELS_OF_THE_WHOLE_RECORDING } from "./stretch_reading";

/** What has been read of a saved recording so far. */
type SavedRecordingRead = { kind: "reading" } | { kind: "not_read"; because: string } | { kind: "read"; whole: StretchByLane; pictures: PerformanceRecordingPictures };

/** A saved recording: its timeline once it is read, or why it cannot be. */
export function SavedRecording({ connection, recording, listed }: { connection: TatoAppViewConnection; recording: string; listed: SavedRecordingOnTheWire }) {
  const [read, setRead] = useState<SavedRecordingRead>({ kind: "reading" });
  const picturesLastAskedOf = useRef<number | null>(null);
  const [picturesRefusal, setPicturesRefusal] = useState<string | null>(null);
  useEffect(() => {
    let isStillAsked = true;
    const readTheWhole = async (): Promise<SavedRecordingRead> => {
      const [stretch, pictures] = await Promise.all([
        connection.readAStretchOfAPerformanceRecording(recording, { from_ns: 0, to_ns: null, pixels: PIXELS_OF_THE_WHOLE_RECORDING }),
        connection.readThePicturesOfAPerformanceRecording(recording, null),
      ]);
      if (stretch.kind === "not_read") return stretch;
      if (pictures.kind === "not_read") return pictures;
      return { kind: "read", whole: stretchByLane(stretch.read), pictures: pictures.read };
    };
    void readTheWhole().then((answer) => isStillAsked && setRead(answer));
    return () => {
      isStillAsked = false;
    };
  }, [connection, recording]);
  if (read.kind === "reading") return <WaitingState title="Reading the recording" data-recording-state="reading" />;
  if (read.kind === "not_read") return <WaitingState isFailure title="The recording can't be read" explanation={read.because} data-recording-state="not_read" />;
  const readThePicturesOf = async (row: number) => {
    picturesLastAskedOf.current = row;
    const pictures = await connection.readThePicturesOfAPerformanceRecording(recording, row);
    if (picturesLastAskedOf.current !== row) return;
    setPicturesRefusal(pictures.kind === "not_read" ? pictures.because : null);
    if (pictures.kind === "read") setRead({ ...read, pictures: pictures.read });
  };
  return (
    <>
      {picturesRefusal !== null && <RefusalLine layout="bar" tone="failure" lead="Its pictures weren't read:" words={picturesRefusal} data-recording-pictures-refusal="" />}
      <RecordingTimeline connection={connection} recording={recording} listed={listed} whole={read.whole} pictures={read.pictures} onPicturesOf={(row) => void readThePicturesOf(row)} />
    </>
  );
}
