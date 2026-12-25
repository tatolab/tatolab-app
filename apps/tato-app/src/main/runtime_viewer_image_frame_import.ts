// What the Tato Studio viewer addon (`native/tatolab-runtime-viewer-frame-import`) hands the main
// process for one runtime viewer, and the shared-texture import Electron makes of an Image frame.
// The addon's objects are its napi-rs bindings; Electron's `sharedTexture.importSharedTexture`
// takes `SharedTextureImportTextureInfo` (electron.d.ts, Electron 44), mirrored here so only
// `electron_adapters/` imports Electron.

import type { PortViewerPictureDescription } from "../shared/tatolab_backend_contract.js";
import { failedWith, succeeded, type Result } from "./result.js";
import type { DisplayViewOfARuntimeViewer } from "./runtime_viewer_control_connection.js";

/** One plane of a DMA-BUF frame, its fd valid until the frame is released. */
export interface RuntimeViewerDmaBufPlane {
  fd: number;
  stride: number;
  offset: number;
  size: number;
}

/** An Image frame the addon holds claimed against the runtime's reuse until it is released. */
export interface RuntimeViewerImageFrame {
  heldFrameId: number;
  width: number;
  height: number;
  /** The runtime's wire name of the pixel format (`bgra32`, `rgba32`, `nv12`, …). */
  formatWireName: string;
  /** Electron's `pixelFormat` for it, or `null` when Electron cannot import it. */
  electronPixelFormat: string | null;
  bytesPerRow: number;
  /** Linux: each plane's DMA-BUF; `null` when the memory crossed as an opaque handle. */
  dmaBufPlanes: RuntimeViewerDmaBufPlane[] | null;
  /** Linux: Electron's `nativePixmap.modifier` for the planes: the DRM format modifier the runtime states for them, in decimal. */
  dmaBufModifier: string | null;
  /** The first plane's rows, copied: on Linux and Windows for memory that crossed as an opaque handle, and on every platform for a format Electron cannot import. */
  cpuReadBytes: Buffer | null;
  /** Linux and Windows: why a viewer opened to import its frames was handed this one as rows; `null` for a frame it imports, and for every frame of a viewer opened to read by the CPU. */
  readByTheCpuBecause: string | null;
  /** macOS: the frame's `IOSurfaceRef` pointer bytes. */
  ioSurface: Buffer | null;
  /** Windows: the frame's shared Direct3D 11 texture, as its handle's bytes, valid until the frame is released. */
  ntHandle: Buffer | null;
  /** The id of the color space the frame names, from the runtime's table of color space names; 0 for a frame that names none. */
  colorSpaceId: number;
  /** That color space's name, as OCIO's ACES studio config spells it; `null` for none, or an id the addon's table lacks. */
  colorSpaceName: string | null;
  /** How that color space encodes light, as OCIO's `encoding` attribute spells it (`scene-linear`, `log`, `sdr-video`, …). */
  colorSpaceEncoding: string | null;
  /** Whether the frame's format holds 8 bits a channel, as the runtime states it; `null` for a format the runtime's table lacks. */
  holds8BitChannels: boolean | null;
}

/** A Channels block's layout as its descriptor states it; the payload holds `channelCount` runs of `samplesPerChannel` samples. */
export interface RuntimeViewerChannelsBlock {
  startSample: number;
  sampleRate: number;
  channelCount: number;
  samplesPerChannel: number;
  /** `f32` or `f64`, or `null` for a sample type the addon does not know. */
  sampleType: string | null;
}

/** One row of an Array frame's attribute table. */
export interface RuntimeViewerArrayAttribute {
  name: string;
  dtype: string;
  shape: number[];
  /** `cpu` for data in the payload, `gpu` for data in a GPU pool slot. */
  residency: string;
  payloadByteOffset: number | null;
  byteLen: number | null;
}

