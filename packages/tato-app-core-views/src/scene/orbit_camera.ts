// The camera a Scene view steers: one that circles a point it looks at, at a distance, turned about the
// up axis and tilted over it. A drag orbits it, a drag with the middle button or Shift pans the point it
// looks at across the view, and the wheel brings it nearer or farther. The runtime draws the editor view
// from its world transform, a Transform's 16 numbers facing its -Z with its +Y up, as a USD camera does.

import { added, cross, normalized, scaledBy, type Vector } from "./vectors";

/** The camera circling `target` at `distance`, turned `turn_degrees` about the up axis from looking down -Z and tilted `tilt_degrees` above the ground. */
export interface OrbitCamera {
  readonly target: Vector;
  readonly distance: number;
  readonly turn_degrees: number;
  readonly tilt_degrees: number;
}

/** Where a Scene view's camera starts: above and to the right of the stage's origin, a few units off, as a stage made in meters is framed. */
export const FIRST_ORBIT_CAMERA: OrbitCamera = { target: [0, 0, 0], distance: 8, turn_degrees: 35, tilt_degrees: 25 };

const UP: Vector = [0, 1, 0];
const DEGREES_TURNED_PER_PIXEL = 0.4;
/** How far the tilt goes over or under the target: short of straight down or up, where the up axis turns the camera no more. */
const TILT_LIMIT_DEGREES = 89;
const NEAREST_DISTANCE = 0.01;
const FARTHEST_DISTANCE = 100_000;
/** How much one pixel of the wheel's scroll scales the distance by, as a power of e. */
const ZOOM_PER_WHEEL_PIXEL = 0.0015;
/** How many times the size of a prim the camera stands off when framing it. */
const FRAMED_DISTANCE_PER_SIZE = 4;

const RADIANS_PER_DEGREE = Math.PI / 180;

/** The camera's place, and the directions of its X, Y and Z, its -Z facing the target. */
function cameraFrame(camera: OrbitCamera): { place: Vector; x: Vector; y: Vector; z: Vector } {
  const turn = camera.turn_degrees * RADIANS_PER_DEGREE;
  const tilt = camera.tilt_degrees * RADIANS_PER_DEGREE;
  const z: Vector = [Math.cos(tilt) * Math.sin(turn), Math.sin(tilt), Math.cos(tilt) * Math.cos(turn)];
  const x = normalized(cross(UP, z));
  return { place: added(camera.target, scaledBy(z, camera.distance)), x, y: cross(z, x), z };
}

/** The camera's world transform as a Transform pin holds it: 16 numbers, row by row, multiplying a column. */
export function orbitCameraTransform(camera: OrbitCamera): number[] {
  const { place, x, y, z } = cameraFrame(camera);
  return [x[0], y[0], z[0], place[0], x[1], y[1], z[1], place[1], x[2], y[2], z[2], place[2], 0, 0, 0, 1];
}

/** `camera` orbited by a drag of `right` and `down` pixels: turned about the up axis by a drag across, tilted by a drag down, the scene following the pointer. */
export function orbited(camera: OrbitCamera, right: number, down: number): OrbitCamera {
  const tilt = Math.max(-TILT_LIMIT_DEGREES, Math.min(TILT_LIMIT_DEGREES, camera.tilt_degrees + down * DEGREES_TURNED_PER_PIXEL));
  return { ...camera, turn_degrees: camera.turn_degrees - right * DEGREES_TURNED_PER_PIXEL, tilt_degrees: tilt };
}

/**
 * `camera` panned by a drag of `right` and `down` pixels across a view `viewHeight` pixels tall whose vertical field of view
 * is `fieldOfViewDegrees`: the target moved so the point under the pointer at its distance stays under it.
 */
export function panned(camera: OrbitCamera, right: number, down: number, viewHeight: number, fieldOfViewDegrees: number): OrbitCamera {
  const { x, y } = cameraFrame(camera);
  const worldPerPixel = (2 * camera.distance * Math.tan((fieldOfViewDegrees * RADIANS_PER_DEGREE) / 2)) / Math.max(viewHeight, 1);
  return { ...camera, target: added(camera.target, added(scaledBy(x, -right * worldPerPixel), scaledBy(y, down * worldPerPixel))) };
}

/** `camera` brought nearer its target by a wheel scrolled up `scrolledDown` pixels below zero, and farther by one scrolled down. */
export function zoomed(camera: OrbitCamera, scrolledDown: number): OrbitCamera {
  const distance = Math.max(NEAREST_DISTANCE, Math.min(FARTHEST_DISTANCE, camera.distance * Math.exp(scrolledDown * ZOOM_PER_WHEEL_PIXEL)));
  return { ...camera, distance };
}

/** `camera` turned the same way and looking at `pivot`, standing off far enough to see a prim `size` across whole. */
export function framedOn(camera: OrbitCamera, pivot: Vector, size: number): OrbitCamera {
  return { ...camera, target: pivot, distance: Math.max(NEAREST_DISTANCE, size * FRAMED_DISTANCE_PER_SIZE) };
}
