import { cn } from "cn";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { PictureCaption } from "@tatolab/tato-app-view-sdk/design_system/picture_caption";
import {
  LatestPortViewerPictureDrawnEachAnimationFrame,
  watchThePortThroughTheDisplayView,
  type PortPictureThroughTheDisplayView,
  type PortPicturesWatchedThroughTheDisplayView,
  type PortViewerEvent,
  type TatoAppViewConnection,
} from "@tatolab/tato-app-view-sdk";
import { SegmentedChoiceControl } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import type { PortViewerDisplayView, PortViewerPictureDescription, StreamGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { PictureCaptions } from "./picture_captions";
import { nodeVisualizerPortKey, type NodeVisualizerComparedInput, type NodeVisualizerPortAddress } from "./node_visualizer_subject";

/** Where the wipe starts, as a share of the picture's width the input covers from its left edge. */
const WIPE_STARTS_AT = 0.5;

/** How far one press of an arrow key moves the wipe, as a share of the picture's width. */
const WIPE_STEP = 0.05;

/** What the comparison shows: the input's picture alone, the input's beside the played one across the wipe, or the played one alone. */
type ComparisonShown = "before" | "wipe" | "after";

/** The comparison's choices, as its segmented control offers them. */
const COMPARISON_SHOWN_CHOICES: readonly { choice: ComparisonShown; label: string }[] = [
  { choice: "before", label: "Before" },
  { choice: "wipe", label: "Wipe" },
  { choice: "after", label: "After" },
];

/** Holds `share` between the left edge, 0, and the right edge, 1. */
const withinThePicture = (share: number): number => Math.min(1, Math.max(0, share));

/** `share` of the picture's width as a CSS percentage, to a hundredth of a percent. */
const percentOf = (share: number): string => `${Math.round(share * 10_000) / 100}%`;

/** A node's title as the graph names it, or the name a port address carries once the graph no longer has the node. */
function titleOfTheNodeOf(graph: StreamGraph, address: NodeVisualizerPortAddress): string {
  const node = graph.nodes.find((graphNode) => graphNode.id === address.node_id);
  return node === undefined ? address.node_name : nodeTitle(node.name, node.type);
}

/**
 * The played picture compared with the picture reaching one of the played node's inputs: the input's picture covers the
 * played one from the left edge up to a wipe the person drags, so what the node changes shows on either side of it. A
 * segmented control shows instead the same picture before the node, the input's alone, or after it, the played one alone,
 * and with several inputs a picture reaches, another chooses the one compared. The comparison shows only once both
 * pictures are drawn; until then the played port shows as it would alone.
 */
export function NodeVisualizerComparison({
  connection,
  stream,
  graph,
  played,
  comparedInputs,
  displayView,
  renderThePlayedPicture,
}: {
  connection: TatoAppViewConnection;
  stream: string;
  graph: StreamGraph;
  played: NodeVisualizerPortAddress;
  comparedInputs: readonly NodeVisualizerComparedInput[];
  /** The project's display view, which a scene-linear or log picture is shown through on either side; `null` while it is not listed. */
  displayView: PortViewerDisplayView | null;
  /** The played port's own view, told each time it starts or stops showing a picture, and whether the picture before the node covers it whole. */
  renderThePlayedPicture: (onIsAPictureChanged: (isAPicture: boolean) => void, isCoveredWhole: boolean) => ReactNode;
}) {
  const [chosenInput, setChosenInput] = useState<string | null>(null);
  const compared = comparedInputs.find((comparedInput) => comparedInput.input === chosenInput) ?? comparedInputs[0];
  const [isThePlayedPortAPicture, setIsThePlayedPortAPicture] = useState(false);
  const [isTheInputDrawn, setIsTheInputDrawn] = useState(false);
  const [wipeAt, setWipeAt] = useState(WIPE_STARTS_AT);
  const [shown, setShown] = useState<ComparisonShown>("wipe");
  const isComparing = compared !== undefined && isThePlayedPortAPicture && isTheInputDrawn;
  const inputTitle = compared === undefined ? "" : titleOfTheNodeOf(graph, compared.source);
  const playedTitle = titleOfTheNodeOf(graph, played);
  const inputCanvasRef = useRef<HTMLCanvasElement>(null);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {compared !== undefined && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line px-3 py-1.5" data-viewer-comparison-choices="">
          <SegmentedChoiceControl
            label="Before and after"
            choices={COMPARISON_SHOWN_CHOICES.map((comparisonChoice) => (isComparing ? comparisonChoice : { ...comparisonChoice, unavailableBecause: "Shows once both pictures are drawn." }))}
            chosen={shown}
            onChosen={setShown}
            dataAttributeOfEachSegment="data-viewer-comparison-shown"
          />
          {comparedInputs.length > 1 && (
            <SegmentedChoiceControl
              label="Input compared"
              choices={comparedInputs.map((comparedInput) => ({ choice: comparedInput.input, label: comparedInput.input }))}
              chosen={compared.input}
              onChosen={setChosenInput}
              dataAttributeOfEachSegment="data-viewer-compared-input"
            />
          )}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {renderThePlayedPicture(setIsThePlayedPortAPicture, isComparing && shown === "before")}
        {compared !== undefined && (
          <ComparedInputPicture
            key={nodeVisualizerPortKey(compared.source)}
            connection={connection}
            stream={stream}
            source={compared.source}
            sourceWords={`${inputTitle} › ${compared.source.port}`}
            canvasRef={inputCanvasRef}
            isShown={isComparing && shown !== "after"}
            isShownWhole={isComparing && shown === "before"}
            wipeAt={shown === "before" ? 1 : wipeAt}
            onIsDrawnChanged={setIsTheInputDrawn}
            displayView={displayView}
          />
        )}
        {isComparing && shown !== "after" && <ComparedSideCaption side="in" title={inputTitle} />}
        {isComparing && shown !== "before" && <ComparedSideCaption side="out" title={playedTitle} />}
        {isComparing && shown === "wipe" && <ComparisonWipe pictureRef={inputCanvasRef} wipeAt={wipeAt} onWipeMoved={setWipeAt} inputTitle={inputTitle} playedTitle={playedTitle} />}
      </div>
    </div>
  );
}

/** The picture reaching the compared input, read from the output wired into it, drawn over the played picture from its left edge up to the wipe. */
function ComparedInputPicture({
  connection,
  stream,
  source,
  sourceWords,
  canvasRef,
  isShown,
  isShownWhole,
  wipeAt,
  onIsDrawnChanged,
  displayView,
}: {
  connection: TatoAppViewConnection;
  stream: string;
  source: NodeVisualizerPortAddress;
  sourceWords: string;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  isShown: boolean;
  /** Whether it covers the played picture whole, when it says what picture it is in the played one's place. */
  isShownWhole: boolean;
  wipeAt: number;
  onIsDrawnChanged: (isDrawn: boolean) => void;
  displayView: PortViewerDisplayView | null;
}) {
  const { node_id, port } = source;
  const [described, setDescribed] = useState<{ picture: PortViewerPictureDescription; through_the_display_view: PortPictureThroughTheDisplayView | null } | null>(null);
  const watchRef = useRef<PortPicturesWatchedThroughTheDisplayView | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    onIsDrawnChanged(false);
    let pictureAspect = "";
    // Sized by its picture's aspect as the played picture is, so the two fit the same box alike and line up.
    let describedKey = "";
    // The drawer draws the latest picture handed to it, so what the latest said of the display view is the drawn one's.
    let latestThroughTheDisplayView: PortPictureThroughTheDisplayView | null = null;
    const picturesDrawn = new LatestPortViewerPictureDrawnEachAnimationFrame(canvas, (picture, isDrawn) => {
      const drawnAspect = canvas.height > 0 ? String(canvas.width / canvas.height) : "";
      if (isDrawn && drawnAspect !== pictureAspect) {
        pictureAspect = drawnAspect;
        canvas.style.setProperty("--port-preview-picture-aspect", drawnAspect);
      }
      // A port's pictures keep one color space frame after frame, so what is said of them changes only when that does.
      const shownKey = isDrawn ? JSON.stringify([picture.picture, latestThroughTheDisplayView]) : "";
      if (shownKey !== describedKey) {
        describedKey = shownKey;
        setDescribed(isDrawn ? { picture: picture.picture, through_the_display_view: latestThroughTheDisplayView } : null);
      }
      onIsDrawnChanged(isDrawn);
    });
    const showNoPicture = () => {
      picturesDrawn.dropTheWaitingPicture();
      onIsDrawnChanged(false);
    };
    const watch = watchThePortThroughTheDisplayView(
      connection,
      { stream, node_id, port },
      null,
      (event: PortViewerEvent, throughTheDisplayView) => {
        if (event.kind === "image_frame" || event.kind === "image_pixels") {
          latestThroughTheDisplayView = throughTheDisplayView;
          picturesDrawn.drawOnTheNextAnimationFrame(event);
        } else if (event.kind !== "message") showNoPicture();
      },
      showNoPicture,
    );
    watchRef.current = watch;
    return () => {
      watchRef.current = null;
      watch.stop();
      picturesDrawn.dropTheWaitingPicture();
      onIsDrawnChanged(false);
    };
  }, [connection, stream, node_id, port, canvasRef, onIsDrawnChanged]);
  // Declared after the watch, so it names the display view to each watch as it starts, and again as the display view changes.
  useEffect(() => watchRef.current?.changeTheDisplayView(displayView), [displayView, connection, stream, node_id, port, canvasRef, onIsDrawnChanged]);
  return (
    <div className={isShown ? "port-preview-picture-area pointer-events-none absolute inset-0" : "hidden"} data-viewer-compared-picture={`${source.node_name}/${port}`}>
      <canvas ref={canvasRef} aria-label={`Live picture of ${sourceWords}`} className="port-preview-picture block" style={{ clipPath: `inset(0 ${percentOf(1 - wipeAt)} 0 0)` }} />
      {isShownWhole && described !== null && <PictureCaptions picture={described.picture} throughTheDisplayView={described.through_the_display_view} />}
    </div>
  );
}

