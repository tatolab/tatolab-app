// What a runtime viewer held open reads of its port, on every write the port's node notifies of: its
// latest message, or every message where `open_viewer` says the viewer reads every one, handed to each
// window showing the port. An Image frame goes as a shared texture and is released once every window has
// let go of it; a frame a shared texture cannot carry goes as its pixels; every other message goes read
// by its kind, with the pin type `open_viewer` answered for the port. This is the frame lane: it runs
// once per frame, so it holds plain code only, and opening, closing and reopening the viewer are the
// port viewers' own.

import type { PortViewerEvent, PortViewerImageFrameFacts } from "../shared/tatolab_backend_contract.js";
import type { OpenedRuntimeViewer } from "./runtime_viewer_control_connection.js";
import { portViewerMessageReadingOf } from "./port_viewer_message_reading.js";
import { describeCaughtFailure, type Result } from "./result.js";
import {
  portViewerPictureDescriptionOf,
  sharedTextureImportOfARuntimeViewerFrame,
  type RuntimeViewerChannelReaderOfTheAddon,
  type RuntimeViewerMessageRead,
  type SharedTextureImportOfARuntimeViewerFrame,
  videoFrameTimestampOf,
} from "./runtime_viewer_image_frame_import.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";

/** Why a frame did not reach a window: Electron could not import it, so no window can show it, or that window took none. */
export type ImageFrameNotHandedOver = { kind: "electron_did_not_import_it" | "the_window_did_not_take_it"; words: string };

/** How long Electron may refuse every frame of a port before its viewers are told: a GPU process that ended takes a moment to start again. */
export const FRAMES_ELECTRON_REFUSES_FOR_THIS_LONG_END_THE_READS_MS = 2_000;

/** Where port viewers' events and Image frames go: a studio window or a view popped out of one, or one port viewer's delivery to it. */
export interface WindowShowingPortViewers {
  sendTheWindowAPortViewerEvent(event: PortViewerEvent): void;
  /** Hand the window `imageFrame` as a shared texture; `whenTheWindowLetsGo` is called once the window, and Electron, hold no reference to it, whether the hand-over succeeded or not. */
  sendTheWindowAnImageFrame(imageFrame: SharedTextureImportOfARuntimeViewerFrame, frameFacts: PortViewerImageFrameFacts, whenTheWindowLetsGo: () => void): Promise<Result<void, ImageFrameNotHandedOver>>;
}

/** Why a viewer's reads ended, as the port viewers recover from it: the node stopped writing, so it shows again once the node runs; or its frames cannot reach a window, which opening the port again tries anew. */
export type RuntimePortViewerReadsEnded = { kind: "the_node_stopped_writing"; words: string } | { kind: "the_frames_cannot_reach_a_window"; words: string };

/** What a viewer's reads reach: who shows the port now, and what to do once they cannot go on. */
export interface RuntimePortViewerReadsSources {
  openedViewer: OpenedRuntimeViewer;
  channelReader: RuntimeViewerChannelReaderOfTheAddon;
  /** Each port viewer showing the port now, by its id, and its delivery to the window it shows in. */
  windowsShowingThePort(): readonly (readonly [string, WindowShowingPortViewers])[];
  /** Whether every window showing the port is off screen, so none takes a picture of it. */
  isEveryWindowShowingThePortOffScreen(): boolean;
  /** Let go of the picture waiting for each window showing the port, as its node wrote a newer one that is not read. */
  letGoOfThePicturesWaiting(): void;
  /** Called once, when the reads end on their own; never after `stop`. */
  whenTheReadsEnd(ended: RuntimePortViewerReadsEnded): void;
  /** The time now, in milliseconds of a clock that never goes back. */
  monotonicNowMs(): number;
  tatolabAppLog: TatolabAppLog;
}

/** One runtime viewer's reads of its port, from `followWrites` until `stop`. */
export class RuntimePortViewerReads {
  private aReadIsUnderWay = false;
  private aWriteCameDuringTheRead = false;
  private isStopped = false;
  private aWriteCameWhileOffScreen = false;
  private wasTheLastMessageReadAPicture = false;
  /** When Electron refused the first frame since the last it imported; `null` while it imports them. */
  private electronRefusesFramesSinceMs: number | null = null;
  private lastReasonAFrameWasCopied: string | null = null;

