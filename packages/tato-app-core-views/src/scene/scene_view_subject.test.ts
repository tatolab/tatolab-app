import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { modelDrivingTheRow, modelOfThePrim, sceneViewSubjectOf, selectedPathOf } from "./scene_view_subject";

const SCENE = aGraphNode("room", { id: "room-id", outputs: [aGraphPort("stage"), aGraphPort("prims")] });
const RENDERER = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("render"), aGraphPort("editor_view")] });

/** A Model named `name` adding the shape `shape`, or driving `part` in its place. */
function aModel(name: string, { shape = { asset: "logo.glb" }, part = "" }: { shape?: { asset: string } | null; part?: string } = {}) {
  return aGraphNode(name, { id: `${name}-id`, inputs: [aGraphPort("scene"), aGraphPort("shape", { value: shape }), aGraphPort("part", { value: part })], outputs: [aGraphPort("stage")] });
}

test("shows the node drawing an editor view with the Scene node whose stage is linked into it, the link naming nodes by name", () => {
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, RENDERER], [aGraphLink("stage-in", ["room", "stage"], ["draw", "scene"])]))).toEqual({ kind: "scene", renderer: RENDERER, renderers: [RENDERER], scene: SCENE, objects: [] });
});

test("says when no node draws an editor view, or none has a stage linked in", () => {
  const drawingWithoutAView = aGraphNode("old", { inputs: [aGraphPort("scene")], outputs: [aGraphPort("render")] });
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, drawingWithoutAView], [aGraphLink("stage-in", ["room", "stage"], ["old", "scene"])]))).toEqual({ kind: "no_editor_view" });
  expect(sceneViewSubjectOf(aStreamGraph([SCENE, RENDERER], []))).toEqual({ kind: "no_stage_linked", renderer: RENDERER, renderers: [RENDERER] });
});

test("follows a chain of Models back to the Scene node at its start, each Model adding its object under /Added in the order of the chain", () => {
  const logo = aModel("Logo");
  const plant = aModel("potted plant");
  const graph = aStreamGraph(
    [RENDERER, plant, logo, SCENE],
    [aGraphLink("room-logo", ["room", "stage"], ["Logo", "scene"]), aGraphLink("logo-plant", ["Logo", "stage"], ["potted plant", "scene"]), aGraphLink("plant-draw", ["potted plant", "stage"], ["draw", "scene"])],
  );
  expect(sceneViewSubjectOf(graph)).toEqual({
    kind: "scene",
    renderer: RENDERER,
    renderers: [RENDERER],
    scene: SCENE,
    objects: [
      { path: "/Added/Logo", model: logo, how: "added" },
      { path: "/Added/potted_plant", model: plant, how: "added" },
    ],
  });
});

test("a chain starting at a Model with nothing linked in starts its scene there", () => {
  const logo = aModel("Logo");
  const subject = sceneViewSubjectOf(aStreamGraph([logo, RENDERER], [aGraphLink("logo-draw", ["Logo", "stage"], ["draw", "scene"])]));
  expect(subject).toMatchObject({ kind: "scene", scene: logo, objects: [{ path: "/Added/Logo", model: logo, how: "added" }] });
});

test("a Model driving a part drives it in place of adding, one picking no shape adds nothing, and names the scene would take twice are numbered as the scene numbers them", () => {
  const driving = aModel("glasses", { part: "/World/Face" });
  const shapeless = aModel("empty", { shape: null });
  const first = aModel("a-b");
  const second = aModel("a b");
  const digits = aModel("2d");
  const graph = aStreamGraph(
    [SCENE, driving, shapeless, first, second, digits, RENDERER],
    [
      aGraphLink("1", ["room", "stage"], ["glasses", "scene"]),
      aGraphLink("2", ["glasses", "stage"], ["empty", "scene"]),
      aGraphLink("3", ["empty", "stage"], ["a-b", "scene"]),
      aGraphLink("4", ["a-b", "stage"], ["a b", "scene"]),
      aGraphLink("5", ["a b", "stage"], ["2d", "scene"]),
      aGraphLink("6", ["2d", "stage"], ["draw", "scene"]),
    ],
  );
  const subject = sceneViewSubjectOf(graph);
  expect(subject.kind === "scene" ? subject.objects.map((object) => [object.path, object.model.name, object.how]) : []).toEqual([
    ["/World/Face", "glasses", "driven"],
    ["/Added/a_b", "a-b", "added"],
    ["/Added/a_b_1", "a b", "added"],
    ["/Added/_2d", "2d", "added"],
  ]);
});

test("a chain that loops back on itself ends where it would come round again", () => {
  const first = aModel("first");
  const second = aModel("second");
  const graph = aStreamGraph([first, second, RENDERER], [aGraphLink("1", ["first", "stage"], ["second", "scene"]), aGraphLink("2", ["second", "stage"], ["first", "scene"]), aGraphLink("3", ["second", "stage"], ["draw", "scene"])]);
  expect(sceneViewSubjectOf(graph)).toMatchObject({ kind: "scene", scene: first });
});

