import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawThePortViewerPixels, LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerPicture } from "./port_viewer_pictures.js";
import type { PortViewerPictureDescription } from "./studio_readings.js";

const AN_8_BIT_PICTURE_NAMING_NONE: PortViewerPictureDescription = { color_space: { names: "no_color_space" }, holds_8_bit_channels: true, shown_through: "stored_values" };

class ImageDataCountingItsAllocations {
  static allocations = 0;
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
  constructor(width: number, height: number) {
    ImageDataCountingItsAllocations.allocations += 1;
    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}

/** A canvas that counts each resize, which drops its backing store, and keeps each picture put on it. */
function aCanvasCountingItsResizes() {
  let resizes = 0;
  const picturesPut: Uint8ClampedArray[] = [];
  const drawing = {
    putImageData: (imageData: ImageDataCountingItsAllocations) => picturesPut.push(Uint8ClampedArray.from(imageData.data)),
    drawImage: () => undefined,
    clearRect: () => undefined,
  };
  const facts: Record<PropertyKey, unknown> = { width: 0, height: 0, getContext: () => drawing };
  const canvas: HTMLCanvasElement = new Proxy(Object.create(null), {
    get: (_target, property) => facts[property],
    set: (_target, property, value) => {
      if (property === "width" || property === "height") resizes += 1;
      facts[property] = value;
      return true;
    },
  });
  return { canvas, resizes: () => resizes, picturesPut };
}

/** The page the canvas is on, which tells its listeners as it goes off screen and comes back. */
class PageThatGoesOffScreen extends EventTarget {
  visibilityState = "visible";

  becomes(visibilityState: "visible" | "hidden"): void {
    this.visibilityState = visibilityState;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let page = new PageThatGoesOffScreen();
let animationFramesWaiting = new Map<number, FrameRequestCallback>();

function runTheAnimationFrames(): void {
  const running = animationFramesWaiting;
  animationFramesWaiting = new Map();
  for (const callback of running.values()) callback(0);
}

beforeEach(() => {
  ImageDataCountingItsAllocations.allocations = 0;
  vi.stubGlobal("ImageData", ImageDataCountingItsAllocations);
  page = new PageThatGoesOffScreen();
  vi.stubGlobal("document", page);
  let nextRequest = 1;
  animationFramesWaiting = new Map();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    animationFramesWaiting.set(nextRequest, callback);
    return nextRequest++;
  });
  vi.stubGlobal("cancelAnimationFrame", (request: number) => animationFramesWaiting.delete(request));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a_bgra_picture_is_put_on_the_canvas_as_rgba_read_row_by_row_at_its_stride", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const twoRowsOfOnePixelPaddedToEightBytes = new Uint8Array([10, 20, 30, 40, 99, 99, 99, 99, 50, 60, 70, 80, 99, 99, 99, 99]);

  expect(drawThePortViewerPixels(canvas, 1, 2, "bgra8_unorm", 8, twoRowsOfOnePixelPaddedToEightBytes)).toBe(true);
  expect(drawThePortViewerPixels(canvas, 1, 2, "rgba32", 8, twoRowsOfOnePixelPaddedToEightBytes)).toBe(true);

  expect(picturesPut.map((picture) => [...picture])).toEqual([
    [30, 20, 10, 40, 70, 60, 50, 80],
    [10, 20, 30, 40, 50, 60, 70, 80],
  ]);
});

test("a_canvas_drawn_again_at_the_same_size_is_neither_resized_nor_given_a_new_image_data", () => {
  const { canvas, resizes } = aCanvasCountingItsResizes();
  const onePicture = new Uint8Array(4 * 4 * 4);

  for (let picturesDrawn = 0; picturesDrawn < 3; picturesDrawn += 1) drawThePortViewerPixels(canvas, 4, 4, "bgra32", 16, onePicture);

  expect(resizes()).toBe(2);
  expect(ImageDataCountingItsAllocations.allocations).toBe(1);
});

test("a_format_of_another_byte_order_is_not_drawn", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  expect(drawThePortViewerPixels(canvas, 2, 2, "nv12", 2, new Uint8Array(6))).toBe(false);
  expect(picturesPut).toEqual([]);
});

