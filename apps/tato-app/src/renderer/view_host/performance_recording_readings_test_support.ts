// What a test's host answers of a performance recording.

import type { PerformanceRecordingPictures, PerformanceRecordingStretch } from "@tatolab/tato-app-view-sdk/studio_readings";

/** A stretch from `fromNs` of a recording with nothing on it but its project's row. */
export function anEmptyStretchFrom(fromNs: number): PerformanceRecordingStretch {
  return {
    recording_lasted_ns: 100,
    from_ns: fromNs,
    to_ns: 100,
    rows: [{ name: "Virtual set", kind: "project" }],
    names: [],
    blocks: {
      count: 0,
      began_after_ns: new Float64Array(),
      lasted_ns: new Float64Array(),
      tick: new Float64Array(),
      row: new Uint32Array(),
      name: new Uint32Array(),
      stands_for: new Uint32Array(),
      messages: new Uint32Array(),
      beat_epoch: new Uint32Array(),
      depth: new Uint16Array(),
      tick_counts: new Uint8Array(),
      marks: new Uint8Array(),
    },
    lines: { count: 0, after_ns: new Float64Array(), lowest: new Float64Array(), highest: new Float64Array(), last: new Float64Array(), row: new Uint32Array(), stands_for: new Uint32Array() },
  };
}

/** One picture the node of `row` finished, on one tick. */
export function aPictureOfTheRow(row: number | null): PerformanceRecordingPictures {
  return { row, picture_count: 1, finished_after_ns: Float64Array.of(16), picture_tick: Float64Array.of(7), picture_tick_counts: Uint8Array.of(1), tick_count: 1, tick_began_after_ns: Float64Array.of(2), tick: Float64Array.of(7) };
}
