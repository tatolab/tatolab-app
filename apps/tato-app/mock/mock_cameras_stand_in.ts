// A stand-in Scene Camera node on the every-pin-kind sample's graph, `side_camera`, and what a stand-in Scene Render reports of
// it and of the camera the stand-in room's own file holds, which its picture is seen through.

import type { MockGraphNode } from "./mock_comp_fixtures";

const SIDE_CAMERA_PLACE = [0.5, -0.224, 0.837, 2.9, 0, 0.966, 0.259, -0.6, -0.866, -0.129, 0.483, 1.4, 0, 0, 0, 1];

export const MOCK_SCENE_CAMERA: MockGraphNode = {
  name: "side_camera",
  id_kept_through_renames: "side_camera-id",
  type: "tatolab.scene.scene_camera:SceneCamera",
  kind: "process",
  state: "Running",
  config: {},
  input_ports: [
    { name: "scene", family: null, stream_facts: null, values_checked: null, pin: null, value_read: null, takes_a_wire: true },
    { name: "place_at", family: null, stream_facts: null, values_checked: null, pin: { pin_type: { type: "transform" }, flow: "value" }, value_read: { value: SIDE_CAMERA_PLACE, comes_from: "saved" }, takes_a_wire: true },
    { name: "field_of_view", family: null, stream_facts: null, values_checked: null, pin: { pin_type: { type: "float" }, flow: "value" }, value_read: { value: 40, comes_from: "default" }, takes_a_wire: true },
  ],
  output_ports: [{ name: "stage", family: null, stream_facts: null, values_checked: null, pin: null, value_read: null, takes_a_wire: true }],
};

export const MOCK_CAMERAS_SEEN = [
  { path: "/World/Camera", pivot: [-3.2, -1.2, 1], axes: [[0.707, 0, 0.707], [0, 1, 0], [-0.707, 0, 0.707]], sees: [0.64, 0.36], orthographic: false, looked_through: true },
  { path: "/AddedCameras/side_camera", pivot: [2.9, -0.6, 1.4], axes: [[0.5, 0, -0.866], [-0.224, 0.966, -0.129], [0.837, 0.259, 0.483]], sees: [0.647, 0.364], orthographic: false, looked_through: false },
];

export const MOCK_CAMERA_OF_THE_NODE = { path: "/AddedCameras/side_camera", node_id: "side_camera-id", is_its: "camera" };
