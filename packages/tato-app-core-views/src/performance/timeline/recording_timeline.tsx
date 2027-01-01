import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { FindBar } from "@tatolab/tato-app-view-sdk/design_system/find_bar";
import { FieldMenu, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { PerformanceRecordingPictures, PerformanceRecordingStretchAsked, RecordedLogLine, WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import { BetweenVerticalStart, ChevronDown, ChevronRight, Maximize2, Search, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type UIEvent } from "react";
import { flushSync } from "react-dom";
import { BlockPanel, type BlockOfTheRecording } from "./block_panel";
import { askedByItself, blockReadFor, useBlockRead } from "./block_reading";
import { momentsToWrite, ticksToWrite, tickUnderWayAt, timeBetweenTicks } from "./beat_ticks";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { blockTheKeyChooses, chosenAs, edgeNear, findTheChosen, hasMoreToRead, findUnderThePointer, keyThatChooses, type FoundBlock, type KeyThatChooses } from "./choosing_blocks";
import { arrowsOfTheMessagesOf } from "./message_arrows";
import { lanesOfTheMoments, MomentsStrip } from "./moments_strip";
import { paintTheOverview } from "./overview_painting";
import { useRecordingSearch } from "./recording_search";
import { RecordingPanel, type RecordingPanelTab } from "./recording_panel";
import { endOfTheBlock, laneOfTheNewestPicture, type StretchByLane, type WhatIsDrawn } from "./recorded_lanes";
import { countWords, durationWords, momentWords, wordsOfTheBlock, type WordsOfABlock } from "./recorded_words";
import { centeredOn, lengthOfTheStretch, movedBy, movedToShow, stretchBetween, wholeRecordingInView, zoomedAround, zoomedTo, type StretchInView } from "./stretch_in_view";
import { useStretchToDraw } from "./stretch_reading";
import { paintTheStretch, paintTheTimeline, type ChosenBlock } from "./timeline_painting";
import { groupOfTheRow, keyOfTheRow, LANE_HEIGHT, lanesOf, nodeOfTheRow, placedOneBelowAnother, timelineRowsOf, type TimelineRow } from "./timeline_rows";

/** How much one press of zoom, and one point of the wheel, zoom by. */
const ZOOM_OF_A_PRESS = 1.6;
const ZOOM_OF_A_WHEEL_POINT = 1.01;
/** The most one turn of the wheel counts for: a mouse sends a hundred at a time, a pinch a few. */
const MOST_WHEEL_POINTS_AT_ONCE = 40;
/** How far a pointer moves before it chooses a stretch, or moves the timeline, rather than chooses a block. */
const POINTS_BEFORE_A_DRAG = 3;
/** How far from a block, in points, a pointer still finds it. */
const POINTER_REACH = 3;
/** How far from where a block begins or ends, in points, a stretch dragged still snaps to it. */
const EDGE_REACH = 5;
/** How far apart the ruler's numbers are, at least. */
const RULER_WORDS_APART = 76;

/** The room on each side of how long the stretch chosen is. */
const ROOM_BESIDE_HOW_LONG = 5;

/** The column the rows' names are in, beside what is drawn of them. */
const LABEL_COLUMN_CLASS_NAMES = "w-32 shrink-0 border-r border-studio-area-header-line @lg/recording-timeline:w-48";

const MILLISECOND_NS = 1_000_000;

const NO_GROUPS: ReadonlySet<string> = new Set();

/** The time between pictures all along the recording; pressing or dragging on it moves the timeline there. */
function Overview({ pictures, tickNs, lastedNs, inView, stretch, onMovedTo }: { pictures: PerformanceRecordingPictures; tickNs: number | null; lastedNs: number; inView: StretchInView; stretch: StretchInView | null; onMovedTo: (atNs: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintTheOverview(canvas, { pictures, tickNs, lastedNs, inView, stretch }), [pictures, tickNs, lastedNs, inView, stretch]),
  );
  const moveToThePointer = (pointerEvent: PointerEvent<HTMLCanvasElement>) => {
    const box = pointerEvent.currentTarget.getBoundingClientRect();
    onMovedTo(((pointerEvent.clientX - box.left) / box.width) * lastedNs);
  };
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Time between pictures, the whole recording"
      className="h-10 min-w-0 flex-1 cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={(pointerEvent) => {
        pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
        moveToThePointer(pointerEvent);
      }}
      onPointerMove={(pointerEvent) => pointerEvent.buttons !== 0 && moveToThePointer(pointerEvent)}
      data-recording-overview=""
    />
  );
}

