import { aGraphNode } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { pointInTheView } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";
import { GIZMO_HANDLE_PIXELS, gizmoDragBegun, gizmoDragMovedTo, gizmoHandlesDrawn, poseEditOfTheDrag, primPoseOf, type GizmoPlacement, type PrimPose } from "./scene_gizmo";
import { rotationAbout, rotationOfTheEulerAngles, times, type Vector } from "./vectors";

// Seen from +Z, 10 units off with a 90° view: a unit at the origin is 30 pixels, and a 90 pixel handle 3 units long.
const VIEW = anEditorViewFrom({ target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 }, 800, 600, 90);
const AT_THE_ORIGIN: GizmoPlacement = {
  pivot: [0, 0, 0],
  axes: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
};
const STILL: PrimPose = { translate: [0, 0, 0], rotate: [0, 0, 0], scale: [1, 1, 1] };
const CENTRE = { x: 400, y: 300 };

function rounded(vector: Vector): number[] {
  return vector.map((each) => Number(each.toFixed(6)) + 0);
}

test("reads a prim's pose from the Scene node's row, a part it doesn't report reading as none, and none for a prim with no pose", () => {
  const scene = aGraphNode("room", {
    components: {
      contents: [
        { path: "/World/Cube", kind: "Mesh", properties: { translate: [1, 2, 3], rotate: [0, 45, 0] } },
        { path: "/World/Looks", kind: "Scope", properties: { diffuseColor: [1, 0, 0] } },
      ],
    },
  });
  expect(primPoseOf(scene, "/World/Cube")).toEqual({ translate: [1, 2, 3], rotate: [0, 45, 0], scale: [1, 1, 1] });
  expect(primPoseOf(scene, "/World/Looks")).toBeNull();
  expect(primPoseOf(scene, "/World/Gone")).toBeNull();
});

test("draws an arrow along each world axis to move, a scale handle along each of the prim's own, and a ring about each to turn", () => {
  const turned: GizmoPlacement = { pivot: [0, 0, 0], axes: [times(rotationAbout(2, 90), [2, 0, 0]), times(rotationAbout(2, 90), [0, 1, 0]), [0, 0, 1]] };
  const arrows = gizmoHandlesDrawn(VIEW, turned, "move");
  expect(arrows.map(({ axis }) => axis)).toEqual([0, 1, 2]);
  expect(arrows[0]?.points[1]?.x).toBeCloseTo(400 + GIZMO_HANDLE_PIXELS, 6);
  // The prim's X is turned onto the world's Y, so its scale handle points up the view, whatever its scale.
  const scaleHandles = gizmoHandlesDrawn(VIEW, turned, "scale");
  expect(scaleHandles[0]?.points[1]?.x).toBeCloseTo(400, 6);
  expect(scaleHandles[0]?.points[1]?.y).toBeCloseTo(300 - GIZMO_HANDLE_PIXELS, 6);
  const rings = gizmoHandlesDrawn(VIEW, AT_THE_ORIGIN, "rotate");
  // The ring about Z faces the camera: a circle 0.8 of a handle across about the pivot.
  for (const point of rings[2]?.points ?? []) expect(Math.hypot(point.x - 400, point.y - 300)).toBeCloseTo(GIZMO_HANDLE_PIXELS * 0.8, 6);
  expect(gizmoHandlesDrawn(VIEW, { ...AT_THE_ORIGIN, pivot: [0, 0, 20] }, "move")).toEqual([]);
});

test("moves a prim along the arrow dragged by as far as the pointer goes along it on screen", () => {
  const drag = gizmoDragMovedTo(VIEW, gizmoDragBegun(VIEW, "move", 0, STILL, AT_THE_ORIGIN, { x: 490, y: 300 }), { x: 520, y: 340 });
  // 30 pixels along X, the pointer's 40 down crossing it, is one unit.
  expect(rounded(drag.pose.translate)).toEqual([1, 0, 0]);
  expect(rounded(drag.placement.pivot)).toEqual([1, 0, 0]);
  expect(poseEditOfTheDrag(drag)).toEqual({ name: "translate", value: drag.pose.translate });
});

