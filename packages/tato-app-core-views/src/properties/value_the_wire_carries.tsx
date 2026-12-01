import { useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { valueWords } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { PortViewerTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { numberTheMessageCarries } from "../stream_graph/stream_graph_card_live_output_port";

/** How a wired input's row shows what its wire carries: a Texture as a small picture, a Float or an Integer as its latest value; `null` for any other type, whose row shows only where its wire comes from. */
export function howTheRowShowsTheWire(pinType: PinType | null): "picture" | "number" | null {
  if (pinType?.type === "texture") return "picture";
  if (pinType?.type === "float" || pinType?.type === "integer") return "number";
  return null;
}

/**
 * What the wire into an input carries, read off the output `source` feeds it from, as the input's row in Properties shows it: the
 * latest picture, small, or the latest number in words. It reads the output only while the row is drawn, and shows nothing until
 * the output sends, so the row of a stream that is not playing shows only where its wire comes from.
 */
export function ValueTheWireCarries({ connection, source, pinType, inputName }: { connection: TatoAppViewConnection; source: PortViewerTarget; pinType: PinType | null; inputName: string }) {
  const shows = howTheRowShowsTheWire(pinType);
  if (shows === null) return null;
  return shows === "picture" ? (
    <PictureTheWireCarries connection={connection} source={source} inputName={inputName} />
  ) : (
    <NumberTheWireCarries connection={connection} source={source} pinType={pinType} inputName={inputName} />
  );
}

type WireProps = { connection: TatoAppViewConnection; source: PortViewerTarget; inputName: string };

function PictureTheWireCarries({ connection, source, inputName }: WireProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  const { stream, node_id: nodeId, port } = source;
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
      { stream, node_id: nodeId, port },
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
  }, [connection, stream, nodeId, port]);
  return (
    <span className="port-preview-surface flex h-5 w-[34px] shrink-0 overflow-hidden rounded-[3px]" hidden={!isDrawn} data-properties-input-wire-picture={inputName}>
      <canvas ref={canvasRef} aria-label={`What the wire into ${inputName} carries`} className="block h-full w-full object-cover" />
    </span>
  );
}

function NumberTheWireCarries({ connection, source, pinType, inputName }: WireProps & { pinType: PinType | null }) {
  const [latest, setLatest] = useState<number | null>(null);
  const { stream, node_id: nodeId, port } = source;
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
      { stream, node_id: nodeId, port },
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
  }, [connection, stream, nodeId, port]);
  if (latest === null) return null;
  const words = valueWords(pinType, latest) ?? String(latest);
  return (
    <span className="shrink-0 font-mono text-xs text-fg-2 tabular-nums" data-properties-input-wire-number={inputName}>
      {words}
    </span>
  );
}
