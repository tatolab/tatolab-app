// How a picture a port viewer delivers is drawn onto a canvas: an Image frame as the `VideoFrame` it
// arrives as, or as its pixels: a four-byte colour format as it is, a one-channel format as grey, and
// a two-channel format as red and green. Whatever reads a port's pictures draws them so.

import type { PortViewerEvent } from "./view_wire_messages.js";

const BGRA_BYTE_ORDER_FORMAT_WIRE_NAMES = new Set(["bgra32", "bgra8_unorm", "bgra8_unorm_srgb"]);
const RGBA_BYTE_ORDER_FORMAT_WIRE_NAMES = new Set(["rgba32", "rgba8_unorm", "rgba8_unorm_srgb"]);

/** How a one- or two-channel format's samples are stored. */
type ChannelSampleType = "unorm8" | "float16" | "float32";

/** A format of one or two channels: grey for one, red and green for two. */
interface FewChannelsFormat {
  channelCount: 1 | 2;
  sampleType: ChannelSampleType;
}

const SAMPLE_BYTE_LENGTH: Readonly<Record<ChannelSampleType, number>> = { unorm8: 1, float16: 2, float32: 4 };

/** The one- and two-channel formats, by both their texture and their pixel buffer wire names. */
const FEW_CHANNELS_FORMATS: ReadonlyMap<string, FewChannelsFormat> = new Map([
  ["r8_unorm", { channelCount: 1, sampleType: "unorm8" }],
  ["gray8", { channelCount: 1, sampleType: "unorm8" }],
  ["r16_float", { channelCount: 1, sampleType: "float16" }],
  ["r32_float", { channelCount: 1, sampleType: "float32" }],
  ["rg16_float", { channelCount: 2, sampleType: "float16" }],
]);

const imageDataReusedByEachCanvas = new WeakMap<HTMLCanvasElement, ImageData>();

/** A picture a port viewer delivers: an Image frame as its `VideoFrame`, or as its pixels. */
export type PortViewerPicture = Extract<PortViewerEvent, { kind: "image_frame" | "image_pixels" }>;

/**
 * Draw `videoFrame` onto `canvas`, sized to it; the caller closes the frame. The canvas is cleared first, because drawing
 * composites over what it holds, so a transparent frame would leave the last picture showing.
 */
export function drawThePortViewerFrame(canvas: HTMLCanvasElement, videoFrame: VideoFrame): void {
  const drawing = canvas.getContext("2d");
  if (drawing === null) return;
  if (canvas.width !== videoFrame.displayWidth) canvas.width = videoFrame.displayWidth;
  if (canvas.height !== videoFrame.displayHeight) canvas.height = videoFrame.displayHeight;
  drawing.clearRect(0, 0, canvas.width, canvas.height);
  drawing.drawImage(videoFrame, 0, 0);
}

/** The value of the IEEE 754 half-precision float `bits`. */
function float16Value(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >>> 10) & 0x1f;
  const fraction = bits & 0x3ff;
  if (exponent === 0) return sign * fraction * 2 ** -24;
  if (exponent === 0x1f) return fraction === 0 ? sign * Infinity : NaN;
  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

/** The canvas's reused `ImageData` at `width`×`height`, made anew when the size changed. */
function imageDataOf(canvas: HTMLCanvasElement, width: number, height: number): ImageData {
  let imageData = imageDataReusedByEachCanvas.get(canvas);
  if (imageData === undefined || imageData.width !== width || imageData.height !== height) {
    imageData = new ImageData(width, height);
    imageDataReusedByEachCanvas.set(canvas, imageData);
  }
  return imageData;
}

