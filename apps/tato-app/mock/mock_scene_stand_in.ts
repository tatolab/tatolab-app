// A stand-in Scene node on the every-pin-kind sample's graph, since no graph recording holds one: placed as `room`, holding
// the prims of a small room as a Scene node reports them, parents before their children, the sofa with its whole pose and
// its material's inputs, and four elements of its `prim_inputs`, each fed by the sample's `beat` › `glow`: one turning the
// lamp through its `xformOp:rotateXYZ`, one driving the sofa's roughness through its shader's `inputs:roughness`, and one
// naming the sofa's own `metallic`, an attribute of its own beside its material's, which the Scene neither shows nor marks,
// and one driving the floor's coat.
// Each row marks under `wired` what an element drives, as a Scene does. The floor is drawn with a material of a MaterialX
// document, whose inputs its material's row describes as the Scene reads them from the document. A stand-in Scene Render,
// `room_render`, draws the room with the copies the stand-in Instances node adds to it, and its `material_pictures` feed the sample's test pattern into the floor's color.

import type { CompGraphNode } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort, MockCompGraph } from "./mock_comp_fixtures";
import { MOCK_CROWD, MOCK_CROWD_PLACES_THE_DOTS, MOCK_DOTS, MOCK_EDITOR_VIEW_OF_THE_DOTS, MOCK_LANTERNS } from "./mock_instances_stand_in";
import { MOCK_PAPER, MOCK_PAPER_WIRED } from "./mock_material_stand_in";
import { MOCK_BEAT_PLACES_THE_LIGHT, MOCK_KEY_LIGHT, MOCK_SWEEP_LIGHT } from "./mock_lights_stand_in";
import { mockRecordedGraphOfTheEveryPinKindSample } from "./mock_recordings";

/** The prims the stand-in Scene node reports. */
const ROOM_PRIMS: NonNullable<CompGraphNode["components"]["contents"]> = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Floor", kind: "Mesh", properties: { translate: [0, 0, 0] }, also_shows: "/World/Looks/Parquet" },
  {
    path: "/World/Sofa",
    kind: "Mesh",
    properties: { translate: [-2.6, 0, -0.35], rotate: [0, 75.7, 0], scale: [1, 1, 1], diffuseColor: [0.62, 0.18, 0.12], roughness: 0.55, metallic: 0, normal: { texture: "textures/sofa_normal.png" } },
    also_shows: "/World/Looks/SofaFabric",
    wired: { roughness: { input: "prim_inputs", element: 1 } },
  },
  { path: "/World/Sofa/Cushions", kind: "Mesh", properties: {} },
  { path: "/World/Lamp", kind: "Xform", properties: { translate: [1.2, 0, -1], rotate: [0.35, 0.35, 0.35] }, wired: { rotate: { input: "prim_inputs", element: 0 } } },
  { path: "/World/Lamp/Shade", kind: "Mesh", properties: {} },
  { path: "/World/Lamp/Bulb", kind: "SphereLight", properties: {} },
  { path: "/World/Camera", kind: "Camera", properties: { translate: [0, 1.6, 4] } },
  { path: "/World/Looks", kind: "Scope", properties: {} },
  { path: "/World/Looks/SofaFabric", kind: "Material", properties: {} },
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

/** A port the scene runs through, which carries a type of the scene module's own. */
function scenePort(name: string): MockGraphPort {
  return { name, family: null, stream_facts: null, values_checked: null, pin: null, value_read: null, takes_a_wire: true };
}

/** An input or output of the stand-in Scene's animation, of `type`, an input holding `value`. */
function animationPort(name: string, type: "boolean" | "float", value?: MockGraphPort["value_read"]): MockGraphPort {
  return { ...scenePort(name), pin: { pin_type: { type }, flow: "value" }, value_read: value ?? null };
}

