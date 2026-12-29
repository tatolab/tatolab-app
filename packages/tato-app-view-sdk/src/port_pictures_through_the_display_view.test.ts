import { expect, test, vi } from "vitest";
import { displayViewOfTheProjectIn, isShownThroughTheDisplayView, pictureCaptionWords, watchThePortThroughTheDisplayView, type DisplayViewOfTheProject, type PortPictureThroughTheDisplayView } from "./port_pictures_through_the_display_view.js";
import type { PortViewerDisplayView, PortViewerPictureDescription, PortViewerTargetThroughADisplayView } from "./studio_readings.js";
import type { WhenStudioRefuses } from "./tato_app_view_connection.js";
import type { PortViewerEvent } from "./view_wire_messages.js";

const TARGET = { comp: "set", node_id: "id-grade", port: "graded" };
const SDR_VIEW: PortViewerDisplayView = { display: "sRGB - Display", view: "ACES 2.0 - SDR 100 nits (Rec.709)" };

const ACESCG: PortViewerPictureDescription = { color_space: { names: "a_color_space", name: "ACEScg", encoding: "scene-linear" }, holds_8_bit_channels: false, shown_through: "stored_values" };
const SLOG3: PortViewerPictureDescription = { color_space: { names: "a_color_space", name: "S-Log3 S-Gamut3", encoding: "log" }, holds_8_bit_channels: false, shown_through: "stored_values" };
const SRGB_DISPLAY: PortViewerPictureDescription = { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "stored_values" };
const DRAWN_THROUGH_THE_VIEW: PortViewerPictureDescription = { ...SRGB_DISPLAY, shown_through: "display_view" };
const NAMING_NONE: PortViewerPictureDescription = { color_space: { names: "no_color_space" }, holds_8_bit_channels: false, shown_through: "stored_values" };

function pixelsOf(formatWireName: string, picture: PortViewerPictureDescription): PortViewerEvent {
  return { kind: "image_pixels", width: 1, height: 1, format_wire_name: formatWireName, picture, bytes_per_row: 8, pixels: new Uint8Array(8), timestamp_microseconds: 0, skipped_since_last_read: 0 };
}

/** A frame that tells whether it was closed. */
function aFrameTellingWhenItCloses(picture: PortViewerPictureDescription): { event: PortViewerEvent; isClosed: () => boolean } {
  let isClosed = false;
  const videoFrame: VideoFrame = new Proxy(Object.create(null), { get: (_target, property) => (property === "close" ? () => (isClosed = true) : undefined) });
  return { event: { kind: "image_frame", video_frame: videoFrame, format_wire_name: "rgba16_float", picture, skipped_since_last_read: 0 }, isClosed: () => isClosed };
}

/** A connection whose port viewers are each kept, open or stopped, with what they asked for. */
function aConnectionKeepingItsPortViewers() {
  const portViewers: { target: PortViewerTargetThroughADisplayView; onEvent: (event: PortViewerEvent) => void; whenRefused: WhenStudioRefuses | undefined; isStopped: boolean }[] = [];
  const connection = {
    watchPortViewer: (target: PortViewerTargetThroughADisplayView, onEvent: (event: PortViewerEvent) => void, whenRefused?: WhenStudioRefuses) => {
      const portViewer = { target, onEvent, whenRefused, isStopped: false };
      portViewers.push(portViewer);
      return () => {
        portViewer.isStopped = true;
      };
    },
  };
  const open = () => portViewers.filter((portViewer) => !portViewer.isStopped);
  return { connection, portViewers, open };
}

function watchedThroughTheView(displayView: DisplayViewOfTheProject) {
  const { connection, portViewers, open } = aConnectionKeepingItsPortViewers();
  const told: { event: PortViewerEvent; throughTheDisplayView: PortPictureThroughTheDisplayView | null }[] = [];
  const refusals: string[] = [];
  const watch = watchThePortThroughTheDisplayView(connection, TARGET, displayView, (event, throughTheDisplayView) => told.push({ event, throughTheDisplayView }), (because) => refusals.push(because));
  return { portViewers, open, told, refusals, watch };
}

test("a float picture in a scene-linear or log color space is shown through the display view; display color, 8-bit, a map of values and no color space are not", () => {
  expect(isShownThroughTheDisplayView("rgba16_float", ACESCG)).toBe(true);
  expect(isShownThroughTheDisplayView("rgba32_float", SLOG3)).toBe(true);
  expect(isShownThroughTheDisplayView("rgba16_float", { ...ACESCG, color_space: { names: "a_color_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" } })).toBe(true);
  expect(isShownThroughTheDisplayView("rgba16_float", SRGB_DISPLAY)).toBe(false);
  expect(isShownThroughTheDisplayView("rgba8_unorm", ACESCG)).toBe(false);
  expect(isShownThroughTheDisplayView("r32_float", ACESCG)).toBe(false);
  expect(isShownThroughTheDisplayView("rgba16_float", NAMING_NONE)).toBe(false);
  expect(isShownThroughTheDisplayView("rgba16_float", { ...ACESCG, color_space: { names: "a_color_space", name: "Raw", encoding: "data" } })).toBe(false);
});

