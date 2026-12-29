// A port's pictures as the Node visualizer shows them: a float color picture whose color space is scene-linear or log, such
// as ACEScg, Linear Rec.709 (sRGB) or S-Log3, drawn by the runtime through the project's display and view, as an Output
// transform on the port draws it; every other picture as the node writes it. Only a picture says its color space, so the
// port is read as written first; once a picture needs the view, a second port viewer asks the runtime for the port through
// it, and the first closes once the second draws, so the picture never stops. The first picture of a watch is held back while
// the view opens, so a port is not seen as written for a moment before it is seen through the view. A picture the view hands on unchanged, one
// naming display color or none, takes the port back to as written the same way.

import { isAFourChannelFloatFormat, type PortViewerPicture } from "./port_viewer_pictures.js";
import { displayViewRefusedWords, pictureDescriptionWords, pictureShownThroughWords, type ListColorSpacesToolResult, type PortViewerDisplayView, type PortViewerPictureDescription, type PortViewerTarget } from "./studio_readings.js";
import type { StopWatching, TatoAppViewConnection, WhenStudioRefuses } from "./tato_app_view_connection.js";
import type { PortViewerEvent } from "./view_wire_messages.js";

/** The display view a project's pictures are shown through: `null` where there is none, as for no project, and `not_listed_yet` until the runtime answers which it is. */
export type DisplayViewOfTheProject = PortViewerDisplayView | "not_listed_yet" | null;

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

/**
 * What a picture that needs the display view says of it: drawn through `display_view`, with what the port carries, as the last
 * picture read as written said, since a picture drawn through a view names only the color space the view writes, so a change
 * of the port's color space while it is read through the view shows once it is read as written again; or read as written,
 * because the runtime refused the port through `display_view`, in its own words. A frame already in the display color space the
 * view writes comes through it unchanged and naming that space, which no frame tells apart from one the view drew.
 */
export type PortPictureThroughTheDisplayView =
  | { shown: "through_the_display_view"; port_picture: PortViewerPictureDescription; display_view: PortViewerDisplayView }
  | { shown: "as_written"; display_view: PortViewerDisplayView; display_view_refused_because: string };

/**
 * What a caption says of a picture the port viewer drew, with what it said of the display view: the picture the port carries in
 * words, and how the picture is shown, `null` where it is shown as stored and that needs no word.
 */
export function pictureCaptionWords(
  picture: PortViewerPictureDescription,
  throughTheDisplayView: PortPictureThroughTheDisplayView | null,
): { pictureWords: string; shownThrough: { words: string; meaning: string } | null } {
  if (throughTheDisplayView?.shown === "through_the_display_view") {
    return { pictureWords: pictureDescriptionWords(throughTheDisplayView.port_picture), shownThrough: pictureShownThroughWords(picture, throughTheDisplayView.display_view) };
  }
  if (throughTheDisplayView?.shown === "as_written") {
    return { pictureWords: pictureDescriptionWords(picture), shownThrough: displayViewRefusedWords(throughTheDisplayView.display_view, throughTheDisplayView.display_view_refused_because, picture.shown_through) };
  }
  return { pictureWords: pictureDescriptionWords(picture), shownThrough: pictureShownThroughWords(picture) };
}

/** How long a watch's first picture waits for the display view to draw before it is shown as written, a few times what opening the view takes. */
const LONGEST_WAIT_FOR_THE_DISPLAY_VIEW_MS = 3000;

/** One port viewer of the port: as written, or through `display_view`. */
interface PortViewerWatch {
  display_view: PortViewerDisplayView | null;
  stop: StopWatching;
}

/** A watch of a port's pictures through the project's display view, which follows the display view as it changes. */
export interface PortPicturesWatchedThroughTheDisplayView {
  /** Show the port's pictures that need it through `displayView` from now on, `null` reading every picture as written; `not_listed_yet` keeps the one named before. */
  changeTheDisplayView(displayView: DisplayViewOfTheProject): void;
  stop: StopWatching;
}

