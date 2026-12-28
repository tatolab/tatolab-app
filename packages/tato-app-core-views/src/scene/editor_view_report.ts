// What a Scene Render node reports of the editor view it draws while a Scene view steers its `view_camera`:
// an `EditorView` row among its contents holding the view's `view` and `projection` matrices, 16 numbers
// each, row by row, multiplying a column, as Vulkan's clip space takes them, with y down; the view's size in
// pixels; the prim its `pick_at` last picked, by the number the pick was sent with, and which copy of it where
// it is an Instances node's; the prim its
// `view_prim` names, with that prim's pivot and where its X, Y and Z go in the world, as the node finds them
// each frame; `lights` and `cameras`, each light and camera of the scene drawn, which have no surface of their own to
// see; and `nodes`, the prims the nodes along the scene's chain add or drive, each with its node's name.

import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { EDITOR_VIEW_ROW_KIND, EDITOR_VIEW_ROW_PATH } from "../shared/editor_view_row";
import { lengthOf, vectorOfTheJson, type Vector } from "./vectors";

/** The prim the latest pick found, by the number its `pick_at` was sent with; `path` is `null` where the pick hit nothing. */
export interface PickReported {
  readonly request: number;
  readonly path: string | null;
  /** The copy of an Instances node's shape picked, "left" once it is gone; absent where the pick hit no copy. */
  readonly copy?: CopyReported | "left";
}

/** A copy of an Instances node's shape, as the newest frame drew it. */
export interface CopyReported {
  /** Its place among the node's copies, from 0. */
  readonly index: number;
  readonly position: Vector;
  /** Its size along each axis. */
  readonly size: Vector;
  /** The text drawn beside it, from what is wired into its node's Labels; empty for none. */
  readonly label: string;
}

/** The prim `view_prim` names, with its pivot and where its X, Y and Z go in the world, each as long as it is scaled along it; `null` for a path naming no mesh. */
export interface PrimShown {
  readonly path: string;
  readonly pivot: Vector;
  readonly axes: readonly [Vector, Vector, Vector];
}

/** What a light of the scene is, by the shape it shines from. */
export type LightKind = "distant" | "sphere" | "spot" | "rect" | "disk" | "dome";

/** A light of the scene drawn, from the scene's file or added by a node, where it is in the world, facing along its own −Z. */
export interface LightSeen extends PrimShown {
  readonly kind: LightKind;
}

/** A camera of the scene drawn, from the scene's file or added by a node, where it is in the world, looking along its own −Z with its +Y up. */
export interface CameraSeen extends PrimShown {
  /** Half of how much its picture shows across and up: at a distance of 1 for a camera seeing in perspective, at any distance for an orthographic one. */
  readonly sees: readonly [number, number];
  readonly orthographic: boolean;
  /** Whether the node's own picture is seen through it. */
  readonly looked_through: boolean;
}

/** What a prim is of the node named beside it: an object it adds, one it draws many copies of, a light or a camera it adds, or a part of the scene it drives. */
export type PrimIsItsNodes = "object" | "copies" | "light" | "camera" | "part";

/** A prim a node along the scene's chain adds or drives, with that node's id in its graph. */
export interface PrimOfANode {
  readonly path: string;
  readonly node_id: string;
  readonly is_its: PrimIsItsNodes;
}

export interface EditorViewReported {
  readonly view: readonly number[];
  readonly projection: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly picked: PickReported | null;
  readonly shown: PrimShown | null;
  /** The lights of the scene drawn; none from a node that reports none. */
  readonly lights: readonly LightSeen[];
  /** The cameras of the scene drawn; none from a node that reports none. */
  readonly cameras: readonly CameraSeen[];
  /** In the order the chain adds them, the lights and cameras last. */
  readonly nodes: readonly PrimOfANode[];
}

/** A point of the editor view in its pixels, from its top left. */
export interface PointInTheView {
  readonly x: number;
  readonly y: number;
}

function isAFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function matrixNumbersOf(value: unknown): number[] | null {
  return Array.isArray(value) && value.length === 16 && value.every(isAFiniteNumber) ? [...value] : null;
}

