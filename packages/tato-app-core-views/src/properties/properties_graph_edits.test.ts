import type { StreamGraphLink, StreamGraphNode, StreamGraphPort } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { linkDrivingTheInputTakenOut, linkedEndsOfThePort } from "./properties_graph_edits";

/** A port carrying a picture (`"image"`), a number (`"number"`), or what the runtime has not typed (`null`). */
function aPort(name: string, carries: "image" | "number" | null): StreamGraphPort {
  if (carries === "image") return aGraphPort(name, { pin_type: { type: "texture" }, flow: "stream" });
  if (carries === "number") return aGraphPort(name, { pin_type: { type: "float" } });
  return aGraphPort(name);
}

function aNode(name: string, inputs: StreamGraphPort[], outputs: StreamGraphPort[]): StreamGraphNode {
  return aGraphNode(name, { id: `id-${name}`, type: `tatolab.ops:${name}`, kind: "function", inputs, outputs, components: { state: "Running" } });
}

function aLink(source: StreamGraphNode, sourcePort: string, target: StreamGraphNode, targetPort: string): StreamGraphLink {
  return aGraphLink(`${source.name}.${sourcePort}->${target.name}.${targetPort}`, [source.name, sourcePort], [target.name, targetPort]);
}

const camera = aNode("camera", [], [aPort("video", "image"), aPort("level", "number")]);
const invert = aNode("invert", [aPort("video_in", "image")], [aPort("video_out", "image")]);
const meter = aNode("meter", [aPort("frames", "image"), aPort("gain", "number")], []);
const graph = { nodes: [camera, invert, meter], links: [aLink(camera, "video", invert, "video_in"), aLink(invert, "video_out", meter, "frames")] };

test("a port's linked ends name the node and port on the other side", () => {
  const intoInvert = linkedEndsOfThePort(graph, invert, "input", "video_in");
  const outOfInvert = linkedEndsOfThePort(graph, invert, "output", "video_out");
  expect(intoInvert.map((linkedEnd) => [linkedEnd.node.name, linkedEnd.port])).toEqual([["camera", "video"]]);
  expect(outOfInvert.map((linkedEnd) => [linkedEnd.node.name, linkedEnd.port])).toEqual([["meter", "frames"]]);
  expect(linkedEndsOfThePort(graph, meter, "input", "gain")).toEqual([]);
});

test("taking out the link that drives an input disconnects it by both nodes' UUIDs", () => {
  const camera = aNode("camera", [], [aPort("frames", "image")]);
  const glow = aNode("glow", [aPort("video", "image")], []);
  expect(linkDrivingTheInputTakenOut("asset", { node: camera, port: "frames" }, glow, "video")).toEqual([
    { operation: "disconnect", stream: "asset", source: { node: "id-camera", port: "frames" }, target: { node: "id-glow", port: "video" } },
  ]);
});