function isAPicture(event: PortViewerEvent): event is PortViewerPicture {
  return event.kind === "image_frame" || event.kind === "image_pixels";
}

function closeTheFrameOf(event: PortViewerEvent): void {
  if (event.kind === "image_frame") event.video_frame.close();
}

function isListed(displayView: DisplayViewOfTheProject): displayView is PortViewerDisplayView {
  return displayView !== null && displayView !== "not_listed_yet";
}

function isTheSameDisplayView(first: DisplayViewOfTheProject, second: DisplayViewOfTheProject): boolean {
  return first === second || (isListed(first) && isListed(second) && first.display === second.display && first.view === second.view);
}

/**
 * Each frame or message of `target`'s output port, as `watchPortViewer` hands them, a picture that needs it drawn through
 * `displayView`, `null` reading every picture as written. The first one that needs it waits for the view to be
 * listed and to draw, and is handed on as written once there is no view, or it is refused, ends or takes too long. Each picture that needs the view arrives with what it says of it. A
 * port viewer through the view that ends, or is refused, for a reason a reopening does not wait out, as for a view the setup
 * does not hold, leaves the port as written, saying why, until the display view changes.
 */
export function watchThePortThroughTheDisplayView(
  connection: Pick<TatoAppViewConnection, "watchPortViewer">,
  target: PortViewerTarget,
  displayView: DisplayViewOfTheProject,
  onEvent: (event: PortViewerEvent, throughTheDisplayView: PortPictureThroughTheDisplayView | null) => void,
  whenRefused?: WhenStudioRefuses,
): PortPicturesWatchedThroughTheDisplayView {
  let isWatching = true;
  let displayViewNow = displayView;
  /** What the port carries, as its last picture read as written said, while that picture needs the display view. */
  let portPictureNeedingTheView: PortViewerPictureDescription | null = null;
  /** Why the runtime did not read the port through `displayViewNow`, in its words; `null` while it has not refused. */
  let displayViewRefusedBecause: string | null = null;
  /** The color spaces the display view named now handed on unchanged, which reading as written then shows the same. */
  const handedOnUnchanged = new Set<string>();
  let shown: PortViewerWatch = { display_view: null, stop: () => undefined };
  let coming: PortViewerWatch | null = null;
  let hasHandedAPictureOn = false;
  /** The newest picture read as written, while the watch has shown none and the display view it needs is opening. */
  let heldBack: PortViewerPicture | null = null;
  let waitForTheView: ReturnType<typeof setTimeout> | null = null;

  const dropThePictureHeldBack = (): void => {
    if (waitForTheView !== null) clearTimeout(waitForTheView);
    waitForTheView = null;
    if (heldBack !== null) closeTheFrameOf(heldBack);
    heldBack = null;
  };

  const handThePictureOn = (picture: PortViewerPicture, throughTheDisplayView: PortPictureThroughTheDisplayView | null): void => {
    hasHandedAPictureOn = true;
    dropThePictureHeldBack();
    onEvent(picture, throughTheDisplayView);
  };

  /** Hand `picture`, read as written, on, saying why the display view it needs does not draw it where the runtime refused it. */
  const handThePictureOnAsWritten = (picture: PortViewerPicture): void => {
    const refusedTheView: PortPictureThroughTheDisplayView | null =
      portPictureNeedingTheView !== null && isListed(displayViewNow) && displayViewRefusedBecause !== null
        ? { shown: "as_written", display_view: displayViewNow, display_view_refused_because: displayViewRefusedBecause }
        : null;
    handThePictureOn(picture, refusedTheView);
  };

  const showThePictureHeldBack = (): void => {
    const picture = heldBack;
    heldBack = null;
    if (picture !== null) handThePictureOnAsWritten(picture);
  };

  const holdThePictureBack = (picture: PortViewerPicture): void => {
    if (heldBack !== null) closeTheFrameOf(heldBack);
    heldBack = picture;
    waitForTheView ??= setTimeout(showThePictureHeldBack, LONGEST_WAIT_FOR_THE_DISPLAY_VIEW_MS);
  };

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

  /** Give up reading the port through the display view `watch` reads it through, `because` in the runtime's words, and read it as written. */
  const giveUpTheDisplayViewOf = (watch: PortViewerWatch, because: string): void => {
    // Only the display view named now is said refused; one already replaced says nothing of the one that replaced it.
    if (isTheSameDisplayView(watch.display_view, displayViewNow)) displayViewRefusedBecause = because;
    if (watch === coming) {
      coming.stop();
      coming = null;
      showThePictureHeldBack();
      return;
    }
    // The shown port viewer through the view has ended, so one as written takes its place at once: the one opening already, if any, and a port viewer through the display view named now stays opening.
    watch.stop();
    if (coming !== null && coming.display_view === null) {
      shown = coming;
      coming = null;
      return;
    }
    watchThePort(null, (asWritten) => {
      shown = asWritten;
    });
  };

  const handleTheRefusal = (watch: PortViewerWatch, because: string): void => {
    if (!isWatching) return;
    if (watch.display_view !== null && (watch === coming || watch === shown)) giveUpTheDisplayViewOf(watch, because);
    else if (watch === coming) {
      coming.stop();
      coming = null;
    } else if (watch === shown) whenRefused?.(because);
  };

  const handleTheEvent = (watch: PortViewerWatch, event: PortViewerEvent): void => {
    if (!isWatching) {
      closeTheFrameOf(event);
      return;
    }
    // A port viewer through the view whose port cannot be read through it gives the view up; one reopening, or waiting for its node, is waited out as the port as written is.
    if (watch.display_view !== null && event.kind === "ended" && event.recovery === "open_the_port_again") {
      giveUpTheDisplayViewOf(watch, event.because);
      return;
    }
    if (watch === coming) {
      if (!isAPicture(event)) {
        if (event.kind === "ended") {
          coming.stop();
          coming = null;
          showThePictureHeldBack();
        }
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
      if (event.kind !== "message") dropThePictureHeldBack();
      onEvent(event, null);
      return;
    }
    if (watch.display_view === null) {
      portPictureNeedingTheView = needsTheDisplayView(event) ? event.picture : null;
      if (portPictureNeedingTheView === null) switchTo(null);
      else if (isListed(displayViewNow) && displayViewRefusedBecause === null) switchTo(displayViewNow);
      const waitsForTheView = displayViewNow === "not_listed_yet" ? portPictureNeedingTheView !== null : coming !== null && coming.display_view !== null;
      if (!hasHandedAPictureOn && waitsForTheView) holdThePictureBack(event);
      else handThePictureOnAsWritten(event);
      return;
    }
    if (event.picture.shown_through === "display_view" && portPictureNeedingTheView !== null) {
      handThePictureOn(event, { shown: "through_the_display_view", port_picture: portPictureNeedingTheView, display_view: watch.display_view });
      return;
    }
    if (event.picture.color_space.names === "a_color_space") handedOnUnchanged.add(event.picture.color_space.name);
    switchTo(null);
    handThePictureOn(event, null);
  };

  watchThePort(null, (watch) => {
    shown = watch;
  });
  return {
    changeTheDisplayView: (changedDisplayView) => {
      if (!isWatching || isTheSameDisplayView(displayViewNow, changedDisplayView)) return;
      if (changedDisplayView === "not_listed_yet" && displayViewNow !== null) return;
      displayViewNow = changedDisplayView;
      displayViewRefusedBecause = null;
      handedOnUnchanged.clear();
      const readsThroughTheView = shown.display_view !== null || (coming !== null && coming.display_view !== null);
      if (!isListed(changedDisplayView)) {
        switchTo(null);
        if (changedDisplayView === null) showThePictureHeldBack();
      } else if (readsThroughTheView || portPictureNeedingTheView !== null) switchTo(changedDisplayView);
    },
    stop: () => {
      isWatching = false;
      dropThePictureHeldBack();
      shown.stop();
      coming?.stop();
      coming = null;
    },
  };
}
