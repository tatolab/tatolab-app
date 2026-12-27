// The one gizmo a Scene view draws on the prim it picked, for the tool its toolbar has chosen: an arrow along
// each world axis to move it, a ring about each of its own axes to turn it, and a handle along each of its own
// axes to scale it. A drag on a handle works out the prim's new pose, as the Scene node holds it, its
// `translate`, `rotate` (USD's rotateXYZ, in degrees) and `scale` in its parent's space, from the pivot and
// world axes the Scene Render node reports of it and the pose the Scene node reports.

import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { contentsRowOfTheNode } from "../properties/prim_properties_listed";
import { pointInTheView, pointsTowardTheCamera, worldLengthOfAPixelAt, type EditorViewReported, type PointInTheView } from "./editor_view_report";
import {
  added,
  cross,
  diagonal,
  eulerAnglesNearest,
  inverseOf,
  lengthOf,
  columnsOf,
  matrixOfTheColumns,
  matrixTimes,
  normalized,
  rotationAbout,
  rotationOfTheEulerAngles,
  scaledBy,
  times,
  type Matrix,
  vectorOfTheJson,
  type Vector,
} from "./vectors";

/** What a press in the Scene view does: picks a prim, or, on the picked prim's gizmo, moves, turns or scales it. */
export type SceneTool = "select" | "move" | "rotate" | "scale";
export type GizmoTool = Exclude<SceneTool, "select">;
export type GizmoAxis = 0 | 1 | 2;

export const GIZMO_AXES: readonly GizmoAxis[] = [0, 1, 2];

/** A prim's pose as the Scene node reports and edits it, in its parent's space. */
export interface PrimPose {
  readonly translate: Vector;
  readonly rotate: Vector;
  readonly scale: Vector;
}

/** Where the gizmo sits: the prim's pivot, and the world directions of its X, Y and Z, each as long as the prim is scaled along it. */
export interface GizmoPlacement {
  readonly pivot: Vector;
  readonly axes: readonly [Vector, Vector, Vector];
}

/** One handle of the gizmo as the view draws it: a line from the pivot for an arrow or a scale handle, a closed run of points for a ring. */
export interface GizmoHandleDrawn {
  readonly axis: GizmoAxis;
  readonly points: readonly PointInTheView[];
}

/** A drag of one handle under way: the pose and placement it began at, where the pointer pressed, and what it has done so far. */
export interface GizmoDrag {
  readonly tool: GizmoTool;
  readonly axis: GizmoAxis;
  readonly began_at: { readonly pose: PrimPose; readonly placement: GizmoPlacement; readonly pointer: PointInTheView };
  /** For a ring, the angle the pointer last made about the pivot, and the degrees turned so far; unread by the other handles. */
  readonly last_angle: number;
  readonly turned_degrees: number;
  readonly pose: PrimPose;
  readonly placement: GizmoPlacement;
}

/** How long a handle is drawn, in pixels of the view, however near or far the prim is. */
export const GIZMO_HANDLE_PIXELS = 90;
const RING_POINTS = 64;
const SMALLEST_SCALE_FACTOR = 0.01;

const WORLD_AXES: readonly [Vector, Vector, Vector] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const NO_POSE: PrimPose = { translate: [0, 0, 0], rotate: [0, 0, 0], scale: [1, 1, 1] };

/** The pose the Scene node `node` reports of its prim at `path`, a part it reports none of reading as a prim without it does; `null` for a prim it reports no pose of, which a gizmo leaves alone. */
export function primPoseOf(node: CompGraphNode, path: string): PrimPose | null {
  const properties = contentsRowOfTheNode(node, path)?.properties;
  if (properties === undefined || !("translate" in properties || "rotate" in properties || "scale" in properties)) return null;
  return {
    translate: vectorOfTheJson(properties["translate"]) ?? NO_POSE.translate,
    rotate: vectorOfTheJson(properties["rotate"]) ?? NO_POSE.rotate,
    scale: vectorOfTheJson(properties["scale"]) ?? NO_POSE.scale,
  };
}

/** The world direction `tool`'s handle `axis` points along: a world axis to move, the prim's own to turn or scale. */
function handleDirection(tool: GizmoTool, placement: GizmoPlacement, axis: GizmoAxis): Vector {
  if (tool === "move") return WORLD_AXES[axis];
  const direction = placement.axes[axis];
  return lengthOf(direction) > 0 ? normalized(direction) : WORLD_AXES[axis];
}

/** How long a handle is in the world at `placement`'s pivot; `null` for a pivot at or behind the camera, where no gizmo is drawn. */
function handleWorldLength(reported: EditorViewReported, placement: GizmoPlacement): number | null {
  const pixel = worldLengthOfAPixelAt(reported, placement.pivot);
  return pixel === null ? null : pixel * GIZMO_HANDLE_PIXELS;
}

