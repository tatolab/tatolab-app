// How a picture a port viewer delivers is drawn onto a canvas: an Image frame as the `VideoFrame` it
// arrives as, or as its pixels: a four-byte color format as it is, a float color format as stored or
// through the sRGB display encoding, a one-channel format as gray, and a two-channel format as red and
// green. Whatever reads a port's pictures draws them so.

import type { PortViewerPictureShownThrough } from "./studio_readings.js";
import type { PortViewerEvent } from "./view_wire_messages.js";

const BGRA_BYTE_ORDER_FORMAT_WIRE_NAMES = new Set(["bgra32", "bgra8_unorm", "bgra8_unorm_srgb"]);
const RGBA_BYTE_ORDER_FORMAT_WIRE_NAMES = new Set(["rgba32", "rgba8_unorm", "rgba8_unorm_srgb"]);

/** How a one- or two-channel format's samples are stored. */
type ChannelSampleType = "unorm8" | "float16" | "float32";

/** A format of one or two channels: gray for one, red and green for two. */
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

/** The four-channel float formats, by their texture wire names, drawn as color. */
const FOUR_FLOAT_CHANNELS_FORMATS: ReadonlyMap<string, "float16" | "float32"> = new Map([
  ["rgba16_float", "float16"],
  ["rgba32_float", "float32"],
]);

/** Whether `formatWireName` names a four-channel float format, which holds a color picture rather than a map of values. */
export function isAFourChannelFloatFormat(formatWireName: string): boolean {
  return FOUR_FLOAT_CHANNELS_FORMATS.has(formatWireName);
}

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

let float16ValueOfEachBitPattern: Float32Array | null = null;

/** The value of every half-precision bit pattern, indexed by the pattern, made on the first ask. */
function float16Values(): Float32Array {
  if (float16ValueOfEachBitPattern === null) {
    float16ValueOfEachBitPattern = new Float32Array(0x10000);
    for (let bits = 0; bits < 0x10000; bits += 1) float16ValueOfEachBitPattern[bits] = float16Value(bits);
  }
  return float16ValueOfEachBitPattern;
}

/**
 * A frame's float samples, indexed from the start of its pixels: 32-bit floats as they are, or half floats as bit patterns
 * whose value `valueOfBits` holds.
 */
interface FloatSamples {
  samples: Float32Array | Uint16Array;
  valueOfBits: Float32Array | null;
}

/** `pixels`'s float samples of `sampleType`, through a typed view on bytes aligned to a sample. */
function floatSamplesOf(pixels: Uint8Array, sampleType: "float16" | "float32"): FloatSamples {
  const aligned = pixels.byteOffset % SAMPLE_BYTE_LENGTH[sampleType] === 0 ? pixels : pixels.slice();
  if (sampleType === "float32") return { samples: new Float32Array(aligned.buffer, aligned.byteOffset, Math.floor(aligned.byteLength / 4)), valueOfBits: null };
  return { samples: new Uint16Array(aligned.buffer, aligned.byteOffset, Math.floor(aligned.byteLength / 2)), valueOfBits: float16Values() };
}

/** Fill `imageData` from `pixels` holding one 8-bit channel per pixel: gray, the byte as it is. */
function fillFromOneByteChannel(imageData: ImageData, width: number, height: number, bytesPerRow: number, pixels: Uint8Array): void {
  const rgba = imageData.data;
  for (let row = 0; row < height; row += 1) {
    let sample = row * bytesPerRow;
    let pixel = row * width * 4;
    for (let column = 0; column < width; column += 1, sample += 1, pixel += 4) {
      const gray = pixels[sample] ?? 0;
      rgba[pixel] = gray;
      rgba[pixel + 1] = gray;
      rgba[pixel + 2] = gray;
      rgba[pixel + 3] = 255;
    }
  }
}

/**
 * Fill `imageData` from `pixels` in a one- or two-channel float `format`: one channel as gray, two as red and green. Each
 * channel is stretched so its lowest finite value in the frame is black and its highest full brightness, because a depth or
 * flow map holds values in no fixed range. A channel with one value throughout shows it clamped to 0–1, and a sample that is
 * not finite shows as black. Two passes over the samples, the first finding each channel's range, so nothing the size of the
 * frame is made beyond the canvas's own `ImageData`.
 */