function copyOf(picked: object): CopyReported | "left" | null {
  if (!("copy" in picked)) return null;
  if (picked.copy === null) return "left";
  const position = "copy_position" in picked ? vectorOfTheJson(picked.copy_position) : null;
  const size = "copy_size" in picked ? vectorOfTheJson(picked.copy_size) : null;
  return isAFiniteNumber(picked.copy) && position !== null && size !== null ? { index: picked.copy, position, size, label: "copy_label" in picked && typeof picked.copy_label === "string" ? picked.copy_label : "" } : null;
}

function pickOf(value: unknown): PickReported | null {
  if (typeof value !== "object" || value === null || !("request" in value) || !isAFiniteNumber(value.request)) return null;
  const copy = copyOf(value);
  return { request: value.request, path: "path" in value && typeof value.path === "string" ? value.path : null, ...(copy === null ? {} : { copy }) };
}

function primShownOf(value: unknown): PrimShown | null {
  if (typeof value !== "object" || value === null || !("path" in value) || typeof value.path !== "string" || !("pivot" in value) || !("axes" in value)) return null;
  const pivot = vectorOfTheJson(value.pivot);
  const [x, y, z] = Array.isArray(value.axes) && value.axes.length === 3 ? value.axes.map(vectorOfTheJson) : [];
  return pivot !== null && x != null && y != null && z != null ? { path: value.path, pivot, axes: [x, y, z] } : null;
}

const LIGHT_KINDS: Readonly<Record<string, LightKind>> = { distant: "distant", sphere: "sphere", spot: "spot", rect: "rect", disk: "disk", dome: "dome" };

function lightsSeenOf(value: unknown): LightSeen[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((each: unknown): LightSeen[] => {
    const placed = primShownOf(each);
    if (placed === null || typeof each !== "object" || each === null || !("kind" in each) || typeof each.kind !== "string") return [];
    const kind = LIGHT_KINDS[each.kind];
    return kind === undefined ? [] : [{ ...placed, kind }];
  });
}

function camerasSeenOf(value: unknown): CameraSeen[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((each: unknown): CameraSeen[] => {
    const placed = primShownOf(each);
    if (placed === null || typeof each !== "object" || each === null || !("sees" in each) || !Array.isArray(each.sees)) return [];
    const [across, up]: unknown[] = each.sees;
    if (!isAFiniteNumber(across) || !isAFiniteNumber(up) || across <= 0 || up <= 0) return [];
    return [{ ...placed, sees: [across, up], orthographic: "orthographic" in each && each.orthographic === true, looked_through: "looked_through" in each && each.looked_through === true }];
  });
}

const PRIM_IS_ITS_NODES: Readonly<Record<string, PrimIsItsNodes>> = { object: "object", copies: "copies", light: "light", camera: "camera", part: "part" };

function primsOfTheNodesOf(value: unknown): PrimOfANode[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((each: unknown): PrimOfANode[] => {
    if (typeof each !== "object" || each === null || !("path" in each) || typeof each.path !== "string" || !("node_id" in each) || typeof each.node_id !== "string") return [];
    const isIts = "is_its" in each && typeof each.is_its === "string" ? PRIM_IS_ITS_NODES[each.is_its] : undefined;
    return isIts === undefined ? [] : [{ path: each.path, node_id: each.node_id, is_its: isIts }];
  });
}

/** What `node` reports of its editor view; `null` while it reports none, as before its first frame from a view camera, or one of another form. */
export function editorViewReportedBy(node: CompGraphNode): EditorViewReported | null {
  const row = node.components.contents?.find((each) => each.path === EDITOR_VIEW_ROW_PATH && each.kind === EDITOR_VIEW_ROW_KIND);
  const properties = row?.properties;
  if (properties === undefined) return null;
  const view = matrixNumbersOf(properties["view"]);
  const projection = matrixNumbersOf(properties["projection"]);
  const width = properties["width"];
  const height = properties["height"];
  if (view === null || projection === null || !isAFiniteNumber(width) || !isAFiniteNumber(height) || width <= 0 || height <= 0) return null;
  return { view, projection, width, height, picked: pickOf(properties["picked"]), shown: primShownOf(properties["shown"]), lights: lightsSeenOf(properties["lights"]), cameras: camerasSeenOf(properties["cameras"]), nodes: primsOfTheNodesOf(properties["nodes"]) };
}

