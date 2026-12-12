import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { editedCompGraphOf, type EditedCompGraph } from "../shared/comp_graph_edits";
import { modelForTheSceneObjectEdits, nameOfTheModelFor } from "./model_for_a_scene_object";

const SCENE = aGraphNode("glasses", { id: "glasses-id", outputs: [aGraphPort("stage")] });
const RENDERER = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("pick_at")], outputs: [aGraphPort("editor_view")] });
const FRAMES = { stream: "main", node: "glasses", path: "/World/Face/Frames", name: "Frames" };
const AT = { x: 320.4, y: 99.6 };

function aModel(name: string) {
  return aGraphNode(name, { id: `${name}-id`, inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part")], outputs: [aGraphPort("stage")] });
}

function edited(graph: CompGraph): EditedCompGraph {
  const read = editedCompGraphOf({ ...graph, asset: "comp-asset" });
  if ("because" in read) throw new Error(read.because);
  return read;
}

const addedFrames = {
  operation: "add_node",
  comp: "comp-asset",
  type: "tatolab.scene.model:Model",
  name: "frames",
  studio: { position: [320, 100] },
  as: "placed",
};
const partSet = { operation: "set_node_input_value", comp: "comp-asset", node: "placed", input: "part", value: "/World/Face/Frames" };

test("a Model for the object is wired between the Scene node holding it and what its scene ran into", () => {
  const graph = edited(aCompGraph([SCENE, RENDERER], [aGraphLink("1", ["glasses", "stage"], ["draw", "scene"])]));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "disconnect", comp: "comp-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", comp: "comp-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", comp: "comp-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
});

test("it goes after the last Model the scene already passes through, and every node that Model's scene ran into reads it from the new one", () => {
  const lens = aModel("lens");
  const other = aGraphNode("draw two", { id: "draw-two-id", inputs: [aGraphPort("scene")] });
  const graph = edited(
    aCompGraph([SCENE, lens, RENDERER, other], [aGraphLink("1", ["glasses", "stage"], ["lens", "scene"]), aGraphLink("2", ["lens", "stage"], ["draw", "scene"]), aGraphLink("3", ["lens", "stage"], ["draw two", "scene"])]),
  );
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "disconnect", comp: "comp-asset", source: { node: "lens-id", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", comp: "comp-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "disconnect", comp: "comp-asset", source: { node: "lens-id", port: "stage" }, target: { node: "draw-two-id", port: "scene" } },
    { operation: "connect", comp: "comp-asset", source: { node: "placed", port: "stage" }, target: { node: "draw-two-id", port: "scene" } },
    { operation: "connect", comp: "comp-asset", source: { node: "lens-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
});

test("a scene running into nothing gets the Model at its end alone; an object of another stream or of a node gone makes nothing", () => {
  const graph = edited(aCompGraph([SCENE], []));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT)).toEqual([
    addedFrames,
    partSet,
    { operation: "connect", comp: "comp-asset", source: { node: "glasses-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
  expect(modelForTheSceneObjectEdits(graph, "other", [], FRAMES, AT)).toEqual([]);
  expect(modelForTheSceneObjectEdits(graph, "main", [], { ...FRAMES, node: "gone" }, AT)).toEqual([]);
});

test("a chain that loops back on itself stops where it would come round again", () => {
  const first = aModel("first");
  const second = aModel("second");
  const graph = edited(aCompGraph([SCENE, first, second], [aGraphLink("1", ["glasses", "stage"], ["first", "scene"]), aGraphLink("2", ["first", "stage"], ["second", "scene"]), aGraphLink("3", ["second", "stage"], ["first", "scene"])]));
  expect(modelForTheSceneObjectEdits(graph, "main", [], FRAMES, AT).at(-1)).toEqual({ operation: "connect", comp: "comp-asset", source: { node: "second-id", port: "stage" }, target: { node: "placed", port: "scene" } });
});

test("the Model is named for the object as the runtime casts a name, numbered past a name taken", () => {
  expect(nameOfTheModelFor(aCompGraph([SCENE], []), "Left Lens")).toBe("left-lens");
  expect(nameOfTheModelFor(aCompGraph([SCENE, aModel("frames"), aModel("frames-2")], []), "Frames")).toBe("frames-3");
  expect(nameOfTheModelFor(aCompGraph([], []), "★")).toBe("model");
});

test("no Model is made inside a subgraph, for an object a Model already drives, or of a node handing no scene on", () => {
  const frames = aModel("frames");
  const driven = edited(
    aCompGraph([SCENE, { ...frames, ports: { ...frames.ports, inputs: frames.ports.inputs.map((port) => (port.name === "part" ? { ...port, value: "/World/Face/Frames" } : port)) } }], [aGraphLink("1", ["glasses", "stage"], ["frames", "scene"])]),
  );
  expect(modelForTheSceneObjectEdits(driven, "main", [], FRAMES, AT)).toEqual([]);
  expect(modelForTheSceneObjectEdits(driven, "main", [], { ...FRAMES, path: "/World/Face/Lens", name: "Lens" }, AT)).not.toEqual([]);
  expect(modelForTheSceneObjectEdits(edited(aCompGraph([SCENE], [])), "main", ["inner"], FRAMES, AT)).toEqual([]);
  const noScene = aGraphNode("glasses", { id: "glasses-id", outputs: [aGraphPort("video")] });
  expect(modelForTheSceneObjectEdits(edited(aCompGraph([noScene], [])), "main", [], FRAMES, AT)).toEqual([]);
});
