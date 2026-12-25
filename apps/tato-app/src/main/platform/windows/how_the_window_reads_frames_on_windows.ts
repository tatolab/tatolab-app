// How a Windows viewer reads the runtime's frames: Chromium opens the runtime's Direct3D 11 texture only on the graphics card that holds it.

import type { GraphicsCardOfThisMachine, HowTheWindowReadsFrames } from "../viewer_image_frame_reading.js";

/** The PCI vendor id of Microsoft's software adapter, which Chromium lists beside the graphics cards. */
const MICROSOFT_PCI_VENDOR_ID = 0x1414;

interface GraphicsCardChromiumLists {
  vendorId: number;
  deviceId: number;
  active: boolean;
}

function graphicsCardsChromiumLists(chromiumGpuInformation: unknown): GraphicsCardChromiumLists[] {
  if (typeof chromiumGpuInformation !== "object" || chromiumGpuInformation === null || !("gpuDevice" in chromiumGpuInformation) || !Array.isArray(chromiumGpuInformation.gpuDevice)) return [];
  return chromiumGpuInformation.gpuDevice.flatMap((listed: unknown) => {
    if (typeof listed !== "object" || listed === null || !("vendorId" in listed) || !("deviceId" in listed)) return [];
    const { vendorId, deviceId } = listed;
    if (typeof vendorId !== "number" || typeof deviceId !== "number" || vendorId === MICROSOFT_PCI_VENDOR_ID) return [];
    return [{ vendorId, deviceId, active: "active" in listed && listed.active === true }];
  });
}

/**
 * Whether Chromium draws on `graphicsCard`, by what Electron's `app.getGPUInfo("basic")` answers. Chromium draws on another card
 * without a word where it finds none by the adapter it was asked for, as after a driver update gives the card another.
 */
export function chromiumDrawsOn(graphicsCard: GraphicsCardOfThisMachine, chromiumGpuInformation: unknown): boolean {
  const listed = graphicsCardsChromiumLists(chromiumGpuInformation);
  const active = listed.filter((card) => card.active);
  const cardsItMayDrawOn = active.length > 0 ? active : listed;
  return cardsItMayDrawOn.length > 0 && cardsItMayDrawOn.every((card) => card.vendorId === graphicsCard.pciVendorId && card.deviceId === graphicsCard.pciDeviceId);
}

/**
 * A window Chromium draws on the graphics card it was told to imports each frame with no copy; one it draws in software or on another
 * card, or on a card the app could not name, has its frames copied through the CPU.
 */
export function howTheWindowReadsFramesOnWindows(
  graphicsCardOfTheWindows: GraphicsCardOfThisMachine | null,
  aGraphicsCardDrawsTheWindows: boolean,
  chromiumGpuInformation: unknown,
): HowTheWindowReadsFrames {
  if (graphicsCardOfTheWindows === null || !aGraphicsCardDrawsTheWindows || !chromiumDrawsOn(graphicsCardOfTheWindows, chromiumGpuInformation)) {
    return { viewedFrameReadBy: "cpu_read", windowGraphicsCardUuid: null };
  }
  return { viewedFrameReadBy: "display_import", windowGraphicsCardUuid: graphicsCardOfTheWindows.deviceUuid };
}
