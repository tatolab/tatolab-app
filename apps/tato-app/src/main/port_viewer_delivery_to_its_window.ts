// How one port viewer's events and Image frames reach its window. A picture sent as its pixels is copied
// whole into the window's queue, several megabytes each, so only one is on its way at a time: the
// latest written meanwhile waits until the window has read it, and those it passes over are dropped. An
// Image frame holds one of its node's output slots until the window lets go of it, so only a few are
// with the window at a time: the latest written meanwhile waits until it lets go of one, and those it
// passes over are released at once. A window off screen is sent no picture: the latest waits until it
// is shown again.

import type { PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import { failedWith, type Result } from "./result.js";
import type { ImageFrameNotHandedOver, WindowShowingPortViewers } from "./runtime_port_viewer_reads.js";
import type { SharedTextureImportOfARuntimeViewerFrame } from "./runtime_viewer_image_frame_import.js";

type PicturePixels = Extract<PortViewerEvent, { kind: "image_pixels" }>;

/** The most Image frames a window holds of one port viewer: the two `LatestPortViewerPictureDrawnEachAnimationFrame` keeps to draw, and the next, which has it let go of the older where it draws none, as a hidden page. */
const MOST_IMAGE_FRAMES_WITH_THE_WINDOW = 3;

/** An Image frame that waits until the window lets go of one before it. */
interface ImageFrameWaiting {
  readonly imageFrame: SharedTextureImportOfARuntimeViewerFrame;
  readonly frameFacts: PortViewerImageFrameFacts;
  readonly whenTheWindowLetsGo: () => void;
  readonly answer: (handedOver: Result<void, ImageFrameNotHandedOver>) => void;
}

/** One port viewer's way to `window`, which says through `noticePicturePixelsTaken` that it has read each picture sent as its pixels. */
export class PortViewerDeliveryToItsWindow implements WindowShowingPortViewers {
  private picturePixelsAreOnTheirWay = false;
  private picturePixelsWaiting: PicturePixels | null = null;
  private imageFramesWithTheWindow = 0;
  private imageFrameWaiting: ImageFrameWaiting | null = null;

  constructor(
    private readonly window: WindowShowingPortViewers,
    private isTheWindowOnScreen = true,
  ) {}

  /** The window came on screen, which hands it the picture waiting, if any, or went off it. */
  noticeTheWindowIsOnScreen(isOnScreen: boolean): void {
    this.isTheWindowOnScreen = isOnScreen;
    this.sendThePicturePixelsWaiting();
    this.handOverTheImageFrameWaiting();
  }

  sendTheWindowAPortViewerEvent(event: PortViewerEvent): void {
    this.letGoOfTheImageFrameWaiting();
    if (event.kind !== "image_pixels") {
      // Whatever follows a waiting picture replaces it on screen, so the picture must not arrive after it; its count of skipped messages goes with it.
      this.picturePixelsWaiting = null;
      this.window.sendTheWindowAPortViewerEvent(event);
      return;
    }
    if (this.picturePixelsAreOnTheirWay || !this.isTheWindowOnScreen) {
      const passedOver = this.picturePixelsWaiting;
      this.picturePixelsWaiting = passedOver === null ? event : { ...event, skipped_since_last_read: event.skipped_since_last_read + passedOver.skipped_since_last_read + 1 };
      return;
    }
    this.picturePixelsAreOnTheirWay = true;
    this.window.sendTheWindowAPortViewerEvent(event);
  }

  sendTheWindowAnImageFrame(imageFrame: SharedTextureImportOfARuntimeViewerFrame, frameFacts: PortViewerImageFrameFacts, whenTheWindowLetsGo: () => void): Promise<Result<void, ImageFrameNotHandedOver>> {
    this.picturePixelsWaiting = null;
    if (this.theWindowTakesAnImageFrame()) return this.handTheWindowTheImageFrame(imageFrame, frameFacts, whenTheWindowLetsGo);
    const skippedWithTheOnePassedOver = this.imageFrameWaiting === null ? 0 : this.imageFrameWaiting.frameFacts.skipped_since_last_read + 1;
    this.letGoOfTheImageFrameWaiting();
    return new Promise((answer) => {
      this.imageFrameWaiting = {
        imageFrame,
        frameFacts: { ...frameFacts, skipped_since_last_read: frameFacts.skipped_since_last_read + skippedWithTheOnePassedOver },
        whenTheWindowLetsGo,
        answer,
      };
    });
  }

  /** Let go of the picture waiting, if any, now that its port holds a newer one this is not handed. */
  letGoOfThePictureWaiting(): void {
    this.picturePixelsWaiting = null;
    this.letGoOfTheImageFrameWaiting();
  }

  /** Release the Image frame waiting, if any, without handing it over: a newer picture or an event replaces it, or its viewer's reader closes, which takes the memory it names. */
  letGoOfTheImageFrameWaiting(): void {
    const waiting = this.imageFrameWaiting;
    if (waiting === null) return;
    this.imageFrameWaiting = null;
    waiting.whenTheWindowLetsGo();
    waiting.answer(failedWith({ kind: "the_window_did_not_take_it", words: "the window still held the frames before it" }));
  }

  private handTheWindowTheImageFrame(imageFrame: SharedTextureImportOfARuntimeViewerFrame, frameFacts: PortViewerImageFrameFacts, whenTheWindowLetsGo: () => void): Promise<Result<void, ImageFrameNotHandedOver>> {
    this.imageFramesWithTheWindow += 1;
    return this.window.sendTheWindowAnImageFrame(imageFrame, frameFacts, () => {
      this.imageFramesWithTheWindow -= 1;
      whenTheWindowLetsGo();
      this.handOverTheImageFrameWaiting();
    });
  }

  private theWindowTakesAnImageFrame(): boolean {
    return this.isTheWindowOnScreen && this.imageFramesWithTheWindow < MOST_IMAGE_FRAMES_WITH_THE_WINDOW;
  }

  private handOverTheImageFrameWaiting(): void {
    const waiting = this.imageFrameWaiting;
    if (waiting === null || !this.theWindowTakesAnImageFrame()) return;
    this.imageFrameWaiting = null;
    void this.handTheWindowTheImageFrame(waiting.imageFrame, waiting.frameFacts, waiting.whenTheWindowLetsGo).then(waiting.answer);
  }

  /** The window has read the picture on its way: the one waiting, if any, follows. */
  noticePicturePixelsTaken(): void {
    this.picturePixelsAreOnTheirWay = false;
    this.sendThePicturePixelsWaiting();
  }

  private sendThePicturePixelsWaiting(): void {
    if (this.picturePixelsAreOnTheirWay || !this.isTheWindowOnScreen) return;
    const waiting = this.picturePixelsWaiting;
    this.picturePixelsWaiting = null;
    if (waiting !== null) this.sendTheWindowAPortViewerEvent(waiting);
  }
}
