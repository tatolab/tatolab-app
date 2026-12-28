import type { PointInTheView } from "./editor_view_report";

/** How many pixels of the view wide the band along a gizmo's line is that takes a press. */
const PRESSED_BAND_PIXELS = 10;

/** Points as an SVG line holds them. */
export const pointsText = (line: readonly PointInTheView[]) => line.map((point) => `${point.x},${point.y}`).join(" ");

/** The part of a gizmo a press reaches: a band along each of its `lines` and nothing between them, so that the object seen through it can still be pressed. */
export function LinesPressed({ lines }: { lines: readonly (readonly PointInTheView[])[] }) {
  return lines.map((line, index) => (
    <polyline key={index} data-scene-gizmo-pressed-line="" points={pointsText(line)} fill="none" strokeOpacity={0} stroke="var(--studio-viewer)" strokeWidth={PRESSED_BAND_PIXELS} vectorEffect="non-scaling-stroke" pointerEvents="stroke" />
  ));
}
