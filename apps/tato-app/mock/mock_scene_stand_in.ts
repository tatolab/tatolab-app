// A stand-in Scene node on the every-pin-kind sample's graph, since no graph recording holds one: placed as `room`, with no
// pins, holding the prims of a small room as a Scene node reports them, parents before their children.

import type { StreamGraphNode } from "../src/shared/tatolab_backend_contract";
import type { MockGraphNode, MockStreamGraph } from "./mock_stream_fixtures";
import { mockRecordedGraphOfTheEveryPinKindSample } from "./mock_recordings";

/** The prims the stand-in Scene node reports. */
const ROOM_PRIMS: NonNullable<StreamGraphNode["components"]["contents"]> = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Floor", kind: "Mesh", properties: { translate: [0, 0, 0] } },
  { path: "/World/Sofa", kind: "Xform", properties: { translate: [0, 0, -1.5] } },
  { path: "/World/Sofa/Cushions", kind: "Mesh", properties: {} },
  { path: "/World/Lamp", kind: "Xform", properties: { translate: [1.2, 0, -1] } },
  { path: "/World/Lamp/Shade", kind: "Mesh", properties: {} },
  { path: "/World/Lamp/Bulb", kind: "SphereLight", properties: {} },
  { path: "/World/Camera", kind: "Camera", properties: { translate: [0, 1.6, 4] } },
];

function standInScene(): MockGraphNode {
  return { name: "room", type: "tatolab.scene:Scene", kind: "process", state: "Running", config: {}, input_ports: [], output_ports: [], contents: ROOM_PRIMS };
}

/** The every-pin-kind sample's graph with the stand-in Scene node `room`. */
export function mockEveryPinKindGraphWithAStandInScene(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return { ...graph, nodes: [...graph.nodes, standInScene()] };
}
