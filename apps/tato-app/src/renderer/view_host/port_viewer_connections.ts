// The port viewers the host opens for its views, one per connection, each event and Image frame
// the backend relays routed to the connection whose port viewer it names, and each refresh of the
// display reported while the window shows one of their pictures.

import type { PortViewerEvent, PortViewerImageFrameFacts, PortViewerRecovery, PortViewerTargetThroughADisplayView } from "../../shared/tatolab_backend_contract";
import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import { PicturesShownReportedAsPresentations, type RefreshesOfTheWindowsDisplay } from "./pictures_shown_reported_as_presentations";
import type { PortViewerConnection, PortViewerConnectionEvent } from "./studio_view_contract";

type PortViewerBackend = Pick<TatolabBackend, "openPortViewer" | "closePortViewer" | "tellTheAppPicturePixelsWereTaken" | "tellTheAppThePortViewersWindowIsOnScreen" | "reportPortViewerPresentation" | "onPortViewerEvent" | "onPortViewerImageFrame">;

/** Every port viewer connection the host holds, routed through `backend`. */
export class PortViewerConnections {
  private readonly openedByPortViewer = new Map<string, { readonly comp: string; readonly listener: (event: PortViewerConnectionEvent) => void }>();
  private readonly picturesShown: PicturesShownReportedAsPresentations;

  constructor(
    private readonly backend: PortViewerBackend,
    display: RefreshesOfTheWindowsDisplay,
  ) {
    this.picturesShown = new PicturesShownReportedAsPresentations((presentation) => backend.reportPortViewerPresentation(presentation), display);
    backend.onPortViewerEvent((event) => this.routeTheEvent(event));
    backend.onPortViewerImageFrame((videoFrame, frameFacts) => this.routeTheImageFrame(videoFrame, frameFacts));
  }

  /**
   * Tell the app whether the window is on screen: it sends the port viewers of one off screen no
   * picture. A report that fails goes unsaid, as the next change of the window reports again.
   */
  tellTheAppTheWindowIsOnScreen(isOnScreen: boolean): void {
    void this.backend.tellTheAppThePortViewersWindowIsOnScreen(isOnScreen).catch(() => undefined);
  }

  readonly watchPortViewer = (target: PortViewerTargetThroughADisplayView, onEvent: (event: PortViewerConnectionEvent) => void): PortViewerConnection => {
    let portViewer: string | null = null;
    let isClosed = false;
    const endWith = (because: string, recovery: PortViewerRecovery) => {
      if (isClosed) return;
      isClosed = true;
      if (portViewer !== null) this.forget(portViewer);
      onEvent({ kind: "ended", because, recovery });
    };
    this.backend.openPortViewer(target).then(
      (openedPortViewer) => {
        if (isClosed) {
          void this.backend.closePortViewer(openedPortViewer).catch(() => undefined);
          return;
        }
        portViewer = openedPortViewer;
        this.openedByPortViewer.set(openedPortViewer, {
          comp: target.comp,
          listener: (event) => {
            if (event.kind === "ended") endWith(event.because, event.recovery);
            else onEvent(event);
          },
        });
      },
      // A refused open is the runtime's or the addon's refusal of the port as it is now, which opening it again tries anew.
      (rejection: unknown) => endWith(describeBackendRejection(rejection), "open_the_port_again"),
    );
    return {
      picturePixelsTaken: () => {
        if (!isClosed && portViewer !== null) this.tellTheAppPicturePixelsWereTaken(portViewer);
      },
      close: () => {
        if (isClosed) return;
        isClosed = true;
        if (portViewer === null) return;
        this.forget(portViewer);
        void this.backend.closePortViewer(portViewer).catch(() => undefined);
      },
    };
  };

  private forget(portViewer: string): void {
    const opened = this.openedByPortViewer.get(portViewer);
    if (opened === undefined) return;
    this.openedByPortViewer.delete(portViewer);
    this.picturesShown.noPictureIsShown(portViewer, opened.comp);
  }

  private tellTheAppPicturePixelsWereTaken(portViewer: string): void {
    void this.backend.tellTheAppPicturePixelsWereTaken(portViewer).catch(() => undefined);
  }

  private routeTheEvent(event: PortViewerEvent): void {
    const opened = this.openedByPortViewer.get(event.port_viewer);
    if (opened === undefined) {
      // A picture can arrive before the answer that names its port viewer; no reader takes it, and the next one waits on it.
      if (event.kind === "image_pixels") this.tellTheAppPicturePixelsWereTaken(event.port_viewer);
      return;
    }
    const { comp, listener } = opened;
    if (event.kind === "image_pixels") this.picturesShown.aPictureCame(event.port_viewer, comp);
    else this.picturesShown.noPictureIsShown(event.port_viewer, comp);
    if (event.kind === "image_pixels") {
      const { port_viewer: _portViewer, ...imagePixels } = event;
      listener(imagePixels);
    } else if (event.kind === "message") {
      listener({ kind: "message", reading: event.reading, pin_type: event.pin_type, skipped_since_last_read: event.skipped_since_last_read });
    } else if (event.kind === "reopening") {
      listener({ kind: "reopening", because: event.because });
    } else {
      listener({ kind: "ended", because: event.because, recovery: event.recovery });
    }
  }

  private routeTheImageFrame(videoFrame: VideoFrame, frameFacts: PortViewerImageFrameFacts): void {
    const opened = this.openedByPortViewer.get(frameFacts.port_viewer);
    if (opened === undefined) {
      videoFrame.close();
      return;
    }
    this.picturesShown.aPictureCame(frameFacts.port_viewer, opened.comp);
    opened.listener({ kind: "image_frame", video_frame: videoFrame, format_wire_name: frameFacts.format_wire_name, picture: frameFacts.picture, skipped_since_last_read: frameFacts.skipped_since_last_read });
  }
}
