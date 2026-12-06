import { aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describe, expect, it } from "vitest";
import { controlJsonOfThePrimProperty, controlledInputOfThePrimProperty, controlOfThePrimProperty, editedValueOfTheControlJson, primKindWords, primNameOf, primPropertiesListed, primPropertyEdit, primPropertyValueWords } from "./prim_properties_listed";

const CONTENTS: StreamGraphNode["components"]["contents"] = [
  { path: "/World", kind: "Xform", properties: {} },
  {
    path: "/World/Talent",
    kind: "Mesh",
    properties: { diffuseColor: [0.8, 0.1, 0.1], scale: [1.5, 1.5, 1.5], translate: [-2.6, 0, -0.35], rotate: [0, 75.7, 0], roughness: 0.4, emissiveColor: { texture: "textures/glow.png" } },
  },
];

/** One element of a Scene's `prim_inputs` at `slot`, naming `prim` and `attribute`, its number input left for a link. */
function primInputsElement(slot: number, prim: string, attribute: string) {
  return [
    aGraphPort(`prim_inputs_${slot}_prim`, { value: prim, value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot, pin: "prim" } }),
    aGraphPort(`prim_inputs_${slot}_attribute`, { value: attribute, value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot, pin: "attribute" } }),
    aGraphPort(`prim_inputs_${slot}_value`, { value_comes_from: "wire", pin_group_slot: { group: "prim_inputs", slot, pin: "value" } }),
  ];
}

const lfo = aGraphNode("Lfo", { id: "id-lfo", type: "tatolab.ops:Lfo", kind: "process" });
const scene = aGraphNode("Room", {
  id: "id-room",
  type: "tatolab.scene:Scene",
  kind: "process",
  inputs: [...primInputsElement(0, "/World/Talent", "roughness"), ...primInputsElement(1, "/World/Other", "roughness"), ...primInputsElement(2, "/World/Talent", "translate")],
  components: { state: "Running", contents: CONTENTS },
});
const WIRED = [aGraphLink("L1", ["Lfo", "value"], ["Room", "prim_inputs_0_value"]), aGraphLink("L2", ["Lfo", "value"], ["Room", "prim_inputs_1_value"])];

describe("a prim's properties", () => {
  it("lists its pose as Position, Rotation and Scale first, then the rest in the order its node reports them", () => {
    const listed = primPropertiesListed({ nodes: [scene, lfo], links: WIRED }, scene, "/World/Talent");
    expect(listed.map(({ name, words, section, value }) => [name, words, section, value])).toEqual([
      ["translate", "Position", "transform", { kind: "vector", numbers: [-2.6, 0, -0.35] }],
      ["rotate", "Rotation", "transform", { kind: "vector", numbers: [0, 75.7, 0] }],
      ["scale", "Scale", "transform", { kind: "vector", numbers: [1.5, 1.5, 1.5] }],
      ["diffuseColor", "Diffuse color", "material", { kind: "colour", numbers: [0.8, 0.1, 0.1] }],
      ["roughness", "Roughness", "material", { kind: "number", number: 0.4 }],
      ["emissiveColor", "Emissive color", "material", { kind: "texture", file: "textures/glow.png" }],
    ]);
  });

  it("names the link that drives a property through an element of prim_inputs naming the prim, and none where no link feeds the element", () => {
    const listed = primPropertiesListed({ nodes: [scene, lfo], links: WIRED }, scene, "/World/Talent");
    const wires = Object.fromEntries(listed.map(({ name, wire }) => [name, wire === null ? null : { input: wire.input, from: wire.driven_by.map(({ node, port }) => `${node.name}.${port}`) }]));
    expect(wires).toEqual({ translate: null, rotate: null, scale: null, diffuseColor: null, roughness: { input: "prim_inputs_0_value", from: ["Lfo.value"] }, emissiveColor: null });
  });

  it("lists nothing of a prim with no properties, and of a path the node no longer reports", () => {
    expect(primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World")).toEqual([]);
    expect(primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World/Gone")).toEqual([]);
  });

  it("goes to each control as its pin type holds it, and back as the edit takes it", () => {
    const position = { kind: "vector", numbers: [1, 2, 3] } as const;
    const colour = { kind: "colour", numbers: [0.5, 0.25, 1] } as const;
    const roughness = { kind: "number", number: 0.4 } as const;
    expect(controlOfThePrimProperty("rotate", position)).toEqual({ pin_type: { type: "vector", component_count: "three" }, annotations: { unit: "°", step: 1 } });
    expect(controlOfThePrimProperty("diffuseColor", colour)?.pin_type).toEqual({ type: "color" });
    expect(controlOfThePrimProperty("roughness", roughness)?.pin_type).toEqual({ type: "float" });
    expect(controlOfThePrimProperty("emissiveColor", { kind: "texture", file: "glow.png" })).toBeNull();
    expect(controlJsonOfThePrimProperty(position)).toEqual({ x: 1, y: 2, z: 3 });
    expect(controlJsonOfThePrimProperty(colour)).toEqual({ red: 0.5, green: 0.25, blue: 1, alpha: 1 });
    expect(editedValueOfTheControlJson(position, { x: 4, y: 5, z: 6 })).toEqual([4, 5, 6]);
    expect(editedValueOfTheControlJson(colour, { red: 1, green: 0, blue: 0, alpha: 0.5 })).toEqual([1, 0, 0]);
    expect(editedValueOfTheControlJson(roughness, 0.7)).toBe(0.7);
    expect(editedValueOfTheControlJson(roughness, { x: 1 })).toBeNull();
    expect(editedValueOfTheControlJson(position, { x: 4, y: 5 })).toBeNull();
  });

  it("reads a value in words where no control shows it", () => {
    expect(primPropertyValueWords({ kind: "vector", numbers: [-2.6, 0, 1 / 3] })).toBe("-2.6, 0, 0.333");
    expect(primPropertyValueWords({ kind: "texture", file: "textures/glow.png" })).toBe("glow.png");
  });

  it("is bound as an input named after the node and the property, and edited through the node's contents", () => {
    const where = { project_folder: "/projects/set", stream_asset: "asset", node_id: "id-room", path: "/World/Talent" };
    const [position] = primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World/Talent");
    if (position === undefined) throw new Error("the prim lists no position");
    expect(controlledInputOfThePrimProperty(position, where)).toEqual({
      address: { graph: { project_folder: "/projects/set", stream_asset: "asset", level: [] }, node_id: "id-room", input: "/World/Talent translate", member: null },
      declaration: { input_name: "translate", label: "Position", pin_type: { type: "vector", component_count: "three" }, annotations: { unit: null, step: null }, may_be_unset: false },
      driven_by: null,
    });
    expect(controlledInputOfThePrimProperty({ ...position, value: { kind: "texture", file: "glow.png" } }, where)).toBeNull();
    expect(primPropertyEdit(where, "translate", [1, 2, 3])).toEqual({ operation: "edit_node_contents", stream: "asset", node: "id-room", edit: { path: "/World/Talent", properties: { translate: [1, 2, 3] } } });
  });

  it("heads its panel with its name and what it is in the node holding it", () => {
    expect([primNameOf("/World/Talent"), primNameOf("/")]).toEqual(["Talent", "/"]);
    expect([primKindWords("Mesh", "Room"), primKindWords("", "Room")]).toEqual(["Mesh in Room", "In Room"]);
  });
});