/** Fill `imageData` from `pixels` in a four-byte RGBA, or BGRA when `isBgra`, format. */
function fillFromFourBytes(imageData: ImageData, width: number, height: number, isBgra: boolean, bytesPerRow: number, pixels: Uint8Array): void {
  const rowByteLength = width * 4;
  for (let row = 0; row < height; row += 1) {
    const rowStart = row * bytesPerRow;
    imageData.data.set(pixels.subarray(rowStart, rowStart + rowByteLength), row * rowByteLength);
  }
  if (!isBgra) return;
  // Each pixel read as one little-endian word holds blue in its low byte and red in its third, so swapping those two makes it RGBA; every machine Studio runs on is little-endian.
  const pixelWords = new Uint32Array(imageData.data.buffer, imageData.data.byteOffset, width * height);
  for (let pixel = 0; pixel < pixelWords.length; pixel += 1) {
    const word = pixelWords[pixel] ?? 0;
    pixelWords[pixel] = (word & 0xff00ff00) | ((word & 0xff) << 16) | ((word >>> 16) & 0xff);
  }
}

/**
 * Fill `imageData` from `pixels` in a one- or two-channel `format`: one channel as grey, two as red and green. An 8-bit
 * channel is shown as it is; a float channel is stretched so its lowest finite value in the frame is black and its highest
 * full brightness, because a depth or flow map holds values in no fixed range. A channel with one value throughout shows it
 * clamped to 0–1, and a sample that is not finite shows as black.
 */
function fillFromFewChannels(imageData: ImageData, width: number, height: number, format: FewChannelsFormat, bytesPerRow: number, pixels: Uint8Array): void {
  const { channelCount, sampleType } = format;
  const sampleCount = width * height * channelCount;
  const samples = new Float32Array(sampleCount);
  const sampleBytes = new DataView(pixels.buffer, pixels.byteOffset, pixels.byteLength);
  const sampleByteLength = SAMPLE_BYTE_LENGTH[sampleType];
  for (let row = 0; row < height; row += 1) {
    for (let sampleInRow = 0; sampleInRow < width * channelCount; sampleInRow += 1) {
      const byteOffset = row * bytesPerRow + sampleInRow * sampleByteLength;
      samples[row * width * channelCount + sampleInRow] =
        sampleType === "unorm8" ? (pixels[byteOffset] ?? 0) / 255 : sampleType === "float16" ? float16Value(sampleBytes.getUint16(byteOffset, true)) : sampleBytes.getFloat32(byteOffset, true);
    }
  }
  const lowest = new Array<number>(channelCount).fill(Infinity);
  const highest = new Array<number>(channelCount).fill(-Infinity);
  if (sampleType !== "unorm8") {
    for (let sample = 0; sample < sampleCount; sample += 1) {
      const value = samples[sample] ?? NaN;
      if (!Number.isFinite(value)) continue;
      const channel = sample % channelCount;
      if (value < (lowest[channel] ?? Infinity)) lowest[channel] = value;
      if (value > (highest[channel] ?? -Infinity)) highest[channel] = value;
    }
  }
  const brightnessOf = (value: number, channel: number): number => {
    if (!Number.isFinite(value)) return 0;
    const low = lowest[channel] ?? Infinity;
    const high = highest[channel] ?? -Infinity;
    const stretched = sampleType === "unorm8" || !(high > low) ? value : (value - low) / (high - low);
    return Math.round(Math.min(Math.max(stretched, 0), 1) * 255);
  };
  const rgba = imageData.data;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const first = brightnessOf(samples[pixel * channelCount] ?? NaN, 0);
    if (channelCount === 1) {
      rgba[pixel * 4] = first;
      rgba[pixel * 4 + 1] = first;
      rgba[pixel * 4 + 2] = first;
    } else {
      rgba[pixel * 4] = first;
      rgba[pixel * 4 + 1] = brightnessOf(samples[pixel * channelCount + 1] ?? NaN, 1);
      rgba[pixel * 4 + 2] = 0;
    }
    rgba[pixel * 4 + 3] = 255;
  }
}

/**
 * Draw `pixels`, rows of `bytesPerRow`, onto `canvas`: a four-byte BGRA or RGBA format as it is, a one-channel format as
 * grey and a two-channel one as red and green; `false` for any other format, or for pixels too few to reach the end of the
 * last row.
 */