test("shows the Scene Render the person chose where a stream has several, the first while none is chosen or the chosen one is gone", () => {
  const other = aGraphNode("draw two", { id: "draw-two-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("editor_view")] });
  const graph = aStreamGraph([SCENE, RENDERER, other], [aGraphLink("1", ["room", "stage"], ["draw", "scene"]), aGraphLink("2", ["room", "stage"], ["draw two", "scene"])]);
  expect(sceneViewSubjectOf(graph)).toMatchObject({ renderer: RENDERER, renderers: [RENDERER, other] });
  expect(sceneViewSubjectOf(graph, "draw-two-id")).toMatchObject({ renderer: other, renderers: [RENDERER, other] });
  expect(sceneViewSubjectOf(graph, "gone-id")).toMatchObject({ renderer: RENDERER });
});

test("a prim under a Model's object belongs to the Model nearest it, and a prim of the scene's own or one only sharing its name's start to none", () => {
  const logo = aModel("Logo");
  const glasses = aModel("glasses", { part: "/World/Face" });
  const lens = aModel("lens", { part: "/World/Face/Lens" });
  const objects = [
    { path: "/Added/Logo", model: logo, how: "added" as const },
    { path: "/World/Face/Lens", model: lens, how: "driven" as const },
    { path: "/World/Face", model: glasses, how: "driven" as const },
  ];
  expect(modelOfThePrim(objects, "/Added/Logo")).toBe(logo);
  expect(modelOfThePrim(objects, "/Added/Logo/Mesh_0")).toBe(logo);
  expect(modelOfThePrim(objects, "/Added/Logo_1")).toBeUndefined();
  expect(modelOfThePrim(objects, "/World/Desk")).toBeUndefined();
  expect(modelOfThePrim(objects, "/World/Face/Frames")).toBe(glasses);
  expect(modelOfThePrim(objects, "/World/Face/Lens/Glass")).toBe(lens);
});

test("a row of the Scene node is driven by the Model at work whose part it is, along a chain from that Scene node", () => {
  const lens = aModel("lens", { part: "World/Face/Lens/" });
  const elsewhere = aModel("elsewhere", { part: "/World/Desk" });
  const notReady = { ...aModel("gone", { part: "/World/Lamp" }), components: { failed_because: null, process_raising_because: null, not_ready_because: "Model passes the scene on unchanged: no /World/Lamp" } };
  const otherScene = aGraphNode("other", { id: "other-id", outputs: [aGraphPort("stage")] });
  const graph = aStreamGraph(
    [SCENE, otherScene, lens, elsewhere, notReady, RENDERER],
    [aGraphLink("1", ["room", "stage"], ["lens", "scene"]), aGraphLink("2", ["lens", "stage"], ["gone", "scene"]), aGraphLink("3", ["other", "stage"], ["elsewhere", "scene"]), aGraphLink("4", ["gone", "stage"], ["draw", "scene"])],
  );
  expect(modelDrivingTheRow(graph, SCENE, "/World/Face/Lens")).toBe(lens);
  expect(modelDrivingTheRow(graph, SCENE, "/World/Face")).toBeUndefined();
  expect(modelDrivingTheRow(graph, SCENE, "/World/Desk")).toBeUndefined();
  expect(modelDrivingTheRow(graph, otherScene, "/World/Desk")).toBe(elsewhere);
  expect(modelDrivingTheRow(graph, SCENE, "/World/Lamp")).toBeUndefined();
});

test("the prim selected is a row of the Scene node, or the object a Model selected adds or drives, and nothing of another stream or kind", () => {
  const logo = aModel("Logo");
  const lens = aModel("lens", { part: "/World/Face/Lens" });
  const subject = sceneViewSubjectOf(
    aStreamGraph([SCENE, logo, lens, RENDERER], [aGraphLink("1", ["room", "stage"], ["Logo", "scene"]), aGraphLink("2", ["Logo", "stage"], ["lens", "scene"]), aGraphLink("3", ["lens", "stage"], ["draw", "scene"])]),
  );
  if (subject.kind !== "scene") throw new Error("the chain is not followed");
  expect(selectedPathOf(subject, { kind: "node_contents_row", stream: "main", node: "room", path: "/World/Desk" }, "main")).toBe("/World/Desk");
  expect(selectedPathOf(subject, { kind: "node", stream: "main", node: "Logo" }, "main")).toBe("/Added/Logo");
  expect(selectedPathOf(subject, { kind: "node", stream: "main", node: "lens" }, "main")).toBe("/World/Face/Lens");
  expect(selectedPathOf(subject, { kind: "node", stream: "main", node: "Logo", level: ["look"] }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node", stream: "main", node: "draw" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node_contents_row", stream: "other", node: "room", path: "/World/Desk" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "node", stream: "other", node: "Logo" }, "main")).toBeNull();
  expect(selectedPathOf(subject, { kind: "nothing" }, "main")).toBeNull();
  expect(selectedPathOf(subject, null, "main")).toBeNull();
});

test("a Model reporting it passes the scene on unchanged, as one whose shape is missing does, adds nothing, so the next one keeps the name the scene gives it", () => {
  const missing = { ...aModel("a-b"), components: { failed_because: null, process_raising_because: null, not_ready_because: "Model passes the scene on unchanged: its shape logo.glb is missing" } };
  const next = aModel("a b");
  const graph = aStreamGraph([SCENE, missing, next, RENDERER], [aGraphLink("1", ["room", "stage"], ["a-b", "scene"]), aGraphLink("2", ["a-b", "stage"], ["a b", "scene"]), aGraphLink("3", ["a b", "stage"], ["draw", "scene"])]);
  const subject = sceneViewSubjectOf(graph);
  expect(subject.kind === "scene" ? subject.objects.map((object) => [object.path, object.model.name]) : []).toEqual([["/Added/a_b", "a b"]]);
});
