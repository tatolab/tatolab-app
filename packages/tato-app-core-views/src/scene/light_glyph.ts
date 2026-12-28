// The lines the Scene view draws where a light is, since a light has no surface of its own to see: a shape for
// its kind, the same size on screen however far it is and turned as the light is, with a line the way it shines.

import { pointInTheView, worldLengthOfAPixelAt, type EditorViewReported, type LightKind, type LightSeen, type PointInTheView } from "./editor_view_report";
import { added, lengthOf, normalized, scaledBy, type Vector } from "./vectors";

/** How many pixels of the view one unit of a glyph's shape is long. */
export const LIGHT_GLYPH_PIXELS = 24;
const CIRCLE_POINTS = 24;

type Line = readonly Vector[];

/** A circle about the light's own Z, `radius` across from its middle at `z`, or the arc of it from `from` to `to` turns. */
function circle(radius: number, z = 0, from = 0, to = 1): Line {
  return Array.from({ length: CIRCLE_POINTS + 1 }, (_, index): Vector => {
    const angle = (from + ((to - from) * index) / CIRCLE_POINTS) * 2 * Math.PI;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, z];
  });
}

/** `line` with its axes taken in the order `x`, `y`, `z` name them. */
function turnedOnto(line: Line, [x, y, z]: readonly [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2]): Line {
  return line.map((point): Vector => [point[x], point[y], point[z]]);
}

/** A line the way the light shines, along its own −Z, from `from` to `to` units off, with a head on it. */
function arrow(from: number, to: number): Line[] {
  return [
    [[0, 0, -from], [0, 0, -to]],
    [[-0.35, 0, -to + 0.6], [0, 0, -to], [0.35, 0, -to + 0.6]],
    [[0, -0.35, -to + 0.6], [0, 0, -to], [0, 0.35, -to + 0.6]],
  ];
}

const AROUND: readonly Vector[] = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]];
const EACH_WAY: readonly Vector[] = [...AROUND, [0, 0, 1], [0, 0, -1]];

/** Each kind's lines in the light's own axes: one that shines every way, a point or a dome, has no line for a direction. */
const SHAPES: Readonly<Record<LightKind, readonly Line[]>> = {
  distant: [circle(0.6), ...AROUND.map((way): Line => [scaledBy(way, 0.6), added(scaledBy(way, 0.6), [0, 0, -1.6])]), ...arrow(0, 3.2)],
  sphere: [circle(0.6), turnedOnto(circle(0.6), [0, 2, 1]), turnedOnto(circle(0.6), [2, 0, 1]), ...EACH_WAY.map((way): Line => [scaledBy(way, 0.95), scaledBy(way, 1.4)])],
  spot: [circle(0.9, -1.8), ...AROUND.map((way): Line => [[0, 0, 0], added(scaledBy(way, 0.9), [0, 0, -1.8])]), ...arrow(0, 3.2)],
  rect: [[[-1, -0.7, 0], [1, -0.7, 0], [1, 0.7, 0], [-1, 0.7, 0], [-1, -0.7, 0]], ...arrow(0, 2.4)],
  disk: [circle(0.9), ...arrow(0, 2.4)],
  dome: [turnedOnto(circle(1.1), [0, 2, 1]), circle(1.1, 0, 0, 0.5), turnedOnto(circle(1.1, 0, 0, 0.5), [2, 1, 0])],
};

/** A light as the view draws it: where it is, and its shape's lines. */
export interface LightGlyphDrawn {
  readonly at: PointInTheView;
  readonly lines: readonly (readonly PointInTheView[])[];
}

const WORLD_AXES: LightSeen["axes"] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** The glyph of `light` in the editor view `reported`; `null` for a light at or behind the camera. */
export function lightGlyphDrawn(reported: EditorViewReported, light: Pick<LightSeen, "kind" | "pivot" | "axes">): LightGlyphDrawn | null {
  const at = pointInTheView(reported, light.pivot);
  const pixel = worldLengthOfAPixelAt(reported, light.pivot);
  if (at === null || pixel === null) return null;
  const unit = pixel * LIGHT_GLYPH_PIXELS;
  const along = (axis: 0 | 1 | 2) => scaledBy(lengthOf(light.axes[axis]) > 0 ? normalized(light.axes[axis]) : WORLD_AXES[axis], unit);
  const [x, y, z] = [along(0), along(1), along(2)];
  const placed = (point: Vector) => added(light.pivot, added(scaledBy(x, point[0]), added(scaledBy(y, point[1]), scaledBy(z, point[2]))));
  return { at, lines: SHAPES[light.kind].map((line) => line.flatMap((point) => pointInTheView(reported, placed(point)) ?? [])) };
}
