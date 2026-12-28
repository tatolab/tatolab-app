import type { PortViewerDisplayView, PortViewerEvent, PortViewerTargetThroughADisplayView, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NodeVisualizerComparison } from "./node_visualizer_comparison";
import { PortViewerPicture } from "./viewer_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

let animationFramesWaiting = new Map<number, FrameRequestCallback>();
const mountedRoots: Root[] = [];

/** The display draws until nothing waits on it. */
function runTheAnimationFrames(): void {
  while (animationFramesWaiting.size > 0) {
    const running = animationFramesWaiting;
    animationFramesWaiting = new Map();
    act(() => {
      for (const callback of running.values()) callback(performance.now());
    });
  }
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

type WatchHeld = { target: PortViewerTargetThroughADisplayView; onEvent: (event: PortViewerEvent) => void; isStopped: boolean };

/** A connection whose port viewer watches the test holds. */
function aConnectionHoldingItsWatches(): { connection: TatoAppViewConnection; watches: WatchHeld[] } {
  const watches: WatchHeld[] = [];
  const watchPortViewer: TatoAppViewConnection["watchPortViewer"] = (target, onEvent) => {
    const held: WatchHeld = { target, onEvent, isStopped: false };
    watches.push(held);
    return () => {
      held.isStopped = true;
    };
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "watchPortViewer" ? watchPortViewer : undefined) });
  return { connection, watches };
}

const texture = { pin_type: { type: "texture" }, flow: "stream" } as const;
const shader = (name: string, type: string) => aGraphNode(name, { id: `${name}-id`, type, kind: "shader", outputs: [aGraphPort("result", texture)], components: { state: "Running" } });
const GRAPH = aCompGraph([shader("neon_grade", "NeonGrade"), shader("lens_dust", "LensDust"), shader("film_finish", "FilmFinish")], [], { asset: "gulf-stream" });
const FILM_FINISH = { node_id: "film_finish-id", node_name: "film_finish", port: "result" };
const COMPARED_INPUTS = [
  { input: "image", source: { node_id: "neon_grade-id", node_name: "neon_grade", port: "result" } },
  { input: "dust", source: { node_id: "lens_dust-id", node_name: "lens_dust", port: "result" } },
];

const aPicture: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 };

function mounted(connection: TatoAppViewConnection, displayView: PortViewerDisplayView | null = null): HTMLElement {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() =>
    root.render(
      <NodeVisualizerComparison
        connection={connection}
        comp="gulf-stream"
        graph={GRAPH}
        played={FILM_FINISH}
        comparedInputs={COMPARED_INPUTS}
        displayView={displayView}
        renderThePlayedPicture={(onIsAPictureChanged, isCoveredWhole) => (
          <PortViewerPicture
            connection={connection}
            target={{ comp: "gulf-stream", ...FILM_FINISH }}
            nodeName="film_finish"
            portWords="Film Finish › result"
            streamFactsOfThePort={{ stream_facts: null, values_checked: false, pin_type: { type: "texture" } }}
            isTheNodeNotReady={false}
            onIsAPictureChanged={onIsAPictureChanged}
            isCoveredWhole={isCoveredWhole}
            displayView={displayView}
          />
        )}
      />,
    ),
  );
  return holder;
}

const watchOf = (watches: WatchHeld[], nodeId: string): WatchHeld | undefined => watches.filter((watch) => watch.target.node_id === nodeId).at(-1);

