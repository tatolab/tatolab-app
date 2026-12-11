import { expect, test } from "vitest";
import { portViewerPictureDescriptionOf, sharedTextureImportOfARuntimeViewerFrame, type RuntimeViewerImageFrame } from "./runtime_viewer_image_frame_import.js";

const LINUX_DMA_BUF_FRAME: RuntimeViewerImageFrame = {
  heldFrameId: 7,
  width: 1920,
  height: 1080,
  formatWireName: "bgra32",
  electronPixelFormat: "bgra",
  bytesPerRow: 7680,
  dmaBufPlanes: [{ fd: 41, stride: 7680, offset: 0, size: 8_294_400 }],
  dmaBufModifier: "0",
  cpuReadBytes: null,
  ioSurface: null,
  colourSpaceId: 0,
  colourSpaceName: null,
  colourSpaceEncoding: null,
  holds8BitChannels: true,
};

/** A Scene Render's float picture, named as Linear Rec.709 (sRGB), over DMA-BUF. */
const FLOAT_LINEAR_REC709_FRAME: RuntimeViewerImageFrame = {
  ...LINUX_DMA_BUF_FRAME,
  formatWireName: "rgba16_float",
  electronPixelFormat: "rgbaf16",
  bytesPerRow: 15_360,
  colourSpaceId: 56,
  colourSpaceName: "Linear Rec.709 (sRGB)",
  colourSpaceEncoding: "scene-linear",
  holds8BitChannels: false,
};

test("a_dma_buf_frame_imports_as_a_native_pixmap_with_its_planes_and_modifier", () => {
  const sharedTextureImport = sharedTextureImportOfARuntimeViewerFrame(LINUX_DMA_BUF_FRAME, 2_500_000_000);

  expect(sharedTextureImport).toEqual({
    ok: true,
    value: {
      pixelFormat: "bgra",
      codedSize: { width: 1920, height: 1080 },
      timestamp: 2_500_000,
      handle: { nativePixmap: { planes: [{ fd: 41, stride: 7680, offset: 0, size: 8_294_400 }], modifier: "0", supportsZeroCopyWebGpuImport: false } },
    },
  });
});

test("an_io_surface_frame_imports_as_its_io_surface", () => {
  const ioSurface = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const macFrame: RuntimeViewerImageFrame = { ...LINUX_DMA_BUF_FRAME, dmaBufPlanes: null, dmaBufModifier: null, ioSurface };

  const sharedTextureImport = sharedTextureImportOfARuntimeViewerFrame(macFrame, 0);

  expect(sharedTextureImport.ok && sharedTextureImport.value.handle).toEqual({ ioSurface });
});

test("a_frame_in_a_format_electron_cannot_import_says_so_by_its_wire_name", () => {
  const rgba16Frame: RuntimeViewerImageFrame = { ...LINUX_DMA_BUF_FRAME, formatWireName: "rgba64", electronPixelFormat: null };

  expect(sharedTextureImportOfARuntimeViewerFrame(rgba16Frame, 0)).toEqual({ ok: false, failure: "Electron cannot import a rgba64 frame as a shared texture" });
});

test("a_frame_that_crossed_as_cpu_readable_memory_has_no_shared_texture_import", () => {
  const cpuReadFrame: RuntimeViewerImageFrame = { ...LINUX_DMA_BUF_FRAME, dmaBufPlanes: null, dmaBufModifier: null, cpuReadBytes: Buffer.alloc(16) };

  expect(sharedTextureImportOfARuntimeViewerFrame(cpuReadFrame, 0)).toEqual({
    ok: false,
    failure: "the 1920x1080 bgra32 frame crossed as CPU-readable memory, which no shared texture imports",
  });
});

test("a_float_linear_rec709_picture_is_shown_through_the_srgb_display_encoding_and_its_texture_says_it_holds_linear_light", () => {
  expect(portViewerPictureDescriptionOf(FLOAT_LINEAR_REC709_FRAME)).toEqual({
    colour_space: { names: "a_colour_space", name: "Linear Rec.709 (sRGB)", encoding: "scene-linear" },
    holds_8_bit_channels: false,
    shown_through: "srgb_display_encoding",
  });
  const sharedTextureImport = sharedTextureImportOfARuntimeViewerFrame(FLOAT_LINEAR_REC709_FRAME, 0);
  expect(sharedTextureImport.ok && sharedTextureImport.value.colorSpace).toEqual({ primaries: "bt709", transfer: "linear", matrix: "rgb", range: "full" });
});

test("every_other_picture_is_shown_as_stored_and_its_texture_names_no_colour_space", () => {
  const acesCgFloat: RuntimeViewerImageFrame = { ...FLOAT_LINEAR_REC709_FRAME, colourSpaceId: 13, colourSpaceName: "ACEScg" };
  const linearRec709In8Bits: RuntimeViewerImageFrame = { ...FLOAT_LINEAR_REC709_FRAME, formatWireName: "rgba8_unorm", electronPixelFormat: "rgba", holds8BitChannels: true };
  const oneFloatChannelNamedLinearRec709: RuntimeViewerImageFrame = { ...FLOAT_LINEAR_REC709_FRAME, formatWireName: "r16_float", electronPixelFormat: null, dmaBufPlanes: null, cpuReadBytes: Buffer.alloc(8) };
  expect(portViewerPictureDescriptionOf(oneFloatChannelNamedLinearRec709).shown_through).toBe("stored_values");
  for (const frame of [LINUX_DMA_BUF_FRAME, acesCgFloat, linearRec709In8Bits]) {
    expect(portViewerPictureDescriptionOf(frame).shown_through).toBe("stored_values");
    const sharedTextureImport = sharedTextureImportOfARuntimeViewerFrame(frame, 0);
    expect(sharedTextureImport.ok && "colorSpace" in sharedTextureImport.value).toBe(false);
  }
});

test("a_picture_names_its_colour_space_an_id_this_studio_lacks_or_none", () => {
  expect(portViewerPictureDescriptionOf(LINUX_DMA_BUF_FRAME).colour_space).toEqual({ names: "no_colour_space" });
  expect(portViewerPictureDescriptionOf({ ...LINUX_DMA_BUF_FRAME, colourSpaceId: 900 }).colour_space).toEqual({ names: "an_unknown_colour_space", id: 900 });
  expect(portViewerPictureDescriptionOf({ ...LINUX_DMA_BUF_FRAME, holds8BitChannels: null }).holds_8_bit_channels).toBeNull();
});
