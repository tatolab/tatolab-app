// How a Windows viewer reads the runtime's frames: Chromium opens the runtime's Direct3D 11 texture only on the graphics card that holds it.

import type { GraphicsCardOfThisMachine, HowTheWindowReadsFrames } from "../viewer_image_frame_reading.js";

/** A window drawn on a known graphics card imports each frame with no copy; one Chromium draws in software, or on a card the app could not name, has its frames copied through the CPU. */
export function howTheWindowReadsFramesOnWindows(graphicsCardOfTheWindows: GraphicsCardOfThisMachine | null, aGraphicsCardDrawsTheWindows: boolean): HowTheWindowReadsFrames {
  if (graphicsCardOfTheWindows === null || !aGraphicsCardDrawsTheWindows) return { viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null };
  return { viewedFrameReadBy: "display_import", windowGraphicsCardUuid: graphicsCardOfTheWindows.deviceUuid };
}
