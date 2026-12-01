import { useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { liveOutputOfTheCard, NumberLineValues, numberTheMessageCarries, pointsOfTheNumberLine, type StreamGraphCardLiveOutput } from "./stream_graph_card_live_output_port";

/** The box a card's number line is drawn in, in its own units; it stretches to the card's width. */
const NUMBER_LINE_BOX = { width: 238, height: 32 } as const;

/**
 * What a card draws live of its node while the pointer rests on it or it is the one card selected: the latest picture on its
 * output, or a line of a number output's latest values. It reads the output only while it is drawn, and draws nothing until
 * the output has something to show, so a node that sends nothing leaves its card as it was.
 */
export function StreamGraphCardLiveOutputShown({ connection, stream, node }: { connection: TatoAppViewConnection; stream: string; node: StreamGraphNode }) {
  const liveOutput = liveOutputOfTheCard(node);
  if (liveOutput === null) return null;
  return liveOutput.draws === "picture" ? (
    <StreamGraphCardPicture connection={connection} stream={stream} nodeId={node.id} liveOutput={liveOutput} />
  ) : (
    <StreamGraphCardNumberLine connection={connection} stream={stream} nodeId={node.id} liveOutput={liveOutput} />
  );
}

function StreamGraphCardPicture({ connection, stream, nodeId, liveOutput }: { connection: TatoAppViewConnection; stream: string; nodeId: string; liveOutput: StreamGraphCardLiveOutput }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    setIsDrawn(false);
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (_picture, isDrawnNow) => setIsDrawn(isDrawnNow));
    const stopWatching = connection.watchPortViewer({ stream, node_id: nodeId, port: liveOutput.port }, (event: PortViewerEvent) => {
      if (event.kind === "image_frame" || event.kind === "image_pixels") pictureDrawn.drawOnTheNextAnimationFrame(event);
      else if (event.kind !== "message") {
        pictureDrawn.dropTheWaitingPicture();
        setIsDrawn(false);
      }
    });
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, stream, nodeId, liveOutput.port]);
  return (
    <div className={isDrawn ? "border-t border-line p-1.5" : "hidden"} data-node-graph-card-live-picture={liveOutput.port}>
      <canvas ref={canvasRef} aria-label={`Live picture of ${liveOutput.port}`} className="block h-auto max-h-48 w-full rounded-sm bg-black object-contain" />
    </div>
  );
}

function StreamGraphCardNumberLine({ connection, stream, nodeId, liveOutput }: { connection: TatoAppViewConnection; stream: string; nodeId: string; liveOutput: StreamGraphCardLiveOutput }) {
  const [values, setValues] = useState<readonly number[]>([]);
  useEffect(() => {
    setValues([]);
    const line = new NumberLineValues();
    let animationFrameRequested: number | null = null;
    const stopWatching = connection.watchPortViewer({ stream, node_id: nodeId, port: liveOutput.port }, (event: PortViewerEvent) => {
      if (event.kind === "image_frame") event.video_frame.close();
      if (event.kind !== "message") return;
      const value = numberTheMessageCarries(event.reading);
      if (value === null) return;
      line.add(value);
      animationFrameRequested ??= requestAnimationFrame(() => {
        animationFrameRequested = null;
        setValues([...line.values]);
      });
    });
    return () => {
      stopWatching();
      if (animationFrameRequested !== null) cancelAnimationFrame(animationFrameRequested);
    };
  }, [connection, stream, nodeId, liveOutput.port]);
  const latest = values.at(-1);
  if (latest === undefined) return null;
  const points = pointsOfTheNumberLine(values, NUMBER_LINE_BOX.width, NUMBER_LINE_BOX.height);
  return (
    <div className="flex items-center gap-2 border-t border-line px-2 py-1.5" data-node-graph-card-live-number-line={liveOutput.port}>
      <svg viewBox={`0 0 ${NUMBER_LINE_BOX.width} ${NUMBER_LINE_BOX.height}`} preserveAspectRatio="none" className="h-8 min-w-0 flex-1 overflow-visible text-fg-2" role="img" aria-label={`Recent values of ${liveOutput.port}`}>
        <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="shrink-0 text-2xs text-fg-2 tabular-nums" data-node-graph-card-live-number={latest}>
        {formatTheLatestNumber(latest)}
      </span>
    </div>
  );
}

/** The latest value at a line's end: at most three decimals, as few as it needs. */
function formatTheLatestNumber(value: number): string {
  return Number(value.toFixed(3)).toString();
}
