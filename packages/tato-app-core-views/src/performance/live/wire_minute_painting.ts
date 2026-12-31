// What became of a wire's messages in each second of the last minute, a bar a second: read from the
// foot up, then passed over, then dropped, all as high as the busiest second of that wire.

import type { CanvasToPaint } from "../canvas_painting";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";
import { rateOf, type FiguresOfAWire } from "./wires_of_the_minute";

/** The least a second's drops are drawn, in points, so one in a hundred still shows. */
const LEAST_DROPPED_HEIGHT = 2;

/** The messages a wire's busiest second of the minute came to, read, passed over and dropped together; 0 in a minute with none. */
export function mostInASecond(figures: FiguresOfAWire): number {
  let most = 0;
  for (let second = 0; second < SECONDS_OF_THE_MINUTE; second += 1) most = Math.max(most, (rateOf(figures, "read", second) ?? 0) + (rateOf(figures, "passed_over", second) ?? 0) + (rateOf(figures, "dropped", second) ?? 0));
  return most;
}

/** The narrowest a second is, in points, for a gap to show between two bars. */
const LEAST_SECOND_WIDTH_WITH_A_GAP = 3;

/** Paints the minute of `figures`, nothing in a second with no rate, a gap between bars where they are wide enough for one; the bar of `secondPointedAt` is lined. */
export function paintTheMinute({ drawing, width, height, colors }: CanvasToPaint, figures: FiguresOfAWire, secondPointedAt: number | null = null): void {
  const most = mostInASecond(figures);
  const step = width / SECONDS_OF_THE_MINUTE;
  const gap = step < LEAST_SECOND_WIDTH_WITH_A_GAP ? 0 : Math.min(2, step / 4);
  if (secondPointedAt !== null) {
    drawing.fillStyle = colors.line;
    drawing.fillRect(secondPointedAt * step, 0, step, height);
  }
  if (most === 0) return;
  for (let second = 0; second < SECONDS_OF_THE_MINUTE; second += 1) {
    const [read, passedOver, dropped] = [rateOf(figures, "read", second) ?? 0, rateOf(figures, "passed_over", second) ?? 0, rateOf(figures, "dropped", second) ?? 0];
    const left = second * step;
    const wide = step - gap;
    const scale = height / most;
    const droppedHigh = dropped === 0 ? 0 : Math.max(dropped * scale, LEAST_DROPPED_HEIGHT);
    // Drops drawn higher than they are take the room from under them, never past the top.
    const top = Math.max(height - (read + passedOver) * scale, droppedHigh);
    drawing.fillStyle = colors.read;
    drawing.fillRect(left, Math.max(top, height - read * scale), wide, height - Math.max(top, height - read * scale));
    drawing.fillStyle = colors.passedOver;
    drawing.fillRect(left, top, wide, Math.max(0, height - read * scale - top));
    drawing.fillStyle = colors.dropped;
    drawing.fillRect(left, top - droppedHigh, wide, droppedHigh);
  }
}