test("pixels_shorter_than_their_last_row_reaches_are_not_drawn_so_no_row_of_the_picture_before_shows", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const twoRowsOfOnePixelAtAStrideOfEight = 8 + 4;
  expect(drawThePortViewerPixels(canvas, 1, 2, "bgra32", 8, new Uint8Array(twoRowsOfOnePixelAtAStrideOfEight - 1))).toBe(false);
  expect(drawThePortViewerPixels(canvas, 1, 2, "rgba32", 8, new Uint8Array(twoRowsOfOnePixelAtAStrideOfEight))).toBe(true);
  expect(picturesPut).toHaveLength(1);
});

function picturePixels(formatWireName: string, skippedSinceLastRead: number): PortViewerPicture {
  return { kind: "image_pixels", width: 1, height: 1, format_wire_name: formatWireName, picture: AN_8_BIT_PICTURE_NAMING_NONE, bytes_per_row: 4, pixels: new Uint8Array(4), timestamp_microseconds: 0, skipped_since_last_read: skippedSinceLastRead };
}

test("two_pictures_that_arrive_between_two_draws_are_each_drawn_in_order_one_a_draw", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, () => undefined);
  const pictureOf = (value: number): PortViewerPicture => ({ kind: "image_pixels", width: 1, height: 1, format_wire_name: "rgba32", picture: AN_8_BIT_PICTURE_NAMING_NONE, bytes_per_row: 4, pixels: new Uint8Array(4).fill(value), timestamp_microseconds: 0, skipped_since_last_read: 0 });

  pictureDrawn.drawOnTheNextAnimationFrame(pictureOf(1));
  pictureDrawn.drawOnTheNextAnimationFrame(pictureOf(2));
  expect(animationFramesWaiting.size).toBe(1);
  runTheAnimationFrames();
  expect(picturesPut.map((picture) => picture[0])).toEqual([1]);
  runTheAnimationFrames();
  expect(picturesPut.map((picture) => picture[0])).toEqual([1, 2]);
  expect(animationFramesWaiting.size).toBe(0);
});

test("a_port_faster_than_the_display_has_its_older_pictures_passed_over_each_counted_as_skipped", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const drawn: [number, boolean][] = [];
  const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (picture, isDrawn) => drawn.push([picture.skipped_since_last_read, isDrawn]));

  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("bgra32", 0));
  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("bgra32", 2));
  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("nv12", 1));
  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("bgra32", 0));
  expect(animationFramesWaiting.size).toBe(1);
  runTheAnimationFrames();
  runTheAnimationFrames();

  expect(drawn).toEqual([
    [5, false],
    [0, true],
  ]);
  expect(picturesPut).toHaveLength(1);
});

test("a_page_off_screen_holds_no_video_frame_its_latest_picture_drawn_as_it_goes_and_one_still_on_its_way_as_it_arrives", () => {
  const { canvas } = aCanvasCountingItsResizes();
  const drawn: string[] = [];
  const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (picture) => drawn.push(picture.format_wire_name));
  const framesOpen = new Set<string>();
  const handOver = (name: string) => {
    framesOpen.add(name);
    const videoFrame: VideoFrame = Object.assign(Object.create(null), { displayWidth: 1, displayHeight: 1, close: () => framesOpen.delete(name) });
    pictureDrawn.drawOnTheNextAnimationFrame({ kind: "image_frame", video_frame: videoFrame, format_wire_name: name, picture: AN_8_BIT_PICTURE_NAMING_NONE, skipped_since_last_read: 0 });
  };
  handOver("first");
  handOver("second");
  expect(framesOpen).toEqual(new Set(["first", "second"]));

  page.becomes("hidden");
  expect(framesOpen).toEqual(new Set());
  expect(drawn).toEqual(["second"]);
  handOver("third");
  expect(framesOpen).toEqual(new Set());
  expect(drawn).toEqual(["second", "third"]);
  expect(animationFramesWaiting.size).toBe(0);

  page.becomes("visible");
  handOver("fourth");
  expect(drawn).toHaveLength(2);
  runTheAnimationFrames();
  expect(drawn).toEqual(["second", "third", "fourth"]);
  expect(framesOpen).toEqual(new Set());
});