test("the project's display view is its OpenColorIO setup's default display and view", () => {
  expect(displayViewOfTheProjectIn({ default_display: "sRGB - Display", default_view: "ACES 2.0 - SDR 100 nits (Rec.709)" })).toEqual(SDR_VIEW);
});

test("an ACEScg port's first picture is one through the view, told with what the port carries, those read as written before it held back", () => {
  const { portViewers, open, told } = watchedThroughTheView(SDR_VIEW);
  expect(portViewers.map((portViewer) => portViewer.target)).toEqual([TARGET]);

  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers[1]?.target).toEqual({ ...TARGET, display_view: SDR_VIEW });
  expect(open()).toHaveLength(2);

  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told).toEqual([]);
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  expect(told).toHaveLength(1);
  expect(told[0]?.throughTheDisplayView).toEqual({ shown: "through_the_display_view", port_picture: ACESCG, display_view: SDR_VIEW });
  expect(open()).toEqual([portViewers[1]]);

  // The stopped port viewer's late picture goes nowhere.
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told).toHaveLength(1);
});

test("a first picture held back longer than the view takes to open is shown as written, and those after it until the view draws", () => {
  vi.useFakeTimers();
  try {
    const { portViewers, told } = watchedThroughTheView(SDR_VIEW);
    const picture = pixelsOf("rgba16_float", ACESCG);
    portViewers[0]?.onEvent(picture);
    vi.advanceTimersByTime(2_900);
    expect(told).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(told).toEqual([{ event: picture, throughTheDisplayView: null }]);

    portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
    expect(told).toHaveLength(2);
    portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
    expect(told.at(-1)?.throughTheDisplayView).toMatchObject({ shown: "through_the_display_view" });
  } finally {
    vi.useRealTimers();
  }
});

test("frames held back are closed as a newer one is held, as the view draws and as the watch stops", () => {
  const { portViewers, told, watch } = watchedThroughTheView(SDR_VIEW);
  const first = aFrameTellingWhenItCloses(ACESCG);
  const second = aFrameTellingWhenItCloses(ACESCG);
  portViewers[0]?.onEvent(first.event);
  portViewers[0]?.onEvent(second.event);
  expect([first.isClosed(), second.isClosed()]).toEqual([true, false]);
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  expect(second.isClosed()).toBe(true);
  expect(told).toHaveLength(1);
  watch.stop();

  const stopped = watchedThroughTheView(SDR_VIEW);
  const held = aFrameTellingWhenItCloses(ACESCG);
  stopped.portViewers[0]?.onEvent(held.event);
  stopped.watch.stop();
  expect(held.isClosed()).toBe(true);
  expect(stopped.told).toEqual([]);
});

test("a picture the view hands on unchanged, as a float picture naming no color space, takes the port back to as written", () => {
  const { portViewers, open, told } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));

  portViewers[1]?.onEvent(pixelsOf("rgba16_float", NAMING_NONE));
  expect(told.at(-1)?.throughTheDisplayView).toBeNull();
  expect(portViewers[2]?.target).toEqual(TARGET);
  portViewers[2]?.onEvent(pixelsOf("rgba16_float", NAMING_NONE));
  expect(open()).toEqual([portViewers[2]]);
  expect(portViewers).toHaveLength(3);
});

test("a port viewer through the view that ends before it draws leaves the port as written, saying why in the runtime's words, and the view is not asked for again", () => {
  const { portViewers, open, told } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.onEvent({ kind: "reopening", because: "the comp is preparing" });
  expect(open()).toHaveLength(2);
  const refusal = "open_viewer failed: the setup has no view `Filmic` onto `sRGB - Display`";
  portViewers[1]?.onEvent({ kind: "ended", because: refusal, recovery: "open_the_port_again" });
  expect(open()).toEqual([portViewers[0]]);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers).toHaveLength(2);
  const asWrittenSince = { shown: "as_written", display_view: SDR_VIEW, display_view_refused_because: refusal };
  expect(told.map((each) => each.throughTheDisplayView)).toEqual([asWrittenSince, asWrittenSince]);
});

