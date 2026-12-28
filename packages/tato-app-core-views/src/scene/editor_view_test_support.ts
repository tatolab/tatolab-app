// An editor view as a Scene Render node reports it, worked out here the way the node works it out: the view
// matrix undoing the camera's world transform, and a perspective projection into Vulkan's clip space, y down.

import type { CameraSeen, EditorViewReported, LightSeen, PickReported, PrimOfANode, PrimShown } from "./editor_view_report";
import { orbitCameraTransform, type OrbitCamera } from "./orbit_camera";

/** The editor view `width` by `height` pixels from `camera`, with a vertical field of view of `fieldOfViewDegrees`. */
export function anEditorViewFrom(camera: OrbitCamera, width = 800, height = 600, fieldOfViewDegrees = 45, reports: { picked?: PickReported; shown?: PrimShown; lights?: readonly LightSeen[]; cameras?: readonly CameraSeen[]; nodes?: readonly PrimOfANode[] } = {}): EditorViewReported {
  const m = orbitCameraTransform(camera);
  const column = (index: number) => [m[index] ?? 0, m[4 + index] ?? 0, m[8 + index] ?? 0];
  const [x, y, z, place] = [column(0), column(1), column(2), column(3)];
  const along = (axis: number[]) => -((axis[0] ?? 0) * (place[0] ?? 0) + (axis[1] ?? 0) * (place[1] ?? 0) + (axis[2] ?? 0) * (place[2] ?? 0));
  const view = [...x, along(x), ...y, along(y), ...z, along(z), 0, 0, 0, 1];
  const focal = 1 / Math.tan((fieldOfViewDegrees * Math.PI) / 360);
  const projection = [focal / (width / height), 0, 0, 0, 0, -focal, 0, 0, 0, 0, 0, 0.1, 0, 0, -1, 0];
  return { view, projection, width, height, picked: reports.picked ?? null, shown: reports.shown ?? null, lights: reports.lights ?? [], cameras: reports.cameras ?? [], nodes: reports.nodes ?? [] };
}
