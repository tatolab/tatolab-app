import { displayViewRefusedWords, pictureDescriptionWords, pictureShownThroughWords, type PortPictureThroughTheDisplayView } from "@tatolab/tato-app-view-sdk";
import { PictureCaption } from "@tatolab/tato-app-view-sdk/design_system/picture_caption";
import type { PortViewerPictureDescription } from "@tatolab/tato-app-view-sdk/studio_readings";

/**
 * What the Node visualizer says of a picture it shows, at its bottom-left corner: its color space and bit depth, with what its port
 * states of its stream, and how the picture is shown when not as stored. A picture drawn through the display view says what the
 * port carries, and the display and view it is shown through; one the runtime would not show through it says so, in its words.
 */
export function PictureCaptions({
  picture,
  throughTheDisplayView = null,
  streamFactsWords = "",
}: {
  picture: PortViewerPictureDescription;
  throughTheDisplayView?: PortPictureThroughTheDisplayView | null;
  streamFactsWords?: string;
}) {
  const isDrawnThroughTheView = throughTheDisplayView?.shown === "through_the_display_view";
  const pictureWords = pictureDescriptionWords(isDrawnThroughTheView ? throughTheDisplayView.port_picture : picture);
  const shownThrough =
    throughTheDisplayView?.shown === "as_written"
      ? displayViewRefusedWords(throughTheDisplayView.display_view, throughTheDisplayView.display_view_refused_because, picture.shown_through)
      : pictureShownThroughWords(picture, throughTheDisplayView?.display_view);
  return (
    <div
      className="pointer-events-none absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-1rem)] flex-col items-start gap-0.5"
      data-viewer-picture-caption=""
      data-viewer-stream-facts={streamFactsWords === "" ? undefined : streamFactsWords}
    >
      <PictureCaption className="max-w-full" data-viewer-picture-description={pictureWords}>
        {[pictureWords, ...(streamFactsWords === "" ? [] : [streamFactsWords])].join(" · ")}
      </PictureCaption>
      {shownThrough !== null && (
        <PictureCaption className="max-w-full" meaning={shownThrough.meaning} data-viewer-picture-shown-through={picture.shown_through}>
          {shownThrough.words}
        </PictureCaption>
      )}
    </div>
  );
}
