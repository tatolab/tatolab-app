// The lines the Scene view draws where a camera is: the outline of what it sees, from where it stands to a picture's edges
// a little way off, the same size on screen however far it is, with a mark over the picture's top. And, while the view
// looks through a camera, how much the view shows and where the edges of that camera's picture are in it.

import { pointInTheView, worldLengthOfAPixelAt, type CameraSeen, type EditorViewReported, type PointInTheView } from "./editor_view_report";
import { added, normalized, scaledBy, type Vector } from "./vectors";

/** How far the picture's edges are drawn from its middle, along the longer way, in pixels of the view. */
export const CAMERA_OUTLINE_PIXELS = 34;
/** The farthest the picture is drawn from the camera, as one seeing little would have it far off. */
const FARTHEST_PICTURE_PIXELS = 110;
/** How far the picture of an orthographic camera, which has no point it sees from, is drawn from it. */
const ORTHOGRAPHIC_PICTURE_PIXELS = 60;
/** How much of the view, across or up, the picture of the camera looked through takes. */
const PICTURE_SHARE_OF_THE_VIEW = 0.9;

/** A camera as the view draws it: the edges of its picture, the lines out to them, and the mark over the picture's top. */
export interface CameraOutlineDrawn {
  readonly at: PointInTheView;
  readonly picture: readonly PointInTheView[];
  readonly lines: readonly (readonly PointInTheView[])[];
  readonly top_mark: readonly PointInTheView[];
}

/** The outline of `camera` in the editor view `reported`; `null` for a camera any of whose outline is at or behind the view's own. */
export function cameraOutlineDrawn(reported: EditorViewReported, camera: Pick<CameraSeen, "pivot" | "axes" | "sees" | "orthographic">): CameraOutlineDrawn | null {
  const at = pointInTheView(reported, camera.pivot);
  const pixel = worldLengthOfAPixelAt(reported, camera.pivot);
  if (at === null || pixel === null) return null;
  const longer = Math.max(...camera.sees);
  const away = camera.orthographic ? ORTHOGRAPHIC_PICTURE_PIXELS : Math.min(CAMERA_OUTLINE_PIXELS / longer, FARTHEST_PICTURE_PIXELS);
  const edge = camera.orthographic ? CAMERA_OUTLINE_PIXELS / longer : away;
  const [across, up] = [camera.sees[0] * edge, camera.sees[1] * edge];
  const [x, y, z] = [normalized(camera.axes[0]), normalized(camera.axes[1]), normalized(camera.axes[2])];
  const drawn = (points: readonly Vector[]) => points.flatMap((point) => pointInTheView(reported, added(camera.pivot, added(scaledBy(x, point[0] * pixel), added(scaledBy(y, point[1] * pixel), scaledBy(z, point[2] * pixel))))) ?? []);
  const cornersAt = (depth: number): Vector[] => [[-across, up, depth], [across, up, depth], [across, -up, depth], [-across, -up, depth]];
  const [corners, nearCorners, topMark] = [cornersAt(-away), camera.orthographic ? cornersAt(0) : null, [[-across * 0.5, up * 1.15, -away], [across * 0.5, up * 1.15, -away], [0, up * 1.15 + across * 0.5, -away]] satisfies Vector[]];
  const picture = drawn(corners);
  const lines = [...corners.map((corner, index) => drawn([nearCorners?.[index] ?? [0, 0, 0], corner])), ...(nearCorners === null ? [] : [drawn([...nearCorners, ...nearCorners.slice(0, 1)])])];
  const top_mark = drawn(topMark);
  return picture.length < corners.length || top_mark.length < topMark.length || lines.some((line) => line.length < 2) ? null : { at, picture, lines, top_mark };
}

/** The vertical field of view, in degrees, of a view `width` by `height` pixels that shows the whole picture of the camera seeing `sees`, with a little around it. */
export function fieldOfViewLookingThrough(sees: CameraSeen["sees"], width: number, height: number): number {
  const halfHeight = Math.max(sees[1], (sees[0] * height) / width) / PICTURE_SHARE_OF_THE_VIEW;
  return (2 * Math.atan(halfHeight) * 180) / Math.PI;
}

/** The edges of the picture of the camera seeing `sees` in the editor view `reported`, which looks through it, in the view's pixels. */
export function pictureInTheView(reported: EditorViewReported, sees: CameraSeen["sees"]): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } {
  const width = sees[0] * Math.abs(reported.projection[0] ?? 0) * reported.width;
  const height = sees[1] * Math.abs(reported.projection[5] ?? 0) * reported.height;
  return { x: (reported.width - width) / 2, y: (reported.height - height) / 2, width, height };
}
