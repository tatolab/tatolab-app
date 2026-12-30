// Which block of a timeline is chosen next: by the keys, from the one chosen now to the one before or
// after it on its lane, or to the nearest one on the lane above or below. What is not in the stretch
// drawn is looked for in the whole recording, where blocks close together are drawn as one, and then
// read by itself, so no block is passed over.

import { blockAt, endOfTheBlock, firstBlockEndingFrom, firstPlaceWhere, laneDrawn, stretchByLane, type LaneOfBlocks, type StretchByLane, type WhatIsDrawn } from "./recorded_lanes";
import { wordsOfTheBlock } from "./recorded_words";
import type { StretchInView } from "./stretch_in_view";
import { PIXELS_OF_THE_WHOLE_RECORDING } from "./stretch_reading";
import type { ChosenBlock } from "./timeline_painting";
import type { LaneOfTheTimeline } from "./timeline_rows";
import type { KindOfARecordedRow, PerformanceRecordingBlockAsked, PerformanceRecordingStretch, PerformanceRecordingStretchAsked, RowOfARecording } from "@tatolab/tato-app-view-sdk/studio_readings";

/** A block found: its lane, its place in the lane's arrays, and what those were drawn from. */
export interface FoundBlock {
  lane: LaneOfTheTimeline;
  blocks: LaneOfBlocks;
  place: number;
  drawn: WhatIsDrawn;
}

/** `found` as a timeline names the block chosen. */
export function chosenAs(found: FoundBlock, tickNs: number | null): ChosenBlock {
  const { lane, drawn, place } = found;
  const asked = whatIsAskedOf(found);
  return {
    rowKey: lane.row.key,
    depth: lane.depth,
    began_after_ns: beganOf(found),
    ended_after_ns: endOf(found),
    words: wordsOfTheBlock(drawn, lane.row, place, tickNs),
    asked,
    is_known_by_itself: asked !== null && asked.from_ns === asked.to_ns,
  };
}

const KINDS_OF_BLOCKS_WITH_NOTHING_MORE_TO_READ: readonly KindOfARecordedRow[] = ["markers", "edits", "log_lines", "events_lost"];

/** Whether the runtime has more to say of the blocks of the row `row` of `rows` than the timeline shows. */
export function hasMoreToRead(rows: readonly RowOfARecording[], row: number): boolean {
  const kind = rows[row]?.kind;
  return kind !== undefined && !KINDS_OF_BLOCKS_WITH_NOTHING_MORE_TO_READ.includes(kind);
}

/** What the runtime is asked of `found`: of several drawn as one, the longest, and not one that begins where they end. */
function whatIsAskedOf(found: FoundBlock): PerformanceRecordingBlockAsked | null {
  const { row, depth } = found.lane;
  const { rows, blocks } = found.drawn.held.stretch;
  if (row.recordedRow === null || !hasMoreToRead(rows, row.recordedRow)) return null;
  const from = beganOf(found);
  return { row: row.recordedRow, depth, from_ns: from, to_ns: (blocks.stands_for[found.place] ?? 1) > 1 ? Math.max(endOf(found) - 1, from) : from };
}

function beganOf({ blocks, place }: FoundBlock): number {
  return blocks.began_after_ns[place] ?? 0;
}

function endOf({ blocks, place }: FoundBlock): number {
  return endOfTheBlock(blocks, place);
}

function laneOfTheChosen(lanes: readonly LaneOfTheTimeline[], chosen: ChosenBlock): number {
  return lanes.findIndex(({ row, depth }) => row.key === chosen.rowKey && depth === chosen.depth);
}

function found(drawn: WhatIsDrawn, lane: LaneOfTheTimeline, placeIn: (blocks: LaneOfBlocks) => number | null): FoundBlock | null {
  const blocks = laneDrawn(drawn, lane.row.recordedRow, lane.depth);
  const place = placeIn(blocks);
  return place === null || place < blocks.first || place >= blocks.end ? null : { lane, blocks, place, drawn };
}

/** The first block of `lane` that began after `atNs`. */
function firstAfter(drawn: WhatIsDrawn, lane: LaneOfTheTimeline, atNs: number): FoundBlock | null {
  return found(drawn, lane, (blocks) => firstPlaceWhere(blocks, (place) => (blocks.began_after_ns[place] ?? 0) > atNs));
}

