import { useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { valueWords } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { PortViewerDisplayView, PortViewerMessageReading, PortViewerTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { numberTheMessageCarries } from "../comp_graph/comp_graph_card_live_output_port";
import { useWatchingThroughTheDisplayView } from "../shared/display_view_of_the_project";
import { countWords } from "../shared/instances_node";

/** How a wired input's row shows what its wire carries: a Texture as a small picture, a Float or an Integer as its latest value, a List as how many items it holds; `null` for any other type, whose row shows only where its wire comes from. */
export function howTheRowShowsTheWire(pinType: PinType | null): "picture" | "number" | "item_count" | null {
  if (pinType?.type === "texture") return "picture";
  if (pinType?.type === "float" || pinType?.type === "integer") return "number";
  if (pinType?.type === "list_of") return "item_count";
  return null;
}

/**
 * What a wire carries, read off the output `source` at its start, as the row in Properties of either end of it shows it: the
 * latest picture, small and through `displayView` as the Node visualizer shows it, the latest number in words, or how many items the latest list holds with `drivenByWords`, which say where
 * they come from, under it. It reads the output only while the row is drawn, and shows nothing until
 * the output sends, so the row of a project that is not running shows only where its wire comes from.
 */
export function ValueTheWireCarries({ connection, displayView, source, pinType, portName, drivenByWords }: { connection: TatoAppViewConnection; displayView: PortViewerDisplayView | null; source: PortViewerTarget; pinType: PinType | null; portName: string; drivenByWords?: string }) {
  const shows = howTheRowShowsTheWire(pinType);
  if (shows === null) return null;
  if (shows === "picture") return <PictureTheWireCarries connection={connection} displayView={displayView} source={source} portName={portName} />;
  if (shows === "item_count") return <ItemCountTheWireCarries connection={connection} source={source} portName={portName} drivenByWords={drivenByWords} />;
  return <NumberTheWireCarries connection={connection} source={source} pinType={pinType} portName={portName} />;
}

type WireProps = { connection: TatoAppViewConnection; source: PortViewerTarget; portName: string };

function PictureTheWireCarries({ connection, displayView, source, portName }: WireProps & { displayView: PortViewerDisplayView | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const watchThePort = useWatchingThroughTheDisplayView(displayView);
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
    const stopWatching = watchThePort(
      connection,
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
  }, [connection, watchThePort, compId, nodeId, port]);
  return (
    <span className="port-preview-surface flex h-5 w-[34px] shrink-0 overflow-hidden rounded-[3px]" hidden={!isDrawn} data-properties-input-wire-picture={portName}>
      <canvas ref={canvasRef} aria-label={`What the wire at ${portName} carries`} className="block h-full w-full object-cover" />
    </span>
  );
}

/** How many items the List a message carries holds: a List of numbers or of values of parts comes as an array, and one of anything else as a record; `null` for a message carrying no List. */
export function itemCountTheMessageCarries(reading: PortViewerMessageReading): number | null {
  if (reading.message === "array_frame") return reading.attributes[0]?.shape[0] ?? null;
  if (reading.message !== "records_message" || typeof reading.record !== "object" || reading.record === null || Array.isArray(reading.record)) return null;
  const items = reading.record["value"];
  return Array.isArray(items) ? items.length : null;
}

/** The latest number the output `source` sent since it was first watched, as `useLatestNumberReadOf` reads it. */
export function useLatestNumberSentBy(connection: TatoAppViewConnection, source: PortViewerTarget): number | null {
  return useLatestNumberReadOf(connection, source, numberTheMessageCarries);
}

/** The number `numberOf`, one function for good, reads of the latest message the output `source` sent since it was first watched, at most once an animation frame; `null` until it reads one, and once the output ends. */
function useLatestNumberReadOf(connection: TatoAppViewConnection, source: PortViewerTarget, numberOf: (reading: PortViewerMessageReading) => number | null): number | null {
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
        latestRead = numberOf(event.reading);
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
  }, [connection, compId, nodeId, port, numberOf]);
  return latest;
}

function ItemCountTheWireCarries({ connection, source, portName, drivenByWords }: WireProps & { drivenByWords: string | undefined }) {
  const count = useLatestNumberReadOf(connection, source, itemCountTheMessageCarries);
  return (
    <span className="flex min-w-0 flex-col gap-0.5 py-1 text-xs">
      {count !== null && (
        <span className="text-fg-2 tabular-nums" data-properties-input-wire-item-count={portName}>
          {`${countWords(count)} ${count === 1 ? "item" : "items"}`}
        </span>
      )}
      {drivenByWords !== undefined && <span className="min-w-0 break-words text-fg-3">{drivenByWords}</span>}
    </span>
  );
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