test("moves a prim under a turned and scaled parent by the step in its parent's space that moves it along the world axis", () => {
  // The parent turns a quarter about Z and doubles everything, so the world's X is the parent's -Y, halved.
  const parentTurn = rotationAbout(2, 90);
  const underTheParent: GizmoPlacement = { pivot: [0, 0, 0], axes: [times(parentTurn, [2, 0, 0]), times(parentTurn, [0, 2, 0]), [0, 0, 2]] };
  const drag = gizmoDragMovedTo(VIEW, gizmoDragBegun(VIEW, "move", 0, STILL, underTheParent, { x: 400, y: 300 }), { x: 460, y: 300 });
  expect(rounded(drag.placement.pivot)).toEqual([2, 0, 0]);
  expect(rounded(drag.pose.translate)).toEqual([0, -1, 0]);
});

test("turns a prim about its own axis by the angle the pointer sweeps about the pivot, the way the ring is seen", () => {
  const begun = gizmoDragBegun(VIEW, "rotate", 2, STILL, AT_THE_ORIGIN, { x: 472, y: 300 });
  // A sweep from the right of the pivot to above it is a quarter turn anticlockwise on screen, so +90° about Z, which faces the camera.
  const drag = gizmoDragMovedTo(VIEW, gizmoDragMovedTo(VIEW, begun, { x: 451, y: 249 }), { x: 400, y: 228 });
  expect(rounded(drag.pose.rotate)).toEqual([0, 0, 90]);
  expect(rounded(drag.placement.axes[0])).toEqual([0, 1, 0]);
  expect(poseEditOfTheDrag(drag).name).toBe("rotate");
});

test("turns a prim already turned about its own axis, not the world's", () => {
  const turnedAboutY: PrimPose = { ...STILL, rotate: [0, 90, 0] };
  const turn = rotationOfTheEulerAngles([0, 90, 0]);
  const placement: GizmoPlacement = { pivot: [0, 0, 0], axes: [times(turn, [1, 0, 0]), [0, 1, 0], times(turn, [0, 0, 1])] };
  // The prim's X points away from the camera, so a quarter sweep anticlockwise on screen is -90° about it.
  const begun = gizmoDragBegun(VIEW, "rotate", 0, turnedAboutY, placement, { x: 472, y: 300 });
  const drag = gizmoDragMovedTo(VIEW, gizmoDragMovedTo(VIEW, begun, { x: 451, y: 249 }), { x: 400, y: 228 });
  // Turned about its own X, its Y lies along the world's -X; turned about the world's X it would lie along -Z.
  expect(rounded(times(rotationOfTheEulerAngles(drag.pose.rotate), [0, 1, 0]))).toEqual([-1, 0, 0]);
  expect(rounded(drag.placement.axes[1])).toEqual([-1, 0, 0]);
});

test("scales a prim along its own axis by how far the handle is pulled for its length, never to nothing", () => {
  const pulled = gizmoDragMovedTo(VIEW, gizmoDragBegun(VIEW, "scale", 0, STILL, AT_THE_ORIGIN, { x: 490, y: 300 }), { x: 535, y: 300 });
  expect(rounded(pulled.pose.scale)).toEqual([1.5, 1, 1]);
  expect(rounded(pulled.placement.axes[0])).toEqual([1.5, 0, 0]);
  const crushed = gizmoDragMovedTo(VIEW, gizmoDragBegun(VIEW, "scale", 0, STILL, AT_THE_ORIGIN, { x: 490, y: 300 }), { x: 0, y: 300 });
  expect(crushed.pose.scale[0]).toBeCloseTo(0.01, 9);
  expect(pointInTheView(VIEW, [0, 0, 0])).toEqual(CENTRE);
});
