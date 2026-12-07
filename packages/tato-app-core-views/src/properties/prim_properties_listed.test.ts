import { aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describe, expect, it } from "vitest";
import { controlJsonOfThePrimProperty, controlledInputOfThePrimProperty, controlOfThePrimProperty, editedValueOfTheControlJson, primKindWords, primNameOf, primPropertiesListed, primPropertyEdit, primPropertyValueWords } from "./prim_properties_listed";

const CONTENTS: StreamGraphNode["components"]["contents"] = [
  { path: "/World", kind: "Xform", properties: {} },
  {
    path: "/World/Talent",
    kind: "Mesh",
    properties: {
      diffuseColor: [0.8, 0.1, 0.1],
      scale: [1.5, 1.5, 1.5],
      translate: [-2.6, 0, -0.35],
      rotate: [0, 75.7, 0],
      roughness: 0.4,
      emissiveColor: { texture: "textures/glow.png" },
      glow: 0.6,
    },
    wired: { rotate: { input: "prim_inputs", element: 3 }, roughness: { input: "prim_inputs", element: 5 }, glow: { input: "prim_inputs", element: 4 } },
  },
  {
    path: "/World/Rig",
    kind: "Skeleton",
    properties: { "joint:Hip:Knee": [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
    wired: { "joint:Hip:Knee": { input: "prim_inputs", element: 6 } },
  },
];

/** One element of a Scene's `prim_inputs` at `slot`, naming `prim` and `attribute`, its number fed by a wire, and its transform too at slot 6, else reading nothing. */
function primInputsElement(slot: number, prim: string, attribute: string) {
  return [
    aGraphPort(`prim_inputs_${slot}_prim`, { value: prim, value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot, pin: "prim" } }),
    aGraphPort(`prim_inputs_${slot}_attribute`, { value: attribute, value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot, pin: "attribute" } }),
    aGraphPort(`prim_inputs_${slot}_value`, { value_comes_from: "wire", pin_group_slot: { group: "prim_inputs", slot, pin: "value" } }),
    aGraphPort(`prim_inputs_${slot}_transform`, { value_comes_from: slot === 6 ? "wire" : null, pin_group_slot: { group: "prim_inputs", slot, pin: "transform" } }),
  ];
}