export function drawThePortViewerPixels(canvas: HTMLCanvasElement, width: number, height: number, formatWireName: string, bytesPerRow: number, pixels: Uint8Array): boolean {
  const fewChannelsFormat = FEW_CHANNELS_FORMATS.get(formatWireName);
  const isBgra = BGRA_BYTE_ORDER_FORMAT_WIRE_NAMES.has(formatWireName);
  if (fewChannelsFormat === undefined && !isBgra && !RGBA_BYTE_ORDER_FORMAT_WIRE_NAMES.has(formatWireName)) return false;
  const rowByteLength = width * (fewChannelsFormat === undefined ? 4 : fewChannelsFormat.channelCount * SAMPLE_BYTE_LENGTH[fewChannelsFormat.sampleType]);
  if (pixels.length < (height - 1) * bytesPerRow + rowByteLength) return false;
  const drawing = canvas.getContext("2d");
  if (drawing === null) return false;
  const imageData = imageDataOf(canvas, width, height);
  if (fewChannelsFormat === undefined) fillFromFourBytes(imageData, width, height, isBgra, bytesPerRow, pixels);
  else fillFromFewChannels(imageData, width, height, fewChannelsFormat, bytesPerRow, pixels);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  drawing.putImageData(imageData, 0, 0);
  return true;
}

function closeTheFrameOf(picture: PortViewerPicture): void {
  if (picture.kind === "image_frame") picture.video_frame.close();
}

/**
 * Draws onto `canvas` the latest picture a port viewer delivered, once the display next draws: a port writes faster than a
 * window can draw, so a picture passed over before then is dropped, its `VideoFrame` closed, rather than queued behind the others.
 */
export class LatestPortViewerPictureDrawnEachAnimationFrame {
  readonly #canvas: HTMLCanvasElement;
  readonly #whenDrawn: (picture: PortViewerPicture, isDrawn: boolean) => void;
  #pictureWaitingToBeDrawn: PortViewerPicture | null = null;
  #animationFrameRequested: number | null = null;

  /** `whenDrawn` hears each picture drawn, and whether its format could be. */
  constructor(canvas: HTMLCanvasElement, whenDrawn: (picture: PortViewerPicture, isDrawn: boolean) => void) {
    this.#canvas = canvas;
    this.#whenDrawn = whenDrawn;
  }

  /** Draw `picture` once the display next draws, in place of any picture still waiting; this owns its `VideoFrame` from now on. */
  drawOnTheNextAnimationFrame(picture: PortViewerPicture): void {
    const passedOver = this.#pictureWaitingToBeDrawn;
    if (passedOver !== null) closeTheFrameOf(passedOver);
    const skippedSinceLastDrawn = picture.skipped_since_last_read + (passedOver === null ? 0 : passedOver.skipped_since_last_read + 1);
    this.#pictureWaitingToBeDrawn = { ...picture, skipped_since_last_read: skippedSinceLastDrawn };
    this.#animationFrameRequested ??= requestAnimationFrame(() => this.#drawTheWaitingPicture());
  }

  /** Drop the picture waiting to be drawn, closing its `VideoFrame`. */
  dropTheWaitingPicture(): void {
    if (this.#animationFrameRequested !== null) cancelAnimationFrame(this.#animationFrameRequested);
    this.#animationFrameRequested = null;
    if (this.#pictureWaitingToBeDrawn !== null) closeTheFrameOf(this.#pictureWaitingToBeDrawn);
    this.#pictureWaitingToBeDrawn = null;
  }

  #drawTheWaitingPicture(): void {
    this.#animationFrameRequested = null;
    const picture = this.#pictureWaitingToBeDrawn;
    this.#pictureWaitingToBeDrawn = null;
    if (picture === null) return;
    if (picture.kind === "image_frame") {
      drawThePortViewerFrame(this.#canvas, picture.video_frame);
      picture.video_frame.close();
      this.#whenDrawn(picture, true);
      return;
    }
    this.#whenDrawn(picture, drawThePortViewerPixels(this.#canvas, picture.width, picture.height, picture.format_wire_name, picture.bytes_per_row, picture.pixels));
  }
}