test("a port viewer through the view that ends once it draws gives way to the port as written at once, saying why; one waiting for its node is told as it is", () => {
  const { portViewers, open, told } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  portViewers[1]?.onEvent({ kind: "ended", because: "the node stopped", recovery: "shows_once_the_node_runs" });
  expect(told.at(-1)?.event).toEqual({ kind: "ended", because: "the node stopped", recovery: "shows_once_the_node_runs" });

  portViewers[1]?.onEvent({ kind: "ended", because: "the display view's frames cannot reach a window", recovery: "open_the_port_again" });
  expect(open()).toEqual([portViewers[2]]);
  expect(portViewers[2]?.target).toEqual(TARGET);
  portViewers[2]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told.at(-1)?.throughTheDisplayView).toEqual({ shown: "as_written", display_view: SDR_VIEW, display_view_refused_because: "the display view's frames cannot reach a window" });
  expect(portViewers).toHaveLength(3);
});

test("without a display view every picture is read as written, and the shown port viewer's refusal and end reach the view", () => {
  const { portViewers, told, refusals } = watchedThroughTheView(null);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers).toHaveLength(1);
  portViewers[0]?.onEvent({ kind: "ended", because: "the node stopped", recovery: "shows_once_the_node_runs" });
  portViewers[0]?.whenRefused?.("already watched");
  expect(told.at(-1)?.event).toEqual({ kind: "ended", because: "the node stopped", recovery: "shows_once_the_node_runs" });
  expect(refusals).toEqual(["already watched"]);
});

test("stopping the watch stops every port viewer it opened, and closes a frame that arrives after", () => {
  const { portViewers, open, watch, told } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", SLOG3));
  watch.stop();
  expect(open()).toEqual([]);
  const late = aFrameTellingWhenItCloses(DRAWN_THROUGH_THE_VIEW);
  portViewers[1]?.onEvent(late.event);
  expect(late.isClosed()).toBe(true);
  expect(told).toEqual([]);
});

test("a display view named once the port reads as written, or changed while it reads through one, moves the port to it; none takes it back to as written", () => {
  const { portViewers, open, told, watch } = watchedThroughTheView(null);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  watch.changeTheDisplayView(SDR_VIEW);
  expect(portViewers[1]?.target).toEqual({ ...TARGET, display_view: SDR_VIEW });
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));

  const p3View = { display: "Display P3 - Display", view: "ACES 2.0 - SDR 100 nits (P3 D65)" };
  watch.changeTheDisplayView(p3View);
  expect(portViewers[2]?.target).toEqual({ ...TARGET, display_view: p3View });
  portViewers[2]?.onEvent(pixelsOf("rgba8_unorm", { ...DRAWN_THROUGH_THE_VIEW, color_space: { names: "a_color_space", name: "Display P3 - Display", encoding: "sdr-video" } }));
  expect(told.at(-1)?.throughTheDisplayView).toEqual({ shown: "through_the_display_view", port_picture: ACESCG, display_view: p3View });

  watch.changeTheDisplayView(null);
  expect(portViewers[3]?.target).toEqual(TARGET);
  portViewers[3]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(open()).toEqual([portViewers[3]]);
  expect(told.at(-1)?.throughTheDisplayView).toBeNull();
});

test("a picture read as written that no longer needs the view gives up a port viewer through it still opening", () => {
  const { portViewers, open } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(open()).toHaveLength(2);
  portViewers[0]?.onEvent(pixelsOf("bgra8_unorm", SRGB_DISPLAY));
  expect(open()).toEqual([portViewers[0]]);
});

test("a color space one view handed on unchanged asks for the view again at the next picture once the display view changes", () => {
  const { portViewers, open, watch } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers[2]?.target).toEqual(TARGET);
  portViewers[2]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers).toHaveLength(3);

  const p3View = { display: "Display P3 - Display", view: "ACES 2.0 - SDR 100 nits (P3 D65)" };
  watch.changeTheDisplayView(p3View);
  expect(portViewers).toHaveLength(3);
  portViewers[2]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(portViewers[3]?.target).toEqual({ ...TARGET, display_view: p3View });
  expect(open()).toEqual([portViewers[2], portViewers[3]]);
});

test("a display view the runtime refused is asked for no more, and a changed one is asked for at once, its pictures no longer said refused", () => {
  const { portViewers, told, watch } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.whenRefused?.("open_viewer failed: the setup has no view `ACES 2.0 - SDR 100 nits (Rec.709)`");
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told.at(-1)?.throughTheDisplayView).toMatchObject({ shown: "as_written" });
  expect(portViewers).toHaveLength(2);

  const filmicView = { display: "sRGB - Display", view: "Un-tone-mapped" };
  watch.changeTheDisplayView(filmicView);
  expect(portViewers[2]?.target).toEqual({ ...TARGET, display_view: filmicView });
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told.at(-1)?.throughTheDisplayView).toBeNull();
  portViewers[2]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  expect(told.at(-1)?.throughTheDisplayView).toEqual({ shown: "through_the_display_view", port_picture: ACESCG, display_view: filmicView });
});

