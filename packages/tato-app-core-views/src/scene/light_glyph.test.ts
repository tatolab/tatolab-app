import { expect, test } from "vitest";
import type { LightKind, LightSeen } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";
import { LIGHT_GLYPH_PIXELS, lightGlyphDrawn } from "./light_glyph";

const REPORTED = anEditorViewFrom({ target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 }, 800, 600, 90);
/** Shining along the world's +X, which the view sees going right. */
const FACING_RIGHT: LightSeen["axes"] = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];

function reachOf(kind: LightKind, pivot: LightSeen["pivot"], axes: LightSeen["axes"]) {
  const glyph = lightGlyphDrawn(REPORTED, { kind, pivot, axes });
  const points = glyph?.lines.flat() ?? [];
  return { at: glyph?.at, right: Math.max(...points.map((point) => point.x)) - (glyph?.at.x ?? 0), left: (glyph?.at.x ?? 0) - Math.min(...points.map((point) => point.x)) };
}

test("a light that shines one way has a line that way, and one that shines every way has none", () => {
  for (const kind of ["distant", "spot", "rect", "disk"] as const) {
    const { at, right, left } = reachOf(kind, [0, 0, 0], FACING_RIGHT);
    expect(at).toEqual({ x: 400, y: 300 });
    expect(right, kind).toBeGreaterThan(LIGHT_GLYPH_PIXELS * 2);
    expect(left, kind).toBeLessThan(LIGHT_GLYPH_PIXELS);
  }
  for (const kind of ["sphere", "dome"] as const) {
    const { right, left } = reachOf(kind, [0, 0, 0], FACING_RIGHT);
    expect(Math.abs(right - left), kind).toBeLessThan(LIGHT_GLYPH_PIXELS * 0.2);
  }
});

test("a light is drawn the same size however far off or however large it is, and not at all behind the camera", () => {
  const near = reachOf("rect", [0, 0, 5], FACING_RIGHT);
  const far = reachOf("rect", [0, 0, -40], [[0, 0, 7], [0, 7, 0], [-7, 0, 0]]);
  expect(near.right).toBeCloseTo(LIGHT_GLYPH_PIXELS * 2.4, 1);
  expect(far.right).toBeCloseTo(near.right, 1);
  expect(lightGlyphDrawn(REPORTED, { kind: "rect", pivot: [0, 0, 20], axes: FACING_RIGHT })).toBeNull();
});
