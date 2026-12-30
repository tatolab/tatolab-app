// Which block of a timeline is chosen next: by the keys, from the one chosen now to the one before or
// after it on its lane, or to the nearest one on the lane above or below.

import { blockAt, firstPlaceWhere, laneDrawn, type LaneOfBlocks, type WhatIsDrawn } from "./recorded_lanes";
import type { StretchInView } from "./stretch_in_view";
import type { ChosenBlock } from "./timeline_painting";
import type { LaneOfTheTimeline } from "./timeline_rows";

/** A block found: its lane, its place in the lane's arrays, and what those were drawn from. */
export interface FoundBlock {
  lane: LaneOfTheTimeline;
  blocks: LaneOfBlocks;
  place: number;
  drawn: WhatIsDrawn;
}

/** `found` as a timeline names the block chosen. */
export function chosenAs({ lane, blocks, place }: FoundBlock): ChosenBlock {
  return { rowKey: lane.row.key, depth: lane.depth, began_after_ns: blocks.began_after_ns[place] ?? 0 };
}

function laneOfTheChosen(lanes: readonly LaneOfTheTimeline[], chosen: ChosenBlock): number {
  return lanes.findIndex(({ row, depth }) => row.key === chosen.rowKey && depth === chosen.depth);
}

function found(drawn: WhatIsDrawn, lane: LaneOfTheTimeline, placeIn: (blocks: LaneOfBlocks) => number | null): FoundBlock | null {
  const blocks = laneDrawn(drawn, lane.row.recordedRow, lane.depth);
  const place = placeIn(blocks);
  return place === null || place < blocks.first || place >= blocks.end ? null : { lane, blocks, place, drawn };
}

function firstFrom(blocks: LaneOfBlocks, atNs: number): number {
  return firstPlaceWhere(blocks, (place) => (blocks.began_after_ns[place] ?? 0) >= atNs);
}

/** The block `chosen` names, or the one of its lane that holds its moment now that the stretch was read again; `null` when it is in none drawn. */
export function findTheChosen(drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], chosen: ChosenBlock | null): FoundBlock | null {
  const lane = chosen === null ? undefined : lanes[laneOfTheChosen(lanes, chosen)];
  if (chosen === null || lane === undefined) return null;
  return found(drawn, lane, (blocks) => {
    const place = firstFrom(blocks, chosen.began_after_ns);
    return place < blocks.end && blocks.began_after_ns[place] === chosen.began_after_ns ? place : blockAt(blocks, chosen.began_after_ns, 0);
  });
}

/** The block `down` points down the timeline at `atNs`, or the nearest on that lane within `reachNs`. */
export function findUnderThePointer(drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], laneHeight: number, down: number, atNs: number, reachNs: number): FoundBlock | null {
  const lane = lanes.find(({ top }) => down >= top && down < top + laneHeight);
  return lane === undefined ? null : found(drawn, lane, (blocks) => blockAt(blocks, atNs, reachNs));
}

/** The keys that choose a block. */
const KEYS_THAT_CHOOSE = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"] as const;
export type KeyThatChooses = (typeof KEYS_THAT_CHOOSE)[number];

export function keyThatChooses(key: string): KeyThatChooses | null {
  return KEYS_THAT_CHOOSE.find((one) => one === key) ?? null;
}

/**
 * The block `key` chooses, from `chosen`: Left and Right the one before and after it, Up and Down the nearest on the
 * lane above and below, Home and End its lane's first and last. With none chosen, the first one in view. What is not
 * in `drawn`, a stretch, is looked for in `whole`, the whole recording.
 */
export function blockTheKeyChooses(key: KeyThatChooses, drawn: WhatIsDrawn, whole: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], chosen: ChosenBlock | null, inView: StretchInView): FoundBlock | null {
  const laneIndex = chosen === null ? -1 : laneOfTheChosen(lanes, chosen);
  const lane = lanes[laneIndex];
  if (chosen === null || lane === undefined) {
    for (const each of lanes) {
      const first = found(drawn, each, (blocks) => firstFrom(blocks, inView.from_ns));
      if (first !== null && (first.blocks.began_after_ns[first.place] ?? 0) < inView.to_ns) return first;
    }
    return null;
  }
  const at = chosen.began_after_ns;
  switch (key) {
    case "Home":
      return found(whole, lane, (blocks) => blocks.first);
    case "End":
      return found(whole, lane, (blocks) => blocks.end - 1);
    case "ArrowLeft":
      return found(drawn, lane, (blocks) => firstFrom(blocks, at) - 1) ?? found(whole, lane, (blocks) => firstFrom(blocks, at) - 1);
    case "ArrowRight": {
      const after = (blocks: LaneOfBlocks): number => firstPlaceWhere(blocks, (place) => (blocks.began_after_ns[place] ?? 0) > at);
      return found(drawn, lane, after) ?? found(whole, lane, after);
    }
    case "ArrowUp":
    case "ArrowDown": {
      const step = key === "ArrowUp" ? -1 : 1;
      for (let index = laneIndex + step; index >= 0 && index < lanes.length; index += step) {
        const next = lanes[index];
        const nearest = next === undefined ? null : found(drawn, next, (blocks) => blockAt(blocks, at, Number.POSITIVE_INFINITY));
        if (nearest !== null) return nearest;
      }
      return null;
    }
  }
}
