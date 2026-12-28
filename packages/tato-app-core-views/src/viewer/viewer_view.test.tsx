import type { PortViewerDisplayView, PortViewerEvent, PortViewerTargetThroughADisplayView, TatoAppViewConnection, WhenStudioRefuses } from "@tatolab/tato-app-view-sdk";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { PortViewerPicture } from "./viewer_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const CAMERA_VIDEO = { comp: "studio", node_id: "camera-id", port: "video" };

let animationFramesWaiting = new Map<number, FrameRequestCallback>();
let framesDrawn = 0;
const mountedRoots: Root[] = [];

/** The display draws until nothing waits on it. */
function runTheAnimationFrames(): void {
  while (animationFramesWaiting.size > 0) {
    const running = animationFramesWaiting;
    animationFramesWaiting = new Map();
    for (const callback of running.values()) callback(performance.now());
  }
}

beforeEach(() => {
  let nextRequest = 1;
  animationFramesWaiting = new Map();
  framesDrawn = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    animationFramesWaiting.set(nextRequest, callback);
    return nextRequest++;
  });
  vi.stubGlobal("cancelAnimationFrame", (request: number) => animationFramesWaiting.delete(request));
  const drawing: Record<PropertyKey, unknown> = { clearRect: () => undefined, drawImage: () => (framesDrawn += 1), putImageData: () => undefined };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => new Proxy(Object.create(null), { get: (_target, property) => drawing[property] }));
});

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function aVideoFrameThatCountsItsCloses(): { videoFrame: VideoFrame; closes: () => number } {
  let closes = 0;
  const facts: Record<PropertyKey, unknown> = { displayWidth: 64, displayHeight: 36, close: () => (closes += 1) };
  const videoFrame: VideoFrame = new Proxy(Object.create(null), { get: (_target, property) => facts[property] });
  return { videoFrame, closes: () => closes };
}

/** The Viewer's picture of an Image port, shown through `displayView`, mounted on a connection that hands each of its port viewers' watches to the test. */
function theViewerMountedOnAnImagePort(displayView: PortViewerDisplayView | null = null) {
  const watches: { target: PortViewerTargetThroughADisplayView; onEvent: (event: PortViewerEvent) => void; whenRefused: WhenStudioRefuses | null }[] = [];
  const watchPortViewer: TatoAppViewConnection["watchPortViewer"] = (target, listener, refusal) => {
    watches.push({ target, onEvent: listener, whenRefused: refusal ?? null });
    return () => undefined;
  };
  const onEvent = (event: PortViewerEvent) => watches[0]?.onEvent(event);
  const whenRefused = (because: string) => watches[0]?.whenRefused?.(because);
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "watchPortViewer" ? watchPortViewer : undefined) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  const renderThrough = (displayViewNamed: PortViewerDisplayView | null) =>
    act(() =>
      root.render(
        <PortViewerPicture
          connection={connection}
          target={CAMERA_VIDEO}
          nodeName="camera"
          portWords="camera › video"
          streamFactsOfThePort={{ stream_facts: null, values_checked: false, pin_type: { type: "texture" } }}
          isTheNodeNotReady={false}
          displayView={displayViewNamed}
        />,
      ),
    );
  renderThrough(displayView);
  mountedRoots.push(root);
  const framesArriving = [aVideoFrameThatCountsItsCloses(), aVideoFrameThatCountsItsCloses(), aVideoFrameThatCountsItsCloses()];
  for (const frame of framesArriving) act(() => onEvent({ kind: "image_frame", video_frame: frame.videoFrame, format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, skipped_since_last_read: 0 }));
  return {
    framesArriving,
    watches,
    send: (event: PortViewerEvent) => act(() => onEvent(event)),
    sendThroughTheDisplayView: (event: PortViewerEvent) => act(() => watches[1]?.onEvent(event)),
    refuse: (because: string) => act(() => whenRefused(because)),
    renderThrough,
    unmount: () => {
      mountedRoots.splice(mountedRoots.indexOf(root), 1);
      act(() => root.unmount());
    },
  };
}

