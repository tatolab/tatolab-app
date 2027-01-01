import { LatestPortViewerPictureDrawnEachAnimationFrame, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { useEffect, useRef, useState, type RefObject } from "react";

/** The pictures of the output `port` of the node `nodeId`, drawn live on the canvas `canvasRef` holds, the latest each animation frame. */
export function useThePictureOfAPort(connection: TatoAppViewConnection, compId: string, nodeId: string, port: string): { canvasRef: RefObject<HTMLCanvasElement | null>; hasAPicture: boolean; ended: string | null } {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasAPicture, setHasAPicture] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    setHasAPicture(false);
    setEnded(null);
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (_picture, isDrawn) => setHasAPicture(isDrawn));
    const endedBecause = (because: string) => {
      pictureDrawn.dropTheWaitingPicture();
      // The last picture is the node's from before it stopped, so it is not shown as if it were live.
      setHasAPicture(false);
      setEnded(because);
    };
    const stopWatching = connection.watchPortViewer(
      { comp: compId, node_id: nodeId, port },
      (event) => {
        if (event.kind === "image_frame" || event.kind === "image_pixels") pictureDrawn.drawOnTheNextAnimationFrame(event);
        else if (event.kind === "ended") endedBecause(event.because);
      },
      endedBecause,
    );
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, compId, nodeId, port]);
  return { canvasRef, hasAPicture, ended };
}
