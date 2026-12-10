import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { StreamGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { editedStreamGraphOf, type EditedStreamGraph } from "../shared/stream_graph_edits";
import { modelForTheSceneObjectEdits, nameOfTheModelFor } from "./model_for_a_scene_object";

const SCENE = aGraphNode("glasses", { id: "glasses-id", outputs: [aGraphPort("stage")] });
const RENDERER = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("editor_view")] });
const FRAMES = { stream: "main", node: "glasses", path: "/World/Face/Frames", name: "Frames" };
const AT = { x: 320.4, y: 99.6 };

function aModel(name: string) {
  return aGraphNode(name, { id: `${name}-id`, inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part")], outputs: [aGraphPort("stage")] });
}

function edited(graph: StreamGraph): EditedStreamGraph {
  const read = editedStreamGraphOf({ ...graph, asset: "stream-asset" });
  if ("because" in read) throw new Error(read.because);
  return read;
}

const addedFrames = {
  operation: "add_node",
  stream: "stream-asset",
  type: "tatolab.scene.model:Model",
  name: "frames",
  studio: { position: [320, 100] },
  as: "placed",
};
const partSet = { operation: "set_node_input_value", stream: "stream-asset", node: "placed", input: "part", value: "/World/Face/Frames" };

test("a Model for the object is wired between the Scene node holding it and what its scene ran into", () => {
  const graph = edited(aStreamGraph([SCENE, RENDERER], [aGraphLink("1", ["glasses", "stage"], ["draw", "scene"])]));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "disconnect", stream: "stream-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", stream: "stream-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", stream: "stream-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
});

test("it goes after the last Model the scene already passes through, and every node that Model's scene ran into reads it from the new one", () => {
  const lens = aModel("lens");
  const other = aGraphNode("draw two", { id: "draw-two-id", inputs: [aGraphPort("scene")] });
  const graph = edited(
    aStreamGraph([SCENE, lens, RENDERER, other], [aGraphLink("1", ["glasses", "stage"], ["lens", "scene"]), aGraphLink("2", ["lens", "stage"], ["draw", "scene"]), aGraphLink("3", ["lens", "stage"], ["draw two", "scene"])]),
  );
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "disconnect", stream: "stream-asset", source: { node: "lens-id", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", stream: "stream-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "disconnect", stream: "stream-asset", source: { node: "lens-id", port: "stage" }, target: { node: "draw-two-id", port: "scene" } },
    { operation: "connect", stream: "stream-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-two-id", port: "scene" } },
    { operation: "connect", stream: "stream-asset", source: { node: "lens-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
});

test("a scene running into nothing gets the Model at its end alone; an object of another stream or of a node gone makes nothing", () => {
  const graph = edited(aStreamGraph([SCENE], []));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "connect", stream: "stream-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
  expect(modelForTheSceneObjectEdits(graph, "other", [], FRAMES, AT)).toEqual([]);
  expect(modelForTheSceneObjectEdits(graph, "main", [], { ...FRAMES, node: "gone" }, AT)).toEqual([]);
});

test("a chain that loops back on itself stops where it would come round again", () => {
  const first = aModel("first");
  const second = aModel("second");
  const graph = edited(aStreamGraph([SCENE, first, second], [aGraphLink("1", ["glasses", "stage"], ["first", "scene"]), aGraphLink("2", ["first", "stage"], ["second", "scene"]), aGraphLink("3", ["second", "stage"], ["first", "scene"])]));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT).at(-1)).toEqual({ operation: "connect", stream: "stream-asset", source: { node: "second-id", port: "stage" }, target: { node: "placed", port: "scene" } });
});

test("the Model is named for the object as the runtime casts a name, numbered past a name taken", () => {
  expect(nameOfTheModelFor(aStreamGraph([SCENE], []), "Left Lens")).toBe("left-lens");
  expect(nameOfTheModelFor(aStreamGraph([SCENE, aModel("frames"), aModel("frames-2")], []), "Frames")).toBe("frames-3");
  expect(nameOfTheModelFor(aStreamGraph([], []), "★")).toBe("model");
});

test("no Model is made inside a subgraph, for an object a Model already drives, or of a node handing no scene on", () => {
  const frames = aModel("frames");
  const driven = edited(
    aStreamGraph([SCENE, { ...frames, ports: { ...frames.ports, inputs: frames.ports.inputs.map((port) => (port.name === "part" ? { ...port, value: "/World/Face/Frames" } : port)) } }], [aGraphLink("1", ["glasses", "stage"], ["frames", "scene"])]),
  );
  expect(modelForTheSceneObjectEdits(driven, "main", [], FRAMES, AT)).toEqual([]);
  expect(modelForTheSceneObjectEdits(driven, "main", [], { ...FRAMES, path: "/World/Face/Lens", name: "Lens" }, AT)).not.toEqual([]);
  expect(modelForTheSceneObjectEdits(edited(aStreamGraph([SCENE], [])), "main", ["inner"], FRAMES, AT)).toEqual([]);
  const noScene = aGraphNode("glasses", { id: "glasses-id", outputs: [aGraphPort("video")] });
  expect(modelForTheSceneObjectEdits(edited(aStreamGraph([noScene], [])), "main", [], FRAMES, AT)).toEqual([]);
});
