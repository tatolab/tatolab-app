import type { PortViewerEvent, PortViewerTargetThroughADisplayView, TatoAppViewConnection, WhenStudioRefuses } from "@tatolab/tato-app-view-sdk";
import type { CompGraphNode, PortViewerDisplayView } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompGraphCardLiveOutputShown } from "./comp_graph_card_live_output";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

let animationFramesWaiting = new Map<number, FrameRequestCallback>();
const mountedRoots: Root[] = [];

function runTheAnimationFrames(): void {
  const running = animationFramesWaiting;
  animationFramesWaiting = new Map();
  act(() => {
    for (const callback of running.values()) callback(performance.now());
  });
}

beforeEach(() => {
  let nextRequest = 1;
  animationFramesWaiting = new Map();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    animationFramesWaiting.set(nextRequest, callback);
    return nextRequest++;
  });
  vi.stubGlobal("cancelAnimationFrame", (request: number) => animationFramesWaiting.delete(request));
  const drawing: Record<PropertyKey, unknown> = { clearRect: () => undefined, drawImage: () => undefined, putImageData: () => undefined };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => new Proxy(Object.create(null), { get: (_target, property) => drawing[property] }));
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type WatchHeld = { target: PortViewerTargetThroughADisplayView; onEvent: (event: PortViewerEvent) => void; whenRefused: WhenStudioRefuses | null; isStopped: boolean };

/** A connection whose port viewer watches the test holds. */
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

const DISPLAY_VIEW: PortViewerDisplayView = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };
const FILM_FINISH = aGraphNode("film_finish", { id: "film-finish-id", type: "FilmFinish", kind: "shader", outputs: [aGraphPort("result", { pin_type: { type: "texture" }, flow: "stream" })], components: { state: "Running" } });
const LEVEL = aGraphNode("level", { id: "level-id", type: "Level", kind: "function", outputs: [aGraphPort("value", { pin_type: { type: "float" } })], components: { state: "Running" } });

function mounted(connection: TatoAppViewConnection, node: CompGraphNode): { holder: HTMLElement; showAgain: (node: CompGraphNode | null) => void } {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  const showAgain = (shown: CompGraphNode | null) => act(() => root.render(shown === null ? null : <CompGraphCardLiveOutputShown connection={connection} comp="gulf-stream" displayView={DISPLAY_VIEW} node={shown} />));
  showAgain(node);
  return { holder, showAgain };
}

const aNumberMessage = (value: number): PortViewerEvent => ({
  kind: "message",
  reading: { message: "channels_block", start_sample: 0, sample_rate: 0, channel_count: 1, samples_per_channel: 1, sample_type: "f64", channel_waveforms: [], channel_samples: [Float32Array.of(value)] },
  pin_type: { type: "float" },
  skipped_since_last_read: 0,
});

