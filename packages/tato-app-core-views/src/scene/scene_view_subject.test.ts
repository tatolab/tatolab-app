import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { expect, test } from "vitest";
import type { PrimOfANode } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";
import { FIRST_ORBIT_CAMERA } from "./orbit_camera";
import { modelDrivingTheRow, nodeOfThePrim, sceneViewSubjectOf, selectedPathOf } from "./scene_view_subject";

const SCENE = aGraphNode("room", { id: "room-id", outputs: [aGraphPort("stage"), aGraphPort("prims")] });
const RENDERER = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("render"), aGraphPort("editor_view")] });

/** The Scene Render reporting `nodes` as the prims the chain's nodes add or drive. */
function theRendererReporting(...nodes: PrimOfANode[]) {
  return { ...RENDERER, components: { ...RENDERER.components, contents: [{ path: "/EditorView", kind: "EditorView", properties: { ...anEditorViewFrom(FIRST_ORBIT_CAMERA, 800, 600, 45, { nodes }) } }] } };
}

/** A Model named `name` adding the shape `shape`, or driving `part` in its place. */
function aModel(name: string, { shape = { asset: "logo.glb" }, part = "" }: { shape?: { asset: string } | null; part?: string } = {}) {
  return aGraphNode(name, { id: `${name}-id`, inputs: [aGraphPort("scene"), aGraphPort("shape", { value: shape }), aGraphPort("part", { value: part })], outputs: [aGraphPort("stage")] });
}

test("shows the node drawing an editor view with the Scene node whose stage is linked into it, the link naming nodes by name", () => {
  expect(sceneViewSubjectOf(aCompGraph([SCENE, RENDERER], [aGraphLink("stage-in", ["room", "stage"], ["draw", "scene"])]))).toEqual({ kind: "scene", renderer: RENDERER, renderers: [RENDERER], scene: SCENE, objects: [] });
});

test("says when no node draws an editor view, or none has a stage linked in", () => {
  const drawingWithoutAView = aGraphNode("old", { inputs: [aGraphPort("scene")], outputs: [aGraphPort("render")] });
  expect(sceneViewSubjectOf(aCompGraph([SCENE, drawingWithoutAView], [aGraphLink("stage-in", ["room", "stage"], ["old", "scene"])]))).toEqual({ kind: "no_editor_view" });
  expect(sceneViewSubjectOf(aCompGraph([SCENE, RENDERER], []))).toEqual({ kind: "no_stage_linked", renderer: RENDERER, renderers: [RENDERER] });
});

test("follows a chain of nodes back to the Scene node at its start, with the prims the Scene Render reports each node of it adds or drives", () => {
  const logo = aModel("a-b");
  const glasses = aModel("glasses", { part: "/World/Face" });
  const key = aGraphNode("a b", { id: "key-id", inputs: [aGraphPort("scene")], outputs: [aGraphPort("stage")] });
  const renderer = theRendererReporting(
    { path: "/Added/a_b", node_id: "a-b-id", is_its: "object" },
    { path: "/World/Face", node_id: "glasses-id", is_its: "part" },
    { path: "/Added/gone", node_id: "deleted since-id", is_its: "object" },
    { path: "/AddedLights/a_b", node_id: "key-id", is_its: "light" },
  );
  const graph = aCompGraph(
    [renderer, key, glasses, logo, SCENE],
    [aGraphLink("1", ["room", "stage"], ["a-b", "scene"]), aGraphLink("2", ["a-b", "stage"], ["glasses", "scene"]), aGraphLink("3", ["glasses", "stage"], ["a b", "scene"]), aGraphLink("4", ["a b", "stage"], ["draw", "scene"])],
  );
  expect(sceneViewSubjectOf(graph)).toEqual({
    kind: "scene",
    renderer,
    renderers: [renderer],
    scene: SCENE,
    objects: [
      { path: "/Added/a_b", node: logo, is_its: "object" },
      { path: "/World/Face", node: glasses, is_its: "part" },
      { path: "/AddedLights/a_b", node: key, is_its: "light" },
    ],
  });
});

test("a chain starting at a Model with nothing linked in starts its scene there, its object not known until the Scene Render reports it", () => {
  const logo = aModel("Logo");
  const links = [aGraphLink("logo-draw", ["Logo", "stage"], ["draw", "scene"])];
  expect(sceneViewSubjectOf(aCompGraph([logo, RENDERER], links))).toMatchObject({ kind: "scene", scene: logo, objects: [] });
  const reporting = theRendererReporting({ path: "/Added/Logo", node_id: "Logo-id", is_its: "object" });
  expect(sceneViewSubjectOf(aCompGraph([logo, reporting], links))).toMatchObject({ kind: "scene", scene: logo, objects: [{ path: "/Added/Logo", node: logo, is_its: "object" }] });
});

test("a chain that loops back on itself ends where it would come round again", () => {
  const first = aModel("first");
  const second = aModel("second");
  const graph = aCompGraph([first, second, RENDERER], [aGraphLink("1", ["first", "stage"], ["second", "scene"]), aGraphLink("2", ["second", "stage"], ["first", "scene"]), aGraphLink("3", ["second", "stage"], ["draw", "scene"])]);
  expect(sceneViewSubjectOf(graph)).toMatchObject({ kind: "scene", scene: first });
});

