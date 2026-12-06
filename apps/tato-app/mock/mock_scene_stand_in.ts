// A stand-in Scene node on the every-pin-kind sample's graph, since no graph recording holds one: placed as `room`, holding
// the prims of a small room as a Scene node reports them, parents before their children, the sofa with its whole pose and
// its material's inputs, and one element of its `prim_inputs`, which the sample's `beat` › `glow` turns the lamp through:
// the Scene drives each part of its `xformOp:rotateXYZ` with the number, and reports the op under its own name as well
// as in the lamp's pose.

import type { StreamGraphNode } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort, MockStreamGraph } from "./mock_stream_fixtures";
import { mockRecordedGraphOfTheEveryPinKindSample } from "./mock_recordings";

/** The prims the stand-in Scene node reports. */
const ROOM_PRIMS: NonNullable<StreamGraphNode["components"]["contents"]> = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Floor", kind: "Mesh", properties: { translate: [0, 0, 0] } },
  {
    path: "/World/Sofa",
    kind: "Mesh",
    properties: { translate: [-2.6, 0, -0.35], rotate: [0, 75.7, 0], scale: [1, 1, 1], diffuseColor: [0.62, 0.18, 0.12], roughness: 0.55, metallic: 0, normal: { texture: "textures/sofa_normal.png" } },
  },
  { path: "/World/Sofa/Cushions", kind: "Mesh", properties: {} },
  { path: "/World/Lamp", kind: "Xform", properties: { translate: [1.2, 0, -1], rotate: [0.35, 0.35, 0.35], "xformOp:rotateXYZ": [0.35, 0.35, 0.35] } },
  { path: "/World/Lamp/Shade", kind: "Mesh", properties: {} },
  { path: "/World/Lamp/Bulb", kind: "SphereLight", properties: {} },
  { path: "/World/Camera", kind: "Camera", properties: { translate: [0, 1.6, 4] } },
];

/** An input of the element of `prim_inputs` at slot 0, reading `valueRead`, or a link where it is `null`. */
function primInputsPort(pin: "prim" | "attribute" | "value", valueRead: string | null): MockGraphPort {
  return {
    name: `prim_inputs_0_${pin}`,
    family: null,
    stream_facts: null,
    values_checked: null,
    pin: { pin_type: pin === "value" ? { type: "float" } : { type: "string" }, flow: "value" },
    value_read: valueRead === null ? { value: null, comes_from: "wire" } : { value: valueRead, comes_from: "saved" },
    takes_a_wire: true,
    pin_group_slot: { group: "prim_inputs", slot: 0, pin },
  };
}

function standInScene(): MockGraphNode {
  return {
    name: "room",
    type: "tatolab.scene:Scene",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [primInputsPort("prim", "/World/Lamp"), primInputsPort("attribute", "xformOp:rotateXYZ"), primInputsPort("value", null)],
    output_ports: [],
    contents: ROOM_PRIMS,
  };
}

/** The sample's `beat` › `glow` into the number of the stand-in's one `prim_inputs` element. */
const GLOW_TURNS_THE_LAMP: MockGraphLink = { id: "room-lamp-rotation-link", source_node: "beat", source_port: "glow", target_node: "room", target_port: "prim_inputs_0_value", state: "wired" };

/** The every-pin-kind sample's graph with the stand-in Scene node `room`. */
export function mockEveryPinKindGraphWithAStandInScene(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return { ...graph, nodes: [...graph.nodes, standInScene()], links: [...graph.links, GLOW_TURNS_THE_LAMP] };
}
