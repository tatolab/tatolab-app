import { pictureCaptionWords, type PortPictureThroughTheDisplayView } from "@tatolab/tato-app-view-sdk";
import { PictureCaption } from "@tatolab/tato-app-view-sdk/design_system/picture_caption";
import type { PortViewerPictureDescription } from "@tatolab/tato-app-view-sdk/studio_readings";

const COPIED_THROUGH_THE_CPU_MEANING =
  "Studio copies each of this port's pictures through the computer's memory to show it, so a large one may move less smoothly here. What the node writes is not slowed.";

/**
 * What the Node visualizer says of a picture it shows, at its bottom-left corner: its color space and bit depth, with what its port
 * states of its project, and how the picture is shown when not as stored. A picture drawn through the display view says what the
 * port carries, and the display and view it is shown through; one the runtime would not show through it says so, in its words. A
 * picture that came as its pixels says it was copied through the CPU.
 */
export function PictureCaptions({
  picture,
  isCopiedThroughTheCpu,
  throughTheDisplayView = null,
  streamFactsWords = "",
}: {
  picture: PortViewerPictureDescription;
  isCopiedThroughTheCpu: boolean;
  throughTheDisplayView?: PortPictureThroughTheDisplayView | null;
  streamFactsWords?: string;
}) {
  const { pictureWords, shownThrough } = pictureCaptionWords(picture, throughTheDisplayView);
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
      {isCopiedThroughTheCpu && (
        <PictureCaption className="max-w-full" meaning={COPIED_THROUGH_THE_CPU_MEANING} data-viewer-picture-copied-through-the-cpu="">
          Copied through the CPU
        </PictureCaption>
      )}
    </div>
  );
}
