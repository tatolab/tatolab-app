// A small recording made up for the timeline's tests: one node, its steps, a step inside of one, its
// pictures on a beat of 10 ms, a value it reported, a marker, and a stretch where events were lost.

import type { PerformanceRecordingPictures, PerformanceRecordingStretch, RowOfARecording } from "@tatolab/tato-app-view-sdk/studio_readings";
import { MARK_OF_A_BLOCK_THAT_RAISED, MARK_OF_A_POINT } from "@tatolab/tato-app-view-sdk/studio_readings";

export const MS = 1_000_000;
export const LASTED_NS = 100 * MS;

const ROWS: RowOfARecording[] = [
  { name: "Virtual set", kind: "project" },
  { name: "Scene Render", kind: "node", under: 0 },
  { name: "passes", kind: "graphics_passes", under: 1 },
  { name: "steps", kind: "blocks", under: 1 },
  { name: "instances", kind: "value", under: 1 },
  { name: "of the project", kind: "moments_of_the_project", under: 0 },
  { name: "markers", kind: "markers", under: 5 },
  { name: "events lost", kind: "events_lost", under: 5 },
];
const NAMES = ["Scene Render", "render", "upload", "Before the cue", "events lost"];

type BlockMadeUp = { row: number; depth?: number; began: number; lasted: number; name: number; tick?: number; marks?: number; messages?: number };

const BLOCKS: BlockMadeUp[] = [
  ...Array.from({ length: 10 }, (_none, tick): BlockMadeUp => ({ row: 1, began: tick * 10, lasted: 4, name: 0, tick: tick + 500 })),
  { row: 3, began: 1, lasted: 2, name: 1, tick: 500 },
  { row: 3, began: 31, lasted: 2, name: 1, tick: 503, marks: MARK_OF_A_BLOCK_THAT_RAISED },
  { row: 3, depth: 1, began: 31.5, lasted: 1, name: 2, tick: 503 },
  { row: 6, began: 45, lasted: 0, name: 3, marks: MARK_OF_A_POINT },
  { row: 7, began: 60, lasted: 10, name: 4, messages: 1_200 },
];

/** The recording made up, from `fromNs` to `toNs`, whatever is on it. */
export function recordingMadeUp(fromNs = 0, toNs = LASTED_NS): PerformanceRecordingStretch {
  const numbers = (of: (block: BlockMadeUp) => number): number[] => BLOCKS.map(of);
  return {
    recording_lasted_ns: LASTED_NS,
    from_ns: fromNs,
    to_ns: toNs,
    rows: ROWS,
    names: NAMES,
    blocks: {
      count: BLOCKS.length,
      began_after_ns: Float64Array.from(numbers((block) => block.began * MS)),
      lasted_ns: Float64Array.from(numbers((block) => block.lasted * MS)),
      tick: Float64Array.from(numbers((block) => block.tick ?? Number.NaN)),
      row: Uint32Array.from(numbers((block) => block.row)),
      name: Uint32Array.from(numbers((block) => block.name)),
      stands_for: Uint32Array.from(numbers(() => 1)),
      messages: Uint32Array.from(numbers((block) => block.messages ?? 0)),
      beat_epoch: Uint32Array.from(numbers(() => 0)),
      depth: Uint16Array.from(numbers((block) => block.depth ?? 0)),
      tick_counts: Uint8Array.from(numbers((block) => (block.tick === undefined ? 0 : 1))),
      marks: Uint8Array.from(numbers((block) => block.marks ?? 0)),
    },
    lines: {
      count: 2,
      after_ns: Float64Array.from([5 * MS, 50 * MS]),
      lowest: Float64Array.from([2, 7]),
      highest: Float64Array.from([2, 7]),
      last: Float64Array.from([2, 7]),
      row: Uint32Array.from([4, 4]),
      stands_for: Uint32Array.from([1, 1]),
    },
  };
}

/** Its node's pictures: one finished 6 ms into each tick, but for tick 503, which finished none. */
export function picturesMadeUp(): PerformanceRecordingPictures {
  const ticks = Array.from({ length: 10 }, (_none, tick) => tick);
  const finishing = ticks.filter((tick) => tick !== 3);
  return {
    row: 1,
    picture_count: finishing.length,
    finished_after_ns: Float64Array.from(finishing, (tick) => (tick * 10 + 6) * MS),
    picture_tick: Float64Array.from(finishing, (tick) => tick + 500),
    picture_tick_counts: Uint8Array.from(finishing, () => 1),
    tick_count: ticks.length,
    tick_began_after_ns: Float64Array.from(ticks, (tick) => tick * 10 * MS),
    tick: Float64Array.from(ticks, (tick) => tick + 500),
  };
}