/** A message a viewer read from its port. */
export interface RuntimeViewerMessageRead {
  /**
   * The layout the message's payload descriptor names: `image_frame`, `channels_block`, `packets_unit`, `records_message`,
   * `array_frame`, `bundle_frame`, or `bytes` for a payload no descriptor describes.
   */
  messageLayout: string;
  timestampNs: number;
  /** Messages lost ahead of this one: passed over by a viewer reading the latest, or overwritten on a ring it fell behind on. */
  skippedSinceLastRead: number;
  imageFrame: RuntimeViewerImageFrame | null;
  /** The payload as the node wrote it, for every message but an Image frame. */
  payload: Buffer | null;
  /** Whether the message opens a group: a Packets unit's keyframe flag. */
  startsGroup: boolean;
  channelsBlock: RuntimeViewerChannelsBlock | null;
  /** A Packets unit's codec, empty for a plain byte stream. */
  packetsCodec: string | null;
  arrayAttributes: RuntimeViewerArrayAttribute[] | null;
  /** A Records message decoded from its msgpack, as JSON text. */
  recordsJson: string | null;
  /** Why the message did not read as its descriptor states, in the addon's words. */
  unreadableBecause: string | null;
}

/** The addon's reader of one viewer's channel, opened from what `open_viewer` answered. */
export interface RuntimeViewerChannelReaderOfTheAddon {
  readLatestMessage(): Promise<RuntimeViewerMessageRead | null>;
  /** Every message the port's node wrote since the previous read, oldest first; for a viewer `open_viewer` said reads every message. */
  readEveryMessage(): Promise<RuntimeViewerMessageRead[]>;
  /** Call `tellAWriteCame` with `null` after each write the port's node makes, until `close`, and once with the failure when the reader stops hearing writes; refused by throwing on a second call. */
  followWrites(tellAWriteCame: (failure: Error | null) => void): void;
  releaseHeldImageFrame(heldFrameId: number): void;
  close(): void;
}

/** The pixel formats Electron's `sharedTexture` imports. */
export type ElectronSharedTexturePixelFormat = "bgra" | "rgba" | "rgbaf16" | "nv12" | "nv16" | "p010le";

/** Electron's `ColorSpace`, as far as a shared texture import names one: linear light in Rec.709's primaries. */
interface ElectronLinearRec709ColorSpace {
  primaries: "bt709";
  transfer: "linear";
  matrix: "rgb";
  range: "full";
}

/** Electron's `SharedTextureImportTextureInfo`, as the addon's frame fills it. */
export interface SharedTextureImportOfARuntimeViewerFrame {
  pixelFormat: ElectronSharedTexturePixelFormat;
  codedSize: { width: number; height: number };
  /** Set for a picture the window shows through the sRGB display encoding, which Chromium applies as it draws the frame into the window's sRGB canvas; absent, Chromium reads the texture as it always has. */
  colorSpace?: ElectronLinearRec709ColorSpace;
  /** Microseconds, which Electron reflects into the `VideoFrame`. */
  timestamp: number;
  handle: { nativePixmap: { planes: RuntimeViewerDmaBufPlane[]; modifier: string; supportsZeroCopyWebGpuImport: boolean } } | { ioSurface: Buffer } | { ntHandle: Buffer };
}

const ELECTRON_SHARED_TEXTURE_PIXEL_FORMATS: readonly ElectronSharedTexturePixelFormat[] = ["bgra", "rgba", "rgbaf16", "nv12", "nv16", "p010le"];

function electronSharedTexturePixelFormatNamed(pixelFormatName: string | null): ElectronSharedTexturePixelFormat | null {
  return ELECTRON_SHARED_TEXTURE_PIXEL_FORMATS.find((pixelFormat) => pixelFormat === pixelFormatName) ?? null;
}

/** The color space whose float pictures the window shows through the sRGB display encoding: linear light in sRGB's own primaries, so the encoding alone makes display color of it, with no change of primaries. */
const COLOR_SPACE_SHOWN_THROUGH_THE_SRGB_DISPLAY_ENCODING = "Linear Rec.709 (sRGB)";

/** The formats of a color picture the window draws through the sRGB display encoding: four float channels; a one- or two-channel float format is a map of values, drawn stretched rather than as color. */
const FLOAT_COLOR_FORMAT_WIRE_NAMES: ReadonlySet<string> = new Set(["rgba16_float", "rgba32_float"]);

