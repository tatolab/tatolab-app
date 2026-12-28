// Two stand-in Light nodes on the every-pin-kind sample's graph, `key_light`, a spotlight placed by hand, and `sweep_light`, one
// `beat` drives, and what a stand-in Scene Render reports of them and of the lights the stand-in room's own file holds.

import type { JsonValue, PinType } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort } from "./mock_comp_fixtures";

function port(name: string, pinType: PinType | null, value: JsonValue = null): MockGraphPort {
  return { name, family: null, stream_facts: null, values_checked: null, pin: pinType === null ? null : { pin_type: pinType, flow: "value" }, value_read: pinType === null ? null : { value, comes_from: value === null ? "default" : "saved" }, takes_a_wire: true };
}

/** A Light node named `name`, of `kind`, at `placeAt`, 16 numbers row by row. */
function light(name: string, kind: string, placeAt: number[] | null): MockGraphNode {
  return {
    name,
    id_kept_through_renames: `${name}-id`,
    type: "tatolab.scene.light:Light",
    kind: "process",
    state: "Running",
    config: {},
    input_ports: [port("scene", null), port("kind", { type: "string" }, kind), port("place_at", { type: "transform" }, placeAt), port("color", { type: "color" }, { r: 1, g: 0.86, b: 0.7, a: 1 }), port("intensity", { type: "float" }, 40), port("shadow", { type: "boolean" }, true)],
    output_ports: [port("stage", null)],
  };
}

export const MOCK_KEY_LIGHT = light("key_light", "spot", [0.8, 0.24, -0.55, -2.4, 0, 0.917, 0.4, 1.9, 0.6, -0.32, 0.733, 1.2, 0, 0, 0, 1]);
export const MOCK_SWEEP_LIGHT = light("sweep_light", "rect", null);

/** What drives where `sweep_light` is. */
export const MOCK_BEAT_PLACES_THE_LIGHT: MockGraphLink = { id: "beat-sweep-place-link", source_node: "beat", source_port: "glow", target_node: "sweep_light", target_port: "place_at", state: "wired" };

/** The lights the stand-in Scene Render draws the room with, as it reports them. */
export const MOCK_LIGHTS_SEEN = [
  { path: "/World/Lamp/Bulb", kind: "sphere", pivot: [1.9, 0.9, -1], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
  { path: "/AddedLights/key_light", kind: "spot", pivot: [-2.4, 1.9, 1.2], axes: [[0.8, 0, 0.6], [0.24, 0.917, -0.32], [-0.55, 0.4, 0.733]] },
  { path: "/AddedLights/sweep_light", kind: "rect", pivot: [3.4, 1.9, 0], axes: [[0, 0, -1], [-0.447, 0.894, 0], [0.894, 0.447, 0]] },
];

/** Which node each of them added is. */
export const MOCK_LIGHTS_OF_THE_NODES = [
  { path: "/AddedLights/key_light", node_id: "key_light-id", is_its: "light" },
  { path: "/AddedLights/sweep_light", node_id: "sweep_light-id", is_its: "light" },
];
