import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { editedCompGraphOf } from "../shared/comp_graph_edits";
import { materialFromTheObjectEdits, objectWithAMaterialAt, objectWithAMaterialDrivenBy } from "./material_from_an_object";
import { modelForTheSceneObjectEdits } from "./model_for_a_scene_object";

const LENS = "/World/Glasses/Lens";
const ROOM = aGraphNode("room", {
  id: "room-id",
  outputs: [aGraphPort("stage")],
  studio: { position: [100, 50] },
  components: { contents: [{ path: LENS, kind: "Mesh", properties: {}, also_shows: "/World/Looks/Glass" }, { path: "/World/Floor", kind: "Mesh", properties: {} }, { path: "/World/Looks/Glass", kind: "Material", properties: {} }] },
});
const DRAW = aGraphNode("draw", { id: "draw-id", inputs: [aGraphPort("scene")] });
const LENS_MODEL = aGraphNode("lens", { id: "lens-id", inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: LENS }), aGraphPort("material")], outputs: [aGraphPort("stage")] });
const GLASS = aGraphNode("glass", { id: "glass-id", inputs: [aGraphPort("scene"), aGraphPort("taken_from", { value: LENS }), aGraphPort("preview")], outputs: [aGraphPort("material"), aGraphPort("lit_ball")] });
const THROUGH_THE_LENS = [aGraphLink("1", ["room", "stage"], ["lens", "scene"]), aGraphLink("2", ["lens", "stage"], ["draw", "scene"])];

function madeFrom(graph: CompGraph) {
  const edited = editedCompGraphOf({ ...graph, asset: "comp-asset" });
  if ("because" in edited) throw new Error(edited.because);
  const object = objectWithAMaterialAt(edited.graph, ROOM, LENS);
  return object === null ? null : materialFromTheObjectEdits(edited, "main", object);
}

const takenAndWiredInto = (model: string) => [
  { operation: "set_node_input_value", comp: "comp-asset", node: "placed_material", input: "taken_from", value: LENS },
  { operation: "connect", comp: "comp-asset", source: { node: "room-id", port: "stage" }, target: { node: "placed_material", port: "scene" } },
  { operation: "connect", comp: "comp-asset", source: { node: "placed_material", port: "material" }, target: { node: model, port: "material" } },
];

test("an object a Model drives gets a Material taken from the scene and wired into that Model", () => {
  const made = madeFrom(aCompGraph([ROOM, LENS_MODEL, DRAW], THROUGH_THE_LENS));
  expect(made?.name).toBe("glass");
  expect(made?.operations).toEqual([{ operation: "add_node", comp: "comp-asset", type: "tatolab.scene.material:Material", name: "glass", as: "placed_material" }, ...takenAndWiredInto("lens-id")]);
});

test("an object no node drives gets the Model too, in the same transaction, both placed clear of the scene's card", () => {
  const made = madeFrom(aCompGraph([ROOM, DRAW], [aGraphLink("1", ["room", "stage"], ["draw", "scene"])]));
  const added = made?.operations.filter((each) => each.operation === "add_node");
  expect(added).toMatchObject([
    { type: "tatolab.scene.model:Model", name: "lens", as: "placed", studio: { position: [520, 390] } },
    { type: "tatolab.scene.material:Material", name: "glass", as: "placed_material", studio: { position: [120, 450] } },
  ]);
  expect(made?.operations.slice(-3)).toEqual(takenAndWiredInto("placed"));
});

test("none is offered for an object with no material of its own, or one a Material node is wired into already", () => {
  const graph = aCompGraph([ROOM, LENS_MODEL, GLASS, DRAW], [...THROUGH_THE_LENS, aGraphLink("3", ["room", "stage"], ["glass", "scene"]), aGraphLink("4", ["glass", "material"], ["lens", "material"])]);
  expect(objectWithAMaterialAt(graph, ROOM, "/World/Floor")).toBeNull();
  expect(objectWithAMaterialAt(graph, ROOM, LENS)).toBeNull();
  expect(objectWithAMaterialDrivenBy(aCompGraph([ROOM, LENS_MODEL, DRAW], THROUGH_THE_LENS), LENS_MODEL)?.material_name).toBe("Glass");
  expect(objectWithAMaterialDrivenBy(graph, DRAW)).toBeNull();
});

test("a Model put into the chain later leaves a Material reading the scene where it was, so no loop is made", () => {
  const edited = editedCompGraphOf({ ...aCompGraph([ROOM, GLASS, DRAW], [aGraphLink("1", ["room", "stage"], ["draw", "scene"]), aGraphLink("2", ["room", "stage"], ["glass", "scene"])]), asset: "comp-asset" });
  if ("because" in edited) throw new Error(edited.because);
  const operations = modelForTheSceneObjectEdits(edited, "main", [], { comp: "main", node: "room", path: LENS, name: "Lens" }, null);
  expect(operations.filter((each) => each.operation === "disconnect").map((each) => each.target.node)).toEqual(["draw-id"]);
});
