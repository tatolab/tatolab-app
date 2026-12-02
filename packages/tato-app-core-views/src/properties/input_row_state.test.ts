import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphLink, aGraphNode } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { expect, test } from "vitest";
import { inputRowStateOf } from "./input_row_state";
import type { LinkedEndOfAPort } from "./properties_graph_edits";

const AMOUNT: InputAddress = { graph: { project_folder: "/projects/demo", stream_asset: "asset", level: [] }, node_id: "id-glow", input: "amount", member: null };

const camera: StreamGraphNode = aGraphNode("camera", { id: "id-camera", type: "tatolab.ops:Camera", kind: "process", components: { state: "Running" } });
const FROM_THE_CAMERA: LinkedEndOfAPort = { link: aGraphLink("L1", ["camera", "frames"], ["glow", "video"]), node: camera, port: "frames" };

test("an input a link at its level feeds is wired by that link, though the runtime's reading still gives it a value of its own", () => {
  expect(inputRowStateOf({ input: { value_address: AMOUNT }, value_comes_from: "saved", driven_by: [FROM_THE_CAMERA], is_editable: true })).toEqual({ kind: "wired", driven_by: [FROM_THE_CAMERA], can_be_disconnected: true });
  expect(inputRowStateOf({ input: { value_address: null }, value_comes_from: "wire", driven_by: [FROM_THE_CAMERA], is_editable: false })).toEqual({ kind: "wired", driven_by: [FROM_THE_CAMERA], can_be_disconnected: false });
});

test("an unwired input holding a value is addressed, whether or not the graph can be edited", () => {
  expect(inputRowStateOf({ input: { value_address: AMOUNT }, value_comes_from: "default", driven_by: [], is_editable: true })).toEqual({ kind: "holds_a_value", address: AMOUNT });
  expect(inputRowStateOf({ input: { value_address: AMOUNT }, value_comes_from: "saved", driven_by: [], is_editable: false })).toEqual({ kind: "holds_a_value", address: AMOUNT });
});

test("an unwired input taking no value is not connected", () => {
  expect(inputRowStateOf({ input: { value_address: null }, value_comes_from: null, driven_by: [], is_editable: true })).toEqual({ kind: "not_connected" });
});

test("an input the runtime reads from a wire that no link at its level holds is named only as wired", () => {
  expect(inputRowStateOf({ input: { value_address: null }, value_comes_from: "wire", driven_by: [], is_editable: true })).toEqual({ kind: "wired_from_outside_the_level" });
});
