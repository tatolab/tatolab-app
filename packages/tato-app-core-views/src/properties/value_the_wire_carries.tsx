import { useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { valueWords } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { PortViewerTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { numberTheMessageCarries } from "../comp_graph/comp_graph_card_live_output_port";

/** How a wired input's row shows what its wire carries: a Texture as a small picture, a Float or an Integer as its latest value; `null` for any other type, whose row shows only where its wire comes from. */
export function howTheRowShowsTheWire(pinType: PinType | null): "picture" | "number" | null {
  if (pinType?.type === "texture") return "picture";
  if (pinType?.type === "float" || pinType?.type === "integer") return "number";
  return null;
}

/**
 * What a wire carries, read off the output `source` at its start, as the row in Properties of either end of it shows it: the
 * latest picture, small, or the latest number in words. It reads the output only while the row is drawn, and shows nothing until
 * the output sends, so the row of a project that is not running shows only where its wire comes from.
 */
export function ValueTheWireCarries({ connection, source, pinType, portName }: { connection: TatoAppViewConnection; source: PortViewerTarget; pinType: PinType | null; portName: string }) {
  const shows = howTheRowShowsTheWire(pinType);
  if (shows === null) return null;
  return shows === "picture" ? (
    <PictureTheWireCarries connection={connection} source={source} portName={portName} />
  ) : (
    <NumberTheWireCarries connection={connection} source={source} pinType={pinType} portName={portName} />
  );
}

type WireProps = { connection: TatoAppViewConnection; source: PortViewerTarget; portName: string };

function PictureTheWireCarries({ connection, source, portName }: WireProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  const { comp: compId, node_id: nodeId, port } = source;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    setIsDrawn(false);
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (_picture, isDrawnNow) => setIsDrawn(isDrawnNow));
    const showNoPicture = () => {
      pictureDrawn.dropTheWaitingPicture();
      setIsDrawn(false);
    };
    const stopWatching = connection.watchPortViewer(
      { comp: compId, node_id: nodeId, port },
      (event: PortViewerEvent) => {
        if (event.kind === "image_frame" || event.kind === "image_pixels") pictureDrawn.drawOnTheNextAnimationFrame(event);
        else if (event.kind !== "message") showNoPicture();
      },
      showNoPicture,
    );
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, compId, nodeId, port]);
  return (
    <span className="port-preview-surface flex h-5 w-[34px] shrink-0 overflow-hidden rounded-[3px]" hidden={!isDrawn} data-properties-input-wire-picture={portName}>
      <canvas ref={canvasRef} aria-label={`What the wire at ${portName} carries`} className="block h-full w-full object-cover" />
    </span>
  );
}

/** The latest number the output `source` sent since it was first watched, at most once an animation frame; `null` until it sends one, and once it ends. */
export function useLatestNumberSentBy(connection: TatoAppViewConnection, source: PortViewerTarget): number | null {
  const [latest, setLatest] = useState<number | null>(null);
  const { comp: compId, node_id: nodeId, port } = source;
  useEffect(() => {
    setLatest(null);
    let latestRead: number | null = null;
    let animationFrameRequested: number | null = null;
    const stopDrawing = () => {
      if (animationFrameRequested !== null) cancelAnimationFrame(animationFrameRequested);
      animationFrameRequested = null;
    };
    // A value read before the read reopens or ends is no longer live, so it goes until the output sends again.
    const showNoValue = () => {
      stopDrawing();
      setLatest(null);
    };
    const stopWatching = connection.watchPortViewer(
      { comp: compId, node_id: nodeId, port },
      (event: PortViewerEvent) => {
        if (event.kind === "image_frame") event.video_frame.close();
        if (event.kind === "reopening" || event.kind === "ended") return showNoValue();
        if (event.kind !== "message") return;
        latestRead = numberTheMessageCarries(event.reading);
        if (latestRead === null) return;
        animationFrameRequested ??= requestAnimationFrame(() => {
          animationFrameRequested = null;
          setLatest(latestRead);
        });
      },
      showNoValue,
    );
    return () => {
      stopWatching();
      stopDrawing();
    };
  }, [connection, compId, nodeId, port]);
  return latest;
}

function NumberTheWireCarries({ connection, source, pinType, portName }: WireProps & { pinType: PinType | null }) {
  const latest = useLatestNumberSentBy(connection, source);
  if (latest === null) return null;
  const words = valueWords(pinType, latest) ?? String(latest);
  return (
    <span className="shrink-0 font-mono text-xs text-fg-2 tabular-nums" data-properties-input-wire-number={portName}>
      {words}
    </span>
  );
}
