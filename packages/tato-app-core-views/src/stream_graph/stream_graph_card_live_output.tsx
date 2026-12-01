import { useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { valueWords } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { liveOutputOfTheCard, NumberLineValues, numberTheMessageCarries, pointsOfTheNumberLine, type StreamGraphCardLiveOutput } from "./stream_graph_card_live_output_port";

/** The box a card's number line is drawn in, in its own units; it is drawn as wide as the card. */
const NUMBER_LINE_BOX = { width: 238, height: 32 } as const;

/** What the design system styles a card's live output by once it has something to show. */
const LIVE_OUTPUT_PANEL_CLASS_NAME = "node-graph-card-live-output-panel";

/**
 * What a card draws live of its node while the pointer rests on it or it is the one card selected: the latest picture on its
 * output, or a line of a number output's latest values. It reads the output only while it is drawn, and shows nothing until
 * the output has something to show, so a node that sends nothing leaves its card as it was.
 */
export function StreamGraphCardLiveOutputShown({ connection, stream, node }: { connection: TatoAppViewConnection; stream: string; node: StreamGraphNode }) {
  const liveOutput = liveOutputOfTheCard(node);
  if (liveOutput === null) return null;
  const outputWords = `${nodeTitle(node.name, node.type)} › ${liveOutput.port}`;
  // A read the runtime ended stays ended, so the card opens a new one each time its node's state changes, as when the stream plays again.
  const readKey = node.components.state ?? "";
  return liveOutput.draws === "picture" ? (
    <StreamGraphCardPicture key={readKey} connection={connection} stream={stream} nodeId={node.id} liveOutput={liveOutput} outputWords={outputWords} />
  ) : (
    <StreamGraphCardNumberLine key={readKey} connection={connection} stream={stream} nodeId={node.id} liveOutput={liveOutput} outputWords={outputWords} />
  );
}

type LiveOutputProps = { connection: TatoAppViewConnection; stream: string; nodeId: string; liveOutput: StreamGraphCardLiveOutput; outputWords: string };

function StreamGraphCardPicture({ connection, stream, nodeId, liveOutput, outputWords }: LiveOutputProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  const [refusedBecause, setRefusedBecause] = useState<string | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    setIsDrawn(false);
    setRefusedBecause(null);
    const pictureDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (_picture, isDrawnNow) => setIsDrawn(isDrawnNow));
    const showNoPicture = (because: string | null) => {
      pictureDrawn.dropTheWaitingPicture();
      setIsDrawn(false);
      setRefusedBecause(because);
    };
    const target = { stream, node_id: nodeId, port: liveOutput.port };
    const stopWatching = connection.watchPortViewer(
      target,
      (event: PortViewerEvent) => {
        if (event.kind === "image_frame" || event.kind === "image_pixels") {
          setRefusedBecause(null);
          pictureDrawn.drawOnTheNextAnimationFrame(event);
        } else if (event.kind !== "message") showNoPicture(refusalWordsOf(event));
      },
      showNoPicture,
    );
    return () => {
      stopWatching();
      pictureDrawn.dropTheWaitingPicture();
    };
  }, [connection, stream, nodeId, liveOutput.port]);
  return (
    <>
      <div className={`${LIVE_OUTPUT_PANEL_CLASS_NAME} port-preview-surface`} hidden={!isDrawn} data-node-graph-card-live-picture={liveOutput.port}>
        <canvas ref={canvasRef} aria-label={`Live picture of ${outputWords}`} className="block h-auto max-h-48 w-full object-contain" />
      </div>
      {!isDrawn && refusedBecause !== null && <StreamGraphCardLiveOutputRefusal because={refusedBecause} />}
    </>
  );
}

function StreamGraphCardNumberLine({ connection, stream, nodeId, liveOutput, outputWords }: LiveOutputProps) {
  const [values, setValues] = useState<readonly number[]>([]);
  const [refusedBecause, setRefusedBecause] = useState<string | null>(null);
  useEffect(() => {
    setValues([]);
    setRefusedBecause(null);
    let line = new NumberLineValues();
    let animationFrameRequested: number | null = null;
    const stopDrawing = () => {
      if (animationFrameRequested !== null) cancelAnimationFrame(animationFrameRequested);
      animationFrameRequested = null;
    };
    // The values drawn so far are no longer live once the read reopens or ends, so the line goes until the output sends again.
    const showNoLine = (because: string | null) => {
      stopDrawing();
      line = new NumberLineValues();
      setValues([]);
      setRefusedBecause(because);
    };
    const target = { stream, node_id: nodeId, port: liveOutput.port };
    const stopWatching = connection.watchPortViewer(
      target,
      (event: PortViewerEvent) => {
        if (event.kind === "image_frame") event.video_frame.close();
        if (event.kind === "reopening" || event.kind === "ended") return showNoLine(refusalWordsOf(event));
        if (event.kind !== "message") return;
        const value = numberTheMessageCarries(event.reading);
        if (value === null) return;
        line.add(value);
        animationFrameRequested ??= requestAnimationFrame(() => {
          animationFrameRequested = null;
          setRefusedBecause(null);
          setValues([...line.values]);
        });
      },
      showNoLine,
    );
    return () => {
      stopWatching();
      stopDrawing();
    };
  }, [connection, stream, nodeId, liveOutput.port]);
  const latest = values.at(-1);
  if (latest === undefined) return refusedBecause === null ? null : <StreamGraphCardLiveOutputRefusal because={refusedBecause} />;
  const points = pointsOfTheNumberLine(values, NUMBER_LINE_BOX.width, NUMBER_LINE_BOX.height);
  const latestWords = valueWords(liveOutput.pin_type, latest) ?? String(latest);
  return (
    <div className={`${LIVE_OUTPUT_PANEL_CLASS_NAME} flex items-center gap-2 px-2 py-1.5`} data-node-graph-card-live-number-line={liveOutput.port}>
      <svg viewBox={`0 0 ${NUMBER_LINE_BOX.width} ${NUMBER_LINE_BOX.height}`} preserveAspectRatio="none" className="h-8 w-0 min-w-0 flex-1 overflow-visible text-fg-2" role="img" aria-label={`Recent values of ${outputWords}`}>
        <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="shrink-0 text-2xs text-fg-2 tabular-nums" data-node-graph-card-live-number={latestWords}>
        {latestWords}
      </span>
    </div>
  );
}

/**
 * Why a read shows nothing, where the card says so: a read the runtime refused or ended for good, which only opening it again
 * mends. A read that waits for its node to run, or reopens, says nothing, so a card of a stream that is not playing stays as it was.
 */
function refusalWordsOf(event: Extract<PortViewerEvent, { kind: "reopening" | "ended" }>): string | null {
  return event.kind === "ended" && event.recovery === "open_the_port_again" ? event.because : null;
}

/** The runtime's words for why a card's output can't be read, in one line under the card. */
function StreamGraphCardLiveOutputRefusal({ because }: { because: string }) {
  return (
    <p className={`${LIVE_OUTPUT_PANEL_CLASS_NAME} truncate px-2 py-1.5 text-2xs text-fg-3`} title={because} data-node-graph-card-live-output-refused="">
      {because}
    </p>
  );
}