/** The last block of `lane` that began before `atNs`. */
function lastBefore(drawn: WhatIsDrawn, lane: LaneOfTheTimeline, atNs: number): FoundBlock | null {
  return found(drawn, lane, (blocks) => firstPlaceWhere(blocks, (place) => (blocks.began_after_ns[place] ?? 0) >= atNs) - 1);
}

/** The block `chosen` names, or the one of its lane that holds its moment now that the stretch was read again; `null` when it is in none drawn. */
export function findTheChosen(drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], chosen: ChosenBlock | null): FoundBlock | null {
  const lane = chosen === null ? undefined : lanes[laneOfTheChosen(lanes, chosen)];
  if (chosen === null || lane === undefined) return null;
  const last = found(drawn, lane, (blocks) => firstPlaceWhere(blocks, (place) => (blocks.began_after_ns[place] ?? 0) > chosen.began_after_ns) - 1);
  return last !== null && (beganOf(last) === chosen.began_after_ns || endOf(last) > chosen.began_after_ns) ? last : null;
}

/** The block `down` points down the timeline at `atNs`, or the nearest on that lane within `reachNs`. */
export function findUnderThePointer(drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], laneHeight: number, down: number, atNs: number, reachNs: number): FoundBlock | null {
  const lane = lanes.find(({ top }) => down >= top && down < top + laneHeight);
  return lane === undefined ? null : found(drawn, lane, (blocks) => blockAt(blocks, atNs, reachNs));
}

/** Where the block `found` begins or ends, whichever is nearer to `atNs`; `atNs` itself when neither is within `reachNs`, or nothing was found. */
export function edgeNear(found: FoundBlock | null, atNs: number, reachNs: number): number {
  if (found === null) return atNs;
  const [began, ended] = [beganOf(found), endOf(found)];
  const nearer = Math.abs(began - atNs) <= Math.abs(ended - atNs) ? began : ended;
  return Math.abs(nearer - atNs) <= reachNs ? nearer : atNs;
}

/** The keys that choose a block. */
const KEYS_THAT_CHOOSE = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"] as const;
export type KeyThatChooses = (typeof KEYS_THAT_CHOOSE)[number];

export function keyThatChooses(key: string): KeyThatChooses | null {
  return KEYS_THAT_CHOOSE.find((one) => one === key) ?? null;
}

/** What the keys choose from. */
export interface BlocksToChooseFrom {
  drawn: WhatIsDrawn;
  /** Whether `drawn` is as fine as the window shows. */
  isFineEnough: boolean;
  /** How much of the recording a pixel of the window is. */
  nsOfAPixel: number;
  whole: StretchByLane;
  lanes: readonly LaneOfTheTimeline[];
  inView: StretchInView;
  /** Reads one more stretch of the recording; `null` when it is refused. */
  read: (stretch: PerformanceRecordingStretchAsked) => Promise<PerformanceRecordingStretch | null>;
}

/** Finds the blocks beside a moment on one lane. */
class BlocksBesideAMoment {
  private readonly whole: WhatIsDrawn;
  private readonly lastedNs: number;
  /** Blocks drawn as one in the whole recording began within one of its pixels, and each is thinner than one. */
  private readonly reachNs: number;

  constructor(
    private readonly from: BlocksToChooseFrom,
    private readonly lane: LaneOfTheTimeline,
  ) {
    this.whole = { ...from.drawn, held: from.whole };
    this.lastedNs = from.whole.stretch.recording_lasted_ns;
    this.reachNs = (2 * this.lastedNs) / PIXELS_OF_THE_WHOLE_RECORDING;
  }

  /** The stretch drawn when `atNs` is on it and it is fine enough to choose from; the newest picture is drawn all along the recording. */
  private stretchHeldAt(atNs: number): StretchInView | null {
    if (this.lane.row.recordedRow === null) return { from_ns: 0, to_ns: this.lastedNs };
    const { from_ns, to_ns } = this.from.drawn.held.stretch;
    return this.from.isFineEnough && atNs >= from_ns && atNs <= to_ns ? { from_ns, to_ns } : null;
  }

  private async read(fromNs: number, toNs: number): Promise<WhatIsDrawn | null> {
    const from_ns = Math.max(Math.floor(fromNs), 0);
    const to_ns = Math.min(Math.ceil(toNs), Math.ceil(this.lastedNs));
    const read = await this.from.read({ from_ns, to_ns, pixels: Math.max(Math.ceil((to_ns - from_ns) / this.from.nsOfAPixel), 1) });
    return read === null ? null : { ...this.from.drawn, held: stretchByLane(read) };
  }

