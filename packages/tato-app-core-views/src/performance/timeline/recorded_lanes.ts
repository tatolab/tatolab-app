// The blocks and numbers of a stretch found by the lane they are drawn on: a row of the recording
// and, for blocks, how many others they are inside of.

import type { PerformanceRecordingPictures, PerformanceRecordingStretch } from "@tatolab/tato-app-view-sdk/studio_readings";

/** Where a lane's blocks or numbers are in a stretch's arrays: from `first` up to, and not at, `end`. */
export interface PlacesInTheArrays {
  first: number;
  end: number;
}

/** A stretch with its lanes found. */
export interface StretchByLane {
  stretch: PerformanceRecordingStretch;
  /** For each row with blocks, those inside of no other, then those inside of one, and so on. */
  blocksOfEachRow: ReadonlyMap<number, readonly PlacesInTheArrays[]>;
  numbersOfEachRow: ReadonlyMap<number, PlacesInTheArrays>;
}

const NO_PLACES: PlacesInTheArrays = { first: 0, end: 0 };

/** `stretch` with its lanes found, its arrays being in the order of their rows. */
export function stretchByLane(stretch: PerformanceRecordingStretch): StretchByLane {
  const { blocks, lines } = stretch;
  const blocksOfEachRow = new Map<number, PlacesInTheArrays[]>();
  for (let place = 0; place < blocks.count; place += 1) {
    const row = blocks.row[place] ?? 0;
    const depth = blocks.depth[place] ?? 0;
    const lanes = blocksOfEachRow.get(row) ?? [];
    while (lanes.length <= depth) lanes.push({ first: place, end: place });
    const lane = lanes[depth];
    if (lane !== undefined) lane.end = place + 1;
    blocksOfEachRow.set(row, lanes);
  }
  const numbersOfEachRow = new Map<number, PlacesInTheArrays>();
  for (let place = 0; place < lines.count; place += 1) {
    const row = lines.row[place] ?? 0;
    const numbers = numbersOfEachRow.get(row);
    if (numbers === undefined) numbersOfEachRow.set(row, { first: place, end: place + 1 });
    else numbers.end = place + 1;
  }
  return { stretch, blocksOfEachRow, numbersOfEachRow };
}

/** The places of the blocks of `row` that are inside of `depth` others. */
function laneOf(byLane: StretchByLane, row: number, depth: number): PlacesInTheArrays {
  return byLane.blocksOfEachRow.get(row)?.[depth] ?? NO_PLACES;
}

/** The first of `places` at which `isReached` holds, their end when it does at none; once it holds it does at every later one. */
export function firstPlaceWhere({ first, end }: PlacesInTheArrays, isReached: (place: number) => boolean): number {
  let [notReached, reached] = [first, end];
  while (notReached < reached) {
    const middle = (notReached + reached) >> 1;
    if (isReached(middle)) reached = middle;
    else notReached = middle + 1;
  }
  return reached;
}

/** One lane's blocks: arrays of when each began and how long it lasted, and which places of them are the lane's. */
export interface LaneOfBlocks extends PlacesInTheArrays {
  began_after_ns: Float64Array;
  lasted_ns: Float64Array;
}

export function endOfTheBlock(lane: LaneOfBlocks, place: number): number {
  return (lane.began_after_ns[place] ?? 0) + (lane.lasted_ns[place] ?? 0);
}

/** The place of the first block of `lane` that ends at `atNs` or later, the lane's end for none. */
export function firstBlockEndingFrom(lane: LaneOfBlocks, atNs: number): number {
  return firstPlaceWhere(lane, (place) => endOfTheBlock(lane, place) >= atNs);
}

/** The place of the block of `lane` that `atNs` is in, or the nearest one within `reachNs` of it; `null` for none. */
export function blockAt(lane: LaneOfBlocks, atNs: number, reachNs: number): number | null {
  const next = firstBlockEndingFrom(lane, atNs);
  let nearest: number | null = null;
  let nearestIsAway = reachNs;
  for (const place of [next, next - 1]) {
    if (place < lane.first || place >= lane.end) continue;
    const away = Math.max((lane.began_after_ns[place] ?? 0) - atNs, atNs - endOfTheBlock(lane, place), 0);
    if (away > nearestIsAway || (nearest !== null && away === nearestIsAway)) continue;
    [nearest, nearestIsAway] = [place, away];
  }
  return nearest;
}

/** The newest picture as a lane of blocks: each picture for as long as no later one had finished, the last until the recording ended. */
export function laneOfTheNewestPicture(pictures: PerformanceRecordingPictures, recordingLastedNs: number): LaneOfBlocks {
  const { finished_after_ns: began, picture_count: count } = pictures;
  const lasted = Float64Array.from({ length: count }, (_none, place) => Math.max((place + 1 < count ? (began[place + 1] ?? 0) : recordingLastedNs) - (began[place] ?? 0), 0));
  return { first: 0, end: count, began_after_ns: began, lasted_ns: lasted };
}

/** What a timeline draws its blocks from: a stretch of the recording, and the newest picture all along it. */
export interface WhatIsDrawn {
  held: StretchByLane;
  newestPicture: LaneOfBlocks;
  pictures: PerformanceRecordingPictures;
}

/** The lane `depth` down the row whose recorded row is `recordedRow`, that of the newest picture for `null`. */
export function laneDrawn({ held, newestPicture }: WhatIsDrawn, recordedRow: number | null, depth: number): LaneOfBlocks {
  if (recordedRow === null) return newestPicture;
  const { began_after_ns, lasted_ns } = held.stretch.blocks;
  return { ...laneOf(held, recordedRow, depth), began_after_ns, lasted_ns };
}
