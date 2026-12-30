// Paints the overview over a recording's timeline: the time between one node's pictures all along the
// recording, the late ones in red, a dashed line at the beat's own, and the stretch the timeline shows.

import type { PerformanceRecordingPictures } from "@tatolab/tato-app-view-sdk/studio_readings";
import { isLate } from "./beat_ticks";
import type { CanvasToPaint } from "./canvas_painting";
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

/** Paints `overview` on `canvas`. */
export function paintTheOverview(canvas: CanvasToPaint, { pictures, tickNs, lastedNs, inView, stretch }: OverviewToPaint): void {
  const { drawing, width, height, colors } = canvas;
  const gaps = longestGapAtEachPoint(pictures, lastedNs, width);
  const tallest = tickNs === null ? Math.max(...gaps, 1) : tickNs * TICKS_TALL;
  gaps.forEach((gap, point) => {
    if (gap === 0) return;
    drawing.fillStyle = isLate(gap, tickNs) ? colors.wrong : colors.onTime;
    const tall = Math.min(gap / tallest, 1) * height;
    drawing.fillRect(point, height - tall, 1, tall);
  });
  if (tickNs !== null) {
    drawing.strokeStyle = colors.quietWords;
    drawing.lineWidth = 1;
    drawing.setLineDash([3, 3]);
    drawing.beginPath();
    const down = Math.round(height * (1 - 1 / TICKS_TALL)) + 0.5;
    drawing.moveTo(0, down);
    drawing.lineTo(width, down);
    drawing.stroke();
    drawing.setLineDash([]);
  }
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