/** Paints how long `stretch` is over the part of the ruler it covers, in its middle as far as that is in view. */
function paintHowLongItIs(canvas: CanvasToPaint, stretch: StretchInView, inView: StretchInView): void {
  const { drawing, width, height, colors } = canvas;
  const acrossOf = (ns: number): number => ((ns - inView.from_ns) / lengthOfTheStretch(inView)) * width;
  const [left, right] = [Math.max(acrossOf(stretch.from_ns), 0), Math.min(acrossOf(stretch.to_ns), width)];
  if (right <= 0 || left >= width) return;
  const words = durationWords(lengthOfTheStretch(stretch));
  const wide = drawing.measureText(words).width + 2 * ROOM_BESIDE_HOW_LONG;
  const from = Math.min(Math.max((left + right - wide) / 2, 0), width - wide);
  drawing.fillStyle = colors.chosen;
  drawing.beginPath();
  drawing.roundRect(from, 2, wide, height - 4, 3);
  drawing.fill();
  drawing.fillStyle = colors.heading;
  drawing.fillText(words, from + ROOM_BESIDE_HOW_LONG, height / 2 + 0.5);
  paintTheStretch(canvas, acrossOf(stretch.from_ns), acrossOf(stretch.to_ns));
}

/** The ticks along the top, or, for a recording on no beat, the seconds, and how long the stretch chosen is. */
function Ruler({ pictures, tickNs, inView, stretch }: { pictures: PerformanceRecordingPictures; tickNs: number | null; inView: StretchInView; stretch: StretchInView | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paint = useCallback(
    (canvas: CanvasToPaint) => {
      const { drawing, width, height, colors, fontFamily } = canvas;
      const length = lengthOfTheStretch(inView);
      const apart = (RULER_WORDS_APART / width) * length;
      const written =
        tickNs === null
          ? momentsToWrite(inView.from_ns, inView.to_ns, apart).map((moment) => ({ at: moment, words: momentWords(moment, length) }))
          : ticksToWrite(pictures, tickNs, inView.from_ns, inView.to_ns, apart).map((tick) => ({ at: tick.began_after_ns, words: countWords(tick.tick) }));
      drawing.font = `11px ${fontFamily}`;
      drawing.textBaseline = "middle";
      const underWay = tickNs === null || written.length > 0 ? null : tickUnderWayAt(pictures, inView.from_ns);
      if (underWay !== null) {
        drawing.fillStyle = colors.quietWords;
        drawing.fillText(countWords(underWay), 4, height / 2);
      }
      for (const { at, words } of written) {
        const across = Math.round(((at - inView.from_ns) / length) * width) + 0.5;
        drawing.fillStyle = colors.tickLine;
        drawing.fillRect(across - 0.5, height - 6, 1, 6);
        drawing.fillStyle = colors.quietWords;
        drawing.fillText(words, across + 4, height / 2);
      }
      if (stretch !== null) paintHowLongItIs(canvas, stretch, inView);
    },
    [pictures, tickNs, inView, stretch],
  );
  useCanvasPainting(canvasRef, useCanvasMeasured(canvasRef), paint);
  return <canvas ref={canvasRef} aria-hidden className="h-5.5 min-w-0 flex-1" data-recording-ruler="" />;
}

function RowLabel({ row, onFolded }: { row: TimelineRow; onFolded: (key: string) => void }) {
  if (row.kind === "group") {
    const Chevron = row.isFolded ? ChevronRight : ChevronDown;
    return (
      <button
        type="button"
        aria-expanded={!row.isFolded}
        onClick={() => onFolded(row.key)}
        style={{ height: row.height }}
        className="flex w-full items-center gap-1 border-b border-studio-area-outline bg-studio-tree-section px-1.5 text-left text-xs font-medium text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
        data-recording-group={row.label}
      >
        <Chevron className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.75} aria-hidden />
        <span className="truncate">{row.label}</span>
      </button>
    );
  }
  return (
    <div style={{ height: row.height }} className="flex items-start justify-between gap-2 border-b border-studio-area-outline pt-1 pr-2 pl-6 text-2xs text-fg-2" data-recording-row={row.label}>
      <span className="truncate" title={row.kind === "numbers" ? `${row.label}, ${row.rangeRead}` : row.label}>
        {row.label}
      </span>
      {row.kind === "numbers" && <span className="shrink-0 text-fg-3 tabular-nums max-[640px]:hidden">{row.rangeRead}</span>}
    </div>
  );
}