/** The stand-in Scene Render drawing the room, one picture fed into the image its floor's color is read from. */
function standInRoomRender(): MockGraphNode {
  const element = (pin: string, port: Partial<Pick<MockGraphPort, "family" | "pin" | "value_read">>): MockGraphPort => ({
    ...scenePort(`material_pictures.0.${pin}`),
    pin_group_slot: { group: "material_pictures", slot: 0, pin },
    ...port,
  });
  const text = (value: string): Pick<MockGraphPort, "pin" | "value_read"> => ({ pin: { pin_type: { type: "string" }, flow: "value" }, value_read: { value, comes_from: "saved" } });
  return {
    name: "room_render",
    type: "tatolab.scene:SceneRender",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [
      scenePort("scene"),
      ...["view_camera", "view_width", "view_height", "pick_at", "view_prim"].map((name): MockGraphPort => ({ ...scenePort(name), value_read: { value: null, comes_from: "default" } })),
      element("picture", { family: "image", pin: { pin_type: { type: "texture" }, flow: "stream" } }),
      element("material", text("/World/Looks/Parquet")),
      element("input", text("color:file")),
    ],
    output_ports: [{ ...scenePort("editor_view"), family: "image", pin: { pin_type: { type: "texture" }, flow: "stream" } }],
    contents: MOCK_EDITOR_VIEW_OF_THE_DOTS,
  };
}

function standInScene(): MockGraphNode {
  return {
    name: "room",
    type: "tatolab.scene:Scene",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [
      animationPort("play", "boolean", { value: true, comes_from: "saved" }),
      animationPort("speed", "float", { value: 1, comes_from: "default" }),
      animationPort("loop", "boolean", { value: true, comes_from: "default" }),
      animationPort("time", "float", { value: null, comes_from: "default" }),
      ...primInputsElement(0, "/World/Lamp", "xformOp:rotateXYZ"),
      ...primInputsElement(1, "/World/Looks/SofaSurface", "inputs:roughness"),
      ...primInputsElement(2, "/World/Sofa", "metallic"),
      ...primInputsElement(3, "/World/Looks/Parquet", "inputs:surface:coat"),
    ],
    output_ports: [scenePort("stage"), animationPort("animation_time", "float"), animationPort("animation_length", "float")],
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

/** The room through the stand-in Instances node into the stand-in Scene Render, and the sample's test pattern into the picture its floor's color reads. */
const ROOM_RENDERED: MockGraphLink[] = [
  { id: "room-dots-scene-link", source_node: "room", source_port: "stage", target_node: "dots", target_port: "scene", state: "wired" },
  { id: "dots-lanterns-scene-link", source_node: "dots", source_port: "stage", target_node: "lanterns", target_port: "scene", state: "wired" },
  { id: "lanterns-key-light-scene-link", source_node: "lanterns", source_port: "stage", target_node: "key_light", target_port: "scene", state: "wired" },
  { id: "key-light-sweep-light-scene-link", source_node: "key_light", source_port: "stage", target_node: "sweep_light", target_port: "scene", state: "wired" },
  MOCK_BEAT_PLACES_THE_LIGHT,
  { id: "room-render-scene-link", source_node: "sweep_light", source_port: "stage", target_node: "room_render", target_port: "scene", state: "wired" },
  ...MOCK_CROWD_PLACES_THE_DOTS,
  ...MOCK_PAPER_WIRED,
  { id: "room-floor-color-link", source_node: "testpattern", source_port: "video", target_node: "room_render", target_port: "material_pictures.0.picture", state: "wired" },
];

/** The every-pin-kind sample's graph with the stand-in Scene node `room`, the copies `dots` and `lanterns` add to it, its Material node `paper`, its two Light nodes, and the stand-in Scene Render drawing them. */
export function mockEveryPinKindGraphWithAStandInScene(): MockCompGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return { ...graph, nodes: [...graph.nodes, standInScene(), MOCK_CROWD, MOCK_DOTS, MOCK_LANTERNS, MOCK_PAPER, MOCK_KEY_LIGHT, MOCK_SWEEP_LIGHT, standInRoomRender()], links: [...graph.links, ...GLOW_DRIVES_THE_ROOM, ...ROOM_RENDERED] };
}