/** `matrix` times the column `(point, w)`. */
function transformed(matrix: readonly number[], point: readonly [number, number, number, number]): [number, number, number, number] {
  const row = (index: number) => (matrix[index * 4] ?? 0) * point[0] + (matrix[index * 4 + 1] ?? 0) * point[1] + (matrix[index * 4 + 2] ?? 0) * point[2] + (matrix[index * 4 + 3] ?? 0) * point[3];
  return [row(0), row(1), row(2), row(3)];
}

/** Where the world point `point` is drawn in the editor view `reported` describes; `null` for a point at or behind the camera. */
export function pointInTheView(reported: EditorViewReported, point: Vector): PointInTheView | null {
  const clip = transformed(reported.projection, transformed(reported.view, [point[0], point[1], point[2], 1]));
  if (clip[3] <= 1e-9) return null;
  return { x: ((clip[0] / clip[3] + 1) / 2) * reported.width, y: ((clip[1] / clip[3] + 1) / 2) * reported.height };
}

/** Whether the world direction `direction` points from the scene toward the editor view's camera rather than away from it. */
export function pointsTowardTheCamera(reported: EditorViewReported, direction: Vector): boolean {
  return transformed(reported.view, [direction[0], direction[1], direction[2], 0])[2] > 0;
}

/** How long one pixel of the editor view is in the world at `point`; `null` for a point at or behind the camera. */
export function worldLengthOfAPixelAt(reported: EditorViewReported, point: Vector): number | null {
  const depth = -transformed(reported.view, [point[0], point[1], point[2], 1])[2];
  const focal = Math.abs(reported.projection[5] ?? 0);
  if (depth <= 1e-9 || focal <= 1e-9) return null;
  return (2 * depth) / (focal * reported.height);
}

/** The editor view's vertical field of view in degrees, as its projection holds it. */
export function fieldOfViewDegreesOf(reported: EditorViewReported): number {
  const focal = Math.abs(reported.projection[5] ?? 0);
  return focal > 0 ? (2 * Math.atan(1 / focal) * 180) / Math.PI : 45;
}

/** How large the prim shown is, for framing it: its longest axis, at least a little, so a prim scaled to nothing is still framed. */
export function sizeOfThePrimShown(shown: PrimShown): number {
  return Math.max(0.1, ...shown.axes.map(lengthOf));
}

/** How large an editor view is, in its own pixels. */
export interface ViewSize {
  readonly width: number;
  readonly height: number;
}

/** The box a picture is drawn in on screen, as `getBoundingClientRect` gives it. */
export interface BoxOnScreen {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The point of a view `width` by `height` pixels under the pointer at `clientX`, `clientY`, the view fitted whole into `box`
 * and centered in it, as the picture is drawn, past its edges for a pointer outside it; `null` for a box with no room.
 */
export function pointUnderThePointer(box: BoxOnScreen, width: number, height: number, clientX: number, clientY: number): PointInTheView | null {
  const fit = Math.min(box.width / width, box.height / height);
  if (!(fit > 0)) return null;
  const x = (clientX - box.left - (box.width - width * fit) / 2) / fit;
  const y = (clientY - box.top - (box.height - height * fit) / 2) / fit;
  return { x, y };
}

/**
 * Where what a picture `drawn` in size shows at `point` stands in the view once it is `asked` in size: the view sees as far up
 * and down at any size, so both are measured from the middle, in heights.
 */
export function pointAtTheSizeAskedFor(point: PointInTheView, drawn: ViewSize, asked: ViewSize): PointInTheView {
  const scale = asked.height / drawn.height;
  return { x: asked.width / 2 + (point.x - drawn.width / 2) * scale, y: point.y * scale };
}

/** Whether `point` lies on the view `width` by `height` pixels. */
export function isOnTheView(point: PointInTheView, width: number, height: number): boolean {
  return point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height;
}