describe("the Node visualizer's comparison of a node's input with its output", () => {
  it("reads the played port and the first input's source, and shows the wipe only once both pictures are drawn", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection);
    expect(watches.map((watch) => watch.target.node_id).sort()).toEqual(["film_finish-id", "neon_grade-id"]);

    act(() => watchOf(watches, "neon_grade-id")?.onEvent(aPicture));
    runTheAnimationFrames();
    expect(holder.querySelector("[data-viewer-wipe]")).toBeNull();
    expect(holder.querySelector("[data-viewer-compared-picture]")?.classList.contains("hidden")).toBe(true);

    act(() => watchOf(watches, "film_finish-id")?.onEvent(aPicture));
    runTheAnimationFrames();
    expect(holder.querySelector("[data-viewer-wipe]")).not.toBeNull();
    expect(holder.querySelector("[data-viewer-compared-picture]")?.classList.contains("hidden")).toBe(false);
    expect(holder.querySelector('[data-viewer-compared-side="in"]')?.textContent).toBe("In · neon_grade");
    expect(holder.querySelector('[data-viewer-compared-side="out"]')?.textContent).toBe("Out · film_finish");
  });

  it("moves the wipe with the arrow keys, the input's picture covering the played one up to it", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection);
    act(() => {
      watchOf(watches, "neon_grade-id")?.onEvent(aPicture);
      watchOf(watches, "film_finish-id")?.onEvent(aPicture);
    });
    runTheAnimationFrames();
    const wipe = holder.querySelector<HTMLElement>("[data-viewer-wipe]");
    act(() => wipe?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
    expect(wipe?.getAttribute("aria-valuenow")).toBe("45");
    expect(holder.querySelector<HTMLElement>("[data-viewer-compared-picture] canvas")?.style.clipPath).toBe("inset(0 55% 0 0)");
    act(() => wipe?.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
    expect(wipe?.getAttribute("aria-valuenow")).toBe("100");
  });

  it("measures a drag across the input's picture, not the bars beside it, so the picture's edges are the wipe's ends", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection);
    act(() => {
      watchOf(watches, "neon_grade-id")?.onEvent(aPicture);
      watchOf(watches, "film_finish-id")?.onEvent(aPicture);
    });
    runTheAnimationFrames();
    const picture = holder.querySelector<HTMLCanvasElement>("[data-viewer-compared-picture] canvas");
    if (picture === null) throw new Error("no compared picture");
    vi.spyOn(picture, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ x: 300, y: 0, width: 400, height: 225 }));
    const wipe = holder.querySelector<HTMLElement>("[data-viewer-wipe]");
    if (wipe === null) throw new Error("no wipe");
    wipe.setPointerCapture = () => undefined;
    act(() => wipe.dispatchEvent(new PointerEvent("pointerdown", { clientX: 400, pointerId: 1, bubbles: true })));
    expect(wipe.getAttribute("aria-valuenow")).toBe("25");
    act(() => wipe.dispatchEvent(new PointerEvent("pointerdown", { clientX: 100, pointerId: 1, bubbles: true })));
    expect(wipe.getAttribute("aria-valuenow")).toBe("0");
  });

  it("shows the same picture before the node, the input's alone and said of in the played one's place, and after it, the played one alone, then the wipe again where it was left", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection);
    act(() => {
      watchOf(watches, "neon_grade-id")?.onEvent(aPicture);
      watchOf(watches, "film_finish-id")?.onEvent(aPicture);
    });
    runTheAnimationFrames();
    const comparedPicture = () => holder.querySelector<HTMLElement>("[data-viewer-compared-picture]");
    const captions = () => [...holder.querySelectorAll("[data-viewer-compared-side]")].map((caption) => caption.textContent);
    const segment = (shown: string) => holder.querySelector<HTMLElement>(`[data-viewer-comparison-shown="${shown}"]`);
    expect(segment("wipe")?.getAttribute("aria-pressed")).toBe("true");
    act(() => holder.querySelector<HTMLElement>("[data-viewer-wipe]")?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));

    act(() => segment("before")?.click());
    expect(comparedPicture()?.classList.contains("hidden")).toBe(false);
    expect(comparedPicture()?.querySelector("canvas")?.style.clipPath).toBe("inset(0 0% 0 0)");
    expect(holder.querySelector("[data-viewer-wipe]")).toBeNull();
    expect(captions()).toEqual(["In · neon_grade"]);
    expect([...holder.querySelectorAll("[data-viewer-picture-caption]")].map((caption) => caption.closest("[data-viewer-compared-picture]") !== null)).toEqual([true]);

    act(() => segment("after")?.click());
    expect(comparedPicture()?.classList.contains("hidden")).toBe(true);
    expect(holder.querySelector("[data-viewer-wipe]")).toBeNull();
    expect(captions()).toEqual(["Out · film_finish"]);
    expect([...holder.querySelectorAll("[data-viewer-picture-caption]")].map((caption) => caption.closest("[data-viewer-compared-picture]") !== null)).toEqual([false]);

    act(() => segment("wipe")?.click());
    expect(holder.querySelector("[data-viewer-wipe]")?.getAttribute("aria-valuenow")).toBe("45");
    expect(captions()).toEqual(["In · neon_grade", "Out · film_finish"]);
  });

  it("reads the input chosen among several instead, and takes the wipe off once the played port stops showing a picture", () => {
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection);
    act(() => {
      watchOf(watches, "neon_grade-id")?.onEvent(aPicture);
      watchOf(watches, "film_finish-id")?.onEvent(aPicture);
    });
    runTheAnimationFrames();

    act(() => holder.querySelector<HTMLElement>('[data-viewer-compared-input="dust"]')?.click());
    expect(watchOf(watches, "neon_grade-id")?.isStopped).toBe(true);
    expect(watchOf(watches, "lens_dust-id")?.isStopped).toBe(false);
    expect(holder.querySelector("[data-viewer-wipe]")).toBeNull();
    act(() => watchOf(watches, "lens_dust-id")?.onEvent(aPicture));
    runTheAnimationFrames();
    expect(holder.querySelector('[data-viewer-compared-side="in"]')?.textContent).toBe("In · lens_dust");

    act(() => watchOf(watches, "film_finish-id")?.onEvent({ kind: "ended", because: "The project stopped.", recovery: "shows_once_the_node_runs" }));
    expect(holder.querySelector("[data-viewer-wipe]")).toBeNull();
  });
  it("shows an ACEScg input through the project's display view too, said of in the played one's place before the node", () => {
    const sdrView = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };
    const { connection, watches } = aConnectionHoldingItsWatches();
    const holder = mounted(connection, sdrView);
    const acesCg: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba16_float", picture: { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" }, bytes_per_row: 8, pixels: new Uint8Array(8), timestamp_microseconds: 0, skipped_since_last_read: 0 };
    const drawnThroughTheView: PortViewerEvent = { kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "display_view" }, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: 0 };
    act(() => {
      watchOf(watches, "neon_grade-id")?.onEvent(acesCg);
      watchOf(watches, "film_finish-id")?.onEvent(aPicture);
    });
    expect(watchOf(watches, "neon_grade-id")?.target).toEqual({ comp: "gulf-stream", node_id: "neon_grade-id", port: "result", display_view: sdrView });
    act(() => watchOf(watches, "neon_grade-id")?.onEvent(drawnThroughTheView));
    runTheAnimationFrames();
    act(() => holder.querySelector<HTMLElement>('[data-viewer-comparison-shown="before"]')?.click());
    const caption = holder.querySelector("[data-viewer-compared-picture] [data-viewer-picture-caption]");
    expect(caption?.querySelector("[data-viewer-picture-description]")?.getAttribute("data-viewer-picture-description")).toBe("ACEScg · float");
    expect(caption?.querySelector("[data-viewer-picture-shown-through]")?.getAttribute("data-viewer-picture-shown-through")).toBe("display_view");
    expect(watches.filter((watch) => watch.target.node_id === "neon_grade-id").map((watch) => watch.isStopped)).toEqual([true, false]);
  });
});
