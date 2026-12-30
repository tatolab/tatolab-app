// What a performance recording holds, as a view draws it: arrays of numbers, one place in each for a
// block, a stretch of a line, a picture or a tick. Times are nanoseconds after the recording began.

import type { KindOfARecordedRow, RowOfARecording, WhatARecordedTickCountsOnTheWire } from "@tatolab/runtime-client/contract";

export type { KindOfARecordedRow, RowOfARecording, WhatARecordedTickCountsOnTheWire };

/** Set in a block's `marks` when it ended by raising. */
export const MARK_OF_A_BLOCK_THAT_RAISED = 1;
/** Set in a block's `marks` when its process died in it. */
export const MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED = 2;
/** Set in a block's `marks` when it is a point, at a moment and taking no time. */
export const MARK_OF_A_POINT = 4;

/** The blocks and points on a stretch of a recording, by row, then depth, then time. */
export type RecordedBlocks = {
  count: number;
  began_after_ns: Float64Array;
  lasted_ns: Float64Array;
  /** Not a number for a block on no tick. */
  tick: Float64Array;
  /** The index in the stretch's `rows` of the block's row. */
  row: Uint32Array;
  /** The index in the stretch's `names` of the block's name. */
  name: Uint32Array;
  /** How many blocks it is; one of several has the name and tick of the longest. */
  stands_for: Uint32Array;
  /** How many messages were passed over or lost at it, or, on an `events_lost` row, how many events were lost in it. */
  messages: Uint32Array;
  beat_epoch: Uint32Array;
  /** How many blocks of its row it is inside of. */
  depth: Uint16Array;
  /** What `tick` counts: 0 nothing, 1 the project's beat, 2 its steps, 3 the node's own interval. */
  tick_counts: Uint8Array;
  /** The `MARK_OF_A_…` numbers of what holds of it, added together. */
  marks: Uint8Array;
};

/** The numbers on a stretch of a recording, by row, then time; each stands until the next of its row, and a row's first may be from before the stretch. */
export type RecordedLines = {
  count: number;
  after_ns: Float64Array;
  lowest: Float64Array;
  highest: Float64Array;
  last: Float64Array;
  row: Uint32Array;
  /** How many numbers it is. */
  stands_for: Uint32Array;
};

/** Which part of a performance recording a view draws, and how many pixels wide: blocks thinner than one come as one. */
export type PerformanceRecordingStretchAsked = { from_ns: number; to_ns: number | null; pixels: number };

/** What is on a stretch of a performance recording, with every row of the recording, as the runtime's `read_recording_stretch` answers it. */
export type PerformanceRecordingStretch = {
  recording_lasted_ns: number;
  from_ns: number;
  to_ns: number;
  rows: RowOfARecording[];
  names: string[];
  blocks: RecordedBlocks;
  lines: RecordedLines;
};

/** When one node of a performance recording finished each picture, and when each tick of the project's beat, or step of it, began, as the runtime's `read_recording_pictures` answers it. */
export type PerformanceRecordingPictures = {
  /** The index of the node's row in a stretch's `rows`; `null` when no node ran. */
  row: number | null;
  picture_count: number;
  finished_after_ns: Float64Array;
  /** Not a number for a picture on no tick. */
  picture_tick: Float64Array;
  /** What `picture_tick` counts, as a block's `tick_counts` does. */
  picture_tick_counts: Uint8Array;
  tick_count: number;
  tick_began_after_ns: Float64Array;
  tick: Float64Array;
};

/** Which block of a performance recording a view asks of: the longest on `row`, inside of `depth` others, that began from `from_ns` to `to_ns`, both the same for one known alone. */
export type PerformanceRecordingBlockAsked = { row: number; depth: number; from_ns: number; to_ns: number };

/** The blocks of one row of a performance recording that ran while another block did: how long together and how many, and the one that did for the longest. */
export type RanAtTheSameTime = {
  /** The index of their row in the stretch's `rows`. */
  row: number;
  overlap_ns: number;
  block_count: number;
  name: string;
  began_after_ns: number;
  lasted_ns: number;
};

/** One block of a performance recording beside every other of its name on its row, and what ran while it did, as the runtime's `read_recorded_block` answers it. */
export type PerformanceRecordingBlock = {
  name: string;
  began_after_ns: number;
  lasted_ns: number;
  /** The tick it was on and what that counts; `null` for a block on none. */
  tick: { index: number; counts: WhatARecordedTickCountsOnTheWire } | null;
  /** How long after the first run on its tick it began; `null` when that is not known. */
  began_after_its_tick_ns: number | null;
  /** The processor time its thread spent in it; `null` where that was not measured. */
  processor_time_ns: number | null;
  median_lasted_ns: number;
  /** Every block of its name on its row, itself too, by when it began. */
  of_its_name: { count: number; began_after_ns: Float64Array; lasted_ns: Float64Array; depth: Uint16Array };
  /** What ran while it did, by row, the row that did for the longest first. */
  running_at_the_same_time: RanAtTheSameTime[];
};

/** What was read of a performance recording, or why not, in Studio's or the runtime's words. */
export type PerformanceRecordingReading<What> = { kind: "read"; read: What } | { kind: "not_read"; because: string };