/** Where `picture` spans across the comparison's box, in pixels from its left edge, kept as the box resizes; the picture is fitted whole, so it may leave bars beside it. */
function useTheSpanOfThePicture(pictureRef: RefObject<HTMLCanvasElement | null>): { left: number; width: number } {
  const [span, setSpan] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const picture = pictureRef.current;
    if (picture === null) return;
    const measure = () => setSpan((was) => (was.left === picture.offsetLeft && was.width === picture.offsetWidth ? was : { left: picture.offsetLeft, width: picture.offsetWidth }));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const resized = new ResizeObserver(measure);
    resized.observe(picture);
    if (picture.parentElement !== null) resized.observe(picture.parentElement);
    return () => resized.disconnect();
  }, [pictureRef]);
  return span;
}

/**
 * The line between the input's picture and the played one, with the handle that drags it and the arrow keys that step it. The
 * wipe is measured across the picture, not the box it is fitted in, so its whole travel moves it.
 */
function ComparisonWipe({
  pictureRef,
  wipeAt,
  onWipeMoved,
  inputTitle,
  playedTitle,
}: {
  pictureRef: RefObject<HTMLCanvasElement | null>;
  wipeAt: number;
  onWipeMoved: (wipeAt: number) => void;
  inputTitle: string;
  playedTitle: string;
}) {
  const pictureSpan = useTheSpanOfThePicture(pictureRef);
  const moveTheWipeTo = (pointerEvent: ReactPointerEvent<HTMLElement>) => {
    const picture = pictureRef.current?.getBoundingClientRect();
    if (picture === undefined || picture.width === 0) return;
    onWipeMoved(withinThePicture((pointerEvent.clientX - picture.left) / picture.width));
  };
  const stepTheWipe = (keyEvent: ReactKeyboardEvent<HTMLElement>) => {
    const movedTo = { ArrowLeft: wipeAt - WIPE_STEP, ArrowRight: wipeAt + WIPE_STEP, Home: 0, End: 1 }[keyEvent.key];
    if (movedTo === undefined) return;
    keyEvent.preventDefault();
    onWipeMoved(withinThePicture(movedTo));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Wipe between ${inputTitle} and ${playedTitle}`}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(wipeAt * 100)}
      className="group absolute inset-y-0 z-10 flex w-4 -translate-x-1/2 cursor-ew-resize touch-none justify-center outline-none"
      style={{ left: `${pictureSpan.left + wipeAt * pictureSpan.width}px` }}
      onPointerDown={(pointerEvent) => {
        pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
        moveTheWipeTo(pointerEvent);
      }}
      onPointerMove={(pointerEvent) => {
        if (pointerEvent.currentTarget.hasPointerCapture(pointerEvent.pointerId)) moveTheWipeTo(pointerEvent);
      }}
      onKeyDown={stepTheWipe}
      data-viewer-wipe=""
    >
      <span className="h-full w-px bg-white/80 shadow-[0_0_0_1px_rgb(0_0_0/0.35)] group-focus-visible:w-0.5 group-focus-visible:bg-ring" />
      <span className="absolute top-1/2 size-3 -translate-y-1/2 rounded-full border border-black/40 bg-white shadow group-focus-visible:ring-3 group-focus-visible:ring-ring" />
    </div>
  );
}

/** The node one side of the comparison shows, named at the top: the input's at the left, the played node's at the right. */
function ComparedSideCaption({ side, title }: { side: "in" | "out"; title: string }) {
  return (
    <PictureCaption className={cn("absolute top-2 max-w-[45%]", side === "in" ? "left-2" : "right-2")} data-viewer-compared-side={side}>
      {side === "in" ? "In" : "Out"} · {title}
    </PictureCaption>
  );
}