  constructor(private readonly sources: RuntimePortViewerReadsSources) {}

  /** Read the port now, and again on each write its node notifies of; throws when the writes cannot be followed. */
  followWrites(): void {
    this.sources.channelReader.followWrites((failure) => {
      if (this.isStopped) return;
      if (failure === null) this.readWhatTheViewerReads();
      else this.endBecause({ kind: "the_node_stopped_writing", words: this.stoppedReadingWords(failure.message) });
    });
    this.readWhatTheViewerReads();
  }

  /** A window showing the port came on screen: read the latest picture written while none was. */
  noticeAWindowCameOnScreen(): void {
    if (this.aWriteCameWhileOffScreen && !this.isStopped) this.readWhatTheViewerReads();
  }

  /** Stop reading: a read under way releases what it read, and nothing reaches a window from now on. */
  stop(): void {
    this.isStopped = true;
  }

  private endBecause(ended: RuntimePortViewerReadsEnded): void {
    if (this.isStopped) return;
    this.isStopped = true;
    this.sources.whenTheReadsEnd(ended);
  }

  private stoppedReadingWords(why: string): string {
    return `The viewer stopped reading ${this.sources.openedViewer.node_name} › ${this.sources.openedViewer.port}: ${why}`;
  }

  private releaseTheFrameOf(messageRead: RuntimeViewerMessageRead): void {
    if (messageRead.imageFrame) this.sources.channelReader.releaseHeldImageFrame(messageRead.imageFrame.heldFrameId);
  }

  /** Whether no window would take what a read answers: the port writes pictures, and every window showing it is off screen. Any other message is read all the same. */
  private wouldNoWindowTakeWhatIsRead(): boolean {
    const { openedViewer } = this.sources;
    if (openedViewer.viewer_reads === "every_message") return false;
    return (openedViewer.pin_type?.type === "texture" || this.wasTheLastMessageReadAPicture) && this.sources.isEveryWindowShowingThePortOffScreen();
  }

  private readWhatTheViewerReads(): void {
    if (this.wouldNoWindowTakeWhatIsRead()) {
      // The channel keeps the latest message until it is read, and the frame it names holds no output slot until then.
      this.aWriteCameWhileOffScreen = true;
      // No frame is tried while none is read, so a refusal before counts for nothing once they are again.
      this.electronRefusesFramesSinceMs = null;
      this.sources.letGoOfThePicturesWaiting();
      return;
    }
    this.aWriteCameWhileOffScreen = false;
    if (this.aReadIsUnderWay) {
      this.aWriteCameDuringTheRead = true;
      return;
    }
    this.aReadIsUnderWay = true;
    this.aWriteCameDuringTheRead = false;
    const { channelReader, openedViewer } = this.sources;
    const messagesRead =
      openedViewer.viewer_reads === "every_message" ? channelReader.readEveryMessage() : channelReader.readLatestMessage().then((messageRead) => (messageRead === null ? [] : [messageRead]));
    messagesRead.then(
      (messagesReadNow) => {
        this.aReadIsUnderWay = false;
        for (const messageRead of messagesReadNow) {
          if (this.isStopped) this.releaseTheFrameOf(messageRead);
          else this.handTheMessageToItsWindows(messageRead);
        }
        if (this.aWriteCameDuringTheRead && !this.isStopped) this.readWhatTheViewerReads();
      },
      (readRefusal: unknown) => {
        this.aReadIsUnderWay = false;
        this.endBecause({ kind: "the_node_stopped_writing", words: this.stoppedReadingWords(describeCaughtFailure(readRefusal)) });
      },
    );
  }