function BlockWords({ words }: { words: WordsOfABlock }) {
  return (
    <>
      <span className="font-medium text-fg">{words.name}</span> {words.facts.join(", ")}
    </>
  );
}

/** A pointer that went down on the timeline and has not come up: where, what was shown then, and what moving it does. */
interface Drag {
  inView: StretchInView;
  across: number;
  /** The moment it went down at. */
  fromNs: number;
  does: "choose_a_stretch" | "move_the_timeline";
  hasMoved: boolean;
}

/** What the pointer is over, and where on the page. */
interface PointedAt {
  words: WordsOfABlock;
  across: number;
  down: number;
}

/** A recording drawn along time: how its pictures were paced on top, then a row for each thing recorded, by node. */
export function RecordingTimeline({
  connection,
  recording,
  counts,
  whole,
  pictures,
  onPicturesOf,
}: {
  connection: TatoAppViewConnection;
  /** The recording's id. */
  recording: string;
  /** What it counted of what the graphics card did. */
  counts: WhatARecordingCounts;
  /** All of the recording, read once. */
  whole: StretchByLane;
  pictures: PerformanceRecordingPictures;
  /** Asked for the pictures of the node at another row. */
  onPicturesOf: (row: number) => void;
}) {
  const lastedNs = whole.stretch.recording_lasted_ns;
  const [inView, setInView] = useState(() => wholeRecordingInView(lastedNs));
  const [foldedGroups, setFoldedGroups] = useState(NO_GROUPS);
  const [chosen, setChosen] = useState<ChosenBlock | null>(null);
  const [stretch, setStretch] = useState<StretchInView | null>(null);
  const [stretchBeingDragged, setStretchBeingDragged] = useState<StretchInView | null>(null);
  const [panelTab, setPanelTab] = useState<RecordingPanelTab>("block");
  const [pointedAt, setPointedAt] = useState<PointedAt | null>(null);
  const [scrolledDown, setScrolledDown] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasMeasured = useCanvasMeasured(canvasRef);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const isChoosing = useRef(false);
  const keysId = useId();
  const dragRef = useRef<Drag | null>(null);
  const stretchShown = stretchBeingDragged ?? stretch;

  const { drawn: held, isFineEnough, nsOfAPixel, refusal } = useStretchToDraw(connection, recording, whole, inView, canvasMeasured?.width ?? 0);
  const tickNs = useMemo(() => timeBetweenTicks(pictures), [pictures]);
  const newestPicture = useMemo(() => laneOfTheNewestPicture(pictures, lastedNs), [pictures, lastedNs]);
  const drawn = useMemo((): WhatIsDrawn => ({ held, newestPicture, pictures }), [held, newestPicture, pictures]);
  const { placed: rows, height: rowsHeight } = useMemo(() => placedOneBelowAnother(timelineRowsOf(whole, pictures.picture_count === 0 ? null : pictures.row, foldedGroups)), [whole, pictures, foldedGroups]);
  const lanes = useMemo(() => lanesOf(rows), [rows]);

  // What opened the recording is gone, and the keys are the timeline's from here.
  useEffect(() => timelineRef.current?.focus({ preventScroll: true }), []);

  const topOfTheChosen = chosen === null ? undefined : lanes.find(({ row, depth }) => row.key === chosen.rowKey && depth === chosen.depth)?.top;
  // After the panel has opened under it, which leaves the rows less room.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller === null || topOfTheChosen === undefined) return;
    if (topOfTheChosen < scroller.scrollTop) scroller.scrollTop = topOfTheChosen - LANE_HEIGHT;
    else if (topOfTheChosen + LANE_HEIGHT > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = topOfTheChosen + 2 * LANE_HEIGHT - scroller.clientHeight;
  }, [chosen, topOfTheChosen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    // React listens to the wheel passively, and this keeps the page from zooming or going back.
    const answerTheWheel = (wheelEvent: WheelEvent) => {
      const across = wheelEvent.shiftKey && wheelEvent.deltaX === 0 ? wheelEvent.deltaY : wheelEvent.deltaX;
      const isZoom = wheelEvent.ctrlKey || wheelEvent.metaKey;
      if (!isZoom && Math.abs(across) < Math.abs(wheelEvent.deltaY) && !wheelEvent.shiftKey) return;
      wheelEvent.preventDefault();
      setPointedAt(null);
      setInView((before) => {
        const nsOfAPoint = lengthOfTheStretch(before) / canvas.clientWidth;
        if (!isZoom) return movedBy(before, across * nsOfAPoint, lastedNs);
        return zoomedAround(before, before.from_ns + wheelEvent.offsetX * nsOfAPoint, ZOOM_OF_A_WHEEL_POINT ** Math.min(Math.max(wheelEvent.deltaY, -MOST_WHEEL_POINTS_AT_ONCE), MOST_WHEEL_POINTS_AT_ONCE), lastedNs);
      });
    };
    canvas.addEventListener("wheel", answerTheWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", answerTheWheel);
  }, [lastedNs]);

  const underThePointer = (pointerEvent: PointerEvent<HTMLCanvasElement>, reach = POINTER_REACH): FoundBlock | null => {
    const box = pointerEvent.currentTarget.getBoundingClientRect();
    const nsOfAPoint = lengthOfTheStretch(inView) / box.width;
    return findUnderThePointer(drawn, lanes, LANE_HEIGHT, pointerEvent.clientY - box.top + scrolledDown, inView.from_ns + (pointerEvent.clientX - box.left) * nsOfAPoint, reach * nsOfAPoint);
  };
  /** The moment under the pointer, no further than what is in view: where a block it is near begins or ends, so two are measured between exactly, but for the moment `otherThan`, which would leave nothing to measure. */
  const momentUnder = (pointerEvent: PointerEvent<HTMLCanvasElement>, otherThan: number | null = null): number => {
    const box = pointerEvent.currentTarget.getBoundingClientRect();
    const atNs = inView.from_ns + (Math.min(Math.max(pointerEvent.clientX - box.left, 0), box.width) / box.width) * lengthOfTheStretch(inView);
    const edge = edgeNear(underThePointer(pointerEvent, EDGE_REACH), atNs, (EDGE_REACH * lengthOfTheStretch(inView)) / box.width);
    return edge === otherThan ? atNs : edge;
  };
  const letGoOfTheTimeline = () => {
    dragRef.current = null;
    setStretchBeingDragged(null);
  };
  const answerThePointerMoving = (pointerEvent: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag === null) {
      const block = underThePointer(pointerEvent);
      setPointedAt(block === null ? null : { words: wordsOfTheBlock(drawn, block.lane.row, block.place, tickNs), across: pointerEvent.clientX, down: pointerEvent.clientY });
      return;
    }
    const byPoints = pointerEvent.clientX - drag.across;
    if (Math.abs(byPoints) > POINTS_BEFORE_A_DRAG) drag.hasMoved = true;
    if (!drag.hasMoved) return;
    setPointedAt(null);
    if (drag.does === "choose_a_stretch") setStretchBeingDragged(stretchBetween(drag.fromNs, momentUnder(pointerEvent, drag.fromNs), lastedNs));
    else setInView(movedBy(drag.inView, (-byPoints * lengthOfTheStretch(drag.inView)) / pointerEvent.currentTarget.clientWidth, lastedNs));
  };
  const chooseTheStretch = (chosenStretch: StretchInView) => {
    setStretch(chosenStretch);
    setPanelTab((tab) => (tab === "block" ? "totals" : tab));
  };

  const chosenFound = findTheChosen(drawn, lanes, chosen);
  const isDrawnAsOneWithOthers = chosenFound !== null && chosen?.is_known_by_itself === true && (held.stretch.blocks.stands_for[chosenFound.place] ?? 1) > 1;
  const wordsOfTheChosen = chosenFound !== null && isFineEnough && !isDrawnAsOneWithOthers ? wordsOfTheBlock(drawn, chosenFound.lane.row, chosenFound.place, tickNs) : (chosen?.words ?? null);
  const zoomBy = (factor: number) => {
    const middle = (inView.from_ns + inView.to_ns) / 2;
    const chosenInView = chosen !== null && chosen.began_after_ns >= inView.from_ns && chosen.began_after_ns <= inView.to_ns;
    setInView(zoomedAround(inView, chosenInView ? chosen.began_after_ns : middle, factor, lastedNs));
  };
  const choose = (block: FoundBlock) => {
    const began = block.blocks.began_after_ns[block.place] ?? 0;
    setChosen(chosenAs(block, tickNs));
    setInView((before) => movedToShow(before, began, endOfTheBlock(block.blocks, block.place), lastedNs));
  };
  const chosenByItself = ({ row, depth, name, began_after_ns: began, lasted_ns: lasted }: BlockOfTheRecording): ChosenBlock => ({
    rowKey: keyOfTheRow(row),
    depth,
    began_after_ns: began,
    ended_after_ns: began + lasted,
    words: { name, facts: [lasted === 0 ? null : durationWords(lasted), nodeOfTheRow(whole.stretch.rows, row), `at ${momentWords(began, MILLISECOND_NS)}`].filter((fact) => fact !== null) },
    asked: !hasMoreToRead(whole.stretch.rows, row) ? null : askedByItself({ row, depth, from_ns: began, to_ns: began }, began),
    is_known_by_itself: true,
  });
  const chooseOnTheRow = useCallback(
    (row: number, block: ChosenBlock) => {
      setFoldedGroups((folded) => new Set([...folded].filter((key) => key !== groupOfTheRow(whole.stretch.rows, row))));
      setChosen(block);
      setInView((before) => movedToShow(before, block.began_after_ns, block.ended_after_ns, lastedNs));
    },
    [whole, lastedNs],
  );
  const chooseABlockOfTheRecording = (block: BlockOfTheRecording) => chooseOnTheRow(block.row, chosenByItself(block));
  const chooseALogLine = useCallback(
    ({ row, written_after_ns: written, level, words, node }: RecordedLogLine) =>
      chooseOnTheRow(row, {
        rowKey: keyOfTheRow(row),
        depth: 0,
        began_after_ns: written,
        ended_after_ns: written,
        words: { name: words, facts: [level, node, `at ${momentWords(written, MILLISECOND_NS)}`].filter((fact) => fact !== null) },
        asked: null,
        is_known_by_itself: true,
      }),
    [chooseOnTheRow],
  );
  const showTheGap = useCallback(
    (gap: StretchInView) => {
      setStretch(gap);
      setInView(zoomedTo(gap.from_ns, gap.to_ns, lastedNs));
    },
    [lastedNs],
  );
  const blockRead = useBlockRead(connection, recording, chosen?.asked ?? null, (asked, { name, began_after_ns, lasted_ns }) =>
    setChosen((now) => (now?.asked === asked ? chosenByItself({ row: asked.row, depth: asked.depth, name, began_after_ns, lasted_ns }) : now)),
  );
  const blockOfTheChosen = blockReadFor(blockRead, chosen?.asked ?? null);
  const askedOfTheChosen = chosen?.asked ?? null;
  const arrows = useMemo(() => (blockOfTheChosen === null || askedOfTheChosen === null ? [] : arrowsOfTheMessagesOf(blockOfTheChosen, askedOfTheChosen, whole, rows, lanes)), [blockOfTheChosen, askedOfTheChosen, whole, rows, lanes]);
  const paint = useCallback(
    (canvas: CanvasToPaint) => paintTheTimeline(canvas, { rows, scrolledDown, drawn, tickNs, inView, chosen, stretch: stretchShown, arrows }),
    [rows, scrolledDown, drawn, tickNs, inView, chosen, stretchShown, arrows],
  );
  useCanvasPainting(canvasRef, canvasMeasured, paint);
  const search = useRecordingSearch(connection, recording, chooseABlockOfTheRecording);
  const lanesOfMoments = useMemo(() => lanesOfTheMoments(whole), [whole]);
  const chooseByTheKey = async (key: KeyThatChooses) => {
    if (isChoosing.current) return;
    isChoosing.current = true;
    const read = async (stretch: PerformanceRecordingStretchAsked) => {
      const reading = await connection.readAStretchOfAPerformanceRecording(recording, stretch);
      return reading.kind === "read" ? reading.read : null;
    };
    const next = await blockTheKeyChooses(key, { drawn, isFineEnough, nsOfAPixel, whole, lanes, inView, read }, chosen);
    isChoosing.current = false;
    if (next !== null) choose(next);
  };
  const answerTheKey = (key: string): boolean => {
    if (key === "+" || key === "=") zoomBy(1 / ZOOM_OF_A_PRESS);
    else if (key === "-") zoomBy(ZOOM_OF_A_PRESS);
    else if (key === "0") setInView(wholeRecordingInView(lastedNs));
    else if (key === "Escape" && dragRef.current !== null) letGoOfTheTimeline();
    else if (key === "/") search.open();
    else if (key === "Escape" && chosen !== null) setChosen(null);
    else if (key === "Escape" && stretch !== null) setStretch(null);
    else if (key === "s") chooseTheStretch(chosen !== null && chosen.ended_after_ns > chosen.began_after_ns ? stretchBetween(chosen.began_after_ns, chosen.ended_after_ns, lastedNs) : stretchBetween(inView.from_ns, inView.to_ns, lastedNs));
    else if (key === "Enter" && chosen !== null) setInView(zoomedTo(chosen.began_after_ns, chosen.ended_after_ns, lastedNs));
    else {
      const choosing = keyThatChooses(key);
      if (choosing === null) return false;
      void chooseByTheKey(choosing);
    }
    return true;
  };

  const { rows: recordedRows } = whole.stretch;
  const picturesOf = pictures.row === null ? null : (recordedRows[pictures.row]?.name ?? null);
  const isTheWhole = lengthOfTheStretch(inView) >= wholeRecordingInView(lastedNs).to_ns;
  return (
    <div
      className="@container/recording-timeline flex min-h-0 flex-1 scrollbar-thin flex-col overflow-y-auto"
      onKeyDown={(keyboardEvent) => {
        if (!(keyboardEvent.ctrlKey || keyboardEvent.metaKey) || keyboardEvent.altKey || keyboardEvent.shiftKey || keyboardEvent.key.toLowerCase() !== "f") return;
        keyboardEvent.preventDefault();
        search.open();
      }}
      data-recording-timeline={recording}
    >
      <div className="flex shrink-0 border-b border-studio-area-header-line">
        <div className={`${LABEL_COLUMN_CLASS_NAMES} flex flex-col justify-center gap-0.5 px-1.5`}>
          <span className="px-1 text-2xs text-fg-3">Between pictures</span>
          {picturesOf !== null && (
            <FieldMenu label={`Pictures of: ${picturesOf}`} words={<span className="truncate">{picturesOf}</span>} size="compact" data-recording-pictures-of="">
              <MenuSingleChoiceGroup
                choices={recordedRows.flatMap((row, index) => (row.kind === "node" ? [{ choice: String(index), label: row.name }] : []))}
                chosen={String(pictures.row)}
                onChosen={(row) => onPicturesOf(Number(row))}
                closesTheMenuOnChoice
              />
            </FieldMenu>
          )}
        </div>
        <Overview pictures={pictures} tickNs={tickNs} lastedNs={lastedNs} inView={inView} stretch={stretchShown} onMovedTo={(atNs) => setInView(centeredOn(inView, atNs, lastedNs))} />
      </div>
      <div className="flex shrink-0 border-b border-studio-area-header-line bg-studio-area-header">
        <div className={`${LABEL_COLUMN_CLASS_NAMES} flex items-center truncate px-2.5 text-2xs text-fg-3`}>{tickNs === null ? "Seconds" : `Tick, ${durationWords(tickNs)} apart`}</div>
        <Ruler pictures={pictures} tickNs={tickNs} inView={inView} stretch={stretchShown} />
      </div>
      {lanesOfMoments.length > 0 && (
        <div className="flex shrink-0 border-b border-studio-area-header-line">
          <div className={`${LABEL_COLUMN_CLASS_NAMES} flex items-center truncate px-2.5 text-2xs text-fg-3`}>Markers and edits</div>
          <MomentsStrip
            drawn={drawn}
            lanes={lanesOfMoments}
            inView={inView}
            onPointedAt={(moment, across, down) => setPointedAt(moment === null ? null : { words: wordsOfTheBlock(drawn, moment.lane.row, moment.place, tickNs), across, down })}
            onChosen={(moment) => {
              chooseOnTheRow(moment.lane.row.recordedRow ?? 0, chosenAs(moment, tickNs));
              timelineRef.current?.focus({ preventScroll: true });
            }}
          />
        </div>
      )}
      {refusal !== null && <RefusalLine layout="bar" tone="failure" lead="This stretch wasn't read:" words={refusal} data-recording-stretch-refusal="" />}
      {search.refusal !== null && <RefusalLine layout="bar" tone="failure" lead="The recording wasn't searched:" words={search.refusal} data-recording-search-refusal="" />}
      {search.words !== null && (
        <div className="flex shrink-0 justify-end border-b border-studio-area-header-line p-1">
          <FindBar
            label="Find in the recording"
            findWords={search.words}
            onFindWordsChanged={(words) => search.changeWords(words, chosen?.began_after_ns ?? inView.from_ns)}
            progressWords={search.progressWords}
            hasMatches={search.hasMatches}
            onStepped={search.step}
            onClosed={() => {
              search.close();
              timelineRef.current?.focus({ preventScroll: true });
            }}
            timesOpened={search.timesOpened}
            data-recording-find-bar=""
          />
        </div>
      )}
      <div
        ref={scrollerRef}
        className="scrollbar-thin flex min-h-20 flex-1 overflow-x-hidden overflow-y-auto"
        // Drawn before the next picture, so the rows' names and what is drawn beside them move as one.
        onScroll={(scrollEvent: UIEvent<HTMLDivElement>) => {
          const { scrollTop } = scrollEvent.currentTarget;
          flushSync(() => {
            setPointedAt(null);
            setScrolledDown(scrollTop);
          });
        }}
      >
        <div className={LABEL_COLUMN_CLASS_NAMES} style={{ height: rowsHeight }}>
          {rows.map(({ row }) => (
            <RowLabel
              key={row.key}
              row={row}
              onFolded={(key) => {
                const next = new Set(foldedGroups);
                if (!next.delete(key)) next.add(key);
                setFoldedGroups(next);
              }}
            />
          ))}
        </div>
        <p id={keysId} className="sr-only">
          Arrow keys choose a block, Enter zooms to it, plus and minus zoom, 0 shows the whole recording, S makes the block chosen, or what is shown, the stretch that is totaled, slash finds a block by its name, Escape chooses none.
        </p>
        <div
          ref={timelineRef}
          role="application"
          aria-describedby={keysId}
          aria-label="Timeline"
          aria-roledescription="timeline"
          tabIndex={0}
          onKeyDown={(keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
            if (keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey || !answerTheKey(keyboardEvent.key)) return;
            keyboardEvent.preventDefault();
            setPointedAt(null);
          }}
          className="sticky top-0 h-full min-w-0 flex-1 outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
          data-recording-blocks=""
        >
          <canvas
            ref={canvasRef}
            aria-hidden
            className="size-full cursor-default touch-none"
            onPointerDown={(pointerEvent) => {
              if (pointerEvent.button !== 0) return;
              pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
              dragRef.current = { inView, across: pointerEvent.clientX, fromNs: momentUnder(pointerEvent), does: pointerEvent.shiftKey ? "move_the_timeline" : "choose_a_stretch", hasMoved: false };
            }}
            onPointerMove={answerThePointerMoving}
            onPointerUp={(pointerEvent) => {
              const drag = dragRef.current;
              letGoOfTheTimeline();
              if (drag === null) return;
              if (drag.hasMoved) {
                // Back where it began, it chooses nothing.
                if (drag.does === "choose_a_stretch" && Math.abs(pointerEvent.clientX - drag.across) > POINTS_BEFORE_A_DRAG) chooseTheStretch(stretchBetween(drag.fromNs, momentUnder(pointerEvent, drag.fromNs), lastedNs));
                return;
              }
              const block = underThePointer(pointerEvent);
              setChosen(block === null ? null : chosenAs(block, tickNs));
            }}
            onPointerCancel={letGoOfTheTimeline}
            onPointerLeave={() => setPointedAt(null)}
          />
        </div>
      </div>
      <div className="flex min-h-7.5 shrink-0 items-center gap-2 border-t border-studio-area-header-line px-2.5 py-0.5 text-2xs text-fg-2">
        <p role="status" className="min-w-0 flex-1 tabular-nums" data-recording-chosen-block="">
          {wordsOfTheChosen !== null && <BlockWords words={wordsOfTheChosen} />}
        </p>
        <span className="shrink-0 text-fg-3 tabular-nums" data-recording-shown="">
          {durationWords(lengthOfTheStretch(inView))} from {momentWords(inView.from_ns, lengthOfTheStretch(inView))}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton icon={Search} label="Find in the recording" size="compact" onPressed={search.open} data-recording-find="" />
          <IconButton icon={BetweenVerticalStart} label="Choose the stretch shown" size="compact" onPressed={() => chooseTheStretch(stretchBetween(inView.from_ns, inView.to_ns, lastedNs))} data-recording-stretch-shown-chosen="" />
          <IconButton icon={ZoomOut} label="Zoom out" size="compact" disabledReason={isTheWhole ? "The whole recording is shown" : null} onPressed={() => zoomBy(ZOOM_OF_A_PRESS)} data-recording-zoom="out" />
          <IconButton icon={ZoomIn} label="Zoom in" size="compact" onPressed={() => zoomBy(1 / ZOOM_OF_A_PRESS)} data-recording-zoom="in" />
          <IconButton icon={Maximize2} label="Whole recording" size="compact" disabledReason={isTheWhole ? "The whole recording is shown" : null} onPressed={() => setInView(wholeRecordingInView(lastedNs))} data-recording-zoom="whole" />
        </div>
      </div>
      <RecordingPanel
        connection={connection}
        recording={recording}
        counts={counts}
        lastedNs={lastedNs}
        picturesOfRow={pictures.row}
        stretch={stretch}
        tab={panelTab}
        blockPanel={
          chosen === null || chosen.asked === null ? null : (
            <BlockPanel
              read={blockRead}
              asked={chosen.asked}
              whole={whole}
              onChosen={chooseABlockOfTheRecording}
              onChosenToMoveTo={(block) => {
                chooseABlockOfTheRecording(block);
                // The row chosen leaves the list, and the focus with it.
                timelineRef.current?.focus({ preventScroll: true });
              }}
            />
          )
        }
        chosen={chosen}
        onTabChosen={setPanelTab}
        onWholeRecordingChosen={() => setStretch(null)}
        onLogLineChosen={chooseALogLine}
        onGapChosen={showTheGap}
      />
      {pointedAt !== null && (
        <div
          aria-hidden
          style={{ left: `min(${pointedAt.across + 12}px, calc(100vw - 17rem))`, top: pointedAt.down + 16 }}
          className="pointer-events-none fixed z-50 max-w-64 rounded-md border border-line-strong bg-popover px-2 py-1.5 text-2xs text-fg-2 shadow-md"
          data-recording-pointed-at=""
        >
          <BlockWords words={pointedAt.words} />
        </div>
      )}
    </div>
  );
}
