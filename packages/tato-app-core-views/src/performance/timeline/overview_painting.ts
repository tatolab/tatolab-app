// Paints the overview over a recording's timeline: the time between one node's pictures all along the
// recording, the late ones in red, a dashed line at the beat's own, and the stretch the timeline shows.

import type { PerformanceRecordingPictures } from "@tatolab/tato-app-view-sdk/studio_readings";
import { isLate } from "./beat_ticks";
import type { CanvasToPaint } from "../canvas_painting";
import type { StretchInView } from "./stretch_in_view";
import { paintTheStretch } from "./timeline_painting";

/** How many times the time between ticks the overview is tall. */
const TICKS_TALL = 3;
/** The narrowest the box around the stretch shown is drawn, so it can be found. */
const NARROWEST_BOX = 8;

export interface OverviewToPaint {
  pictures: PerformanceRecordingPictures;
  tickNs: number | null;
  lastedNs: number;
  inView: StretchInView;
  /** The stretch chosen. */
  stretch: StretchInView | null;
}

/** The longest gap between two pictures that ends on each point across, `width` points standing for `lastedNs`. */
export function longestGapAtEachPoint(pictures: PerformanceRecordingPictures, lastedNs: number, width: number): Float64Array {
  const gaps = new Float64Array(Math.max(Math.ceil(width), 1));
  for (let place = 1; place < pictures.picture_count; place += 1) {
    const from = pictures.finished_after_ns[place - 1] ?? 0;
    const to = pictures.finished_after_ns[place] ?? 0;
    const last = Math.min(Math.floor((to / lastedNs) * width), gaps.length - 1);
    const first = Math.min(Math.floor((from / lastedNs) * width) + 1, last);
    for (let point = first; point <= last; point += 1) gaps[point] = Math.max(gaps[point] ?? 0, to - from);
  }
  return gaps;
}

/** The time between pictures to paint: `lastedNs` of a recording across, and `tallestNs` between two of its pictures up. */
export interface GapsToPaint {
  pictures: PerformanceRecordingPictures;
  tickNs: number | null;
  lastedNs: number;
  tallestNs: number;
}

/** How long a time between pictures reaches the top, on ticks `tickNs` apart; the longest of `pictures` on none. */
export function tallestGapDrawn(pictures: PerformanceRecordingPictures, tickNs: number | null): number {
  return tickNs === null ? pictures.finished_after_ns.reduce((longest, at, place, all) => Math.max(longest, at - (all[place - 1] ?? at)), 1) : tickNs * TICKS_TALL;
}

/** Paints the time between pictures on `canvas`, the late ones in red, and a dashed line at the time between ticks. */
export function paintTheGapsBetweenPictures({ drawing, width, height, colors }: CanvasToPaint, { pictures, tickNs, lastedNs, tallestNs }: GapsToPaint): void {
  const gaps = longestGapAtEachPoint(pictures, lastedNs, width);
  gaps.forEach((gap, point) => {
    if (gap === 0) return;
    drawing.fillStyle = isLate(gap, tickNs) ? colors.wrong : colors.onTime;
    const tall = Math.min(gap / tallestNs, 1) * height;
    drawing.fillRect(point, height - tall, 1, tall);
  });
  if (tickNs !== null) {
    drawing.strokeStyle = colors.quietWords;
    drawing.lineWidth = 1;
    drawing.setLineDash([3, 3]);
    drawing.beginPath();
    const down = Math.round(height * (1 - tickNs / tallestNs)) + 0.5;
    drawing.moveTo(0, down);
    drawing.lineTo(width, down);
    drawing.stroke();
    drawing.setLineDash([]);
  }
}

/** Paints `overview` on `canvas`. */
export function paintTheOverview(canvas: CanvasToPaint, { pictures, tickNs, lastedNs, inView, stretch }: OverviewToPaint): void {
  const { drawing, width, height, colors } = canvas;
  paintTheGapsBetweenPictures(canvas, { pictures, tickNs, lastedNs, tallestNs: tallestGapDrawn(pictures, tickNs) });
  if (stretch !== null) paintTheStretch(canvas, (stretch.from_ns / lastedNs) * width, (stretch.to_ns / lastedNs) * width);
  const from = (inView.from_ns / lastedNs) * width;
  const boxWidth = Math.max(((inView.to_ns - inView.from_ns) / lastedNs) * width, NARROWEST_BOX);
  const left = Math.min(Math.max(from, 0), width - boxWidth);
  drawing.strokeStyle = colors.chosen;
  drawing.lineWidth = 2;
  drawing.beginPath();
  drawing.roundRect(left + 1, 1, boxWidth - 2, height - 2, 3);
  drawing.stroke();
}
