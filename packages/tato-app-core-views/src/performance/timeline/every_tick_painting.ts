// Paints how long each block of one name took all along a recording, one spike for each, so an odd one
// stands out, with a dashed line at the median and the chosen one marked.

import type { PerformanceRecordingBlock } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { CanvasToPaint } from "./canvas_painting";

/** The room above the tallest spike, which the chosen one's mark is in. */
const ROOM_ABOVE = 8;
/** How far to each side a press still finds a spike, in points. */
const PRESS_REACH = 4;
/** How wide and tall the mark over the chosen spike is. */
const MARK_WIDE = 7;
const MARK_TALL = 5;

/** The longest any block of the name took. */
export function longestOfItsName({ of_its_name }: PerformanceRecordingBlock): number {
  return of_its_name.lasted_ns.reduce((longest, lasted) => Math.max(longest, lasted), 0);
}

/** The place of the longest block that began on each point across, `width` points standing for `lastedNs`; -1 for none. */
function longestAtEachPoint({ of_its_name }: PerformanceRecordingBlock, lastedNs: number, width: number): Int32Array {
  const places = new Int32Array(Math.max(Math.ceil(width), 1)).fill(-1);
  for (let place = 0; place < of_its_name.count; place += 1) {
    const point = Math.min(Math.floor(((of_its_name.began_after_ns[place] ?? 0) / lastedNs) * width), places.length - 1);
    const held = places[point] ?? -1;
    if (held === -1 || (of_its_name.lasted_ns[place] ?? 0) > (of_its_name.lasted_ns[held] ?? 0)) places[point] = place;
  }
  return places;
}

/** The place among those of its name of the longest block that began near `across` points of `width`; `null` when none did. */
export function placeOfTheSpikeAt(block: PerformanceRecordingBlock, lastedNs: number, width: number, across: number): number | null {
  const { lasted_ns } = block.of_its_name;
  const near = [...longestAtEachPoint(block, lastedNs, width).subarray(Math.max(Math.floor(across) - PRESS_REACH, 0), Math.floor(across) + PRESS_REACH + 1)].filter((place) => place !== -1);
  if (near.length === 0) return null;
  return near.reduce((one, other) => ((lasted_ns[other] ?? 0) > (lasted_ns[one] ?? 0) ? other : one));
}

/** Paints every block of the name of `block` of a recording `lastedNs` long on `canvas`. */
export function paintEveryOfItsName({ drawing, width, height, colors }: CanvasToPaint, block: PerformanceRecordingBlock, lastedNs: number): void {
  const longest = Math.max(longestOfItsName(block), 1);
  const heightOf = (lasted: number) => Math.max((lasted / longest) * (height - ROOM_ABOVE - 1), 1);
  drawing.fillStyle = colors.onTime;
  longestAtEachPoint(block, lastedNs, width).forEach((place, point) => {
    if (place === -1) return;
    const tall = heightOf(block.of_its_name.lasted_ns[place] ?? 0);
    drawing.fillRect(point, height - 1 - tall, 1, tall);
  });
  drawing.fillStyle = colors.tickLine;
  drawing.fillRect(0, height - 1, width, 1);
  drawing.strokeStyle = colors.quietWords;
  drawing.lineWidth = 1;
  drawing.setLineDash([3, 3]);
  drawing.beginPath();
  const median = Math.round(height - 1 - heightOf(block.median_lasted_ns)) + 0.5;
  drawing.moveTo(0, median);
  drawing.lineTo(width, median);
  drawing.stroke();
  drawing.setLineDash([]);
  const across = Math.min(Math.floor((block.began_after_ns / lastedNs) * width), width - 1);
  const top = height - 1 - heightOf(block.lasted_ns);
  drawing.fillStyle = colors.chosen;
  drawing.fillRect(across, top, 2, height - 1 - top);
  drawing.beginPath();
  drawing.moveTo(across + 1 - MARK_WIDE / 2, top - MARK_TALL - 2);
  drawing.lineTo(across + 1 + MARK_WIDE / 2, top - MARK_TALL - 2);
  drawing.lineTo(across + 1, top - 2);
  drawing.closePath();
  drawing.fill();
}