test("while_the_display_has_not_drawn_each_frame_passed_over_is_closed_at_once_and_the_two_latest_once_drawn", () => {
  const viewer = theViewerMountedOnAnImagePort();
  expect(viewer.framesArriving.map((frame) => frame.closes())).toEqual([1, 0, 0]);
  expect(framesDrawn).toBe(0);
  act(() => runTheAnimationFrames());
  expect(viewer.framesArriving.map((frame) => frame.closes())).toEqual([1, 1, 1]);
  expect(framesDrawn).toBe(2);
});

test("a_viewer_taken_away_before_the_display_draws_closes_the_waiting_frame_and_draws_nothing", () => {
  const viewer = theViewerMountedOnAnImagePort();
  viewer.unmount();
  act(() => runTheAnimationFrames());
  expect(viewer.framesArriving.map((frame) => frame.closes())).toEqual([1, 1, 1]);
  expect(framesDrawn).toBe(0);
});

test("a_watch_that_ends_before_the_display_draws_closes_the_waiting_frame_and_draws_nothing", () => {
  const ended = theViewerMountedOnAnImagePort();
  ended.send({ kind: "ended", because: "camera stopped", recovery: "shows_once_the_node_runs" });
  const refused = theViewerMountedOnAnImagePort();
  refused.refuse("no node named `camera` in comp `studio`");
  act(() => runTheAnimationFrames());
  expect(ended.framesArriving.map((frame) => frame.closes())).toEqual([1, 1, 1]);
  expect(refused.framesArriving.map((frame) => frame.closes())).toEqual([1, 1, 1]);
  expect(framesDrawn).toBe(0);
});

test("a_drawn_picture_says_the_color_space_it_names_and_that_it_is_8_bit_and_says_nothing_of_how_it_is_shown_when_shown_as_stored", () => {
  const viewer = theViewerMountedOnAnImagePort();
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-description]")?.getAttribute("data-viewer-picture-description")).toBe("no color space named · 8-bit");
  expect(document.querySelector("[data-viewer-picture-shown-through]")).toBeNull();
  viewer.unmount();
});

