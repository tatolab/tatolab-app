// The mock's port viewers: an Image port plays a drawn test pattern as `VideoFrame`s, the way the
// app's main process hands a runtime frame over as a shared texture, or the stand-in Scene Render's
// render as its pixels, float or taken to the display, the way a frame read by the CPU arrives; any other family plays
// readings the way the main process reads them: a Float or Integer as one sample on one channel at no
// regular rate, a stereo tone as Channels, a detection as Records, a point cloud's attributes as Array,
// and an encoder's units, a keyframe each second, as Packets.

import type {
  PinType,
  PortViewerChannelWaveform,
  PortViewerEvent,
  PortViewerImageFrameFacts,
  PortViewerMessageReading,
  PortViewerTarget,
  PortViewerTargetThroughADisplayView,
} from "../src/shared/tatolab_backend_contract";
import type { PortFamily } from "@tatolab/tato-app-view-sdk/port_families";
import { MOCK_DISPLAYED_RENDER_PICTURE, MOCK_LINEAR_RENDER_PICTURE, MOCK_RENDER_DRAWN_THROUGH_THE_DISPLAY_VIEW_PICTURE, mockDisplayedRenderPixels, mockLinearRenderPixels, type MockPicturePlayed } from "./mock_scene_render_stand_in";

/** What the runtime states of the mock's test pattern: an 8-bit picture in sRGB - Display, drawn as a canvas draws. */
const MOCK_TEST_PATTERN_PICTURE: PortViewerImageFrameFacts["picture"] = { color_space: { names: "a_color_space", name: "sRGB - Display", encoding: "sdr-video" }, holds_8_bit_channels: true, shown_through: "stored_values" };

const MOCK_IMAGE_FRAME_EVERY_MILLISECONDS = 33;
const MOCK_MESSAGE_EVERY_MILLISECONDS = 33;
const MOCK_IMAGE_FRAME_WIDTH = 640;
const MOCK_IMAGE_FRAME_HEIGHT = 360;
const MOCK_CHANNELS_SAMPLE_RATE = 48_000;
const MOCK_CHANNELS_SAMPLES_PER_BLOCK = 1_600;
const MOCK_CHANNELS_WAVEFORM_COLUMNS = 400;
const MOCK_PACKETS_KEYFRAME_EVERY_UNITS = 30;

function mockWaveformOfATone(frequencyHz: number, amplitude: number, firstSample: number): PortViewerChannelWaveform {
  const samplesPerColumn = MOCK_CHANNELS_SAMPLES_PER_BLOCK / MOCK_CHANNELS_WAVEFORM_COLUMNS;
  const columnMinimums: number[] = [];
  const columnMaximums: number[] = [];
  let sumOfSquares = 0;
  for (let column = 0; column < MOCK_CHANNELS_WAVEFORM_COLUMNS; column += 1) {
    let columnMinimum = Number.POSITIVE_INFINITY;
    let columnMaximum = Number.NEGATIVE_INFINITY;
    for (let sampleInColumn = 0; sampleInColumn < samplesPerColumn; sampleInColumn += 1) {
      const sampleIndex = firstSample + column * samplesPerColumn + sampleInColumn;
      const sample = amplitude * Math.sin((2 * Math.PI * frequencyHz * sampleIndex) / MOCK_CHANNELS_SAMPLE_RATE);
      columnMinimum = Math.min(columnMinimum, sample);
      columnMaximum = Math.max(columnMaximum, sample);
      sumOfSquares += sample * sample;
    }
    columnMinimums.push(columnMinimum);
    columnMaximums.push(columnMaximum);
  }
  return { column_minimums: columnMinimums, column_maximums: columnMaximums, peak: amplitude, rms: Math.sqrt(sumOfSquares / MOCK_CHANNELS_SAMPLES_PER_BLOCK) };
}

/** How many texts a List port of a stand-in sends. */
const MOCK_LIST_ITEMS = 478;

/** Where each of the stand-in crowd stands, in a spiral on the floor turning slowly, as x, y and z after another. */
function mockPlacesOfTheCrowd(messagesRead: number): Float32Array {
  return Float32Array.from({ length: MOCK_LIST_ITEMS * 3 }, (_, index) => {
    const visitor = Math.floor(index / 3);
    const angle = visitor * 2.4 + messagesRead / 200;
    const away = 0.25 * Math.sqrt(visitor);
    return [away * Math.cos(angle), 0.2, away * Math.sin(angle)][index % 3] ?? 0;
  });
}