function fillFromFloatChannels(imageData: ImageData, width: number, height: number, channelCount: 1 | 2, { samples, valueOfBits }: FloatSamples, samplesPerRow: number): void {
  const sampleAt = (sampleIndex: number): number => {
    const sample = samples[sampleIndex] ?? NaN;
    return valueOfBits === null ? sample : (valueOfBits[sample] ?? NaN);
  };
  let lowestFirst = Infinity;
  let highestFirst = -Infinity;
  let lowestSecond = Infinity;
  let highestSecond = -Infinity;
  for (let row = 0; row < height; row += 1) {
    let sample = row * samplesPerRow;
    for (let column = 0; column < width; column += 1, sample += channelCount) {
      const first = sampleAt(sample);
      // `value - value` is 0 only for a finite value: NaN and ±Infinity give NaN.
      if (first - first === 0) {
        if (first < lowestFirst) lowestFirst = first;
        if (first > highestFirst) highestFirst = first;
      }
      if (channelCount === 2) {
        const second = sampleAt(sample + 1);
        if (second - second === 0) {
          if (second < lowestSecond) lowestSecond = second;
          if (second > highestSecond) highestSecond = second;
        }
      }
    }
  }
  // Brightness is (value - offset) × scale, which the Uint8ClampedArray rounds and clamps to 0–255.
  const firstIsStretched = highestFirst > lowestFirst;
  const firstOffset = firstIsStretched ? lowestFirst : 0;
  const firstScale = firstIsStretched ? 255 / (highestFirst - lowestFirst) : 255;
  const secondIsStretched = highestSecond > lowestSecond;
  const secondOffset = secondIsStretched ? lowestSecond : 0;
  const secondScale = secondIsStretched ? 255 / (highestSecond - lowestSecond) : 255;
  const rgba = imageData.data;
  for (let row = 0; row < height; row += 1) {
    let sample = row * samplesPerRow;
    let pixel = row * width * 4;
    for (let column = 0; column < width; column += 1, sample += channelCount, pixel += 4) {
      const first = sampleAt(sample);
      const firstBrightness = first - first === 0 ? (first - firstOffset) * firstScale : 0;
      rgba[pixel] = firstBrightness;
      if (channelCount === 1) {
        rgba[pixel + 1] = firstBrightness;
        rgba[pixel + 2] = firstBrightness;
      } else {
        const second = sampleAt(sample + 1);
        rgba[pixel + 1] = second - second === 0 ? (second - secondOffset) * secondScale : 0;
        rgba[pixel + 2] = 0;
      }
      rgba[pixel + 3] = 255;
    }
  }
}

/** The sRGB display encoding of linear light `linear`, IEC 61966-2-1's piecewise curve, from 0–1 to 0–1. */
function srgbDisplayEncodingOf(linear: number): number {
  return linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
}

/** A float color sample's 0–255 brightness: clamped to 0–1, through the sRGB display encoding when `shownThrough` asks for it, and black for a sample that is not finite. */
function brightnessOfAFloatColorSample(sample: number, shownThrough: PortViewerPictureShownThrough): number {
  if (!(sample > 0)) return 0;
  const clamped = Math.min(sample, 1);
  return 255 * (shownThrough === "srgb_display_encoding" ? srgbDisplayEncodingOf(clamped) : clamped);
}

/** How finely a 32-bit float color sample in 0–1 is looked up: steps fine enough that the encoding's steepest part, near black, moves under a quarter of a level a step. */
const FLOAT32_COLOR_LOOKUP_STEPS = 16_384;

const brightnessByHalfFloatBitsShownThrough = new Map<PortViewerPictureShownThrough, Uint8ClampedArray>();
const brightnessByFloat32StepShownThrough = new Map<PortViewerPictureShownThrough, Uint8ClampedArray>();

/** The 0–255 brightness of every half-precision bit pattern shown through `shownThrough`, indexed by the pattern, made on the first ask. */
function brightnessByHalfFloatBits(shownThrough: PortViewerPictureShownThrough): Uint8ClampedArray {
  let brightness = brightnessByHalfFloatBitsShownThrough.get(shownThrough);
  if (brightness === undefined) {
    const values = float16Values();
    brightness = new Uint8ClampedArray(values.length);
    for (let bits = 0; bits < values.length; bits += 1) brightness[bits] = brightnessOfAFloatColorSample(values[bits] ?? NaN, shownThrough);
    brightnessByHalfFloatBitsShownThrough.set(shownThrough, brightness);
  }
  return brightness;
}

/** The 0–255 brightness of each step of 0–1 shown through `shownThrough`, made on the first ask. */
function brightnessByFloat32Step(shownThrough: PortViewerPictureShownThrough): Uint8ClampedArray {
  let brightness = brightnessByFloat32StepShownThrough.get(shownThrough);
  if (brightness === undefined) {
    brightness = new Uint8ClampedArray(FLOAT32_COLOR_LOOKUP_STEPS + 1);
    for (let step = 0; step <= FLOAT32_COLOR_LOOKUP_STEPS; step += 1) brightness[step] = brightnessOfAFloatColorSample(step / FLOAT32_COLOR_LOOKUP_STEPS, shownThrough);
    brightnessByFloat32StepShownThrough.set(shownThrough, brightness);
  }
  return brightness;
}