test("a_float_linear_picture_says_so_and_that_it_is_shown_through_the_srgb_display_encoding", () => {
  const viewer = theViewerMountedOnAnImagePort();
  const linearFrame = aVideoFrameThatCountsItsCloses();
  viewer.send({
    kind: "image_frame",
    video_frame: linearFrame.videoFrame,
    format_wire_name: "rgba16_float",
    picture: { color_space: { names: "a_color_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "srgb_display_encoding" },
    skipped_since_last_read: 0,
  });
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-description]")?.getAttribute("data-viewer-picture-description")).toBe("Linear Rec.709 (sRGB) · float");
  const shownThrough = document.querySelector("[data-viewer-picture-shown-through]");
  expect(shownThrough?.textContent).toMatch(/^Shown through the sRGB display encoding\. Studio turns/);
  expect(shownThrough?.getAttribute("title")).toContain("values above 1 clip");
});

test("a_float_acescg_picture_shown_as_stored_says_it_is_not_display_color", () => {
  const viewer = theViewerMountedOnAnImagePort();
  viewer.send({
    kind: "image_frame",
    video_frame: aVideoFrameThatCountsItsCloses().videoFrame,
    format_wire_name: "rgba16_float",
    picture: { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" },
    skipped_since_last_read: 0,
  });
  act(() => runTheAnimationFrames());
  const shownAsStored = document.querySelector("[data-viewer-picture-shown-through]");
  expect(shownAsStored?.getAttribute("data-viewer-picture-shown-through")).toBe("stored_values");
  expect(shownAsStored?.textContent).toMatch(/^Shown as stored, not as display color\. /);
});

test("an_acescg_picture_is_shown_through_the_projects_display_view_once_drawn_by_it_saying_what_the_port_carries_and_the_display_and_view", () => {
  const sdrView = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };
  const viewer = theViewerMountedOnAnImagePort(sdrView);
  const acesCg = { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" } as const;
  viewer.send({ kind: "image_frame", video_frame: aVideoFrameThatCountsItsCloses().videoFrame, format_wire_name: "rgba16_float", picture: acesCg, skipped_since_last_read: 0 });
  expect(viewer.watches.map((watch) => watch.target)).toEqual([CAMERA_VIDEO, { ...CAMERA_VIDEO, display_view: sdrView }]);
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-shown-through]")?.getAttribute("data-viewer-picture-shown-through")).toBe("stored_values");

  viewer.sendThroughTheDisplayView({
    kind: "image_frame",
    video_frame: aVideoFrameThatCountsItsCloses().videoFrame,
    format_wire_name: "rgba8_unorm",
    picture: { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "display_view" },
    skipped_since_last_read: 0,
  });
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-description]")?.getAttribute("data-viewer-picture-description")).toBe("ACEScg · float");
  const shownThrough = document.querySelector("[data-viewer-picture-shown-through]");
  expect(shownThrough?.getAttribute("data-viewer-picture-shown-through")).toBe("display_view");
  expect(shownThrough?.textContent).toMatch(/^Shown through ACES 2\.0 - SDR 100 nits \(Rec\.709\) · sRGB - Display\. Studio shows this picture through the project's display and view/);
});

test("an_acescg_picture_read_before_the_projects_display_view_is_listed_moves_to_it_once_it_is", () => {
  const sdrView = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };
  const viewer = theViewerMountedOnAnImagePort(null);
  const acesCg = { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" } as const;
  viewer.send({ kind: "image_frame", video_frame: aVideoFrameThatCountsItsCloses().videoFrame, format_wire_name: "rgba16_float", picture: acesCg, skipped_since_last_read: 0 });
  expect(viewer.watches).toHaveLength(1);

  viewer.renderThrough(sdrView);
  expect(viewer.watches.map((watch) => watch.target)).toEqual([CAMERA_VIDEO, { ...CAMERA_VIDEO, display_view: sdrView }]);
  viewer.sendThroughTheDisplayView({
    kind: "image_frame",
    video_frame: aVideoFrameThatCountsItsCloses().videoFrame,
    format_wire_name: "rgba8_unorm",
    picture: { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "display_view" },
    skipped_since_last_read: 0,
  });
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-shown-through]")?.textContent).toMatch(/^Shown through ACES 2\.0 - SDR 100 nits \(Rec\.709\) · sRGB - Display\. /);
});

test("an_acescg_picture_whose_display_view_the_runtime_refused_is_shown_as_stored_saying_so_in_the_runtimes_words", () => {
  const viewer = theViewerMountedOnAnImagePort({ display: "sRGB - Display", view: "Filmic" });
  const acesCg = { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" } as const;
  viewer.send({ kind: "image_frame", video_frame: aVideoFrameThatCountsItsCloses().videoFrame, format_wire_name: "rgba16_float", picture: acesCg, skipped_since_last_read: 0 });
  viewer.sendThroughTheDisplayView({ kind: "ended", because: "open_viewer failed: the setup has no view `Filmic`", recovery: "open_the_port_again" });
  viewer.send({ kind: "image_frame", video_frame: aVideoFrameThatCountsItsCloses().videoFrame, format_wire_name: "rgba16_float", picture: acesCg, skipped_since_last_read: 0 });
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-description]")?.getAttribute("data-viewer-picture-description")).toBe("ACEScg · float");
  const shownThrough = document.querySelector("[data-viewer-picture-shown-through]");
  expect(shownThrough?.textContent).toMatch(/^Not shown through Filmic · sRGB - Display\. /);
  expect(shownThrough?.getAttribute("title")).toContain("open_viewer failed: the setup has no view `Filmic`");
});

