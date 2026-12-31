// Paints the time between one node's pictures: a bar for each, the late ones in red under a mark of
// their own, and a dashed line at one tick of the project's clock.

import type { CanvasToPaint } from "../canvas_painting";
import { standsFor, type BarOfAGap, type GapBetweenPictures } from "./gaps_between_pictures";
import { topOfTheScale } from "./node_minute_painting";

/** The room over the bars for the mark of a late one, in points. */
export const ROOM_FOR_THE_MARKS = 8;
/** How many ticks tall the chart is while every gap is that short, and how many at most. */
const TICKS_TALL = { usually: 3, atMost: 6 } as const;
/** How far under the top a bar cut short is broken, in points. */
const BREAK_UNDER_THE_TOP = 5;

/** The time at the top of a chart of `gaps`, on ticks `tickMs` apart, `null` for none; a longer gap is cut short there. */
export function topOfTheGaps(gaps: readonly GapBetweenPictures[], tickMs: number | null): number {
  const longest = gaps.reduce((longestYet, { gapMs }) => Math.max(longestYet, gapMs), 0);
  if (tickMs === null) return topOfTheScale(longest);
  return tickMs * (longest <= tickMs * TICKS_TALL.usually ? TICKS_TALL.usually : TICKS_TALL.atMost);
}

/** What a chart of gaps draws. */
export interface GapsToPaint {
  gaps: readonly GapBetweenPictures[];
  bars: readonly BarOfAGap[];
  topMs: number;
  tickMs: number | null;
  /** The gap chosen and the one pointed at, by their places. */
  chosen: number | null;
  pointedAt: number | null;
}

/** Paints `bars` on `canvas`. */
export function paintTheGaps({ drawing, width, height, colors }: CanvasToPaint, { gaps, bars, topMs, tickMs, chosen, pointedAt }: GapsToPaint): void {
  const tallest = height - ROOM_FOR_THE_MARKS;
  for (const bar of bars) {
    const { place, left, width: barWidth } = bar;
    const gap = gaps[place];
    if (gap === undefined) continue;
    if (standsFor(bar, pointedAt)) {
      drawing.fillStyle = colors.line;
      drawing.fillRect(left - 1.5, 0, barWidth + 3, height);
    }
    const tall = Math.min(gap.gapMs / topMs, 1) * tallest;
    drawing.fillStyle = gap.isLate ? colors.wrong : colors.onTime;
    drawing.fillRect(left, height - tall, barWidth, tall);
    if (gap.gapMs > topMs) drawing.clearRect(left - 1, ROOM_FOR_THE_MARKS + BREAK_UNDER_THE_TOP, barWidth + 2, 2);
    if (!gap.isLate) continue;
    const middle = left + barWidth / 2;
    const foot = height - tall - 2;
    drawing.beginPath();
    drawing.moveTo(middle, foot);
    drawing.lineTo(middle - 3, foot - 5);
    drawing.lineTo(middle + 3, foot - 5);
    drawing.fill();
  }
  const barChosen = bars.find((bar) => standsFor(bar, chosen));
  if (barChosen !== undefined) {
    drawing.strokeStyle = colors.chosen;
    drawing.lineWidth = 1;
    drawing.strokeRect(Math.round(barChosen.left) - 2.5, 0.5, Math.round(barChosen.width) + 5, height - 1);
  }
  if (tickMs === null) return;
  drawing.strokeStyle = colors.quietWords;
  drawing.lineWidth = 1;
  drawing.setLineDash([3, 3]);
  drawing.beginPath();
  const down = Math.round(height - (tickMs / topMs) * tallest) + 0.5;
  drawing.moveTo(0, down);
  drawing.lineTo(width, down);
  drawing.stroke();
  drawing.setLineDash([]);
}
