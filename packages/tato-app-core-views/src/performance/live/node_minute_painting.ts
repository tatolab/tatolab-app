// Figures of a node in each second of the last minute as lines, broken where a second has none.

import type { CanvasToPaint } from "../canvas_painting";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";

/** The room a line leaves over and under it, so its highest and its lowest are drawn whole, in points. */
const ROOM_FOR_THE_LINE = 1.5;

/** Milliseconds a chart may end at, so its scale is a figure a person reads at a glance. */
const TOPS_OF_A_TEN = [1, 2, 3, 5, 10];

/** The top of a chart whose highest figure is `highestMs`: the least of 1, 2, 3 and 5 of a power of ten that holds it. */
export function topOfTheScale(highestMs: number): number {
  if (highestMs <= 0) return 1;
  const ten = 10 ** Math.floor(Math.log10(highestMs));
  // A tenth is not exact in binary, so the product is taken to the one figure it has.
  return Number(((TOPS_OF_A_TEN.find((top) => top * ten >= highestMs) ?? 10) * ten).toPrecision(1));
}

/** Paints each of `lines` from 0 at the foot to `topMs`, a dot for a second with none beside it, the second `secondPointedAt` marked. */
export function paintTheLines({ drawing, width, height, colors }: CanvasToPaint, lines: readonly { figures: Float64Array; color: string }[], topMs: number, secondPointedAt: number | null = null): void {
  const step = width / SECONDS_OF_THE_MINUTE;
  if (secondPointedAt !== null) {
    drawing.fillStyle = colors.line;
    drawing.fillRect(secondPointedAt * step, 0, step, height);
  }
  const across = (second: number) => (second + 0.5) * step;
  const down = (ms: number) => height - ROOM_FOR_THE_LINE - (Math.min(ms, topMs) / topMs) * (height - 2 * ROOM_FOR_THE_LINE);
  drawing.lineWidth = 1.5;
  drawing.lineJoin = "round";
  for (const { figures, color } of lines) {
    drawing.strokeStyle = color;
    drawing.fillStyle = color;
    drawing.beginPath();
    let isTheLineBegun = false;
    for (let second = 0; second < SECONDS_OF_THE_MINUTE; second += 1) {
      const ms = figures[second] ?? Number.NaN;
      if (Number.isNaN(ms)) {
        isTheLineBegun = false;
        continue;
      }
      if (isTheLineBegun) drawing.lineTo(across(second), down(ms));
      else drawing.moveTo(across(second), down(ms));
      if (!isTheLineBegun && Number.isNaN(figures[second + 1] ?? Number.NaN)) drawing.fillRect(across(second) - 0.75, down(ms) - 0.75, 1.5, 1.5);
      isTheLineBegun = true;
    }
    drawing.stroke();
  }
}
