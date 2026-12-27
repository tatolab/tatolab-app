import { expect, test } from "vitest";
import { CAMERA_OUTLINE_PIXELS, cameraOutlineDrawn, fieldOfViewLookingThrough, pictureInTheView } from "./camera_outline";
import type { CameraSeen } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";
import { orbitCameraTransform, type OrbitCamera } from "./orbit_camera";

const LEVEL: OrbitCamera = { target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 };
const REPORTED = anEditorViewFrom(LEVEL, 800, 600, 90);
/** Looking along the world's +X, which the view sees going right. */
const LOOKING_RIGHT: CameraSeen["axes"] = [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];
const SHOT = { pivot: [0, 0, 0], axes: LOOKING_RIGHT, sees: [0.8, 0.45], orthographic: false } as const;

test("a camera is drawn as the outline of what it sees, the way it looks, its mark over the top", () => {
  const outline = cameraOutlineDrawn(REPORTED, SHOT);
  expect(outline?.at).toEqual({ x: 400, y: 300 });
  expect(outline?.lines).toHaveLength(4);
  expect(outline?.picture.every((corner) => corner.x > 400 + CAMERA_OUTLINE_PIXELS)).toBe(true);
  expect(Math.max(...(outline?.top_mark ?? []).map((point) => point.y))).toBeLessThan(Math.min(...(outline?.picture ?? []).map((point) => point.y)) + 1);
});

test("an orthographic camera is drawn as a box as wide where it stands as at its picture", () => {
  const facingTheView = { ...SHOT, axes: [[0, 1, 0], [0, 0, 1], [1, 0, 0]], sees: [2, 1], orthographic: true } as const;
  const outline = cameraOutlineDrawn(REPORTED, facingTheView);
  expect(outline?.lines).toHaveLength(5);
  const across = (points: readonly { y: number }[] = []) => Math.max(...points.map((point) => point.y)) - Math.min(...points.map((point) => point.y));
  expect(across(outline?.picture)).toBeCloseTo(across(outline?.lines[4]), 6);
  // The edge nearer the view looks a little longer.
  expect(across(outline?.picture)).toBeGreaterThan(CAMERA_OUTLINE_PIXELS * 2);
  expect(across(outline?.picture)).toBeLessThan(CAMERA_OUTLINE_PIXELS * 2.2);
});

test("a camera behind the view, or the one it looks through, has no outline", () => {
  expect(cameraOutlineDrawn(REPORTED, { ...SHOT, pivot: [0, 0, 20] })).toBeNull();
  const m = orbitCameraTransform(LEVEL);
  expect(cameraOutlineDrawn(REPORTED, { ...SHOT, pivot: [m[3] ?? 0, m[7] ?? 0, m[11] ?? 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] })).toBeNull();
});

test("a view looking through a camera shows its whole picture with a little around it, whichever of the two is wider", () => {
  for (const [width, height] of [[800, 600], [600, 800]] as const) {
    for (const sees of [[0.8, 0.45], [0.3, 0.9]] as const) {
      const picture = pictureInTheView(anEditorViewFrom(LEVEL, width, height, fieldOfViewLookingThrough(sees, width, height)), sees);
      expect(Math.max(picture.width / width, picture.height / height)).toBeCloseTo(0.9, 6);
      expect(picture.width / picture.height).toBeCloseTo(sees[0] / sees[1], 6);
      expect(picture.x * 2 + picture.width).toBeCloseTo(width, 6);
    }
  }
});
