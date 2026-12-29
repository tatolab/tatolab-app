import { useCallback, useEffect, useRef, useState } from "react";
import { LatestPortViewerPictureDrawnEachAnimationFrame, type PortViewerEvent, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { valueWords } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { CompGraphNode, PortViewerDisplayView } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { setNodeInputValueAction } from "@tatolab/tato-app-view-sdk/pin_model/input_value_actions";
import { useWatchingThroughTheDisplayView } from "../shared/display_view_of_the_project";
import { isAMaterialNode, MATERIAL_INPUTS } from "../shared/material_node";
import { nodeTitle } from "../shared/node_words";
import { liveOutputOfTheCard, NumberLineValues, numberTheMessageCarries, pointsOfTheNumberLine, type CompGraphCardLiveOutput } from "./comp_graph_card_live_output_port";

/** The box a card's number line is drawn in, in its own units; it is drawn as wide as the card. */
const NUMBER_LINE_BOX = { width: 238, height: 32 } as const;

/** What the design system styles a card's live output by once it has something to show. */
const LIVE_OUTPUT_PANEL_CLASS_NAME = "node-graph-card-live-output-panel";

/**
 * What a card draws live of its node while the pointer rests on it or it is the one card selected, or all the time for a Material's lit ball: the latest picture on its
 * output, or a line of a number output's latest values. It reads the output only while it is drawn, and shows nothing until
 * the output has something to show, so a node that sends nothing leaves its card as it was. A picture is shown through
 * `displayView`, as the Node visualizer shows it.
 */
export function CompGraphCardLiveOutputShown({ connection, comp: compId, graphAddress = null, displayView, node }: { connection: TatoAppViewConnection; comp: string; graphAddress?: GraphAddress | null; displayView: PortViewerDisplayView | null; node: CompGraphNode }) {
  const liveOutput = liveOutputOfTheCard(node);
  if (liveOutput === null) return null;
  const outputWords = `${nodeTitle(node.name, node.type)} › ${liveOutput.port}`;
  // A read the runtime ended stays ended, so the card opens a new one each time its node's state changes, as when the project runs again.
  const readKey = node.components.state ?? "";
  if (isAMaterialNode(node)) return <CompGraphCardLitBall key={readKey} connection={connection} comp={compId} graphAddress={graphAddress} displayView={displayView} node={node} liveOutput={liveOutput} outputWords={outputWords} />;
  return liveOutput.draws === "picture" ? (
    <CompGraphCardPicture key={readKey} connection={connection} comp={compId} displayView={displayView} nodeId={node.id} liveOutput={liveOutput} outputWords={outputWords} />
  ) : (
    <CompGraphCardNumberLine key={readKey} connection={connection} comp={compId} nodeId={node.id} liveOutput={liveOutput} outputWords={outputWords} />
  );
}

type LiveOutputProps = { connection: TatoAppViewConnection; comp: string; nodeId: string; liveOutput: CompGraphCardLiveOutput; outputWords: string };
type LivePictureProps = LiveOutputProps & { displayView: PortViewerDisplayView | null };

/**
 * A Material's card: its material on a lit ball, which the node draws only while its `preview` is on. So the card turns it on, live,
 * while it is drawn, and Studio puts it back once the view closes; a `preview` turned on by hand or by a wire is left alone.
 */
function CompGraphCardLitBall({ graphAddress, node, ...picture }: Omit<LivePictureProps, "nodeId"> & { graphAddress: GraphAddress | null; node: CompGraphNode }) {
  const { connection } = picture;
  const isDrawn = node.ports.inputs.find((port) => port.name === MATERIAL_INPUTS.preview)?.value === true;
  const isRunning = (node.components.state ?? null) === "Running";
  const hasTurnedItOn = useRef(false);
  const sendThePreview = useCallback(
    (isOn: true | null) => {
      if (graphAddress === null) return;
      const setting = setNodeInputValueAction({ graph: graphAddress, node_id: node.id, input: MATERIAL_INPUTS.preview, member: null }, isOn);
      void connection.transactInTheProject(graphAddress.project_folder, [setting], { mode: "live", idempotencyKey: null, endsWithTheView: true });
    },
    [connection, graphAddress, node.id],
  );
  useEffect(() => {
    if (isDrawn || !isRunning) return;
    hasTurnedItOn.current = true;
    sendThePreview(true);
  }, [isDrawn, isRunning, sendThePreview]);
  useEffect(
    () => () => {
      if (hasTurnedItOn.current) sendThePreview(null);
      hasTurnedItOn.current = false;
    },
    [sendThePreview],
  );
  return <CompGraphCardPicture {...picture} nodeId={node.id} fillsItsBand />;
}

/** The latest picture on the output, as wide as the card and as high as it comes, or whole within the band a card keeps for it where it `fillsItsBand`. */
function CompGraphCardPicture({ connection, comp: compId, displayView, nodeId, liveOutput, outputWords, fillsItsBand = false }: LivePictureProps & { fillsItsBand?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const watchThePort = useWatchingThroughTheDisplayView(displayView);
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
    const target = { comp: compId, node_id: nodeId, port: liveOutput.port };
    const stopWatching = watchThePort(
      connection,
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
  }, [connection, watchThePort, compId, nodeId, liveOutput.port]);
  return (
    <>
      <div className={`${LIVE_OUTPUT_PANEL_CLASS_NAME} port-preview-surface`} hidden={!isDrawn} data-node-graph-card-live-picture={liveOutput.port}>
        <canvas ref={canvasRef} aria-label={`Live picture of ${outputWords}`} className={`block w-full object-contain ${fillsItsBand ? "h-full" : "h-auto max-h-48"}`} />
      </div>
      {!isDrawn && refusedBecause !== null && <CompGraphCardLiveOutputRefusal because={refusedBecause} />}
    </>
  );
}

function CompGraphCardNumberLine({ connection, comp: compId, nodeId, liveOutput, outputWords }: LiveOutputProps) {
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
    const target = { comp: compId, node_id: nodeId, port: liveOutput.port };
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
  }, [connection, compId, nodeId, liveOutput.port]);
  const latest = values.at(-1);
  if (latest === undefined) return refusedBecause === null ? null : <CompGraphCardLiveOutputRefusal because={refusedBecause} />;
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
 * mends. A read that waits for its node to run, or reopens, says nothing, so a card of a project that is not running stays as it was.
 */
function refusalWordsOf(event: Extract<PortViewerEvent, { kind: "reopening" | "ended" }>): string | null {
  return event.kind === "ended" && event.recovery === "open_the_port_again" ? event.because : null;
}

/** The runtime's words for why a card's output can't be read, in one line under the card. */
function CompGraphCardLiveOutputRefusal({ because }: { because: string }) {
  return (
    <p className={`${LIVE_OUTPUT_PANEL_CLASS_NAME} truncate px-2 py-1.5 text-2xs text-fg-3`} title={because} data-node-graph-card-live-output-refused="">
      {because}
    </p>
  );
}