/** The Electron color space a shared texture holding linear Rec.709 light is imported in. */
const ELECTRON_LINEAR_REC709_COLOR_SPACE: ElectronLinearRec709ColorSpace = { primaries: "bt709", transfer: "linear", matrix: "rgb", range: "full" };

/** Whether the window shows `imageFrame` through the sRGB display encoding: a four-channel float picture in Linear Rec.709 (sRGB). */
function isShownThroughTheSrgbDisplayEncoding(imageFrame: RuntimeViewerImageFrame): boolean {
  return FLOAT_COLOR_FORMAT_WIRE_NAMES.has(imageFrame.formatWireName) && imageFrame.colorSpaceName === COLOR_SPACE_SHOWN_THROUGH_THE_SRGB_DISPLAY_ENCODING;
}

/** How the window shows `imageFrame`, read through `displayView` or as written: as the view drew it where it names the color space the view writes; a four-channel float picture in Linear Rec.709 (sRGB) through the sRGB display encoding; every other as stored. */
function shownThroughOf(imageFrame: RuntimeViewerImageFrame, displayView: DisplayViewOfARuntimeViewer | null): PortViewerPictureDescription["shown_through"] {
  if (displayView !== null && imageFrame.colorSpaceName === displayView.color_space) return "display_view";
  return isShownThroughTheSrgbDisplayEncoding(imageFrame) ? "srgb_display_encoding" : "stored_values";
}

/** What the runtime states of `imageFrame`'s color, and how the window shows it, for a viewer reading through `displayView`, or as written where it is `null`. */
export function portViewerPictureDescriptionOf(imageFrame: RuntimeViewerImageFrame, displayView: DisplayViewOfARuntimeViewer | null): PortViewerPictureDescription {
  const colorSpace: PortViewerPictureDescription["color_space"] =
    imageFrame.colorSpaceName !== null
      ? { names: "a_color_space", name: imageFrame.colorSpaceName, encoding: imageFrame.colorSpaceEncoding }
      : imageFrame.colorSpaceId === 0
        ? { names: "no_color_space" }
        : { names: "an_unknown_color_space", id: imageFrame.colorSpaceId };
  return { color_space: colorSpace, holds_8_bit_channels: imageFrame.holds8BitChannels, shown_through: shownThroughOf(imageFrame, displayView) };
}

/** `timestampNs` in microseconds, the unit a `VideoFrame` states its time in. */
export const videoFrameTimestampOf = (timestampNs: number): number => Math.round(timestampNs / 1000);

/** The shared-texture import of `imageFrame` stamped `timestampNs`, or why it has none: a format Electron cannot import, or memory that crossed only as CPU-readable bytes. */
export function sharedTextureImportOfARuntimeViewerFrame(imageFrame: RuntimeViewerImageFrame, timestampNs: number): Result<SharedTextureImportOfARuntimeViewerFrame, string> {
  const pixelFormat = electronSharedTexturePixelFormatNamed(imageFrame.electronPixelFormat);
  if (pixelFormat === null) return failedWith(`Electron cannot import a ${imageFrame.formatWireName} frame as a shared texture`);
  const shared = {
    pixelFormat,
    codedSize: { width: imageFrame.width, height: imageFrame.height },
    timestamp: videoFrameTimestampOf(timestampNs),
    ...(isShownThroughTheSrgbDisplayEncoding(imageFrame) ? { colorSpace: ELECTRON_LINEAR_REC709_COLOR_SPACE } : {}),
  };
  if (imageFrame.ioSurface !== null) return succeeded({ ...shared, handle: { ioSurface: imageFrame.ioSurface } });
  if (imageFrame.ntHandle !== null) return succeeded({ ...shared, handle: { ntHandle: imageFrame.ntHandle } });
  if (imageFrame.dmaBufPlanes !== null && imageFrame.dmaBufPlanes.length > 0 && imageFrame.dmaBufModifier !== null) {
    return succeeded({
      ...shared,
      handle: { nativePixmap: { planes: imageFrame.dmaBufPlanes, modifier: imageFrame.dmaBufModifier, supportsZeroCopyWebGpuImport: false } },
    });
  }
  return failedWith(`the ${imageFrame.width}x${imageFrame.height} ${imageFrame.formatWireName} frame crossed as CPU-readable memory, which no shared texture imports`);
}
