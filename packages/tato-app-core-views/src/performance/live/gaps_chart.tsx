// The time between one node's pictures, drawn as bars, one of which can be chosen with the pointer or the keyboard.

import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { countWords } from "../timeline/recorded_words";
import { barsOfTheGaps, gapNearestTo, gapTheKeyMovesTo, isAKeyThatMoves, type GapBetweenPictures, type GapsInView } from "./gaps_between_pictures";
import { paintTheGaps, ROOM_FOR_THE_MARKS, topOfTheGaps } from "./gaps_painting";
import { millisecondsWords } from "./live_words";

/** How wide the chart is taken to be until it is measured. */
const WIDTH_BEFORE_IT_IS_MEASURED = 900;
/** How long one part of the clock under the chart is, at the least: a second, or a quarter of a minute. */
const PARTS_OF_THE_CLOCK_MS = [1_000, 15_000];

/** How long before `nowMs` `atMs` was, as "2.4 s ago", or "now". */
function agoWords(atMs: number, nowMs: number): string {
  const ago = ((nowMs - atMs) / 1000).toFixed(1);
  return ago === "0.0" ? "now" : `${ago.replace(/\.0$/, "")} s ago`;
}

/** What `gap` is, in words. */
function gapWords({ gapMs, endedAtMs, tick, isLate, isWhileHeld }: GapBetweenPictures, tickMs: number | null, nowMs: number): string {
  return [
    `${agoWords(endedAtMs, nowMs)}: ${millisecondsWords(gapMs)} ms`,
    ...(isLate && tickMs !== null ? [`${(gapMs / tickMs).toFixed(1)} ticks`] : []),
    ...(tick === null ? [] : [`tick ${countWords(tick.tick)}`]),
    ...(isWhileHeld ? ["the project's time was held"] : []),
  ].join(", ");
}

/** The gaps of `gaps` in `inView`, the one at `chosen` marked; a press chooses the nearest, the arrow keys the one beside it, and Page Down and Page Up the late one before or after. */
export function GapsChart({
  nodeName,
  gaps,
  tickMs,
  medianMs,
  inView,
  nowMs,
  chosen,
  onChosen,
}: {
  nodeName: string;
  gaps: readonly GapBetweenPictures[];
  tickMs: number | null;
  medianMs: number | null;
  inView: GapsInView;
  nowMs: number;
  /** The gap chosen, by its place. */
  chosen: number | null;
  onChosen: (place: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasMeasured = useCanvasMeasured(canvasRef);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const width = canvasMeasured?.width ?? WIDTH_BEFORE_IT_IS_MEASURED;
  const bars = useMemo(() => barsOfTheGaps(gaps, inView, medianMs, width), [gaps, inView, medianMs, width]);
  const topMs = useMemo(() => topOfTheGaps(gaps, tickMs), [gaps, tickMs]);
  const nearest = pointedAt === null ? null : gapNearestTo(bars, pointedAt);
  useCanvasPainting(
    canvasRef,
    canvasMeasured,
    useCallback((canvas: CanvasToPaint) => paintTheGaps(canvas, { gaps, bars, topMs, tickMs, chosen, pointedAt: nearest }), [gaps, bars, topMs, tickMs, chosen, nearest]),
  );
  const acrossTheChart = ({ currentTarget, clientX }: Pick<PointerEvent<HTMLDivElement>, "currentTarget" | "clientX">) => clientX - currentTarget.getBoundingClientRect().left;
  const answerKey = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey || !isAKeyThatMoves(keyboardEvent.key)) return;
    keyboardEvent.preventDefault();
    const movedTo = gapTheKeyMovesTo(keyboardEvent.key, gaps, chosen);
    if (movedTo !== null && movedTo !== chosen) onChosen(movedTo);
  };
  const marked = nearest ?? chosen;
  const shown = marked === null ? undefined : gaps[marked];
  const chosenGap = chosen === null ? undefined : gaps[chosen];
  const lastsMs = inView.toMs - inView.fromMs;
  const parts = Math.round(lastsMs / (PARTS_OF_THE_CLOCK_MS.find((partMs) => lastsMs / partMs <= 5) ?? lastsMs));
  const shareOfTheTop = tickMs === null ? 0 : tickMs / topMs;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="truncate text-2xs text-fg-2 tabular-nums" data-gap-shown={shown === undefined ? undefined : marked}>
        {shown === undefined ? "Choose a bar to see what ran in its tick." : gapWords(shown, tickMs, nowMs)}
      </p>
      <div className="flex gap-2">
        <div aria-hidden className="relative w-12 shrink-0 text-right text-2xs leading-none text-fg-3 tabular-nums">
          <span className="absolute right-0" style={{ top: ROOM_FOR_THE_MARKS }}>
            {Math.round(topMs)} ms
          </span>
          {tickMs !== null && (
            <span className="absolute right-0 translate-y-1/2" style={{ bottom: `calc((100% - ${ROOM_FOR_THE_MARKS}px) * ${shareOfTheTop})` }}>
              1 tick
            </span>
          )}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Time between pictures of ${nodeName}`}
          aria-description="Page Down and Page Up go to the long gap before or after."
          aria-valuemin={0}
          aria-valuemax={Math.max(gaps.length - 1, 0)}
          aria-valuenow={chosen ?? Math.max(gaps.length - 1, 0)}
          aria-valuetext={chosenGap === undefined ? "none chosen" : gapWords(chosenGap, tickMs, nowMs)}
          onPointerMove={(pointerEvent) => setPointedAt(acrossTheChart(pointerEvent))}
          onPointerLeave={() => setPointedAt(null)}
          onClick={(clickEvent) => {
            const pressed = gapNearestTo(bars, acrossTheChart(clickEvent));
            if (pressed !== null) onChosen(pressed);
          }}
          onKeyDown={answerKey}
          className="h-28 min-w-0 flex-1 rounded-sm border-b border-line outline-none focus-visible:ring-1 focus-visible:ring-ring"
          data-gaps-chart=""
        >
          <canvas ref={canvasRef} aria-hidden className="size-full" />
        </div>
      </div>
      <div aria-hidden className="ml-14 flex justify-between text-2xs text-fg-3 tabular-nums">
        {Array.from({ length: parts + 1 }, (_, at) => {
          const words = agoWords(inView.fromMs + (at / parts) * lastsMs, nowMs);
          return <span key={at}>{at === 0 ? words : words.replace(" ago", "")}</span>;
        })}
      </div>
    </div>
  );
}
