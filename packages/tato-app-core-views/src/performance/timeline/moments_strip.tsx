import { useCallback, useMemo, useRef, type PointerEvent } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import type { FoundBlock } from "./choosing_blocks";
import { blockAt, firstBlockEndingFrom, laneDrawn, type StretchByLane, type WhatIsDrawn } from "./recorded_lanes";
import { lengthOfTheStretch, type StretchInView } from "./stretch_in_view";
import { lanesOf, placedOneBelowAnother, timelineRowsOf, type LaneOfTheTimeline } from "./timeline_rows";

const FLAG_WIDTH = 7;
const FLAG_HEIGHT = 7;
const EDIT_WIDTH = 3;
const ROOM_BEFORE_THE_WORDS = 4;
const ROOM_AFTER_THE_WORDS = 6;
/** The narrowest room a name is written in. */
const LEAST_ROOM_FOR_WORDS = 20;
/** How far from a moment, in points, a pointer still finds it. */
const POINTER_REACH = 5;

/** The lanes of the recording's markers and of its edits, whichever it has. */
export function lanesOfTheMoments(whole: StretchByLane): LaneOfTheTimeline[] {
  const { rows } = whole.stretch;
  return lanesOf(placedOneBelowAnother(timelineRowsOf(whole, null, new Set())).placed).filter(({ row, depth }) => {
    const kind = row.recordedRow === null ? undefined : rows[row.recordedRow]?.kind;
    return depth === 0 && (kind === "markers" || kind === "edits");
  });
}

interface MomentToPaint {
  across: number;
  words: string;
  isAMarker: boolean;
}

/** The moments of `lanes` in view, by when they were. */
function momentsInView(drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], inView: StretchInView, width: number): MomentToPaint[] {
  const { rows, names, blocks } = drawn.held.stretch;
  const moments = lanes.flatMap(({ row }) => {
    const lane = laneDrawn(drawn, row.recordedRow, 0);
    const ofTheLane: MomentToPaint[] = [];
    for (let place = firstBlockEndingFrom(lane, inView.from_ns); place < lane.end; place += 1) {
      const at = lane.began_after_ns[place] ?? 0;
      if (at > inView.to_ns) break;
      ofTheLane.push({ across: ((at - inView.from_ns) / lengthOfTheStretch(inView)) * width, words: names[blocks.name[place] ?? 0] ?? "", isAMarker: rows[row.recordedRow ?? 0]?.kind === "markers" });
    }
    return ofTheLane;
  });
  return moments.sort((one, other) => one.across - other.across);
}

/** Paints a flag for each marker and a bar for each edit, each with its name as far as there is room before the next. */
export function paintTheMoments({ drawing, width, height, colors, fontFamily }: CanvasToPaint, drawn: WhatIsDrawn, lanes: readonly LaneOfTheTimeline[], inView: StretchInView): void {
  drawing.font = `11px ${fontFamily}`;
  drawing.textBaseline = "middle";
  const moments = momentsInView(drawn, lanes, inView, width);
  moments.forEach(({ across, words, isAMarker }, index) => {
    const left = Math.round(across);
    drawing.fillStyle = isAMarker ? colors.chosen : colors.notes;
    if (isAMarker) {
      drawing.fillRect(left, 3, 1, height - 3);
      drawing.beginPath();
      drawing.moveTo(left, 3);
      drawing.lineTo(left + FLAG_WIDTH, 3 + FLAG_HEIGHT / 2);
      drawing.lineTo(left, 3 + FLAG_HEIGHT);
      drawing.fill();
    } else drawing.fillRect(left, 5, EDIT_WIDTH, height - 10);
    const wordsFrom = left + (isAMarker ? FLAG_WIDTH : EDIT_WIDTH) + ROOM_BEFORE_THE_WORDS;
    const room = (moments[index + 1]?.across ?? width) - ROOM_AFTER_THE_WORDS - wordsFrom;
    if (room < LEAST_ROOM_FOR_WORDS) return;
    const wide = drawing.measureText(words).width;
    drawing.fillStyle = isAMarker ? colors.words : colors.quietWords;
    drawing.fillText(wide <= room ? words : `${words.slice(0, Math.max(Math.floor((words.length * room) / wide) - 1, 1))}…`, wordsFrom, height / 2 + 0.5);
  });
}

/** The recording's markers and edits along the top, wherever the rows are scrolled to; pressing one chooses it. The rows of both hold them for the keyboard. */
export function MomentsStrip({
  drawn,
  lanes,
  inView,
  onPointedAt,
  onChosen,
}: {
  drawn: WhatIsDrawn;
  lanes: readonly LaneOfTheTimeline[];
  inView: StretchInView;
  /** The moment the pointer is over, `null` for none, and where on the page. */
  onPointedAt: (moment: FoundBlock | null, across: number, down: number) => void;
  onChosen: (moment: FoundBlock) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintTheMoments(canvas, drawn, lanes, inView), [drawn, lanes, inView]),
  );
  const lanesDrawn = useMemo(() => lanes.map((lane) => ({ lane, blocks: laneDrawn(drawn, lane.row.recordedRow, 0) })), [drawn, lanes]);
  const underThePointer = ({ currentTarget, clientX }: { currentTarget: HTMLCanvasElement; clientX: number }): FoundBlock | null => {
    const box = currentTarget.getBoundingClientRect();
    const nsOfAPoint = lengthOfTheStretch(inView) / box.width;
    const atNs = inView.from_ns + (clientX - box.left) * nsOfAPoint;
    const awayFromThePointer = ({ blocks, place }: FoundBlock): number => Math.abs((blocks.began_after_ns[place] ?? 0) - atNs);
    const found = lanesDrawn.flatMap(({ lane, blocks }): FoundBlock[] => {
      const place = blockAt(blocks, atNs, POINTER_REACH * nsOfAPoint);
      return place === null ? [] : [{ lane, blocks, place, drawn }];
    });
    return found.sort((one, other) => awayFromThePointer(one) - awayFromThePointer(other))[0] ?? null;
  };
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="h-5.5 min-w-0 flex-1"
      onPointerMove={(pointerEvent: PointerEvent<HTMLCanvasElement>) => onPointedAt(underThePointer(pointerEvent), pointerEvent.clientX, pointerEvent.clientY)}
      onPointerLeave={() => onPointedAt(null, 0, 0)}
      onClick={(mouseEvent) => {
        const moment = underThePointer(mouseEvent);
        if (moment !== null) onChosen(moment);
      }}
      data-recording-moments=""
    />
  );
}