test("a_dropped_picture_is_never_drawn", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, () => undefined);
  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("rgba32", 0));
  pictureDrawn.drawOnTheNextAnimationFrame(picturePixels("rgba32", 0));
  pictureDrawn.dropTheWaitingPicture();
  runTheAnimationFrames();
  expect(picturesPut).toEqual([]);
});

test("a_one_channel_8_bit_picture_is_put_on_the_canvas_as_gray_read_at_its_stride", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const twoRowsOfTwoSamplesPaddedToFourBytes = new Uint8Array([0, 255, 99, 99, 128, 64, 99, 99]);

  expect(drawThePortViewerPixels(canvas, 2, 2, "r8_unorm", 4, twoRowsOfTwoSamplesPaddedToFourBytes)).toBe(true);
  expect(drawThePortViewerPixels(canvas, 2, 2, "gray8", 4, twoRowsOfTwoSamplesPaddedToFourBytes)).toBe(true);

  const gray = [0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255, 64, 64, 64, 255];
  expect(picturesPut.map((picture) => [...picture])).toEqual([gray, gray]);
});

test("a_one_channel_float_picture_is_gray_stretched_from_its_lowest_to_its_highest_finite_value", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const depths = new Float32Array([2, 4, 3, Number.POSITIVE_INFINITY]);

  expect(drawThePortViewerPixels(canvas, 4, 1, "r32_float", 16, new Uint8Array(depths.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255, 0, 0, 0, 255]);
});

test("a_half_float_picture_reads_its_samples_as_half_precision", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  // 0.5, 1.0 and 0.75 as IEEE 754 half floats, little-endian.
  const halves = new Uint16Array([0x3800, 0x3c00, 0x3a00]);

  expect(drawThePortViewerPixels(canvas, 3, 1, "r16_float", 6, new Uint8Array(halves.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255]);
});

test("a_flat_float_picture_shows_its_one_value_clamped_to_0_1", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();

  expect(drawThePortViewerPixels(canvas, 2, 1, "r32_float", 8, new Uint8Array(new Float32Array([0.5, 0.5]).buffer))).toBe(true);
  expect(drawThePortViewerPixels(canvas, 1, 1, "r32_float", 4, new Uint8Array(new Float32Array([7]).buffer))).toBe(true);

  expect(picturesPut.map((picture) => [...picture])).toEqual([
    [128, 128, 128, 255, 128, 128, 128, 255],
    [255, 255, 255, 255],
  ]);
});

test("a_two_channel_picture_shows_its_first_channel_as_red_and_its_second_as_green_each_stretched_on_its_own", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  // Two pixels: (r 0, g 10) and (r 1, g -10) as half floats: 0, 10, 1, -10.
  const halves = new Uint16Array([0x0000, 0x4900, 0x3c00, 0xc900]);

  expect(drawThePortViewerPixels(canvas, 2, 1, "rg16_float", 8, new Uint8Array(halves.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 255, 0, 255, 255, 0, 0, 255]);
});

test("a_one_channel_picture_too_short_for_its_last_row_is_not_drawn", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();

  expect(drawThePortViewerPixels(canvas, 2, 2, "r32_float", 8, new Uint8Array(12))).toBe(false);
  expect(picturesPut).toEqual([]);
});

