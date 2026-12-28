import { aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describe, expect, it } from "vitest";
import { controlJsonOfThePrimProperty, controlledInputOfThePrimProperty, controlOfThePrimProperty, defaultToGoBackTo, editedValueOfTheControlJson, primKindWords, primNameOf, primPropertiesBySection, primPropertiesListed, primPropertyEdit, primPropertyValueWords } from "./prim_properties_listed";

const CONTENTS: CompGraphNode["components"]["contents"] = [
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
    expect(listed.map(({ name, words, section, value }) => [name, words, section.of, value])).toEqual([
      ["translate", "Position", "transform", { kind: "vector", numbers: [-2.6, 0, -0.35] }],
      ["rotate", "Rotation", "transform", { kind: "vector", numbers: [0, 75.7, 0] }],
      ["scale", "Scale", "transform", { kind: "vector", numbers: [1.5, 1.5, 1.5] }],
      ["diffuseColor", "Diffuse color", "material", { kind: "color", numbers: [0.8, 0.1, 0.1] }],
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
    const color = { kind: "color", numbers: [0.5, 0.25, 1] } as const;
    const roughness = { kind: "number", number: 0.4 } as const;
    expect(controlOfThePrimProperty("rotate", position, null)).toEqual({ pin_type: { type: "vector", component_count: "three" }, annotations: { unit: "°", step: null } });
    expect(controlOfThePrimProperty("diffuseColor", color, null)?.pin_type).toEqual({ type: "color" });
    expect(controlOfThePrimProperty("roughness", roughness, null)?.pin_type).toEqual({ type: "float" });
    expect(controlOfThePrimProperty("emissiveColor", { kind: "texture", file: "glow.png" }, null)).toBeNull();
    expect(controlJsonOfThePrimProperty(position)).toEqual({ x: 1, y: 2, z: 3 });
    expect(controlJsonOfThePrimProperty(color)).toEqual({ red: 0.5, green: 0.25, blue: 1, alpha: 1 });
    expect(editedValueOfTheControlJson(position, { x: 4, y: 5, z: 6 })).toEqual([4, 5, 6]);
    expect(editedValueOfTheControlJson(color, { red: 1, green: 0, blue: 0, alpha: 0.5 })).toEqual([1, 0, 0]);
    expect(editedValueOfTheControlJson(roughness, 0.7)).toBe(0.7);
    expect(editedValueOfTheControlJson(roughness, { x: 1 })).toBeNull();
    expect(editedValueOfTheControlJson(position, { x: 4, y: 5 })).toBeNull();
  });

  it("reads a value in words where no control shows it", () => {
    expect(primPropertyValueWords({ kind: "vector", numbers: [-2.6, 0, 1 / 3] })).toBe("-2.6, 0, 0.333");
    expect(primPropertyValueWords({ kind: "texture", file: "textures/glow.png" })).toBe("glow.png");
  });

  it("is bound as an input named after the node and the property, and edited through the node's contents", () => {
    const where = { project_folder: "/projects/set", comp_asset: "asset", node_id: "id-room", path: "/World/Talent" };
    const [position] = primPropertiesListed({ nodes: [scene], links: [] }, scene, "/World/Talent");
    if (position === undefined) throw new Error("the prim lists no position");
    expect(controlledInputOfThePrimProperty(position, where)).toEqual({
      address: { graph: { project_folder: "/projects/set", comp_asset: "asset", level: [] }, node_id: "id-room", input: "/World/Talent translate", member: null },
      declaration: { input_name: "translate", label: "Position", pin_type: { type: "vector", component_count: "three" }, annotations: { unit: null, step: null }, may_be_unset: false },
      driven_by: null,
    });
    expect(controlledInputOfThePrimProperty({ ...position, value: { kind: "texture", file: "glow.png" } }, where)).toBeNull();
    expect(primPropertyEdit(where, "translate", [1, 2, 3])).toEqual({ operation: "edit_node_contents", comp: "asset", node: "id-room", edit: { path: "/World/Talent", properties: { translate: [1, 2, 3] } } });
  });

  it("heads its panel with its name and what it is in the node holding it", () => {
    expect([primNameOf("/World/Talent"), primNameOf("/")]).toEqual(["Talent", "/"]);
    expect([primKindWords("Mesh", "Room"), primKindWords("", "Room")]).toEqual(["Mesh in Room", "In Room"]);
  });
});

