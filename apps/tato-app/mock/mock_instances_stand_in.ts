// A stand-in Instances node on the every-pin-kind sample's graph, `dots`, drawing 478 copies of a shape over the stand-in
// Scene's room, each placed and colored by the tensors the stand-in `crowd` sends, and what a stand-in Scene Render reports of its
// editor view with one of those copies picked, the 212th. The view is 1280 by 720 pixels, from ten units along Z, and doesn't move.

import type { CompGraphNode, PinType } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort } from "./mock_comp_fixtures";

const TENSOR: PinType = { type: "tensor" };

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
  output_ports: [port("positions", TENSOR, "stream"), port("colors", TENSOR, "stream")],
};

export const MOCK_DOTS: MockGraphNode = {
  name: "dots",
  id_kept_through_renames: "dots-id",
  type: "tatolab.scene.instances:Instances",
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [
    port("scene", null),
    port("positions", TENSOR, "stream"),
    port("sizes", TENSOR, "stream"),
    port("colors", TENSOR, "stream"),
    port("count", { type: "integer" }, "value", { value: null, comes_from: "default" }),
    port("spawn", { type: "trigger" }, "trigger"),
    port("lifetime", { type: "float" }, "value", { value: null, comes_from: "default" }),
  ],
  output_ports: [port("stage", null)],
  contents: [{ path: "/ObjectCopies", kind: "Instances", properties: { count: 478 } }],
};

/** What `crowd` drives of `dots`. */
export const MOCK_CROWD_PLACES_THE_DOTS: MockGraphLink[] = [
  { id: "crowd-dots-positions-link", source_node: "crowd", source_port: "positions", target_node: "dots", target_port: "positions", state: "wired" },
  { id: "crowd-dots-colors-link", source_node: "crowd", source_port: "colors", target_node: "dots", target_port: "colors", state: "wired" },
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
      nodes: [{ path: "/Added/dots", node_id: "dots-id", is_its: "copies" }],
      picked: { request: 1, path: "/Added/dots/Mesh", pivot: null, axes: null, copy: 211, copy_position: [1.24, 0.6, -0.35], copy_size: [0.4, 0.4, 0.4], copy_label: "" },
    },
  },
];