/** The color of each of the stand-in crowd, from warm in the middle to cool at the edge. */
function mockColorsOfTheCrowd(): Float32Array {
  return Float32Array.from({ length: MOCK_LIST_ITEMS * 3 }, (_, index) => {
    const share = Math.floor(index / 3) / MOCK_LIST_ITEMS;
    return [1 - 0.7 * share, 0.6, 0.2 + 0.8 * share][index % 3] ?? 0;
  });
}

/** How long the stand-in Scene's animation is, in seconds. */
const MOCK_ANIMATION_LENGTH_SECONDS = 3.42;

/** The number the mock's `messagesRead`th message of the Float or Integer port `portName` carries: how long an animation is or how far along it plays over and over, on the ports a Scene says them on, else a slow swing between 0 and 1, or between 2 and 8 in whole steps. */
function mockNumberOfAPort(pinType: PinType, messagesRead: number, portName: string): number {
  if (portName === "animation_length") return MOCK_ANIMATION_LENGTH_SECONDS;
  if (portName === "animation_time") return ((messagesRead * MOCK_MESSAGE_EVERY_MILLISECONDS) / 1000) % MOCK_ANIMATION_LENGTH_SECONDS;
  const swing = 0.5 + 0.5 * Math.sin(messagesRead / 30);
  return pinType.type === "integer" ? Math.round(2 + 6 * swing) : Math.round(swing * 100) / 100;
}

/** The mock's `messagesRead`th message of a port carrying `portFamily` whose type is `pinType`. */
export function mockPortViewerMessageReading(portFamily: PortFamily | null, messagesRead: number, pinType: PinType | null = null, portName = ""): PortViewerMessageReading {
  if (pinType?.type === "float" || pinType?.type === "integer") {
    return {
      message: "channels_block",
      start_sample: messagesRead,
      sample_rate: 0,
      channel_count: 1,
      samples_per_channel: 1,
      sample_type: "f32",
      channel_waveforms: [],
      channel_samples: [Float32Array.of(mockNumberOfAPort(pinType, messagesRead, portName))],
    };
  }
  if (pinType?.type === "list_of") return { message: "records_message", record: { value: Array.from({ length: MOCK_LIST_ITEMS }, (_, item) => `visitor ${item + 1}`) } };
  if (pinType?.type === "tensor" && (portName === "positions" || portName === "colors")) {
    const rowNumbers = portName === "positions" ? mockPlacesOfTheCrowd(messagesRead) : mockColorsOfTheCrowd();
    return { message: "array_frame", attributes: [{ name: "values", dtype: "float32", shape: [MOCK_LIST_ITEMS, 3], residency: "cpu", statistics: null, row_numbers: rowNumbers }] };
  }
  if (portFamily === "channels") {
    const startSample = messagesRead * MOCK_CHANNELS_SAMPLES_PER_BLOCK;
    return {
      message: "channels_block",
      start_sample: startSample,
      sample_rate: MOCK_CHANNELS_SAMPLE_RATE,
      channel_count: 2,
      samples_per_channel: MOCK_CHANNELS_SAMPLES_PER_BLOCK,
      sample_type: "f32",
      channel_waveforms: [mockWaveformOfATone(120, 0.8, startSample), mockWaveformOfATone(180, 0.45, startSample)],
      channel_samples: [new Float32Array(MOCK_CHANNELS_SAMPLES_PER_BLOCK), new Float32Array(MOCK_CHANNELS_SAMPLES_PER_BLOCK)],
    };
  }
  if (portFamily === "records") {
    return {
      message: "records_message",
      record: { label: "face", score: Math.round((0.9 + 0.05 * Math.sin(messagesRead / 10)) * 1000) / 1000, frame: messagesRead, box: { x: 412 + (messagesRead % 40), y: 188, width: 160, height: 160 } },
    };
  }
  if (portFamily === "packets") {
    const startsGroup = messagesRead % MOCK_PACKETS_KEYFRAME_EVERY_UNITS === 0;
    return { message: "packets_unit", codec: "avc1.64001f", byte_length: startsGroup ? 48_000 : 3_000 + ((messagesRead * 977) % 4_000), starts_group: startsGroup, timestamp_ns: messagesRead * 33_333_333 };
  }
  if (portFamily === "array") {
    const sweep = Math.sin(messagesRead / 15);
    return {
      message: "array_frame",
      attributes: [
        { name: "P", dtype: "float32", shape: [2048, 3], residency: "cpu", statistics: { element_count: 6144, minimum: -1 + 0.1 * sweep, maximum: 1 + 0.1 * sweep, mean: 0.02 * sweep } },
        { name: "Cd", dtype: "float32", shape: [2048, 3], residency: "cpu", statistics: { element_count: 6144, minimum: 0, maximum: 1, mean: 0.5 } },
        { name: "N", dtype: "float32", shape: [2048, 3], residency: "gpu", statistics: null },
      ],
    };
  }
  return { message: "bytes", byte_length: 64 };
}

