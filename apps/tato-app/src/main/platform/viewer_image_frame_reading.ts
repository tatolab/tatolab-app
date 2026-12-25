/**
 * How the viewer addon asks the runtime for each Image frame: `display_import` hands Chromium the frame's own memory to import with no
 * copy, and `cpu_read` copies it into rows the main process sends the window. These are the addon's, and the runtime's, wire names.
 */
export type ViewerImageFrameReading = "display_import" | "cpu_read";

/** A graphics card of this machine, as Chromium and the runtime each name it: the viewer addon's object. */
export interface GraphicsCardOfThisMachine {
  /** The card's name, as its driver reports it. */
  name: string;
  /** The card's Vulkan device UUID in lowercase hex, which the runtime states for a frame on it. */
  deviceUuid: string;
  /** What Chromium's `--use-adapter-luid` takes to draw on the card. */
  chromiumAdapterLuid: string;
  /** The card's PCI vendor id, as Chromium's GPU information names it. */
  pciVendorId: number;
  /** The card's PCI device id, which every card of its model shares. */
  pciDeviceId: number;
}

/** How the window takes the runtime's Image frames, as the viewer addon is told for each viewer it opens. */
export interface HowTheWindowReadsFrames {
  viewedFrameReadBy: ViewerImageFrameReading;
  /** Windows: the graphics card the window is drawn on, by its `deviceUuid`; the addon reads a frame on any other card by the CPU. `null` elsewhere. */
  windowGraphicsCardUuid: string | null;
}
