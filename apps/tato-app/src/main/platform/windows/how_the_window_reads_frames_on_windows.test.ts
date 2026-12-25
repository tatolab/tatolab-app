import { expect, it } from "vitest";
import { howTheWindowReadsFramesOnWindows } from "./how_the_window_reads_frames_on_windows.js";

const GTX_1080 = { name: "NVIDIA GeForce GTX 1080", deviceUuid: "94".repeat(16), chromiumAdapterLuid: "0,54430" };

it("imports each frame on the graphics card the windows are drawn on, naming it", () => {
  expect(howTheWindowReadsFramesOnWindows(GTX_1080, true)).toEqual({ viewedFrameReadBy: "display_import", windowGraphicsCardUuid: GTX_1080.deviceUuid });
});

it("copies through the CPU when Chromium draws in software, and when no graphics card was found", () => {
  expect(howTheWindowReadsFramesOnWindows(GTX_1080, false)).toEqual({ viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null });
  expect(howTheWindowReadsFramesOnWindows(null, true)).toEqual({ viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null });
});