test("half_float_infinities_nans_and_subnormals_read_as_their_values", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  // The smallest subnormal (2^-24), +Infinity, a NaN, and 1.0.
  const halves = new Uint16Array([0x0001, 0x7c00, 0x7e00, 0x3c00]);

  expect(drawThePortViewerPixels(canvas, 4, 1, "r16_float", 8, new Uint8Array(halves.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
});

test("a_sample_that_is_not_finite_in_the_second_channel_shows_black_there_and_is_left_out_of_its_range", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  // Three pixels: (r 0, g 0), (r 1, g NaN), (r 2, g 4).
  const halves = new Uint16Array([0x0000, 0x0000, 0x3c00, 0x7e00, 0x4000, 0x4400]);

  expect(drawThePortViewerPixels(canvas, 3, 1, "rg16_float", 12, new Uint8Array(halves.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 0, 0, 255, 128, 0, 0, 255, 255, 255, 0, 255]);
});

test("float_pixels_that_start_off_a_sample_boundary_in_their_buffer_read_the_same", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const depths = new Uint8Array(new Float32Array([2, 4, 3]).buffer);
  const offByOne = new Uint8Array(depths.length + 1);
  offByOne.set(depths, 1);

  expect(drawThePortViewerPixels(canvas, 3, 1, "r32_float", 12, offByOne.subarray(1))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 0, 0, 255, 255, 255, 255, 255, 128, 128, 128, 255]);
});

/** Linear light 0, 0.5, 1 and 4 in the red, green, blue and alpha of one pixel, then 0.18 (mid gray) in each color channel of a second, as half floats. */
const TWO_LINEAR_PIXELS_AS_HALF_FLOATS = new Uint16Array([0x0000, 0x3800, 0x3c00, 0x4400, 0x31c3, 0x31c3, 0x31c3, 0x3c00]);

test("a_float_color_picture_shown_as_stored_puts_each_value_clamped_to_0_1_on_the_canvas", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();

  expect(drawThePortViewerPixels(canvas, 2, 1, "rgba16_float", 16, new Uint8Array(TWO_LINEAR_PIXELS_AS_HALF_FLOATS.buffer))).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 128, 255, 255, 46, 46, 46, 255]);
});

test("a_float_color_picture_shown_through_the_srgb_display_encoding_encodes_its_color_and_leaves_its_alpha", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();

  expect(drawThePortViewerPixels(canvas, 2, 1, "rgba16_float", 16, new Uint8Array(TWO_LINEAR_PIXELS_AS_HALF_FLOATS.buffer), "srgb_display_encoding")).toBe(true);
  // 0.5 linear is 0.7354 encoded and 0.18 is 0.4614: 188 and 118 of 255; 1 and above stay full, as values above 1 clip.
  expect([...(picturesPut[0] ?? [])]).toEqual([0, 188, 255, 255, 118, 118, 118, 255]);
});

test("a_32_bit_float_color_picture_reads_at_its_stride_and_shows_a_sample_that_is_not_finite_as_0", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  // One pixel a row, padded to 20 bytes: (0.5, NaN, -1, 1), then (0.18, 0.18, 0.18, 0.5).
  const rows = new Float32Array([0.5, Number.NaN, -1, 1, 99, 0.18, 0.18, 0.18, 0.5, 99]);

  expect(drawThePortViewerPixels(canvas, 1, 2, "rgba32_float", 20, new Uint8Array(rows.buffer), "srgb_display_encoding")).toBe(true);

  expect([...(picturesPut[0] ?? [])]).toEqual([188, 0, 0, 255, 118, 118, 118, 128]);
});

test("a_drawn_frame_of_pixels_is_shown_through_what_its_picture_description_says", () => {
  const { canvas, picturesPut } = aCanvasCountingItsResizes();
  const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, () => undefined);
  const linearPicture: PortViewerPictureDescription = {
    color_space: { names: "a_color_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" },
    holds_8_bit_channels: false,
    shown_through: "srgb_display_encoding",
  };

  pictureDrawn.drawOnTheNextAnimationFrame({
    kind: "image_pixels",
    width: 2,
    height: 1,
    format_wire_name: "rgba16_float",
    picture: linearPicture,
    bytes_per_row: 16,
    pixels: new Uint8Array(TWO_LINEAR_PIXELS_AS_HALF_FLOATS.buffer),
    timestamp_microseconds: 0,
    skipped_since_last_read: 0,
  });
  runTheAnimationFrames();

  expect([...(picturesPut[0] ?? [])]).toEqual([0, 188, 255, 255, 118, 118, 118, 255]);
});