/**
 * Fill `imageData` from `pixels` in a four-channel float format: red, green and blue clamped to 0–1, through the sRGB display
 * encoding where `shownThrough` asks for it, and alpha clamped to 0–1 as it is, since alpha is coverage rather than light. A
 * sample that is not finite shows as 0.
 */
function fillFromFourFloatChannels(imageData: ImageData, width: number, height: number, { samples, valueOfBits }: FloatSamples, samplesPerRow: number, shownThrough: PortViewerPictureShownThrough): void {
  const rgba = imageData.data;
  const colorOfBits = valueOfBits === null ? null : brightnessByHalfFloatBits(shownThrough);
  const alphaOfBits = valueOfBits === null ? null : brightnessByHalfFloatBits("stored_values");
  const colorOfStep = brightnessByFloat32Step(shownThrough);
  const alphaOfStep = brightnessByFloat32Step("stored_values");
  // A 32-bit sample's brightness is looked up at its step of 0–1; NaN fails `> 0` and lands on step 0.
  const brightnessOfFloat32 = (sample: number, ofStep: Uint8ClampedArray): number => ofStep[sample > 0 ? Math.round(Math.min(sample, 1) * FLOAT32_COLOR_LOOKUP_STEPS) : 0] ?? 0;
  for (let row = 0; row < height; row += 1) {
    let sample = row * samplesPerRow;
    let pixel = row * width * 4;
    for (let column = 0; column < width; column += 1, sample += 4, pixel += 4) {
      for (let channel = 0; channel < 4; channel += 1) {
        const stored = samples[sample + channel] ?? NaN;
        const isAlpha = channel === 3;
        rgba[pixel + channel] =
          colorOfBits !== null && alphaOfBits !== null
            ? ((isAlpha ? alphaOfBits : colorOfBits)[stored] ?? 0)
            : brightnessOfFloat32(stored, isAlpha ? alphaOfStep : colorOfStep);
      }
    }
  }
}

/**
 * Draw `pixels`, rows of `bytesPerRow`, onto `canvas`: a four-byte BGRA or RGBA format as it is, a four-channel float format
 * as `shownThrough` says, a one-channel format as gray and a two-channel one as red and green; `false` for any other format,
 * or for pixels too few to reach the end of the last row.
 */
export function drawThePortViewerPixels(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  formatWireName: string,
  bytesPerRow: number,
  pixels: Uint8Array,
  shownThrough: PortViewerPictureShownThrough = "stored_values",
): boolean {
  const fewChannelsFormat = FEW_CHANNELS_FORMATS.get(formatWireName);
  const fourFloatChannelsSampleType = FOUR_FLOAT_CHANNELS_FORMATS.get(formatWireName);
  const isBgra = BGRA_BYTE_ORDER_FORMAT_WIRE_NAMES.has(formatWireName);
  if (fewChannelsFormat === undefined && fourFloatChannelsSampleType === undefined && !isBgra && !RGBA_BYTE_ORDER_FORMAT_WIRE_NAMES.has(formatWireName)) return false;
  const sampleByteLength = fourFloatChannelsSampleType !== undefined ? SAMPLE_BYTE_LENGTH[fourFloatChannelsSampleType] : fewChannelsFormat === undefined ? 1 : SAMPLE_BYTE_LENGTH[fewChannelsFormat.sampleType];
  const rowByteLength = width * sampleByteLength * (fewChannelsFormat === undefined ? 4 : fewChannelsFormat.channelCount);
  if (pixels.length < (height - 1) * bytesPerRow + rowByteLength) return false;
  if (bytesPerRow % sampleByteLength !== 0) return false;
  const drawing = canvas.getContext("2d");
  if (drawing === null) return false;
  const imageData = imageDataOf(canvas, width, height);
  if (fourFloatChannelsSampleType !== undefined) fillFromFourFloatChannels(imageData, width, height, floatSamplesOf(pixels, fourFloatChannelsSampleType), bytesPerRow / sampleByteLength, shownThrough);
  else if (fewChannelsFormat === undefined) fillFromFourBytes(imageData, width, height, isBgra, bytesPerRow, pixels);
  else if (fewChannelsFormat.sampleType === "unorm8") fillFromOneByteChannel(imageData, width, height, bytesPerRow, pixels);
  else fillFromFloatChannels(imageData, width, height, fewChannelsFormat.channelCount, floatSamplesOf(pixels, fewChannelsFormat.sampleType), bytesPerRow / sampleByteLength);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  drawing.putImageData(imageData, 0, 0);
  return true;
}