  private noticeAFrameNotHandedOver(portViewer: string, notHandedOver: ImageFrameNotHandedOver): void {
    this.sources.tatolabAppLog.debug("a port viewer's frame did not reach its window", { port_viewer: portViewer, failure: notHandedOver.words });
    if (notHandedOver.kind !== "electron_did_not_import_it") return;
    this.electronRefusesFramesSinceMs ??= this.sources.monotonicNowMs();
    if (this.sources.monotonicNowMs() - this.electronRefusesFramesSinceMs < FRAMES_ELECTRON_REFUSES_FOR_THIS_LONG_END_THE_READS_MS) return;
    this.endBecause({ kind: "the_frames_cannot_reach_a_window", words: `Tato Studio could not open the pictures of ${this.sources.openedViewer.node_name} › ${this.sources.openedViewer.port}: ${notHandedOver.words}` });
  }

  /** Log why a viewer opened to import its frames copies them, once for each reason in a row. */
  private noticeWhyAFrameWasCopied(why: string | null): void {
    if (why === this.lastReasonAFrameWasCopied) return;
    this.lastReasonAFrameWasCopied = why;
    if (why !== null) this.sources.tatolabAppLog.info("a port viewer's frames are copied through the CPU", { node: this.sources.openedViewer.node_name, port: this.sources.openedViewer.port, because: why });
  }

  private handTheMessageToItsWindows(messageRead: RuntimeViewerMessageRead): void {
    const windowsShowingThePort = this.sources.windowsShowingThePort();
    const { imageFrame } = messageRead;
    this.wasTheLastMessageReadAPicture = imageFrame !== null;
    if (imageFrame === null) {
      const reading = portViewerMessageReadingOf(messageRead);
      const pinType = this.sources.openedViewer.pin_type;
      for (const [portViewer, window] of windowsShowingThePort) {
        window.sendTheWindowAPortViewerEvent({ port_viewer: portViewer, kind: "message", reading, pin_type: pinType, skipped_since_last_read: messageRead.skippedSinceLastRead });
      }
      return;
    }
    this.noticeWhyAFrameWasCopied(imageFrame.readByTheCpuBecause);
    const releaseTheFrame = () => this.sources.channelReader.releaseHeldImageFrame(imageFrame.heldFrameId);
    const picture = portViewerPictureDescriptionOf(imageFrame, this.sources.openedViewer.display_view);
    const sharedTextureImport = sharedTextureImportOfARuntimeViewerFrame(imageFrame, messageRead.timestampNs);
    if (!sharedTextureImport.ok) {
      const { cpuReadBytes } = imageFrame;
      releaseTheFrame();
      if (cpuReadBytes === null) {
        this.endBecause({ kind: "the_frames_cannot_reach_a_window", words: sharedTextureImport.failure });
        return;
      }
      for (const [portViewer, window] of windowsShowingThePort) {
        window.sendTheWindowAPortViewerEvent({
          port_viewer: portViewer,
          kind: "image_pixels",
          width: imageFrame.width,
          height: imageFrame.height,
          format_wire_name: imageFrame.formatWireName,
          picture,
          bytes_per_row: imageFrame.bytesPerRow,
          pixels: new Uint8Array(cpuReadBytes),
          timestamp_microseconds: videoFrameTimestampOf(messageRead.timestampNs),
          skipped_since_last_read: messageRead.skippedSinceLastRead,
        });
      }
      return;
    }
    let windowsStillHoldingTheFrame = windowsShowingThePort.length;
    if (windowsStillHoldingTheFrame === 0) {
      releaseTheFrame();
      return;
    }
    const oneWindowLetGo = () => {
      windowsStillHoldingTheFrame -= 1;
      if (windowsStillHoldingTheFrame === 0) releaseTheFrame();
    };
    for (const [portViewer, window] of windowsShowingThePort) {
      const frameFacts: PortViewerImageFrameFacts = { port_viewer: portViewer, format_wire_name: imageFrame.formatWireName, picture, skipped_since_last_read: messageRead.skippedSinceLastRead };
      void window.sendTheWindowAnImageFrame(sharedTextureImport.value, frameFacts, oneWindowLetGo).then((handedOver) => {
        if (handedOver.ok) this.electronRefusesFramesSinceMs = null;
        else this.noticeAFrameNotHandedOver(portViewer, handedOver.failure);
      });
    }
  }
}