/** A floor drawn with a material whose MaterialX document's inputs its row describes. */
const FLOOR = aGraphNode("Hall", {
  id: "id-hall",
  type: "tatolab.scene:Scene",
  kind: "process",
  inputs: primInputsElement(0, "/World/Looks/Parquet", "inputs:surface:metalness"),
  components: {
    state: "Running",
    contents: [
      { path: "/World/Floor", kind: "Mesh", properties: { translate: [0, 0, 0] }, also_shows: "/World/Looks/Parquet" },
      {
        path: "/World/Looks/Parquet",
        kind: "Material",
        properties: {
          "surface:metalness": 0.3,
          "surface:coat_color": [1, 0.5, 0.25],
          "surface:thin_walled": false,
          "scratches:amount": 2,
          "scratches:tiling": [4, 4],
          "scratches:tint": [1, 1, 1, 0.5],
          "color:file": { texture: "maps/parquet_diff.png" },
        },
        wired: { "surface:metalness": { input: "prim_inputs", element: 0 } },
        described: {
          "surface:metalness": { label: "Metalness", kind: "number", group: "Base", default: 0, minimum: 0, maximum: 1 },
          "surface:coat_color": { label: "Coat Color", kind: "color", group: "Coat", default: [1, 1, 1] },
          "surface:thin_walled": { label: "Thin Walled", kind: "toggle", default: false },
          "scratches:amount": { label: "Amount", kind: "integer", group: "scratches/Shape", default: 1, minimum: 0, maximum: 8 },
          "scratches:tiling": { label: "Tiling", kind: "vector", group: "scratches/Shape", default: [4, 4] },
          "scratches:tint": { label: "Tint", kind: "color", group: "scratches/Shape", default: [1, 1, 1, 1] },
          "color:file": { label: "File", kind: "image", group: "color", default: { texture: "maps/parquet_diff.png" } },
        },
      },
    ],
  },
});

describe("what a node describes of a prim's properties", () => {
  const listed = primPropertiesListed({ nodes: [FLOOR], links: [] }, FLOOR, "/World/Floor");
  const named = (name: string) => {
    const property = listed.find((each) => each.name === name);
    if (property === undefined) throw new Error(`the floor lists no ${name}`);
    return property;
  };

  it("lists the material an object is drawn with after its own, in the groups and words its node describes", () => {
    expect(primPropertiesBySection(listed).map(({ title, properties }) => [title, properties.map(({ words }) => words)])).toEqual([
      ["Transform", ["Position"]],
      ["Material", ["Thin Walled"]],
      ["Base", ["Metalness"]],
      ["Coat", ["Coat Color"]],
      ["Scratches · Shape", ["Amount", "Tiling", "Tint"]],
      ["Color", ["File"]],
    ]);
  });

  it("is edited at the row that reports it, and marked with the wire that row names", () => {
    expect([named("translate").path, named("surface:metalness").path]).toEqual(["/World/Floor", "/World/Looks/Parquet"]);
    expect(named("surface:metalness").wire?.input).toBe("prim_inputs_0_value");
  });

  it("goes to the control its kind takes, over the range it names, and back in the shape it was reported in", () => {
    const controls = Object.fromEntries(listed.map(({ name, value, described }) => [name, controlOfThePrimProperty(name, value, described)]));
    expect(controls["surface:metalness"]).toEqual({ pin_type: { type: "float" }, annotations: { range: { minimum: 0, maximum: 1 } } });
    expect(controls["scratches:amount"]).toEqual({ pin_type: { type: "integer" }, annotations: { range: { minimum: 0, maximum: 8 } } });
    expect(controls["surface:thin_walled"]?.pin_type).toEqual({ type: "boolean" });
    expect(controls["scratches:tiling"]?.pin_type).toEqual({ type: "vector", component_count: "two" });
    expect(controls["color:file"]).toBeNull();
    for (const { name, value } of listed.filter((property) => property.name !== "color:file")) {
      const json = controlJsonOfThePrimProperty(value);
      expect([name, editedValueOfTheControlJson(value, json)]).toEqual([name, FLOOR.components.contents?.flatMap((row) => (name in (row.properties ?? {}) ? [row.properties?.[name]] : []))[0]]);
    }
  });

  it("goes back to the value its node describes as its default, where it holds another", () => {
    expect(["surface:metalness", "surface:coat_color", "surface:thin_walled", "scratches:tint", "color:file", "translate"].map((name) => defaultToGoBackTo(named(name)))).toEqual([0, [1, 1, 1], null, [1, 1, 1, 1], null, null]);
  });
});
