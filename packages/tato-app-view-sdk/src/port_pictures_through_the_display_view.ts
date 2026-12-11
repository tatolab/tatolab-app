// A port's pictures as the Node visualizer shows them: a float color picture whose color space is scene-linear or log, such
// as ACEScg, Linear Rec.709 (sRGB) or S-Log3, drawn by the runtime through the project's display and view, as an Output
// transform on the port draws it; every other picture as the node writes it. Only a picture says its color space, so the
// port is read as written first; once a picture needs the view, a second port viewer asks the runtime for the port through
// it, and the first closes once the second draws, so the picture never stops. A picture the view hands on unchanged, one
// naming display color or none, takes the port back to as written the same way.

import { isAFourChannelFloatFormat, type PortViewerPicture } from "./port_viewer_pictures.js";
import type { ListColorSpacesToolResult, PortViewerDisplayView, PortViewerPictureDescription, PortViewerTarget } from "./studio_readings.js";
import type { StopWatching, TatoAppViewConnection, WhenStudioRefuses } from "./tato_app_view_connection.js";
import type { PortViewerEvent } from "./view_wire_messages.js";

/** The encodings, as OCIO spells them, of a scene's light rather than a display's color, which a display shows only through a view. */
const ENCODINGS_SHOWN_THROUGH_THE_DISPLAY_VIEW: ReadonlySet<string> = new Set(["scene-linear", "log"]);

/** The display and view a picture is shown on unless a node names another: the project's OpenColorIO setup's defaults. */
export function displayViewOfTheProjectIn(listing: Pick<ListColorSpacesToolResult, "default_display" | "default_view">): PortViewerDisplayView {
  return { display: listing.default_display, view: listing.default_view };
}

/** Whether a picture as the node writes it is shown through the project's display view: four float channels, in a color space whose encoding is scene-linear or log. */
export function isShownThroughTheDisplayView(formatWireName: string, picture: PortViewerPictureDescription): boolean {
  const { color_space: colorSpace } = picture;
  return isAFourChannelFloatFormat(formatWireName) && colorSpace.names === "a_color_space" && colorSpace.encoding !== null && ENCODINGS_SHOWN_THROUGH_THE_DISPLAY_VIEW.has(colorSpace.encoding);
}

/** A picture drawn through the display view: what the port carries, as its last picture read as written said, and the display view it was drawn through. */
export type PortPictureThroughTheDisplayView = { port_picture: PortViewerPictureDescription; display_view: PortViewerDisplayView };

/** One port viewer of the port: as written, or through `display_view`. */
interface PortViewerWatch {
  display_view: PortViewerDisplayView | null;
  stop: StopWatching;
}

/** A watch of a port's pictures through the project's display view, which follows the display view as it changes. */
export interface PortPicturesWatchedThroughTheDisplayView {
  /** Show the port's pictures that need it through `displayView` from now on, `null` reading every picture as written. */
  changeTheDisplayView(displayView: PortViewerDisplayView | null): void;
  stop: StopWatching;
}

function isAPicture(event: PortViewerEvent): event is PortViewerPicture {
  return event.kind === "image_frame" || event.kind === "image_pixels";
}

function closeTheFrameOf(event: PortViewerEvent): void {
  if (event.kind === "image_frame") event.video_frame.close();
}

function isTheSameDisplayView(first: PortViewerDisplayView | null, second: PortViewerDisplayView | null): boolean {
  return first === second || (first !== null && second !== null && first.display === second.display && first.view === second.view);
}

/**
 * Each frame or message of `target`'s output port, as `watchPortViewer` hands them, a picture that needs it drawn through
 * `displayView`, `null` reading every picture as written. Each picture drawn through the view arrives with what the port
 * carries. A port viewer through the view that ends before it draws, as for a view the setup does not hold, leaves the port as
 * written until the display view changes.
 */