/** The points of the ring about `direction` through `pivot`, `radius` across, as the view draws them, leaving out any at or behind the camera. */
function ringPoints(reported: EditorViewReported, pivot: Vector, direction: Vector, radius: number): PointInTheView[] {
  const across = normalized(cross(direction, Math.abs(direction[0]) < 0.9 ? WORLD_AXES[0] : WORLD_AXES[1]));
  const along = cross(direction, across);
  const points: PointInTheView[] = [];
  for (let index = 0; index <= RING_POINTS; index += 1) {
    const angle = (index / RING_POINTS) * 2 * Math.PI;
    const point = pointInTheView(reported, added(pivot, added(scaledBy(across, Math.cos(angle) * radius), scaledBy(along, Math.sin(angle) * radius))));
    if (point !== null) points.push(point);
  }
  return points;
}

/** The handles of `tool`'s gizmo at `placement`, as the editor view `reported` draws them; none while the pivot is at or behind the camera. */
export function gizmoHandlesDrawn(reported: EditorViewReported, placement: GizmoPlacement, tool: GizmoTool): GizmoHandleDrawn[] {
  const length = handleWorldLength(reported, placement);
  const pivotInTheView = pointInTheView(reported, placement.pivot);
  if (length === null || pivotInTheView === null) return [];
  return GIZMO_AXES.flatMap((axis): GizmoHandleDrawn[] => {
    const direction = handleDirection(tool, placement, axis);
    if (tool === "rotate") return [{ axis, points: ringPoints(reported, placement.pivot, direction, length * 0.8) }];
    const end = pointInTheView(reported, added(placement.pivot, scaledBy(direction, length)));
    return end === null ? [] : [{ axis, points: [pivotInTheView, end] }];
  });
}

function angleAbout(center: PointInTheView, pointer: PointInTheView): number {
  return Math.atan2(pointer.y - center.y, pointer.x - center.x);
}

/** A drag of `tool`'s handle `axis` beginning with a press at `pointer`, from the prim's `pose` and `placement`. */
export function gizmoDragBegun(reported: EditorViewReported, tool: GizmoTool, axis: GizmoAxis, pose: PrimPose, placement: GizmoPlacement, pointer: PointInTheView): GizmoDrag {
  const center = pointInTheView(reported, placement.pivot) ?? pointer;
  return { tool, axis, began_at: { pose, placement, pointer }, last_angle: angleAbout(center, pointer), turned_degrees: 0, pose, placement };
}

/** How far the pointer has gone along the handle's direction on screen, in the world, and the handle's length on screen; `null` for a handle seen end on. */
function distanceAlongTheHandle(reported: EditorViewReported, drag: GizmoDrag, direction: Vector, pointer: PointInTheView): { world: number; pixels: number; handlePixels: number } | null {
  const { placement } = drag.began_at;
  const length = handleWorldLength(reported, placement);
  const start = pointInTheView(reported, placement.pivot);
  const end = length === null ? null : pointInTheView(reported, added(placement.pivot, scaledBy(direction, length)));
  if (length === null || start === null || end === null) return null;
  const handle = { x: end.x - start.x, y: end.y - start.y };
  const handlePixels = Math.hypot(handle.x, handle.y);
  if (handlePixels < 1) return null;
  const pixels = ((pointer.x - drag.began_at.pointer.x) * handle.x + (pointer.y - drag.began_at.pointer.y) * handle.y) / handlePixels;
  return { world: (pixels * length) / handlePixels, pixels, handlePixels };
}

/**
 * The 3 by 3 matrix of the prim's parent in the world: the prim's world matrix, whose columns are its axes, undoing `pose`'s
 * rotation and scale; `null` where the pose flattens space.
 */
function parentMatrixOf(placement: GizmoPlacement, pose: PrimPose): Matrix | null {
  const localInverse = inverseOf(matrixTimes(rotationOfTheEulerAngles(pose.rotate), diagonal(pose.scale)));
  return localInverse === null ? null : matrixTimes(matrixOfTheColumns(placement.axes), localInverse);
}

/** `pose` changed so the prim standing at `placement` stands at `to` instead, moved and turned at once and its scale kept. */
export function poseMovedTo(pose: PrimPose, placement: GizmoPlacement, to: GizmoPlacement): PrimPose {
  const parent = parentMatrixOf(placement, pose);
  const parentInverse = parent === null ? null : inverseOf(parent);
  if (parentInverse === null) return pose;
  const [x, y, z] = columnsOf(matrixTimes(parentInverse, matrixOfTheColumns(to.axes)));
  const step = times(parentInverse, added(to.pivot, scaledBy(placement.pivot, -1)));
  return { ...pose, translate: added(pose.translate, step), rotate: eulerAnglesNearest(matrixOfTheColumns([normalized(x), normalized(y), normalized(z)]), pose.rotate) };
}

