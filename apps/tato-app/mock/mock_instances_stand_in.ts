// A stand-in Instances node on the every-pin-kind sample's graph, `dots`, drawing 478 copies of a shape over the stand-in
// Scene's room, each placed and colored by the tensors the stand-in `crowd` sends, and what a stand-in Scene Render reports of its
// editor view with one of those copies picked, the 212th, and the lights it draws with. A second, `lanterns`, spawns a copy at each of `crowd`'s arrivals. The view is 1280 by 720 pixels, from ten units along Z, and doesn't move.

import type { CompGraphNode, PinType } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort } from "./mock_comp_fixtures";
import { MOCK_MATERIAL_TYPE } from "./mock_material_stand_in";
import { MOCK_CAMERA_OF_THE_NODE, MOCK_CAMERAS_SEEN } from "./mock_cameras_stand_in";
import { MOCK_LIGHTS_OF_THE_NODES, MOCK_LIGHTS_SEEN } from "./mock_lights_stand_in";

const TENSOR: PinType = { type: "tensor" };
const TEXTS: PinType = { type: "list_of", element_type: { type: "string" } };

/** A port of the stand-ins, reading `value` where it takes no wire's. */
function port(name: string, pinType: PinType | null, flow: "value" | "stream" | "trigger" = "value", value?: MockGraphPort["value_read"]): MockGraphPort {
  return { name, family: null, stream_facts: null, values_checked: null, pin: pinType === null ? null : { pin_type: pinType, flow }, value_read: value ?? null, takes_a_wire: true };
}

export const MOCK_CROWD: MockGraphNode = {
  name: "crowd",
  type: "nodes.crowd:Crowd",
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [],
  output_ports: [port("positions", TENSOR, "stream"), port("colors", TENSOR, "stream"), port("labels", TEXTS), port("arrived", { type: "trigger" }, "trigger")],
};

/** An Instances node named `name` reporting `properties` of its copies, which stay `lifetime` seconds once spawned. */
function instances(name: string, lifetime: number | null, properties: Record<string, number>): MockGraphNode {
  return {
    name,
    id_kept_through_renames: `${name}-id`,
    type: "tatolab.scene.instances:Instances",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [
      port("scene", null),
      port("positions", TENSOR, "stream"),
      port("sizes", TENSOR, "stream"),
      port("colors", TENSOR, "stream"),
      port("labels", TEXTS),
      port("material", MOCK_MATERIAL_TYPE),
      port("count", { type: "integer" }, "value", { value: null, comes_from: "default" }),
      port("spawn", { type: "trigger" }, "trigger"),
      port("lifetime", { type: "float" }, "value", { value: lifetime, comes_from: lifetime === null ? "default" : "saved" }),
    ],
    output_ports: [port("stage", null)],
    contents: [{ path: "/ObjectCopies", kind: "Instances", properties }],
  };
}

export const MOCK_DOTS: MockGraphNode = instances("dots", null, { count: 478 });

/** Each of `crowd`'s arrivals adds one of these, which stays four seconds. */
export const MOCK_LANTERNS: MockGraphNode = instances("lanterns", 4, { count: 37, last_spawned_at_seconds: 81.4 });

/** What `crowd` drives of `dots` and `lanterns`. */
export const MOCK_CROWD_PLACES_THE_DOTS: MockGraphLink[] = [
  { id: "crowd-dots-positions-link", source_node: "crowd", source_port: "positions", target_node: "dots", target_port: "positions", state: "wired" },
  { id: "crowd-dots-colors-link", source_node: "crowd", source_port: "colors", target_node: "dots", target_port: "colors", state: "wired" },
  { id: "crowd-dots-labels-link", source_node: "crowd", source_port: "labels", target_node: "dots", target_port: "labels", state: "wired" },
  { id: "crowd-lanterns-spawn-link", source_node: "crowd", source_port: "arrived", target_node: "lanterns", target_port: "spawn", state: "wired" },
];

/** The editor view a Scene Render drawing `dots` reports, the 212th copy picked. */
export const MOCK_EDITOR_VIEW_OF_THE_DOTS: NonNullable<CompGraphNode["components"]["contents"]> = [
  {
    path: "/EditorView",
    kind: "EditorView",
    properties: {
      view: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -10, 0, 0, 0, 1],
      projection: [1.358, 0, 0, 0, 0, -2.414, 0, 0, 0, 0, 0, 0.1, 0, 0, -1, 0],
      width: 1280,
      height: 720,
      nodes: [
        { path: "/World/Lamp", node_id: "lamp-id", is_its: "part" },
        { path: "/Added/dots", node_id: "dots-id", is_its: "copies" },
        { path: "/Added/lanterns", node_id: "lanterns-id", is_its: "copies" },
        ...MOCK_LIGHTS_OF_THE_NODES,
        MOCK_CAMERA_OF_THE_NODE,
      ],
      cameras: MOCK_CAMERAS_SEEN,
      lights: MOCK_LIGHTS_SEEN,
      picked: { request: 1, path: "/Added/dots/Mesh", pivot: null, axes: null, copy: 211, copy_position: [1.24, 0.6, -0.35], copy_size: [0.4, 0.4, 0.4], copy_label: "visitor 212" },
    },
  },
];