const lfo = aGraphNode("Lfo", { id: "id-lfo", type: "tatolab.ops:Lfo", kind: "process" });
const scene = aGraphNode("Room", {
  id: "id-room",
  type: "tatolab.scene:Scene",
  kind: "process",
  inputs: [
    ...primInputsElement(0, "/World/Talent", "roughness"),
    ...primInputsElement(1, "/World/Other", "glow"),
    ...primInputsElement(2, "/World/Talent", "translate"),
    ...primInputsElement(3, "/World/Talent", "xformOp:rotateXYZ"),
    ...primInputsElement(4, "/World/Talent", "glow"),
    ...primInputsElement(5, "/World/Looks/Surface", "inputs:roughness"),
    ...primInputsElement(6, "/World/Rig", "joint:Hip:Knee"),
  ],
  components: { state: "Running", contents: CONTENTS },
});
const WIRED = [
  aGraphLink("L1", ["Lfo", "value"], ["Room", "prim_inputs_0_value"]),
  aGraphLink("L2", ["Lfo", "value"], ["Room", "prim_inputs_1_value"]),
  aGraphLink("L3", ["Lfo", "value"], ["Room", "prim_inputs_2_value"]),
  aGraphLink("L4", ["Lfo", "value"], ["Room", "prim_inputs_3_value"]),
  aGraphLink("L5", ["Lfo", "value"], ["Room", "prim_inputs_4_value"]),
  aGraphLink("L6", ["Lfo", "value"], ["Room", "prim_inputs_5_value"]),
  aGraphLink("L7", ["Pose", "transform"], ["Room", "prim_inputs_6_transform"]),
];
const pose = aGraphNode("Pose", { id: "id-pose", type: "tatolab.ops:Pose", kind: "process" });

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
      ["glow", "Glow", "material", { kind: "number", number: 0.6 }],
    ]);
  });

  it("marks as wired only what the row's wired names, at the element it names: a material input fed on its shader's inputs: attribute, not the mesh's own colliding attribute", () => {
    const listed = primPropertiesListed({ nodes: [scene, lfo], links: WIRED }, scene, "/World/Talent");
    const wires = Object.fromEntries(listed.map(({ name, wire }) => [name, wire?.input ?? null]));
    expect(wires).toEqual({ translate: null, rotate: "prim_inputs_3_value", scale: null, diffuseColor: null, roughness: "prim_inputs_5_value", emissiveColor: null, glow: "prim_inputs_4_value" });
    expect(listed.find(({ name }) => name === "rotate")?.wire?.driven_by.map(({ node, port }) => `${node.name}.${port}`)).toEqual(["Lfo.value"]);
  });

  it("names an element's transform input where a link feeds it, as the Scene poses a joint by it over the number", () => {
    const [knee] = primPropertiesListed({ nodes: [scene, lfo, pose], links: WIRED }, scene, "/World/Rig");
    expect(knee?.wire?.input).toBe("prim_inputs_6_transform");
    expect(knee?.wire?.driven_by.map(({ node, port }) => `${node.name}.${port}`)).toEqual(["Pose.transform"]);
  });

  it("names the input whose typed number drives a property the row marks, with no link", () => {
    const typed = aGraphNode("Room", {
      id: "id-room",
      type: "tatolab.scene:Scene",
      kind: "process",
      inputs: [
        aGraphPort("prim_inputs_3_prim", { value: "/World/Talent", value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot: 3, pin: "prim" } }),
        aGraphPort("prim_inputs_3_attribute", { value: "xformOp:rotateXYZ", value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot: 3, pin: "attribute" } }),
        aGraphPort("prim_inputs_3_value", { value: 30, value_comes_from: "saved", pin_group_slot: { group: "prim_inputs", slot: 3, pin: "value" } }),
      ],
      components: { state: "Running", contents: CONTENTS },
    });
    const rotation = primPropertiesListed({ nodes: [typed], links: [] }, typed, "/World/Talent").find(({ name }) => name === "rotate");
    expect(rotation?.wire).toEqual({ input: "prim_inputs_3_value", driven_by: [] });
  });

  it("names an element's transform input fed by a wire from outside the level, with no link at it", () => {
    const [knee] = primPropertiesListed({ nodes: [scene, lfo], links: WIRED.filter(({ id }) => id !== "L7") }, scene, "/World/Rig");
    expect(knee?.wire).toEqual({ input: "prim_inputs_6_transform", driven_by: [] });
  });

  it("marks nothing of a row that names nothing under wired, whatever the elements name", () => {
    const unmarked = aGraphNode("Room", { id: "id-room", type: "tatolab.scene:Scene", kind: "process", inputs: scene.ports.inputs, components: { state: "Running", contents: CONTENTS?.map(({ wired: _wired, ...row }) => row) } });
    expect(primPropertiesListed({ nodes: [unmarked, lfo], links: WIRED }, unmarked, "/World/Talent").every(({ wire }) => wire === null)).toBe(true);
  });

  it("lists nothing of a prim with no properties, and of a path the node no longer reports", () => {
    expect(primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World")).toEqual([]);
    expect(primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World/Gone")).toEqual([]);
  });

  it("goes to each control as its pin type holds it, and back as the edit takes it", () => {
    const position = { kind: "vector", numbers: [1, 2, 3] } as const;
    const colour = { kind: "colour", numbers: [0.5, 0.25, 1] } as const;
    const roughness = { kind: "number", number: 0.4 } as const;
    expect(controlOfThePrimProperty("rotate", position)).toEqual({ pin_type: { type: "vector", component_count: "three" }, annotations: { unit: "°", step: null } });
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
