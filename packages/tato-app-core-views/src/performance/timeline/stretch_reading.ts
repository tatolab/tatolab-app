// Reads the stretch of a recording a timeline draws: the whole of it once, then, zoomed in, the stretch
// in view with as much on each side of it, so moving and zooming draw from what is already held.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { useEffect, useRef, useState } from "react";
import { stretchByLane, type StretchByLane } from "./recorded_lanes";
import { lengthOfTheStretch, type StretchInView } from "./stretch_in_view";

/** How many pixels wide the whole recording is read, which is finer than most windows show it. */
export const PIXELS_OF_THE_WHOLE_RECORDING = 2_000;
/** How many of the stretch in view are read, it being in their middle. */
const STRETCHES_READ_AT_ONCE = 3;
/** How much coarser than the window what is held may be before the stretch is read again. */
const COARSEST_DRAWN = 1.5;

interface StretchHeld {
  byLane: StretchByLane;
  nsOfAPixel: number;
}

/** Whether `held` has all of `inView`, fine enough for a pixel to be `nsOfAPixel`. */
function shows(held: StretchHeld, inView: StretchInView, nsOfAPixel: number): boolean {
  const { from_ns, to_ns, recording_lasted_ns } = held.byLane.stretch;
  return from_ns <= inView.from_ns && to_ns >= Math.min(inView.to_ns, recording_lasted_ns) && held.nsOfAPixel <= nsOfAPixel * COARSEST_DRAWN;
}

/** The stretch to read for `inView`, drawn `width` pixels wide. */
function stretchToRead(inView: StretchInView, width: number, lastedNs: number): { from_ns: number; to_ns: number; pixels: number } {
  const margin = (lengthOfTheStretch(inView) * (STRETCHES_READ_AT_ONCE - 1)) / 2;
  const from = Math.max(Math.floor(inView.from_ns - margin), 0);
  const to = Math.min(Math.ceil(inView.to_ns + margin), Math.ceil(lastedNs));
  return { from_ns: from, to_ns: to, pixels: Math.max(Math.round(((to - from) / lengthOfTheStretch(inView)) * width), 1) };
}

/** The stretch of `recording` to draw for `inView`, `width` points wide: the finest held that has all of it. Until a finer one is read, `whole` is drawn; `refusal` says why one was not. */
export function useStretchToDraw(connection: TatoAppViewConnection, recording: string, whole: StretchByLane, inView: StretchInView, width: number): { drawn: StretchByLane; refusal: string | null } {
  const [detail, setDetail] = useState<StretchHeld | null>(null);
  const [refused, setRefused] = useState<{ inView: StretchInView; because: string } | null>(null);
  const isReading = useRef(false);
  const lastedNs = whole.stretch.recording_lasted_ns;
  const wholeHeld: StretchHeld = { byLane: whole, nsOfAPixel: lastedNs / PIXELS_OF_THE_WHOLE_RECORDING };
  const pixels = width * (window.devicePixelRatio || 1);
  const nsOfAPixel = pixels === 0 ? Number.POSITIVE_INFINITY : lengthOfTheStretch(inView) / pixels;
  const isFineEnough = shows(wholeHeld, inView, nsOfAPixel) || (detail !== null && shows(detail, inView, nsOfAPixel));
  useEffect(() => {
    if (isFineEnough || isReading.current || refused?.inView === inView) return;
    const asked = stretchToRead(inView, pixels, lastedNs);
    isReading.current = true;
    void connection.readAStretchOfAPerformanceRecording(recording, asked).then((reading) => {
      isReading.current = false;
      if (reading.kind === "not_read") {
        setRefused({ inView, because: reading.because });
        return;
      }
      setRefused(null);
      setDetail({ byLane: stretchByLane(reading.read), nsOfAPixel: (asked.to_ns - asked.from_ns) / asked.pixels });
    });
  }, [connection, recording, isFineEnough, refused, detail, inView, pixels, lastedNs]);
  const hasAllOfIt = detail !== null && shows(detail, inView, Number.POSITIVE_INFINITY);
  const isTheFiner = detail !== null && detail.nsOfAPixel < wholeHeld.nsOfAPixel;
  return { drawn: hasAllOfIt && isTheFiner ? detail.byLane : whole, refusal: refused?.because ?? null };
}
