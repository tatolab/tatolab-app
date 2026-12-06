import { expect, test } from "vitest";
import { FIRST_ORBIT_CAMERA, framedOn, orbitCameraTransform, orbited, panned, zoomed, type OrbitCamera } from "./orbit_camera";

const CAMERA: OrbitCamera = { target: [1, 2, 3], distance: 10, turn_degrees: 30, tilt_degrees: 20 };

function placeAndFacing(camera: OrbitCamera): { place: number[]; facing: number[]; up: number[] } {
  const m = orbitCameraTransform(camera);
  return { place: [m[3] ?? 0, m[7] ?? 0, m[11] ?? 0], facing: [-(m[2] ?? 0), -(m[6] ?? 0), -(m[10] ?? 0)], up: [m[1] ?? 0, m[5] ?? 0, m[9] ?? 0] };
}

test("stands the camera its distance off the target, its -Z facing the target and its +Y tipped up", () => {
  const { place, facing, up } = placeAndFacing(CAMERA);
  const toTheTarget = CAMERA.target.map((each, index) => each - (place[index] ?? 0));
  expect(Math.hypot(...toTheTarget)).toBeCloseTo(10, 9);
  toTheTarget.forEach((each, index) => expect(each / 10).toBeCloseTo(facing[index] ?? 0, 9));
  expect(up[1]).toBeGreaterThan(0);
  expect(place[1]).toBeGreaterThan(CAMERA.target[1]);
  expect(orbitCameraTransform(CAMERA).slice(12)).toEqual([0, 0, 0, 1]);
});

test("orbits about the up axis with a drag across and tilts with a drag down, never over the top", () => {
  expect(orbited(CAMERA, 10, 0)).toEqual({ ...CAMERA, turn_degrees: 26 });
  expect(orbited(CAMERA, 0, 10).tilt_degrees).toBeCloseTo(24, 9);
  expect(orbited(CAMERA, 0, 10_000).tilt_degrees).toBe(89);
  expect(orbited(CAMERA, 0, -10_000).tilt_degrees).toBe(-89);
});

test("pans the target across the view so the point under the pointer stays under it, leaving the distance", () => {
  const level: OrbitCamera = { target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 };
  const moved = panned(level, 100, 0, 1000, 90);
  // Seen from +Z the camera's X is the world's; the view is 20 units tall at the target, so 100 pixels of 1000 is 2 units.
  expect(moved.target[0]).toBeCloseTo(-2, 9);
  expect(moved.target[1]).toBeCloseTo(0, 9);
  expect(panned(level, 0, 100, 1000, 90).target[1]).toBeCloseTo(2, 9);
  expect(moved.distance).toBe(10);
});

test("zooms nearer with the wheel scrolled up and farther with it scrolled down, within bounds", () => {
  expect(zoomed(CAMERA, -100).distance).toBeLessThan(10);
  expect(zoomed(CAMERA, 100).distance).toBeGreaterThan(10);
  expect(zoomed(CAMERA, -1e9).distance).toBe(0.01);
});

test("frames a prim by looking at its pivot from a few times its size off, turned as before", () => {
  expect(framedOn(FIRST_ORBIT_CAMERA, [4, 5, 6], 2)).toEqual({ ...FIRST_ORBIT_CAMERA, target: [4, 5, 6], distance: 8 });
});