  /** The first block that began after `atNs`. */
  async after(atNs: number): Promise<FoundBlock | null> {
    const held = this.stretchHeldAt(atNs);
    const here = held === null ? null : firstAfter(this.from.drawn, this.lane, atNs);
    if (here !== null) return here;
    let searchFrom = held === null ? atNs : held.to_ns;
    while (searchFrom < this.lastedNs) {
      const next = found(this.whole, this.lane, (blocks) => firstBlockEndingFrom(blocks, searchFrom + 1));
      if (next === null) return null;
      if (standsForOne(next) && beganOf(next) > atNs) return next;
      const readFrom = Math.max(beganOf(next), searchFrom);
      const read = await this.read(readFrom, readFrom + this.reachNs);
      const first = read === null ? null : firstAfter(read, this.lane, atNs);
      if (read === null || first !== null) return first;
      searchFrom = readFrom + this.reachNs;
    }
    return null;
  }

  /** The last block that began before `atNs`. */
  async before(atNs: number): Promise<FoundBlock | null> {
    const held = this.stretchHeldAt(atNs);
    const here = held === null ? null : lastBefore(this.from.drawn, this.lane, atNs);
    if (here !== null) return here;
    let searchTo = held === null ? atNs : held.from_ns;
    while (searchTo > 0) {
      const previous = lastBefore(this.whole, this.lane, searchTo);
      if (previous === null) return null;
      if (standsForOne(previous)) return previous;
      const readTo = Math.min(endOf(previous), searchTo);
      const read = await this.read(readTo - this.reachNs, readTo);
      const last = read === null ? null : lastBefore(read, this.lane, atNs);
      if (read === null || last !== null) return last;
      searchTo = readTo - this.reachNs;
    }
    return null;
  }

  /** The block nearest to `atNs`. */
  async nearest(atNs: number): Promise<FoundBlock | null> {
    const here = this.stretchHeldAt(atNs) === null ? null : found(this.from.drawn, this.lane, (blocks) => blockAt(blocks, atNs, Number.POSITIVE_INFINITY));
    if (here !== null) return here;
    const inTheWhole = found(this.whole, this.lane, (blocks) => blockAt(blocks, atNs, Number.POSITIVE_INFINITY));
    if (inTheWhole === null || standsForOne(inTheWhole)) return inTheWhole;
    return beganOf(inTheWhole) > atNs ? this.after(atNs) : ((await this.before(atNs)) ?? this.after(atNs));
  }
}

function standsForOne({ lane, drawn, place }: FoundBlock): boolean {
  return lane.row.recordedRow === null || drawn.held.stretch.blocks.stands_for[place] === 1;
}

/**
 * The block `key` chooses, from `chosen`: Left and Right the one before and after it, Up and Down the nearest on the
 * lane above and below, Home and End its lane's first and last. With none chosen, the first one in view.
 */
export async function blockTheKeyChooses(key: KeyThatChooses, from: BlocksToChooseFrom, chosen: ChosenBlock | null): Promise<FoundBlock | null> {
  const { drawn, isFineEnough, lanes, inView } = from;
  const laneIndex = chosen === null ? -1 : laneOfTheChosen(lanes, chosen);
  const lane = lanes[laneIndex];
  if (chosen === null || lane === undefined) {
    for (const each of lanes) {
      const first = found(drawn, each, (blocks) => firstBlockEndingFrom(blocks, inView.from_ns));
      if (first !== null && beganOf(first) < inView.to_ns) return first;
    }
    return null;
  }
  const drawnNow = isFineEnough ? findTheChosen(drawn, lanes, chosen) : null;
  const at = drawnNow === null ? chosen.began_after_ns : beganOf(drawnNow);
  const besideOn = (one: LaneOfTheTimeline): BlocksBesideAMoment => new BlocksBesideAMoment(from, one);
  switch (key) {
    case "Home":
      return besideOn(lane).after(-1);
    case "End":
      return besideOn(lane).before(Number.POSITIVE_INFINITY);
    case "ArrowLeft":
      return besideOn(lane).before(at);
    case "ArrowRight":
      return besideOn(lane).after(at);
    case "ArrowUp":
    case "ArrowDown": {
      const next = lanes[laneIndex + (key === "ArrowUp" ? -1 : 1)];
      return next === undefined ? null : besideOn(next).nearest(at);
    }
  }
}
