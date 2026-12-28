// A stand-in Material node on the every-pin-kind sample's graph, `paper`, which the stand-in Instances nodes `dots` and `lanterns` are both
// drawn with: its lit ball, its own inputs as it reports them, and the sample's test pattern wired into one of them as a live picture.

import type { JsonValue, PinType } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort } from "./mock_comp_fixtures";

export const MOCK_MATERIAL_TYPE: PinType = { type: "named", named_pin_type: "tatolab.scene.scene_state:MaterialState" };

function port(name: string, pinType: PinType | null, value: JsonValue = null, element: string | null = null): MockGraphPort {
  const isAStream = pinType?.type === "texture";
  return {
    name,
    family: isAStream ? "image" : null,
    stream_facts: null,
    values_checked: null,
    pin: pinType === null ? null : { pin_type: pinType, flow: isAStream ? "stream" : "value" },
    value_read: pinType === null || isAStream || pinType.type === "named" ? null : { value, comes_from: value === null ? "default" : "saved" },
    takes_a_wire: true,
    ...(element === null ? {} : { pin_group_slot: { group: "inputs", slot: 0, pin: element } }),
  };
}

export const MOCK_PAPER: MockGraphNode = {
  name: "paper",
  type: "tatolab.scene.material:Material",
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [
    port("scene", null),
    port("material_name", { type: "string" }, "Washi"),
    port("inputs.0.picture", { type: "texture" }, null, "picture"),
    port("inputs.0.input", { type: "string" }, "paper:base_color", "input"),
    port("preview", { type: "boolean" }, false),
  ],
  output_ports: [port("material", MOCK_MATERIAL_TYPE), port("lit_ball", { type: "texture" })],
  contents: [
    {
      path: "/Material",
      kind: "Material",
      properties: { "paper:base_color": [0.92, 0.88, 0.79], "paper:roughness": 0.72, "paper:transmission": 0.35, "paper:thin_walled": true },
      described: {
        "paper:base_color": { label: "Base Color", kind: "color", group: "Base", default: [1, 1, 1] },
        "paper:roughness": { label: "Roughness", kind: "number", group: "Specular", default: 0.2, minimum: 0, maximum: 1 },
        "paper:transmission": { label: "Transmission", kind: "number", group: "Transmission", default: 0, minimum: 0, maximum: 1 },
        "paper:thin_walled": { label: "Thin Walled", kind: "toggle", group: "Geometry", default: false },
      },
      wired: { "paper:base_color": { input: "inputs", element: 0 } },
    },
  ],
};

export const MOCK_PAPER_WIRED: MockGraphLink[] = [
  { id: "paper-dots-material-link", source_node: "paper", source_port: "material", target_node: "dots", target_port: "material", state: "wired" },
  { id: "paper-lanterns-material-link", source_node: "paper", source_port: "material", target_node: "lanterns", target_port: "material", state: "wired" },
  { id: "pattern-paper-picture-link", source_node: "testpattern", source_port: "video", target_node: "paper", target_port: "inputs.0.picture", state: "wired" },
];
