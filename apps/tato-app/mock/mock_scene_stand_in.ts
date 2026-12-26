// A stand-in Scene node on the every-pin-kind sample's graph, since no graph recording holds one: placed as `room`, holding
// the prims of a small room as a Scene node reports them, parents before their children, the sofa with its whole pose and
// its material's inputs, and four elements of its `prim_inputs`, each fed by the sample's `beat` › `glow`: one turning the
// lamp through its `xformOp:rotateXYZ`, one driving the sofa's roughness through its shader's `inputs:roughness`, and one
// naming the sofa's own `metallic`, an attribute of its own beside its material's, which the Scene neither shows nor marks,
// and one driving the floor's coat.
// Each row marks under `wired` what an element drives, as a Scene does. The floor is drawn with a material of a MaterialX
// document, whose inputs its material's row describes as the Scene reads them from the document.

import type { CompGraphNode } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort, MockCompGraph } from "./mock_comp_fixtures";
import { mockRecordedGraphOfTheEveryPinKindSample } from "./mock_recordings";

/** The prims the stand-in Scene node reports. */
const ROOM_PRIMS: NonNullable<CompGraphNode["components"]["contents"]> = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Floor", kind: "Mesh", properties: { translate: [0, 0, 0] }, also_shows: "/World/Looks/Parquet" },
  {
    path: "/World/Sofa",
    kind: "Mesh",
    properties: { translate: [-2.6, 0, -0.35], rotate: [0, 75.7, 0], scale: [1, 1, 1], diffuseColor: [0.62, 0.18, 0.12], roughness: 0.55, metallic: 0, normal: { texture: "textures/sofa_normal.png" } },
    wired: { roughness: { input: "prim_inputs", element: 1 } },
  },
  { path: "/World/Sofa/Cushions", kind: "Mesh", properties: {} },
  { path: "/World/Lamp", kind: "Xform", properties: { translate: [1.2, 0, -1], rotate: [0.35, 0.35, 0.35] }, wired: { rotate: { input: "prim_inputs", element: 0 } } },
  { path: "/World/Lamp/Shade", kind: "Mesh", properties: {} },
  { path: "/World/Lamp/Bulb", kind: "SphereLight", properties: {} },
  { path: "/World/Camera", kind: "Camera", properties: { translate: [0, 1.6, 4] } },
  { path: "/World/Looks", kind: "Scope", properties: {} },
  {
    path: "/World/Looks/Parquet",
    kind: "Material",
    properties: {
      "surface:specular": 0.5,
      "surface:specular_roughness": 0.35,
      "surface:coat": 0.8,
      "surface:coat_color": [0.95, 0.85, 0.7],
      "surface:thin_walled": false,
      "color:file": { texture: "herringbone_parquet_diff_4k.jpg" },
      "color:uvtiling": [2, 2],
      "roughness:file": { texture: "herringbone_parquet_rough_4k.jpg" },
      "scratches:octaves": 3,
    },
    wired: { "surface:coat": { input: "prim_inputs", element: 3 } },
    described: {
      "surface:specular": { label: "Specular", kind: "number", group: "Specular", default: 1, minimum: 0, maximum: 1 },
      "surface:specular_roughness": { label: "Specular Roughness", kind: "number", group: "Specular", default: 0.2, minimum: 0, maximum: 1 },
      "surface:coat": { label: "Coat", kind: "number", group: "Coat", default: 0, minimum: 0, maximum: 1 },
      "surface:coat_color": { label: "Coat Color", kind: "color", group: "Coat", default: [1, 1, 1] },
      "surface:thin_walled": { label: "Thin Walled", kind: "toggle", group: "Geometry", default: false },
      "color:file": { label: "File", kind: "image", group: "color", default: { texture: "herringbone_parquet_diff_4k.jpg" } },
      "color:uvtiling": { label: "UV Tiling", kind: "vector", group: "color", default: [1, 1] },
      "roughness:file": { label: "File", kind: "image", group: "roughness", default: { texture: "herringbone_parquet_rough_4k.jpg" } },
      "scratches:octaves": { label: "Octaves", kind: "integer", group: "scratches", default: 3, minimum: 0, maximum: 8 },
    },
  },
];

/** An input of the element of `prim_inputs` at `slot`, reading `valueRead`, or a link where it is `null`. */
function primInputsPort(slot: number, pin: "prim" | "attribute" | "value", valueRead: string | null): MockGraphPort {
  return {
    name: `prim_inputs_${slot}_${pin}`,
    family: null,
    stream_facts: null,
    values_checked: null,
    pin: { pin_type: pin === "value" ? { type: "float" } : { type: "string" }, flow: "value" },
    value_read: valueRead === null ? { value: null, comes_from: "wire" } : { value: valueRead, comes_from: "saved" },
    takes_a_wire: true,
    pin_group_slot: { group: "prim_inputs", slot, pin },
  };
}

/** The inputs of the element of `prim_inputs` at `slot`, naming `prim` and `attribute`, its number left for a link. */
function primInputsElement(slot: number, prim: string, attribute: string): MockGraphPort[] {
  return [primInputsPort(slot, "prim", prim), primInputsPort(slot, "attribute", attribute), primInputsPort(slot, "value", null)];
}

function standInScene(): MockGraphNode {
  return {
    name: "room",
    type: "tatolab.scene:Scene",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [
      ...primInputsElement(0, "/World/Lamp", "xformOp:rotateXYZ"),
      ...primInputsElement(1, "/World/Looks/SofaSurface", "inputs:roughness"),
      ...primInputsElement(2, "/World/Sofa", "metallic"),
      ...primInputsElement(3, "/World/Looks/Parquet", "inputs:surface:coat"),
    ],
    output_ports: [],
    contents: ROOM_PRIMS,
  };
}

/** The sample's `beat` › `glow` into the number of each of the stand-in's `prim_inputs` elements. */
const GLOW_DRIVES_THE_ROOM: MockGraphLink[] = [
  { id: "room-lamp-rotation-link", source_node: "beat", source_port: "glow", target_node: "room", target_port: "prim_inputs_0_value", state: "wired" },
  { id: "room-sofa-roughness-link", source_node: "beat", source_port: "glow", target_node: "room", target_port: "prim_inputs_1_value", state: "wired" },
  { id: "room-sofa-metallic-link", source_node: "beat", source_port: "glow", target_node: "room", target_port: "prim_inputs_2_value", state: "wired" },
  { id: "room-floor-coat-link", source_node: "beat", source_port: "glow", target_node: "room", target_port: "prim_inputs_3_value", state: "wired" },
];

/** The every-pin-kind sample's graph with the stand-in Scene node `room`. */
export function mockEveryPinKindGraphWithAStandInScene(): MockCompGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return { ...graph, nodes: [...graph.nodes, standInScene()], links: [...graph.links, ...GLOW_DRIVES_THE_ROOM] };
}