function closeTheFrameOf(picture: PortViewerPicture): void {
  if (picture.kind === "image_frame") picture.video_frame.close();
}

/** How many delivered pictures wait to be drawn: at a port's rate near the display's, two may arrive between two of its draws and none before the next. */
const MOST_PICTURES_WAITING = 2;

/**
 * Draws onto `canvas` the latest pictures a port viewer delivered, in order, one each time the display draws. The two latest
 * wait, so none is lost where two arrive between two draws; a port that writes faster than the window draws passes over the
 * older of them, whose `VideoFrame` is closed, rather than queueing behind the others. A page off screen is given no animation
 * frame, so its latest picture is drawn as it goes, and one still on its way as it arrives, and no `VideoFrame` is held until it is back.
 */
export class LatestPortViewerPictureDrawnEachAnimationFrame {
  readonly #canvas: HTMLCanvasElement;
  readonly #whenDrawn: (picture: PortViewerPicture, isDrawn: boolean) => void;
  #picturesWaitingToBeDrawn: readonly PortViewerPicture[] = [];
  #animationFrameRequested: number | null = null;

  /** `whenDrawn` hears each picture drawn, and whether its format could be. */
  constructor(canvas: HTMLCanvasElement, whenDrawn: (picture: PortViewerPicture, isDrawn: boolean) => void) {
    this.#canvas = canvas;
    this.#whenDrawn = whenDrawn;
  }

  /** Draw `picture` once the display next draws, or the time after where another waits before it; this owns its `VideoFrame` from now on. */
  drawOnTheNextAnimationFrame(picture: PortViewerPicture): void {
    const [oldest, next, ...later] = [...this.#picturesWaitingToBeDrawn, picture];
    if (oldest !== undefined && next !== undefined && later.length + 2 > MOST_PICTURES_WAITING) {
      closeTheFrameOf(oldest);
      this.#picturesWaitingToBeDrawn = [{ ...next, skipped_since_last_read: next.skipped_since_last_read + oldest.skipped_since_last_read + 1 }, ...later];
    } else this.#picturesWaitingToBeDrawn = [...this.#picturesWaitingToBeDrawn, picture];
    if (document.visibilityState === "hidden") this.#drawTheLatestAsThePageIsOffScreen();
    else this.#askForAnAnimationFrame();
  }

  /** Drop every picture waiting to be drawn, closing its `VideoFrame`. */
  dropTheWaitingPicture(): void {
    this.#askForNoAnimationFrame();
    for (const picture of this.#picturesWaitingToBeDrawn) closeTheFrameOf(picture);
    this.#picturesWaitingToBeDrawn = [];
  }

  #askForAnAnimationFrame(): void {
    if (this.#animationFrameRequested !== null) return;
    this.#animationFrameRequested = requestAnimationFrame(() => this.#drawTheWaitingPicture());
    document.addEventListener("visibilitychange", this.#drawTheLatestOnceThePageIsOffScreen);
  }

  #askForNoAnimationFrame(): void {
    if (this.#animationFrameRequested === null) return;
    cancelAnimationFrame(this.#animationFrameRequested);
    this.#animationFrameRequested = null;
    document.removeEventListener("visibilitychange", this.#drawTheLatestOnceThePageIsOffScreen);
  }

  readonly #drawTheLatestOnceThePageIsOffScreen = (): void => {
    if (document.visibilityState === "hidden") this.#drawTheLatestAsThePageIsOffScreen();
  };

  #drawTheLatestAsThePageIsOffScreen(): void {
    const latest = this.#picturesWaitingToBeDrawn.at(-1);
    this.#picturesWaitingToBeDrawn = this.#picturesWaitingToBeDrawn.slice(0, -1);
    this.dropTheWaitingPicture();
    if (latest !== undefined) this.#draw(latest);
  }

  #drawTheWaitingPicture(): void {
    this.#askForNoAnimationFrame();
    const [picture, ...later] = this.#picturesWaitingToBeDrawn;
    this.#picturesWaitingToBeDrawn = later;
    if (picture === undefined) return;
    if (later.length > 0) this.#askForAnAnimationFrame();
    this.#draw(picture);
  }

  #draw(picture: PortViewerPicture): void {
    if (picture.kind === "image_frame") {
      drawThePortViewerFrame(this.#canvas, picture.video_frame);
      picture.video_frame.close();
      this.#whenDrawn(picture, true);
      return;
    }
    this.#whenDrawn(picture, drawThePortViewerPixels(this.#canvas, picture.width, picture.height, picture.format_wire_name, picture.bytes_per_row, picture.pixels, picture.picture.shown_through));
  }
}