test("shows the Scene Render the person chose where a comp has several, the first while none is chosen or the chosen one is gone", () => {
  const other = aGraphNode("draw two", { id: "draw-two-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("editor_view")] });
  const graph = aCompGraph([SCENE, RENDERER, other], [aGraphLink("1", ["room", "stage"], ["draw", "scene"]), aGraphLink("2", ["room", "stage"], ["draw two", "scene"])]);
  expect(sceneViewSubjectOf(graph)).toMatchObject({ renderer: RENDERER, renderers: [RENDERER, other] });
  expect(sceneViewSubjectOf(graph, "draw-two-id")).toMatchObject({ renderer: other, renderers: [RENDERER, other] });
  expect(sceneViewSubjectOf(graph, "gone-id")).toMatchObject({ renderer: RENDERER });
});

test("a prim under a node's object belongs to the node nearest it, and a prim of the scene's own or one only sharing its name's start to none", () => {
  const logo = aModel("Logo");
  const glasses = aModel("glasses", { part: "/World/Face" });
  const lens = aModel("lens", { part: "/World/Face/Lens" });
  const objects = [
    { path: "/Added/Logo", node: logo, is_its: "object" as const },
    { path: "/World/Face/Lens", node: lens, is_its: "part" as const },
    { path: "/World/Face", node: glasses, is_its: "part" as const },
  ];
  expect(nodeOfThePrim(objects, "/Added/Logo")).toBe(logo);
  expect(nodeOfThePrim(objects, "/Added/Logo/Mesh_0")).toBe(logo);
  expect(nodeOfThePrim(objects, "/Added/Logo_1")).toBeUndefined();
  expect(nodeOfThePrim(objects, "/World/Desk")).toBeUndefined();
  expect(nodeOfThePrim(objects, "/World/Face/Frames")).toBe(glasses);
  expect(nodeOfThePrim(objects, "/World/Face/Lens/Glass")).toBe(lens);
});

test("a row of the Scene node is driven by the Model at work whose part it is, along a chain from that Scene node", () => {
  const lens = aModel("lens", { part: "World/Face/Lens/" });
  const elsewhere = aModel("elsewhere", { part: "/World/Desk" });
  const notReady = { ...aModel("gone", { part: "/World/Lamp" }), components: { failed_because: null, process_raising_because: null, not_ready_because: "Model passes the scene on unchanged: no /World/Lamp" } };
  const otherScene = aGraphNode("other", { id: "other-id", outputs: [aGraphPort("stage")] });
  const graph = aCompGraph(
    [SCENE, otherScene, lens, elsewhere, notReady, RENDERER],
    [aGraphLink("1", ["room", "stage"], ["lens", "scene"]), aGraphLink("2", ["lens", "stage"], ["gone", "scene"]), aGraphLink("3", ["other", "stage"], ["elsewhere", "scene"]), aGraphLink("4", ["gone", "stage"], ["draw", "scene"])],
  );
  expect(modelDrivingTheRow(graph, SCENE, "/World/Face/Lens")).toBe(lens);
  expect(modelDrivingTheRow(graph, SCENE, "/World/Face")).toBeUndefined();
  expect(modelDrivingTheRow(graph, SCENE, "/World/Desk")).toBeUndefined();
  expect(modelDrivingTheRow(graph, otherScene, "/World/Desk")).toBe(elsewhere);
  expect(modelDrivingTheRow(graph, SCENE, "/World/Lamp")).toBeUndefined();
});

test("the prim selected is a row of the Scene node, or the object a node selected adds or drives, and nothing of another comp or kind", () => {
  const logo = aModel("Logo");
  const lens = aModel("lens", { part: "/World/Face/Lens" });
  const renderer = theRendererReporting({ path: "/Added/Logo", node_id: "Logo-id", is_its: "object" }, { path: "/World/Face/Lens", node_id: "lens-id", is_its: "part" });
  const subject = sceneViewSubjectOf(
    aCompGraph([SCENE, logo, lens, renderer], [aGraphLink("1", ["room", "stage"], ["Logo", "scene"]), aGraphLink("2", ["Logo", "stage"], ["lens", "scene"]), aGraphLink("3", ["lens", "stage"], ["draw", "scene"])]),
  );
  if (subject.kind !== "scene") throw new Error("the chain is not followed");
  expect(selectedPathOf(subject, { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Desk" }, "main")).toBe("/World/Desk");
  expect(selectedPathOf(subject, { kind: "node", comp: "main", node: "Logo" }, "main")).toBe("/Added/Logo");
  expect(selectedPathOf(subject, { kind: "node", comp: "main", node: "lens" }, "main")).toBe("/World/Face/Lens");
  expect(selectedPathOf(subject, { kind: "node", comp: "main", node: "Logo", level: ["look"] }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node", comp: "main", node: "draw" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node_contents_row", comp: "other", node: "room", path: "/World/Desk" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node", comp: "other", node: "Logo" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "nothing" }, "main")).toBeNull();
  expect(selectedPathOf(subject, null, "main")).toBeNull();
});
