import { aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { expect, test } from "vitest";
import { editorViewReportedBy, fieldOfViewDegreesOf, isOnTheView, pointAtTheSizeAskedFor, pointInTheView, pointsTowardTheCamera, pointUnderThePointer, worldLengthOfAPixelAt } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";

const LOOKING_DOWN_MINUS_Z = { target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 } as const;

test("reads the EditorView row a Scene Render node reports, with the prim its latest pick found and the prim it was asked to show", () => {
  const view = Array.from({ length: 16 }, (_, index) => index);
  const node = aGraphNode("render", {
    components: {
      contents: [
        { path: "/EditorView", kind: "EditorView", properties: { view, projection: view, width: 640, height: 360, picked: { request: 3, path: "/World/Cube", pivot: [1, 2, 3], axes: [[1, 0, 0], [0, 2, 0], [0, 0, 1]] }, shown: { path: "/World/Lamp", pivot: [0, 1, 0], axes: [[2, 0, 0], [0, 2, 0], [0, 0, 2]] } } },
      ],
    },
  });
  expect(editorViewReportedBy(node)).toEqual({
    view,
    projection: view,
    width: 640,
    height: 360,
    picked: { request: 3, path: "/World/Cube" },
    shown: { path: "/World/Lamp", pivot: [0, 1, 0], axes: [[2, 0, 0], [0, 2, 0], [0, 0, 2]] },
    lights: [],
    cameras: [],
    nodes: [],
  });
});

test("reads the prims the scene's nodes add or drive, passing over one of another form or a kind not known here", () => {
  const view = Array.from({ length: 16 }, () => 0);
  const logo = { path: "/Added/Logo", node_id: "Logo-id", is_its: "object" };
  const key = { path: "/AddedLights/Key", node_id: "Key-id", is_its: "light" };
  const nodes = [logo, { path: "/Added/Fog", node_id: "Fog-id", is_its: "volume" }, { path: "/Added/Nameless" }, null, key];
  const node = aGraphNode("render", { components: { contents: [{ path: "/EditorView", kind: "EditorView", properties: { view, projection: view, width: 4, height: 4, nodes } }] } });
  expect(editorViewReportedBy(node)?.nodes).toEqual([logo, key]);
});

test("reads each light with its kind and where it is, passing over one of another form or a kind not known here", () => {
  const view = Array.from({ length: 16 }, () => 0);
  const key = { path: "/AddedLights/Key", kind: "spot", pivot: [1, 2, 3], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
  const lights = [key, { ...key, kind: "laser" }, { ...key, pivot: null }, null];
  const node = aGraphNode("render", { components: { contents: [{ path: "/EditorView", kind: "EditorView", properties: { view, projection: view, width: 4, height: 4, lights } }] } });
  expect(editorViewReportedBy(node)?.lights).toEqual([key]);
});

test("reads each camera with what it sees, passing over one of another form or that sees nothing", () => {
  const view = Array.from({ length: 16 }, () => 0);
  const shot = { path: "/World/Shot", pivot: [1, 2, 3], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sees: [0.6, 0.4], orthographic: false, looked_through: true };
  const cameras = [shot, { ...shot, sees: [0, 0.4] }, { ...shot, sees: null }, { ...shot, pivot: null }, null];
  const node = aGraphNode("render", { components: { contents: [{ path: "/EditorView", kind: "EditorView", properties: { view, projection: view, width: 4, height: 4, cameras } }] } });
  expect(editorViewReportedBy(node)?.cameras).toEqual([shot]);
});

test("reads a pick that found nothing, a shown path naming no mesh as none, and no report from a node reporting none or one of another form", () => {
  const view = Array.from({ length: 16 }, () => 0);
  const reportOf = (properties: Record<string, unknown>) => editorViewReportedBy(aGraphNode("render", { components: { contents: [{ path: "/EditorView", kind: "EditorView", properties }] } }));
  const nothing = reportOf({ view, projection: view, width: 4, height: 4, picked: { request: 1, path: null, pivot: null, axes: null }, shown: { path: "/World", pivot: null, axes: null } });
  expect(nothing?.picked).toEqual({ request: 1, path: null });
  expect(nothing?.shown).toBeNull();
  expect(reportOf({ view, projection: view.slice(1), width: 4, height: 4 })).toBeNull();
  expect(reportOf({ view, projection: view, width: 0, height: 4 })).toBeNull();
  expect(editorViewReportedBy(aGraphNode("render"))).toBeNull();
});

test("places a world point in the view's pixels, y down, and none behind the camera", () => {
  const reported = anEditorViewFrom(LOOKING_DOWN_MINUS_Z, 800, 600, 90);
  expect(pointInTheView(reported, [0, 0, 0])).toEqual({ x: 400, y: 300 });
  const up = pointInTheView(reported, [0, 1, 0]);
  const right = pointInTheView(reported, [1, 0, 0]);
  expect(up?.x).toBeCloseTo(400, 9);
  expect(up?.y).toBeCloseTo(270, 9);
  expect(right?.x).toBeCloseTo(430, 9);
  expect(pointInTheView(reported, [0, 0, 20])).toBeNull();
});

test("tells a direction toward the camera from one away, a pixel's length in the world, and the field of view", () => {
  const reported = anEditorViewFrom(LOOKING_DOWN_MINUS_Z, 800, 600, 90);
  expect(pointsTowardTheCamera(reported, [0, 0, 1])).toBe(true);
  expect(pointsTowardTheCamera(reported, [0, 0, -1])).toBe(false);
  // 10 units off with a 90° view, the view is 20 units tall across 600 pixels.
  expect(worldLengthOfAPixelAt(reported, [0, 0, 0])).toBeCloseTo(20 / 600, 9);
  expect(fieldOfViewDegreesOf(reported)).toBeCloseTo(90, 9);
});

test("finds the view's pixel under the pointer, the picture fitted whole and centered in its box", () => {
  const box = { left: 100, top: 50, width: 400, height: 400 };
  // An 800 by 400 view fits 400 by 200, centered 100 down the box.
  expect(pointUnderThePointer(box, 800, 400, 300, 250)).toEqual({ x: 400, y: 200 });
  const above = pointUnderThePointer(box, 800, 400, 300, 100);
  expect(above).toEqual({ x: 400, y: -100 });
  expect(above !== null && isOnTheView(above, 800, 400)).toBe(false);
  expect(pointUnderThePointer({ ...box, width: 0 }, 800, 400, 0, 0)).toBeNull();
});

test("finds where a point of a picture still drawn at the size before stands at the size asked for", () => {
  expect(pointAtTheSizeAskedFor({ x: 500, y: 300 }, { width: 800, height: 400 }, { width: 600, height: 200 })).toEqual({ x: 350, y: 150 });
  expect(pointAtTheSizeAskedFor({ x: 500, y: 300 }, { width: 800, height: 400 }, { width: 800, height: 400 })).toEqual({ x: 500, y: 300 });
});