describe("a card's live output", () => {
  it("reads its node's picture output by the node's id while it is drawn, shows the picture once it arrives, and stops reading once taken off", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { holder, showAgain } = mounted(connection, FILM_FINISH);
    expect(watches.map((watch) => watch.target)).toEqual([{ comp: "gulf-stream", node_id: "film-finish-id", port: "result" }]);
    const panel = holder.querySelector<HTMLElement>("[data-node-graph-card-live-picture]");
    expect(panel?.hidden).toBe(true);

    act(() => watches[0]?.onEvent({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 }));
    runTheAnimationFrames();
    expect(panel?.hidden).toBe(false);

    showAgain(null);
    expect(watches[0]?.isStopped).toBe(true);
  });

  it("shows an ACEScg picture through the project's display view, one read at a time, as the Node visualizer does", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    mounted(connection, FILM_FINISH);
    act(() => watches[0]?.onEvent({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba16_float", picture: { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" }, bytes_per_row: 8, pixels: new Uint8Array(8), timestamp_microseconds: 0, skipped_since_last_read: 0 }));
    expect(watches.map((watch) => watch.target.display_view)).toEqual([undefined, DISPLAY_VIEW]);

    act(() => watches[1]?.onEvent({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "display_view" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 }));
    expect(watches.map((watch) => watch.isStopped)).toEqual([true, false]);
  });

  it("draws a line of a number output's values, with the latest as its row writes it", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { holder } = mounted(connection, LEVEL);
    expect(holder.querySelector("[data-node-graph-card-live-number-line]")).toBeNull();
    act(() => {
      watches[0]?.onEvent(aNumberMessage(0.25));
      watches[0]?.onEvent(aNumberMessage(1));
    });
    runTheAnimationFrames();
    expect(holder.querySelector("polyline")?.getAttribute("points")?.split(" ")).toHaveLength(2);
    expect(holder.querySelector("[data-node-graph-card-live-number]")?.textContent).toBe("1.0");
  });

  it("takes the line off once the read ends, says why when only opening it again mends it, and stays quiet while the node is not running", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { holder } = mounted(connection, LEVEL);
    act(() => watches[0]?.onEvent(aNumberMessage(0.5)));
    runTheAnimationFrames();
    act(() => watches[0]?.onEvent({ kind: "ended", because: "The comp stopped.", recovery: "shows_once_the_node_runs" }));
    expect(holder.innerHTML).toBe("");

    act(() => watches[0]?.whenRefused?.("No node level-id in this project."));
    expect(holder.querySelector("[data-node-graph-card-live-output-refused]")?.textContent).toBe("No node level-id in this project.");
  });

  it("opens a new read when its node's state changes, as when the project runs again", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const { showAgain } = mounted(connection, FILM_FINISH);
    showAgain({ ...FILM_FINISH, components: { ...FILM_FINISH.components, state: "Stopped" } });
    showAgain(FILM_FINISH);
    expect(watches).toHaveLength(3);
    expect(watches.slice(0, 2).every((watch) => watch.isStopped)).toBe(true);
  });
});

describe("a Material's card", () => {
  const PAPER = (preview: boolean, state: CompGraphNode["components"]["state"] = "Running") =>
    aGraphNode("Paper", {
      id: "paper-id",
      inputs: [aGraphPort("preview", { pin_type: { type: "boolean" }, flow: "value", value: preview })],
      outputs: [aGraphPort("material"), aGraphPort("lit_ball", { pin_type: { type: "texture" }, flow: "stream" })],
      components: { state },
    });
  const ADDRESS = { project_folder: "/w/room", comp_asset: "comp-asset", level: [] };

  function drawnWith(node: CompGraphNode) {
    const { connection: watching, watches } = aConnectionHoldingItsWatches();
    const sent: { value: unknown; mode: string; ends_with_the_view: boolean }[] = [];
    const transactInTheProject = (_folder: string, operations: { value: unknown }[], sending: { mode: string; endsWithTheView?: boolean }) => {
      sent.push(...operations.map(({ value }) => ({ value, mode: sending.mode, ends_with_the_view: sending.endsWithTheView ?? false })));
      return Promise.resolve({ kind: "applied", transaction: {} });
    };
    const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "transactInTheProject" ? transactInTheProject : Reflect.get(watching, property)) });
    const holder = document.createElement("div");
    document.body.append(holder);
    const root = createRoot(holder);
    mountedRoots.push(root);
    const show = (shown: CompGraphNode | null) => act(() => root.render(shown === null ? null : <CompGraphCardLiveOutputShown connection={connection} comp="gulf-stream" displayView={DISPLAY_VIEW} graphAddress={ADDRESS} node={shown} />));
    show(node);
    return { sent, watches, show };
  }

  it("turns the lit ball on live while it is drawn, on again if another view takes it off, and off once it isn't", () => {
    const { sent, watches, show } = drawnWith(PAPER(false));
    const on = { value: true, mode: "live", ends_with_the_view: true };
    expect(watches[0]?.target).toMatchObject({ node_id: "paper-id", port: "lit_ball" });
    expect(document.querySelector("canvas")?.className, "the whole ball within the band the card keeps for it").toContain("h-full");
    expect(sent).toEqual([on]);
    show(PAPER(true));
    expect(sent).toHaveLength(1);
    show(PAPER(false));
    expect(sent).toEqual([on, on]);
    show(null);
    expect(sent.at(-1)).toEqual({ ...on, value: null });
  });

  it("leaves a lit ball turned on by hand alone, and asks nothing of a node that isn't running", () => {
    const { sent, show } = drawnWith(PAPER(true));
    show(null);
    expect(sent).toEqual([]);
    expect(drawnWith(PAPER(false, "Stopped")).sent).toEqual([]);
  });
});
