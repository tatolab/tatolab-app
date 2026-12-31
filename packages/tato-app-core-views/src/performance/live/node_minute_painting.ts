// Figures of a node or a wire over the last minute or hour as lines, broken where there are none.

import type { CanvasToPaint } from "../canvas_painting";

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

/** What the foot of a chart stands for and where its lines are broken, beside where there is no figure. */
interface HowTheLinesAreDrawn {
  bottom?: number;
  isBrokenAfter?: (place: number) => boolean;
}

/** Where `figure` is down a chart `height` tall that goes from `bottom` to `top`, one past either end at that end. */
export function downTheChart(figure: number, height: number, top: number, bottom = 0): number {
  const share = (Math.min(Math.max(figure, bottom), top) - bottom) / (top - bottom);
  return height - ROOM_FOR_THE_LINE - share * (height - 2 * ROOM_FOR_THE_LINE);
}

/** Paints each of `lines`, a figure at every place across, up to `top`, a dot for one with none beside it, the place `pointedAt` marked. */
export function paintTheLines({ drawing, width, height, colors }: CanvasToPaint, lines: readonly { figures: Float64Array; color: string }[], top: number, pointedAt: number | null = null, { bottom = 0, isBrokenAfter = () => false }: HowTheLinesAreDrawn = {}): void {
  const stepOf = (figures: Float64Array) => width / figures.length;
  const [first] = lines;
  if (pointedAt !== null && first !== undefined) {
    drawing.fillStyle = colors.line;
    drawing.fillRect(pointedAt * stepOf(first.figures), 0, Math.max(stepOf(first.figures), 1), height);
  }
  drawing.lineWidth = 1.5;
  drawing.lineJoin = "round";
  for (const { figures, color } of lines) {
    const across = (place: number) => (place + 0.5) * stepOf(figures);
    const isNone = (place: number) => Number.isNaN(figures[place] ?? Number.NaN);
    drawing.strokeStyle = color;
    drawing.fillStyle = color;
    drawing.beginPath();
    let isTheLineBegun = false;
    for (const [place, figure] of figures.entries()) {
      if (Number.isNaN(figure)) {
        isTheLineBegun = false;
        continue;
      }
      const down = downTheChart(figure, height, top, bottom);
      if (isTheLineBegun) drawing.lineTo(across(place), down);
      else drawing.moveTo(across(place), down);
      const endsHere = isBrokenAfter(place) || isNone(place + 1);
      if (!isTheLineBegun && endsHere) drawing.fillRect(across(place) - 0.75, down - 0.75, 1.5, 1.5);
      isTheLineBegun = !endsHere;
    }
    drawing.stroke();
  }
}