export function watchThePortThroughTheDisplayView(
  connection: Pick<TatoAppViewConnection, "watchPortViewer">,
  target: PortViewerTarget,
  displayView: PortViewerDisplayView | null,
  onEvent: (event: PortViewerEvent, throughTheDisplayView: PortPictureThroughTheDisplayView | null) => void,
  whenRefused?: WhenStudioRefuses,
): PortPicturesWatchedThroughTheDisplayView {
  let isWatching = true;
  let displayViewNow = displayView;
  /** What the port carries, as its last picture read as written said, while that picture needs the display view. */
  let portPictureNeedingTheView: PortViewerPictureDescription | null = null;
  let hasTheDisplayViewFailed = false;
  /** The color spaces the display view handed on unchanged, which reading as written then shows the same. */
  const handedOnUnchanged = new Set<string>();
  let shown: PortViewerWatch = { display_view: null, stop: () => undefined };
  let coming: PortViewerWatch | null = null;

  const needsTheDisplayView = (picture: PortViewerPicture): boolean =>
    isShownThroughTheDisplayView(picture.format_wire_name, picture.picture) &&
    !(picture.picture.color_space.names === "a_color_space" && handedOnUnchanged.has(picture.picture.color_space.name));

  /** Open a port viewer of the port through `throughDisplayView`, held by `holdIt` before it opens, so a picture it hands at once is told apart. */
  const watchThePort = (throughDisplayView: PortViewerDisplayView | null, holdIt: (watch: PortViewerWatch) => void): void => {
    const watch: PortViewerWatch = { display_view: throughDisplayView, stop: () => undefined };
    holdIt(watch);
    watch.stop = connection.watchPortViewer(
      throughDisplayView === null ? target : { ...target, display_view: throughDisplayView },
      (event) => handleTheEvent(watch, event),
      (because) => handleTheRefusal(watch, because),
    );
  };

  /** Read the port through `throughDisplayView`, the port viewer shown now kept until the new one draws. */
  const switchTo = (throughDisplayView: PortViewerDisplayView | null): void => {
    if (coming !== null && isTheSameDisplayView(coming.display_view, throughDisplayView)) return;
    coming?.stop();
    coming = null;
    if (isTheSameDisplayView(shown.display_view, throughDisplayView)) return;
    watchThePort(throughDisplayView, (watch) => {
      coming = watch;
    });
  };

  const abandonTheComingWatch = (): void => {
    if (coming === null) return;
    if (coming.display_view !== null) hasTheDisplayViewFailed = true;
    coming.stop();
    coming = null;
  };

  const handleTheRefusal = (watch: PortViewerWatch, because: string): void => {
    if (!isWatching) return;
    if (watch === coming) abandonTheComingWatch();
    else if (watch === shown) whenRefused?.(because);
  };

  const handleTheEvent = (watch: PortViewerWatch, event: PortViewerEvent): void => {
    if (!isWatching) {
      closeTheFrameOf(event);
      return;
    }
    if (watch === coming) {
      if (!isAPicture(event)) {
        // A port viewer that ends before it draws gives way; one reopening is the main process waiting a stream out, as the shown one does.
        if (event.kind === "ended") abandonTheComingWatch();
        return;
      }
      shown.stop();
      shown = watch;
      coming = null;
    } else if (watch !== shown) {
      closeTheFrameOf(event);
      return;
    }
    if (!isAPicture(event)) {
      onEvent(event, null);
      return;
    }
    if (watch.display_view === null) {
      portPictureNeedingTheView = needsTheDisplayView(event) ? event.picture : null;
      if (portPictureNeedingTheView === null) switchTo(null);
      else if (displayViewNow !== null && !hasTheDisplayViewFailed) switchTo(displayViewNow);
      onEvent(event, null);
      return;
    }
    if (event.picture.shown_through === "display_view" && portPictureNeedingTheView !== null) {
      onEvent(event, { port_picture: portPictureNeedingTheView, display_view: watch.display_view });
      return;
    }
    if (event.picture.color_space.names === "a_color_space") handedOnUnchanged.add(event.picture.color_space.name);
    switchTo(null);
    onEvent(event, null);
  };

  watchThePort(null, (watch) => {
    shown = watch;
  });
  return {
    changeTheDisplayView: (changedDisplayView) => {
      if (!isWatching || isTheSameDisplayView(displayViewNow, changedDisplayView)) return;
      displayViewNow = changedDisplayView;
      hasTheDisplayViewFailed = false;
      const readsThroughTheView = shown.display_view !== null || (coming !== null && coming.display_view !== null);
      if (changedDisplayView === null) switchTo(null);
      else if (readsThroughTheView || portPictureNeedingTheView !== null) switchTo(changedDisplayView);
    },
    stop: () => {
      isWatching = false;
      shown.stop();
      coming?.stop();
      coming = null;
    },
  };
}
