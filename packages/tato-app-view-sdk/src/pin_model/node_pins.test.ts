import { expect, test } from "vitest";
import { nodePinCodeName, nodePinLabel, nodePinRowKey, pinGroupCountWords, readableName, pinGroupElementWords, nodePinsShown, openBundlesOfTheMetadata, openBundlesWith, pinEndOfTheRowKey, rowKeyOfTheLinkEnd, type NodePin } from "./node_pins.js";

function aPin(name: string, member: string | null, bundle: NodePin["bundle"] = null): NodePin {
  return { name, member, pin: null, description: null, annotations: {}, label: null, stream_facts_words: [], value_address: null, takes_a_wire: true, wire: null, link: null, bundle, slot: null };
}

const LEFT = aPin("levels", "left");
const RIGHT = aPin("levels", "right");
const levels = (isOpen: boolean) => aPin("levels", null, { members: [LEFT, RIGHT], is_open: isOpen });

test("an open bundle is followed by a row for each of its members, in the order it declares them, and a closed one by none", () => {
  const gain = aPin("gain", null);
  expect(nodePinsShown([gain, levels(true)])).toEqual([gain, levels(true), LEFT, RIGHT]);
  expect(nodePinsShown([gain, levels(false)])).toEqual([gain, levels(false)]);
});

test("a row's key is its port's name, with its member's after a slash on a member, and reads back as the port and the member", () => {
  expect(nodePinRowKey(levels(true))).toBe("levels");
  expect(nodePinRowKey(LEFT)).toBe("levels/left");
  expect(pinEndOfTheRowKey("levels/left")).toEqual({ name: "levels", member: "left" });
  expect(pinEndOfTheRowKey("levels")).toEqual({ name: "levels", member: null });
});

test("a link to a member is drawn to the member's row while its bundle is open, and to the bundle's row while it is closed", () => {
  expect(rowKeyOfTheLinkEnd([levels(true)], "levels", "right")).toBe("levels/right");
  expect(rowKeyOfTheLinkEnd([levels(false)], "levels", "right")).toBe("levels");
  expect(rowKeyOfTheLinkEnd([levels(true)], "levels", null)).toBe("levels");
  expect(rowKeyOfTheLinkEnd([], "levels", "right")).toBe("levels");
});

test("the bundles a node keeps open are read from its metadata by side, a list of another shape read as none, and one opened or closed is written sorted", () => {
  expect(openBundlesOfTheMetadata({ open_bundles: { inputs: ["levels", 3], outputs: ["meters"] } })).toEqual({ inputs: ["levels"], outputs: ["meters"] });
  expect(openBundlesOfTheMetadata({ open_bundles: "levels" })).toEqual({ inputs: [], outputs: [] });
  expect(openBundlesOfTheMetadata({})).toEqual({ inputs: [], outputs: [] });
  const opened = openBundlesWith({ inputs: ["tone"], outputs: [] }, "input", "levels", true);
  expect(opened).toEqual({ inputs: ["levels", "tone"], outputs: [] });
  expect(openBundlesWith(opened, "input", "tone", false)).toEqual({ inputs: ["levels"], outputs: [] });
});

test("an element of a pin group is titled by its group's name made one, capitalised, its underscores spaces, counted from 1", () => {
  expect(pinGroupElementWords({ group: "layers", slot: 1 })).toBe("Layer 2");
  expect(pinGroupElementWords({ group: "video_in", slot: 0 })).toBe("Video in 1");
  expect(pinGroupElementWords({ group: "glass", slot: 2 })).toBe("Glass 3");
});

test("a pin group's count in words names the group, made one for a single element", () => {
  expect(pinGroupCountWords("layers", 4)).toBe("4 layers");
  expect(pinGroupCountWords("layers", 1)).toBe("1 layer");
  expect(pinGroupCountWords("video_in", 2)).toBe("2 video ins");
  expect(pinGroupCountWords("video_in", 1)).toBe("1 video in");
});

test("a name from a node's code reads as words, its first letter capital and its abbreviations in capitals", () => {
  expect(readableName("halftone_frame_to_downstream")).toBe("Halftone frame to downstream");
  expect(readableName("cell_size")).toBe("Cell size");
  expect(readableName("device_id")).toBe("Device ID");
  expect(readableName("device_ids")).toBe("Device IDs");
  expect(readableName("source_urls")).toBe("Source URLs");
  expect(readableName("target_fps")).toBe("Target FPS");
  expect(readableName("videoIn")).toBe("Video in");
  expect(readableName("safe-areas")).toBe("Safe areas");
  expect(readableName("video")).toBe("Video");
  expect(readableName("uv_3d_offset")).toBe("UV 3D offset");
  expect(readableName("_")).toBe("_");
});

test("a row is labelled by the name its pin goes by in code, as a person reads it", () => {
  expect(nodePinLabel(aPin("output_pool_rotation_depth", null))).toBe("Output pool rotation depth");
  expect(nodePinLabel(LEFT)).toBe("Left");
  expect(nodePinCodeName(LEFT)).toBe("left");
  const ofAnElement = { ...aPin("layers.1.picture", null), slot: { kind: "element", group: "layers", slot: 1, pin: "picture_in" } } as const;
  expect(nodePinLabel(ofAnElement)).toBe("Picture in");
  expect(nodePinCodeName(ofAnElement)).toBe("picture_in");
});

test("a row is labelled by the label its node's author gives the pin, its name in words where the author gives none", () => {
  const labelled: NodePin = { ...aPin("output_pool_rotation_depth", null), label: "Frame pool size" };
  expect(nodePinLabel(labelled)).toBe("Frame pool size");
  expect(nodePinCodeName(labelled)).toBe("output_pool_rotation_depth");
  expect(nodePinLabel({ ...labelled, label: null })).toBe("Output pool rotation depth");
});
