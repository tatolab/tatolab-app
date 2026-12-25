import { expect, it } from "vitest";
import { chromiumDrawsOn, howTheWindowReadsFramesOnWindows } from "./how_the_window_reads_frames_on_windows.js";

const GTX_1080 = { name: "NVIDIA GeForce GTX 1080", deviceUuid: "94".repeat(16), chromiumAdapterLuid: "0,54430", pciVendorId: 0x10de, pciDeviceId: 0x1b80 };

const LISTED_GTX_1080 = { vendorId: 0x10de, deviceId: 0x1b80 };
const LISTED_INTEGRATED = { vendorId: 0x8086, deviceId: 0x3e9b };
const LISTED_SOFTWARE_ADAPTER = { vendorId: 0x1414, deviceId: 0x8c, active: false };
const CHROMIUM_ON_THE_GTX_1080 = { gpuDevice: [{ ...LISTED_GTX_1080, active: true }, LISTED_SOFTWARE_ADAPTER] };

it("imports each frame on the graphics card the windows are drawn on, naming it", () => {
  expect(howTheWindowReadsFramesOnWindows(GTX_1080, true, CHROMIUM_ON_THE_GTX_1080)).toEqual({ viewedFrameReadBy: "display_import", windowGraphicsCardUuid: GTX_1080.deviceUuid });
});

it("copies through the CPU when Chromium draws in software, when it draws on another card, and when no graphics card was found", () => {
  expect(howTheWindowReadsFramesOnWindows(GTX_1080, false, CHROMIUM_ON_THE_GTX_1080)).toEqual({ viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null });
  expect(howTheWindowReadsFramesOnWindows(GTX_1080, true, { gpuDevice: [{ ...LISTED_INTEGRATED, active: true }] })).toEqual({ viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null });
  expect(howTheWindowReadsFramesOnWindows(null, true, CHROMIUM_ON_THE_GTX_1080)).toEqual({ viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null });
});

it("takes Chromium to draw on the card only where the card it lists as active is that one", () => {
  expect(chromiumDrawsOn(GTX_1080, { gpuDevice: [{ ...LISTED_INTEGRATED, active: false }, { ...LISTED_GTX_1080, active: true }] })).toBe(true);
  expect(chromiumDrawsOn(GTX_1080, { gpuDevice: [{ ...LISTED_INTEGRATED, active: true }, { ...LISTED_GTX_1080, active: false }] })).toBe(false);
});

it("takes a machine's one graphics card for the one Chromium draws on where none is listed as active", () => {
  expect(chromiumDrawsOn(GTX_1080, { gpuDevice: [LISTED_GTX_1080, LISTED_SOFTWARE_ADAPTER] })).toBe(true);
  expect(chromiumDrawsOn(GTX_1080, { gpuDevice: [LISTED_GTX_1080, LISTED_INTEGRATED] })).toBe(false);
});

it("does not take Chromium to draw on the card where it lists no graphics card", () => {
  expect(chromiumDrawsOn(GTX_1080, { gpuDevice: [LISTED_SOFTWARE_ADAPTER] })).toBe(false);
  expect(chromiumDrawsOn(GTX_1080, null)).toBe(false);
});
