// How one port viewer's events and Image frames reach its window. A picture sent as its pixels is copied
// whole into the window's queue, several megabytes each, so only one is on its way at a time: the
// latest written meanwhile waits until the window has read it, and those it passes over are dropped.

import type { PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import type { Result } from "./result.js";
import type { ImageFrameNotHandedOver, WindowShowingPortViewers } from "./runtime_port_viewer_reads.js";
import type { SharedTextureImportOfARuntimeViewerFrame } from "./runtime_viewer_image_frame_import.js";

type PicturePixels = Extract<PortViewerEvent, { kind: "image_pixels" }>;

/** One port viewer's way to `window`, which says through `noticePicturePixelsTaken` that it has read each picture sent as its pixels. */
export class PortViewerDeliveryToItsWindow implements WindowShowingPortViewers {
  private picturePixelsAreOnTheirWay = false;
  private picturePixelsWaiting: PicturePixels | null = null;

  constructor(private readonly window: WindowShowingPortViewers) {}

  sendTheWindowAPortViewerEvent(event: PortViewerEvent): void {
    if (event.kind !== "image_pixels") {
      // Whatever follows a waiting picture replaces it on screen, so the picture must not arrive after it; its count of skipped messages goes with it.
      this.picturePixelsWaiting = null;
      this.window.sendTheWindowAPortViewerEvent(event);
      return;
    }
    if (this.picturePixelsAreOnTheirWay) {
      const passedOver = this.picturePixelsWaiting;
      this.picturePixelsWaiting = passedOver === null ? event : { ...event, skipped_since_last_read: event.skipped_since_last_read + passedOver.skipped_since_last_read + 1 };
      return;
    }
    this.picturePixelsAreOnTheirWay = true;
    this.window.sendTheWindowAPortViewerEvent(event);
  }

  sendTheWindowAnImageFrame(imageFrame: SharedTextureImportOfARuntimeViewerFrame, frameFacts: PortViewerImageFrameFacts, whenTheWindowLetsGo: () => void): Promise<Result<void, ImageFrameNotHandedOver>> {
    this.picturePixelsWaiting = null;
    return this.window.sendTheWindowAnImageFrame(imageFrame, frameFacts, whenTheWindowLetsGo);
  }

  /** The window has read the picture on its way: the one waiting, if any, follows. */
  noticePicturePixelsTaken(): void {
    this.picturePixelsAreOnTheirWay = false;
    const waiting = this.picturePixelsWaiting;
    this.picturePixelsWaiting = null;
    if (waiting !== null) this.sendTheWindowAPortViewerEvent(waiting);
  }
}