function moved(reported: EditorViewReported, drag: GizmoDrag, pointer: PointInTheView): GizmoDrag {
  const { pose, placement } = drag.began_at;
  const direction = handleDirection("move", placement, drag.axis);
  const along = distanceAlongTheHandle(reported, drag, direction, pointer);
  if (along === null) return drag;
  const worldStep = scaledBy(direction, along.world);
  const parent = parentMatrixOf(placement, pose);
  const parentInverse = parent === null ? null : inverseOf(parent);
  const localStep = parentInverse === null ? worldStep : times(parentInverse, worldStep);
  return { ...drag, pose: { ...pose, translate: added(pose.translate, localStep) }, placement: { ...placement, pivot: added(placement.pivot, worldStep) } };
}

function turned(reported: EditorViewReported, drag: GizmoDrag, pointer: PointInTheView): GizmoDrag {
  const { pose, placement } = drag.began_at;
  const center = pointInTheView(reported, placement.pivot);
  if (center === null) return drag;
  const angle = angleAbout(center, pointer);
  let step = angle - drag.last_angle;
  if (step > Math.PI) step -= 2 * Math.PI;
  if (step < -Math.PI) step += 2 * Math.PI;
  // The view's y runs down, so an angle growing on screen turns clockwise, which is a turn backwards about an axis toward the camera.
  const facing = pointsTowardTheCamera(reported, handleDirection("rotate", placement, drag.axis)) ? -1 : 1;
  const turnedDegrees = drag.turned_degrees + (facing * step * 180) / Math.PI;
  const rotation = matrixTimes(rotationOfTheEulerAngles(pose.rotate), rotationAbout(drag.axis, turnedDegrees));
  const parent = parentMatrixOf(placement, pose);
  const axes = parent === null ? placement.axes : columnsOf(matrixTimes(parent, matrixTimes(rotation, diagonal(pose.scale))));
  return { ...drag, last_angle: angle, turned_degrees: turnedDegrees, pose: { ...pose, rotate: eulerAnglesNearest(rotation, pose.rotate) }, placement: { ...placement, axes } };
}

function scaled(reported: EditorViewReported, drag: GizmoDrag, pointer: PointInTheView): GizmoDrag {
  const { pose, placement } = drag.began_at;
  const along = distanceAlongTheHandle(reported, drag, handleDirection("scale", placement, drag.axis), pointer);
  if (along === null) return drag;
  const factor = Math.max(SMALLEST_SCALE_FACTOR, 1 + along.pixels / along.handlePixels);
  const factorOf = (axis: GizmoAxis) => (axis === drag.axis ? factor : 1);
  const scale: Vector = [pose.scale[0] * factorOf(0), pose.scale[1] * factorOf(1), pose.scale[2] * factorOf(2)];
  const axes: GizmoPlacement["axes"] = [scaledBy(placement.axes[0], factorOf(0)), scaledBy(placement.axes[1], factorOf(1)), scaledBy(placement.axes[2], factorOf(2))];
  return { ...drag, pose: { ...pose, scale }, placement: { ...placement, axes } };
}

/** `drag` with the pointer now at `pointer`: the prim's pose and the gizmo's placement as the drag has them. */
export function gizmoDragMovedTo(reported: EditorViewReported, drag: GizmoDrag, pointer: PointInTheView): GizmoDrag {
  switch (drag.tool) {
    case "move":
      return moved(reported, drag, pointer);
    case "rotate":
      return turned(reported, drag, pointer);
    case "scale":
      return scaled(reported, drag, pointer);
  }
}

/** Whether the drag has changed the prim's pose from the one it began at. */
export function hasTheDragChangedThePose(drag: GizmoDrag): boolean {
  const before = drag.began_at.pose;
  return (["translate", "rotate", "scale"] as const).some((part) => drag.pose[part].some((each, axis) => each !== before[part][axis]));
}

/** The pose part a drag of `tool` edits, by the name the Scene node edits it by, and its value now. */
export function poseEditOfTheDrag(drag: GizmoDrag): { readonly name: "translate" | "rotate" | "scale"; readonly value: [number, number, number] } {
  const name = drag.tool === "move" ? "translate" : drag.tool;
  const [x, y, z] = drag.pose[name];
  return { name, value: [x, y, z] };
}