/** Every port viewer the mock's window opened, each playing until closed. */
export class MockPortViewers {
  private readonly stopPlayingByPortViewer = new Map<string, () => void>();
  private readonly targetByPortViewerOfAValueSource = new Map<string, { target: PortViewerTarget; pinType: PinType | null }>();
  private readonly eventListeners = new Set<(event: PortViewerEvent) => void>();
  private readonly imageFrameListeners = new Set<(videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => void>();
  private portViewersOpened = 0;

  /**
   * Open a port viewer of `target`, on the node named `nodeName`, whose port carries `portFamily` and the pin type `pinType`, `null`
   * for none, and plays `picturePlayed` if it carries pictures, answering the id its events arrive under; an Image port of a node not
   * ready plays transparent frames, as the runtime sends. Through a display view, the float render plays as the view draws it, as an
   * 8-bit sRGB - Display picture, and every other picture comes through unchanged.
   */
  open(target: PortViewerTargetThroughADisplayView, nodeName: string, portFamily: PortFamily | null, pinType: PinType | null, isTheNodeNotReady: boolean, picturePlayed: MockPicturePlayed = "test_pattern"): string {
    this.portViewersOpened += 1;
    const portViewer = `port-viewer-${this.portViewersOpened}`;
    const playing =
      portFamily !== "image"
        ? this.reportMessages(portViewer, portFamily, pinType, target.port)
        : picturePlayed === "test_pattern"
          ? this.playATestPattern(portViewer, `${nodeName} › ${target.port}`, isTheNodeNotReady)
          : this.playTheStandInRender(portViewer, picturePlayed, target.display_view !== undefined);
    this.stopPlayingByPortViewer.set(portViewer, playing);
    return portViewer;
  }

  /** Open a port viewer of `target`, an output of a value source of the pin type `pinType`, which carries only what is published on it, first `carriedNow`, what the output keeps, unless `null`; answering the id its events arrive under. */
  openOnAValueSource(target: PortViewerTarget, pinType: PinType | null, carriedNow: PortViewerMessageReading | null): string {
    this.portViewersOpened += 1;
    const portViewer = `port-viewer-${this.portViewersOpened}`;
    this.targetByPortViewerOfAValueSource.set(portViewer, { target, pinType });
    const timer = carriedNow === null ? null : window.setTimeout(() => this.send(portViewer, carriedNow, pinType), 0);
    this.stopPlayingByPortViewer.set(portViewer, () => {
      if (timer !== null) window.clearTimeout(timer);
    });
    return portViewer;
  }

  /** `reading`, a value just set on a value source, published on its output `target` to every port viewer open on it. */
  publish(target: PortViewerTarget, reading: PortViewerMessageReading): void {
    for (const [portViewer, { target: viewed, pinType }] of this.targetByPortViewerOfAValueSource) {
      if (viewed.comp === target.comp && viewed.node_id === target.node_id && viewed.port === target.port) this.send(portViewer, reading, pinType);
    }
  }

  close(portViewer: string): void {
    this.stopPlayingByPortViewer.get(portViewer)?.();
    this.stopPlayingByPortViewer.delete(portViewer);
    this.targetByPortViewerOfAValueSource.delete(portViewer);
  }

  private send(portViewer: string, reading: PortViewerMessageReading, pinType: PinType | null): void {
    const event: PortViewerEvent = { port_viewer: portViewer, kind: "message", reading, pin_type: pinType, skipped_since_last_read: 0 };
    for (const listener of this.eventListeners) listener(event);
  }

  onEvent(listener: (event: PortViewerEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => this.eventListeners.delete(listener);
  }

  onImageFrame(listener: (videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts) => void): () => void {
    this.imageFrameListeners.add(listener);
    return () => this.imageFrameListeners.delete(listener);
  }

  private playATestPattern(portViewer: string, portWords: string, isTheNodeNotReady: boolean): () => void {
    if (typeof OffscreenCanvas === "undefined" || typeof VideoFrame === "undefined") {
      const timer = window.setTimeout(() => {
        for (const listener of this.eventListeners) listener({ port_viewer: portViewer, kind: "ended", because: "This page has no WebCodecs VideoFrame to play the mock's frames.", recovery: "open_the_port_again" });
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const testPatternCanvas = new OffscreenCanvas(MOCK_IMAGE_FRAME_WIDTH, MOCK_IMAGE_FRAME_HEIGHT);
    const drawing = testPatternCanvas.getContext("2d");
    let framesDrawn = 0;
    const timer = window.setInterval(() => {
      if (drawing === null) return;
      framesDrawn += 1;
      if (isTheNodeNotReady) drawing.clearRect(0, 0, MOCK_IMAGE_FRAME_WIDTH, MOCK_IMAGE_FRAME_HEIGHT);
      else drawAMockTestPattern(drawing, framesDrawn, portWords);
      const frameFacts: PortViewerImageFrameFacts = { port_viewer: portViewer, format_wire_name: "bgra32", picture: MOCK_TEST_PATTERN_PICTURE, skipped_since_last_read: 0 };
      for (const listener of this.imageFrameListeners) {
        listener(new VideoFrame(testPatternCanvas, { timestamp: framesDrawn * MOCK_IMAGE_FRAME_EVERY_MILLISECONDS * 1000 }), frameFacts);
      }
    }, MOCK_IMAGE_FRAME_EVERY_MILLISECONDS);
    return () => window.clearInterval(timer);
  }

  /** Play the stand-in Scene Render's render on `portViewer` as its pixels: float in Linear Rec.709, or taken to sRGB - Display, by a node or by the display view the viewer asked for. */
  private playTheStandInRender(portViewer: string, picturePlayed: Exclude<MockPicturePlayed, "test_pattern">, isThroughTheDisplayView: boolean): () => void {
    let framesDrawn = 0;
    const isFloat = picturePlayed === "linear_render" && !isThroughTheDisplayView;
    const displayedPicture = picturePlayed === "linear_render" ? MOCK_RENDER_DRAWN_THROUGH_THE_DISPLAY_VIEW_PICTURE : MOCK_DISPLAYED_RENDER_PICTURE;
    const timer = window.setInterval(() => {
      framesDrawn += 1;
      const event: PortViewerEvent = {
        port_viewer: portViewer,
        kind: "image_pixels",
        width: MOCK_IMAGE_FRAME_WIDTH,
        height: MOCK_IMAGE_FRAME_HEIGHT,
        format_wire_name: isFloat ? "rgba16_float" : "rgba8_unorm",
        picture: isFloat ? MOCK_LINEAR_RENDER_PICTURE : displayedPicture,
        bytes_per_row: MOCK_IMAGE_FRAME_WIDTH * (isFloat ? 8 : 4),
        pixels: isFloat ? mockLinearRenderPixels(MOCK_IMAGE_FRAME_WIDTH, MOCK_IMAGE_FRAME_HEIGHT, framesDrawn) : mockDisplayedRenderPixels(MOCK_IMAGE_FRAME_WIDTH, MOCK_IMAGE_FRAME_HEIGHT, framesDrawn),
        timestamp_microseconds: framesDrawn * MOCK_IMAGE_FRAME_EVERY_MILLISECONDS * 1000,
        skipped_since_last_read: 0,
      };
      for (const listener of this.eventListeners) listener(event);
    }, MOCK_IMAGE_FRAME_EVERY_MILLISECONDS);
    return () => window.clearInterval(timer);
  }

  private reportMessages(portViewer: string, portFamily: PortFamily | null, pinType: PinType | null, portName: string): () => void {
    let messagesRead = 0;
    const timer = window.setInterval(() => {
      const event: PortViewerEvent = { port_viewer: portViewer, kind: "message", reading: mockPortViewerMessageReading(portFamily, messagesRead, pinType, portName), pin_type: pinType, skipped_since_last_read: 0 };
      messagesRead += 1;
      for (const listener of this.eventListeners) listener(event);
    }, MOCK_MESSAGE_EVERY_MILLISECONDS);
    return () => window.clearInterval(timer);
  }
}

function drawAMockTestPattern(drawing: OffscreenCanvasRenderingContext2D, framesDrawn: number, label: string): void {
  const barColors = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];
  const barWidth = MOCK_IMAGE_FRAME_WIDTH / barColors.length;
  barColors.forEach((barColor, barIndex) => {
    drawing.fillStyle = barColor;
    drawing.fillRect(barIndex * barWidth, 0, barWidth, MOCK_IMAGE_FRAME_HEIGHT);
  });
  const sweepX = (framesDrawn * 6) % MOCK_IMAGE_FRAME_WIDTH;
  drawing.fillStyle = "#ffffff";
  drawing.fillRect(sweepX, 0, 4, MOCK_IMAGE_FRAME_HEIGHT);
  drawing.fillStyle = "rgba(0, 0, 0, 0.6)";
  drawing.fillRect(0, MOCK_IMAGE_FRAME_HEIGHT - 44, MOCK_IMAGE_FRAME_WIDTH, 44);
  drawing.fillStyle = "#ffffff";
  drawing.font = "20px monospace";
  drawing.fillText(`${label}  frame ${framesDrawn}`, 16, MOCK_IMAGE_FRAME_HEIGHT - 16);
}
