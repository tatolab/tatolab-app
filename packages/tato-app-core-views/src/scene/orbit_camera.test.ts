import { expect, test } from "vitest";
import { cameraPlacementOf, facingTheSide, FIRST_ORBIT_CAMERA, framedOn, orbitCameraAt, orbitCameraTransform, orbited, panned, placementMovedAsTheView, VIEW_SIDES, zoomed, type OrbitCamera } from "./orbit_camera";
import { dot, type Vector } from "./vectors";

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

const near = (actual: Vector, wanted: Vector) => actual.forEach((each, axis) => expect(each).toBeCloseTo(wanted[axis] ?? 0, 6));

test("looks at the scene from each side squarely, straight down and up among them", () => {
  for (const side of VIEW_SIDES) {
    const { pivot, axes } = cameraPlacementOf(facingTheSide({ ...CAMERA, target: [0, 0, 0] }, side));
    near(pivot, [side.direction[0] * 10, side.direction[1] * 10, side.direction[2] * 10]);
    expect(dot(axes[0], axes[0])).toBeCloseTo(1, 9);
  }
});

test("a camera moved as the view goes where the view goes, about the point as far ahead of it as the target, and keeps its lean", () => {
  const upright = cameraPlacementOf(CAMERA);
  const orbiting = (before: OrbitCamera) => orbited(before, 30, -20);
  near(placementMovedAsTheView(upright, CAMERA.target, orbiting).pivot, cameraPlacementOf(orbiting(CAMERA)).pivot);
  // Leaning a quarter turn: its X is where its Y was.
  const [x, y, z] = upright.axes;
  const leaning = { pivot: upright.pivot, axes: [y, [-x[0], -x[1], -x[2]], z] } as const;
  const moved = placementMovedAsTheView(leaning, CAMERA.target, orbiting);
  near(moved.axes[0], cameraPlacementOf(orbiting(CAMERA)).axes[1]);
  near(placementMovedAsTheView(leaning, CAMERA.target, (before) => before).axes[0], y);
});

test("the view leaving a camera orbits what the camera looks at, and one behind the camera from as far off", () => {
  const { pivot, axes } = cameraPlacementOf(CAMERA);
  const seenFrom = orbitCameraAt({ pivot, axes }, CAMERA.target);
  near(seenFrom.target, CAMERA.target);
  expect([seenFrom.distance, seenFrom.turn_degrees, seenFrom.tilt_degrees].map((each) => Math.round(each * 1e6) / 1e6)).toEqual([10, 30, 20]);
  expect(orbitCameraAt({ pivot: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, [0, 0, 4])).toMatchObject({ target: [0, 0, -4], distance: 4 });
});