test("a replaced display view's port viewer that ends while the new one opens is not said refused, and the new one takes over once it draws", () => {
  const { portViewers, open, told, watch } = watchedThroughTheView(SDR_VIEW);
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  const p3View = { display: "Display P3 - Display", view: "ACES 2.0 - SDR 100 nits (P3 D65)" };
  watch.changeTheDisplayView(p3View);
  expect(portViewers[2]?.target).toEqual({ ...TARGET, display_view: p3View });

  portViewers[1]?.onEvent({ kind: "ended", because: "open_viewer failed: the setup no longer has that view", recovery: "open_the_port_again" });
  expect(portViewers[3]?.target).toEqual(TARGET);
  expect(open()).toEqual([portViewers[2], portViewers[3]]);
  portViewers[3]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(told.at(-1)?.throughTheDisplayView).toBeNull();

  portViewers[2]?.onEvent(pixelsOf("rgba8_unorm", { ...DRAWN_THROUGH_THE_VIEW, color_space: { names: "a_color_space", name: "Display P3 - Display", encoding: "sdr-video" } }));
  expect(told.at(-1)?.throughTheDisplayView).toEqual({ shown: "through_the_display_view", port_picture: ACESCG, display_view: p3View });
  expect(open()).toEqual([portViewers[2]]);
});

test("a caption names what the port carries and the view a drawn picture is shown through, the runtime's refusal, or how a picture as written is shown", () => {
  expect(pictureCaptionWords(DRAWN_THROUGH_THE_VIEW, { shown: "through_the_display_view", port_picture: ACESCG, display_view: SDR_VIEW })).toEqual({
    pictureWords: "ACEScg · float",
    shownThrough: { words: "Shown through ACES 2.0 - SDR 100 nits (Rec.709) · sRGB - Display", meaning: expect.stringContaining("as an Output transform") },
  });
  const refused = pictureCaptionWords(ACESCG, { shown: "as_written", display_view: SDR_VIEW, display_view_refused_because: "open_viewer failed: no such view" });
  expect(refused.pictureWords).toBe("ACEScg · float");
  expect(refused.shownThrough).toEqual({ words: "Not shown through ACES 2.0 - SDR 100 nits (Rec.709) · sRGB - Display", meaning: expect.stringContaining("as stored since the runtime did not show it through the project's display and view: open_viewer failed: no such view") });
  expect(pictureCaptionWords(SRGB_DISPLAY, null)).toEqual({ pictureWords: "sRGB - Display · 8-bit", shownThrough: null });
});

test("a first picture that needs the view waits for the view to be listed, then for it to draw", () => {
  const { portViewers, open, told, watch } = watchedThroughTheView("not_listed_yet");
  portViewers[0]?.onEvent(pixelsOf("rgba16_float", ACESCG));
  expect(open()).toHaveLength(1);
  expect(told).toEqual([]);

  watch.changeTheDisplayView(SDR_VIEW);
  expect(portViewers[1]?.target).toEqual({ ...TARGET, display_view: SDR_VIEW });
  expect(told).toEqual([]);
  portViewers[1]?.onEvent(pixelsOf("rgba8_unorm", DRAWN_THROUGH_THE_VIEW));
  expect(told).toHaveLength(1);
  expect(told[0]?.throughTheDisplayView).toMatchObject({ shown: "through_the_display_view" });

  // Asked again, as for another comp, the port stays on the view named before.
  watch.changeTheDisplayView("not_listed_yet");
  expect(open()).toEqual([portViewers[1]]);
});

test("while the view is not listed, a picture that needs none is shown at once, and one that does is shown as written once there is no view or the wait is over", () => {
  const needingNone = watchedThroughTheView("not_listed_yet");
  needingNone.portViewers[0]?.onEvent(pixelsOf("rgba8_unorm", SRGB_DISPLAY));
  expect(needingNone.told).toHaveLength(1);

  const withoutAView = watchedThroughTheView("not_listed_yet");
  const picture = pixelsOf("rgba16_float", ACESCG);
  withoutAView.portViewers[0]?.onEvent(picture);
  withoutAView.watch.changeTheDisplayView(null);
  expect(withoutAView.told).toEqual([{ event: picture, throughTheDisplayView: null }]);

  vi.useFakeTimers();
  try {
    const neverListed = watchedThroughTheView("not_listed_yet");
    neverListed.portViewers[0]?.onEvent(picture);
    vi.advanceTimersByTime(3_100);
    expect(neverListed.told).toEqual([{ event: picture, throughTheDisplayView: null }]);
  } finally {
    vi.useRealTimers();
  }
});