test("a_picture_that_came_as_its_pixels_says_it_was_copied_through_the_cpu_and_one_the_gpu_shared_does_not", () => {
  const viewer = theViewerMountedOnAnImagePort();
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-copied-through-the-cpu]")).toBeNull();
  viewer.send({ kind: "image_pixels", width: 1, height: 1, bytes_per_row: 4, pixels: new Uint8Array(4), format_wire_name: "bgra32", picture: { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" }, timestamp_microseconds: 0, skipped_since_last_read: 0 });
  act(() => runTheAnimationFrames());
  expect(document.querySelector("[data-viewer-picture-copied-through-the-cpu]")?.textContent).toMatch(/^Copied through the CPU\. /);
});

/** The Viewer of a port that is no Image port, its pin type absent, mounted on a connection that hands its port viewer's watch to the test. */
function theViewerMountedOnAPortWithNoFamily() {
  let onEvent: ((event: PortViewerEvent) => void) | null = null;
  const watchPortViewer: TatoAppViewConnection["watchPortViewer"] = (_target, listener) => {
    onEvent = listener;
    return () => undefined;
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "watchPortViewer" ? watchPortViewer : undefined) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  act(() =>
    root.render(
      <PortViewerPicture
        connection={connection}
        target={{ comp: "studio", node_id: "counter-id", port: "count" }}
        nodeName="counter"
        portWords="counter › count"
        streamFactsOfThePort={{ stream_facts: undefined, values_checked: undefined, pin_type: null }}
        isTheNodeNotReady={false}
        displayView={null}
      />,
    ),
  );
  mountedRoots.push(root);
  return { holder, send: (event: PortViewerEvent) => act(() => onEvent?.(event)) };
}

/** A block of one sample on one channel, as a port viewer reads a number a node writes, at no sample rate. */
function aBlockOfOneSample(sample: number): Extract<PortViewerEvent, { kind: "message" }>["reading"] {
  return {
    message: "channels_block",
    start_sample: 0,
    sample_rate: 0,
    channel_count: 1,
    samples_per_channel: 1,
    sample_type: "f64",
    channel_waveforms: [{ column_minimums: [sample], column_maximums: [sample], peak: Math.abs(sample), rms: Math.abs(sample) }],
    channel_samples: [Float32Array.of(sample)],
  };
}

test("a_typed_float_ports_message_shows_its_number_and_no_meter_and_an_audio_or_untyped_ports_block_shows_the_meter", () => {
  const float = theViewerMountedOnAPortWithNoFamily();
  float.send({ kind: "message", reading: aBlockOfOneSample(4217), pin_type: { type: "float" }, skipped_since_last_read: 0 });
  expect(float.holder.querySelector("[data-viewer-value]")?.textContent).toBe("4217.0");
  expect(float.holder.textContent).not.toContain("dBFS");

  const integer = theViewerMountedOnAPortWithNoFamily();
  integer.send({ kind: "message", reading: aBlockOfOneSample(3), pin_type: { type: "integer" }, skipped_since_last_read: 0 });
  expect(integer.holder.querySelector("[data-viewer-value]")?.textContent).toBe("3");

  const audio = theViewerMountedOnAPortWithNoFamily();
  audio.send({ kind: "message", reading: aBlockOfOneSample(0.5), pin_type: { type: "audio" }, skipped_since_last_read: 0 });
  const untyped = theViewerMountedOnAPortWithNoFamily();
  untyped.send({ kind: "message", reading: aBlockOfOneSample(0.5), pin_type: null, skipped_since_last_read: 0 });
  for (const viewer of [audio, untyped]) {
    expect(viewer.holder.querySelector("[data-viewer-reading]")?.getAttribute("data-viewer-reading")).toBe("channels");
    expect(viewer.holder.textContent).toContain("dBFS");
    expect(viewer.holder.querySelector("[data-viewer-value]")).toBeNull();
  }
});
