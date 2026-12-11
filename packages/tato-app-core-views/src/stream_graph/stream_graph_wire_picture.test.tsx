import type { PortViewerEvent, PortViewerTarget, TatoAppViewConnection, WhenStudioRefuses } from "@tatolab/tato-app-view-sdk";
import type { PortViewerPictureDescription } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { isValidElement } from "react";
import { liveWordsOfTheLinksOf, pictureOutputOfTheLink, StreamGraphWirePictureWords } from "./stream_graph_wire_picture";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const RENDER = aGraphNode("render", { id: "render-id", type: "SceneRender", outputs: [aGraphPort("picture", { pin_type: { type: "texture" }, flow: "stream" })], components: { state: "Running" } });
const OUTPUT_TRANSFORM = aGraphNode("output_transform", {
  id: "output-transform-id",
  type: "OutputTransform",
  inputs: [aGraphPort("picture", { pin_type: { type: "texture" }, flow: "stream" })],
  outputs: [aGraphPort("picture", { pin_type: { type: "texture" }, flow: "stream" })],
});
const LEVEL = aGraphNode("level", { id: "level-id", type: "Level", outputs: [aGraphPort("value", { pin_type: { type: "float" } })] });
const GAIN = aGraphNode("gain", { id: "gain-id", type: "Gain", inputs: [aGraphPort("amount", { pin_type: { type: "float" } })] });
const GRAPH = aStreamGraph([RENDER, OUTPUT_TRANSFORM, LEVEL, GAIN], [aGraphLink("render-to-transform", ["render", "picture"], ["output_transform", "picture"]), aGraphLink("level-to-gain", ["level", "value"], ["gain", "amount"])]);

const LINEAR_REC709_FLOAT: PortViewerPictureDescription = {
  colour_space: { names: "a_colour_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" },
  holds_8_bit_channels: false,
  shown_through: "srgb_display_encoding",
};

describe("the output a picture wire starts at", () => {
  it("is read by its node's id for a wire that may carry pictures, and not for one that carries numbers or is gone", () => {
    expect(pictureOutputOfTheLink(GRAPH, "studio", "render-to-transform")).toEqual({ stream: "studio", node_id: "render-id", port: "picture" });
    expect(pictureOutputOfTheLink(GRAPH, "studio", "level-to-gain")).toBeNull();
    expect(pictureOutputOfTheLink(GRAPH, "studio", "no-such-link")).toBeNull();
  });
});

type WatchHeld = { target: PortViewerTarget; onEvent: (event: PortViewerEvent) => void; whenRefused: WhenStudioRefuses | null; isStopped: boolean };

function aConnectionHoldingItsWatches(): { connection: TatoAppViewConnection; watches: WatchHeld[] } {
  const watches: WatchHeld[] = [];
  const watchPortViewer: TatoAppViewConnection["watchPortViewer"] = (target, onEvent, whenRefused) => {
    const held: WatchHeld = { target, onEvent, whenRefused: whenRefused ?? null, isStopped: false };
    watches.push(held);
    return () => {
      held.isStopped = true;
    };
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "watchPortViewer" ? watchPortViewer : undefined) });
  return { connection, watches };
}

function mounted(connection: TatoAppViewConnection): { holder: HTMLElement; takeOff: () => void } {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() => root.render(<StreamGraphWirePictureWords connection={connection} output={{ stream: "studio", node_id: "render-id", port: "picture" }} />));
  return { holder, takeOff: () => act(() => root.render(null)) };
}

describe("a picture wire's words", () => {
  it("say nothing until a picture arrives, then its colour space and that it is float, closing each frame, and stop reading once taken off", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { holder, takeOff } = mounted(connection);
    expect(watches.map((watch) => watch.target)).toEqual([{ stream: "studio", node_id: "render-id", port: "picture" }]);
    expect(holder.innerHTML).toBe("");

    let isClosed = false;
    const facts: Record<PropertyKey, unknown> = { close: () => (isClosed = true) };
    const videoFrame: VideoFrame = new Proxy(Object.create(null), { get: (_target, property) => facts[property] });
    act(() => watches[0]?.onEvent({ kind: "image_frame", video_frame: videoFrame, format_wire_name: "rgba16_float", picture: LINEAR_REC709_FLOAT, skipped_since_last_read: 0 }));
    expect(isClosed).toBe(true);
    expect(holder.querySelector("[data-stream-graph-wire-picture]")?.textContent).toBe("Linear Rec.709 (sRGB) · float");

    takeOff();
    expect(watches[0]?.isStopped).toBe(true);
  });

  it("say a picture names no colour space and is 8-bit, and go once the read ends", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { holder } = mounted(connection);
    act(() =>
      watches[0]?.onEvent({
        kind: "image_pixels",
        width: 1,
        height: 1,
        format_wire_name: "bgra8_unorm",
        picture: { colour_space: { names: "no_colour_space" }, holds_8_bit_channels: true, shown_through: "stored_values" },
        bytes_per_row: 4,
        pixels: new Uint8Array(4),
        skipped_since_last_read: 0,
      }),
    );
    expect(holder.querySelector("[data-stream-graph-wire-picture]")?.textContent).toBe("no colour space named · 8-bit");

    act(() => watches[0]?.onEvent({ kind: "ended", because: "The stream stopped.", recovery: "shows_once_the_node_runs" }));
    expect(holder.innerHTML).toBe("");
  });
});

describe("the live words of a stream graph's links", () => {
  it("draw a picture wire's words at the stream's own level, nothing on a number wire, and none inside a subgraph", () => {
    const { connection } = aConnectionHoldingItsWatches();
    const atTheStreamsLevel = liveWordsOfTheLinksOf(GRAPH, false, "studio", connection) ?? expect.unreachable("no live words at the stream's own level");
    const pictureWireWords = atTheStreamsLevel("render-to-transform");
    expect(isValidElement(pictureWireWords) && pictureWireWords.type === StreamGraphWirePictureWords && pictureWireWords.props).toEqual({ connection, output: { stream: "studio", node_id: "render-id", port: "picture" } });
    expect(atTheStreamsLevel("level-to-gain")).toBeNull();
    expect(liveWordsOfTheLinksOf(GRAPH, true, "studio", connection)).toBeNull();
    expect(liveWordsOfTheLinksOf(null, false, "studio", connection)).toBeNull();
  });
});
