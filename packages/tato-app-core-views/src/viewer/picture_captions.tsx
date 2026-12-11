import { pictureDescriptionWords, pictureShownThroughWords } from "@tatolab/tato-app-view-sdk";
import { PictureCaption } from "@tatolab/tato-app-view-sdk/design_system/picture_caption";
import type { PortViewerPictureDescription } from "@tatolab/tato-app-view-sdk/studio_readings";

/**
 * What the Node visualizer says of a picture it shows, at its bottom-left corner: its colour space and bit depth, with what its port
 * states of its stream, and how the picture is shown when not as stored.
 */
export function PictureCaptions({ picture, streamFactsWords = "" }: { picture: PortViewerPictureDescription; streamFactsWords?: string }) {
  const pictureWords = pictureDescriptionWords(picture);
  const shownThrough = pictureShownThroughWords(picture);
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
