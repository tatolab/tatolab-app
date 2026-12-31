// One track of the past hour drawn large: its line, a band up to the longest, what one tick comes to, the time
// nothing was measured in, and a numbered mark for each edit or busy minute of them.

import { cn } from "cn";
import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint, type PerformanceColors } from "../canvas_painting";
import { millisecondsWords } from "../live/live_words";
import { downTheChart, paintTheLines } from "../live/node_minute_painting";
import { marksOfTheEdits, numbersOnTheMark, wordsOfTheEdit, type EditOfTheHour, type MarkOfEdits } from "./edits_of_the_hour";
import { clockWords, endOfThePlaceMs, HOUR_MS, isBrokenAfter, PLACES_OF_THE_HOUR, shareOfTheHour, stretchesNotMeasured, type PlacesOfTheHour } from "./places_of_the_hour";
import { scaleOfTheTrack, titleOfTheTrack, type TrackOfTheHour } from "./tracks_of_the_hour";

const LAST_PLACE = PLACES_OF_THE_HOUR - 1;
/** How far the arrow keys and Page Up and Page Down go: ten seconds and five minutes. */
const KEYS_GO: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageDown: -30, PageUp: 30, Home: -PLACES_OF_THE_HOUR, End: PLACES_OF_THE_HOUR };
/** The room a mark's numbers take across. */
const MARK_WIDTH = 40;
/** How wide the chart is taken to be until it is measured. */
const WIDTH_BEFORE_IT_IS_MEASURED = 900;
const QUARTERS = [0, 0.25, 0.5, 0.75, 1];

const COLOR_OF_THE_KIND: Record<TrackOfTheHour["kind"], keyof PerformanceColors> = { time: "steps", graphics: "graphics", pictures: "words", messages: "words", value: "words" };

/** The color `track` is drawn in. */
export const colorOfTheTrack = (track: TrackOfTheHour, colors: PerformanceColors): string => colors[COLOR_OF_THE_KIND[track.kind]];

/** How long a tick is where a chart of `track` has room for one: `null` for a figure that is no time of a node's, or too short to be set against it. */
function tickToDraw(track: TrackOfTheHour, tickMs: number | null): number | null {
  if (tickMs === null || !track.isInMs || track.kind === "messages") return null;
  return scaleOfTheTrack(track).top >= tickMs / 2 ? tickMs : null;
}

const unitOf = ({ isInMs }: TrackOfTheHour): string => (isInMs ? " ms" : "");

/** What the place `place` of the hour came to in words. */
function placeWords(track: TrackOfTheHour, places: PlacesOfTheHour, place: number): string {
  const at = clockWords(endOfThePlaceMs(places, place), true);
  const seconds = places.secondsMeasured[place] ?? 0;
  if (seconds === 0) return `${at}: not measured`;
  const [figure, longest] = [track.line[place] ?? Number.NaN, track.longest?.[place] ?? Number.NaN];
  const measured = [
    ...(Number.isNaN(figure) ? ["none"] : [`${track.longest === null ? "" : "median "}${track.words(figure)}${unitOf(track)}`]),
    ...(Number.isNaN(longest) ? [] : [`longest ${track.words(longest)}${unitOf(track)}`]),
    ...(seconds < 10 ? [`only ${seconds} of 10 seconds measured`] : []),
  ];
  return `${at}: ${measured.join(", ")}`;
}

/** The band between the line of `track` and its longest, broken where the line is. */
function paintTheBand({ drawing, width, height, colors }: CanvasToPaint, track: TrackOfTheHour, places: PlacesOfTheHour, scale: { top: number; bottom: number }): void {
  const { line, longest } = track;
  if (longest === null) return;
  const step = width / PLACES_OF_THE_HOUR;
  const down = (figure: number) => downTheChart(figure, height, scale.top, scale.bottom);
  drawing.save();
  drawing.globalAlpha = 0.3;
  drawing.fillStyle = colorOfTheTrack(track, colors);
  let from = 0;
  for (let place = 0; place < PLACES_OF_THE_HOUR; place += 1) {
    const endsHere = Number.isNaN(line[place + 1] ?? Number.NaN) || Number.isNaN(longest[place + 1] ?? Number.NaN) || isBrokenAfter(places, place);
    if (Number.isNaN(line[place] ?? Number.NaN) || Number.isNaN(longest[place] ?? Number.NaN)) {
      from = place + 1;
      continue;
    }
    if (!endsHere) continue;
    drawing.beginPath();
    for (let at = from; at <= place; at += 1) drawing.lineTo((at + 0.5) * step, down(longest[at] ?? 0));
    for (let at = place; at >= from; at -= 1) drawing.lineTo((at + 0.5) * step, down(line[at] ?? 0));
    drawing.fill();
    from = place + 1;
  }
  drawing.restore();
}

/** What a mark says: its edit, or how many it groups and from when. */
function markWords(mark: MarkOfEdits): string {
  const [first] = mark;
  const at = clockWords(first.atMs);
  return mark.length === 1 ? `Edit ${first.number}, ${at}: ${wordsOfTheEdit(first)}` : `Edits ${first.number} to ${first.number + mark.length - 1}, from ${at}`;
}

/** `track` over the hour, with `edits` marked; pressing a mark chooses the edits it stands for. */
export function HourChart({
  track,
  places,
  tickMs,
  edits,
  chosenEdits,
  onEditsChosen,
}: {
  track: TrackOfTheHour;
  places: PlacesOfTheHour;
  /** How long a tick of the project's clock is, `null` for a clock with none. */
  tickMs: number | null;
  edits: readonly EditOfTheHour[];
  chosenEdits: ReadonlySet<string>;
  onEditsChosen: (edits: readonly string[]) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasMeasured = useCanvasMeasured(canvasRef);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  const tick = tickToDraw(track, tickMs);
  const scale = useMemo(() => scaleOfTheTrack(track, tick), [track, tick]);
  const width = canvasMeasured?.width ?? WIDTH_BEFORE_IT_IS_MEASURED;
  const marks = useMemo(() => marksOfTheEdits(edits, (MARK_WIDTH / Math.max(width, 1)) * HOUR_MS), [edits, width]);
  useCanvasPainting(
    canvasRef,
    canvasMeasured,
    useCallback(
      (canvas: CanvasToPaint) => {
        const { drawing, colors, height } = canvas;
        const step = canvas.width / PLACES_OF_THE_HOUR;
        drawing.fillStyle = colors.line;
        for (const { from, to } of stretchesNotMeasured(places)) drawing.fillRect(from * step, 0, (to - from) * step, height);
        paintTheBand(canvas, track, places, scale);
        paintTheLines(canvas, [{ figures: track.line, color: colorOfTheTrack(track, colors) }], scale.top, pointedAt, { bottom: scale.bottom, isBrokenAfter: (place) => isBrokenAfter(places, place) });
        if (tick === null) return;
        const down = Math.round(downTheChart(tick, height, scale.top, scale.bottom)) + 0.5;
        drawing.strokeStyle = colors.quietWords;
        drawing.lineWidth = 1;
        drawing.setLineDash([4, 3]);
        drawing.beginPath();
        drawing.moveTo(0, down);
        drawing.lineTo(canvas.width, down);
        drawing.stroke();
        drawing.setLineDash([]);
      },
      [track, places, scale, tick, pointedAt],
    ),
  );
  const newestMeasured = places.secondsMeasured.reduce((newest, seconds, place) => (seconds > 0 ? place : newest), 0);
  const place = pointedAt ?? newestMeasured;
  const pointAtThePlaceUnder = ({ currentTarget, clientX }: PointerEvent<HTMLDivElement>) => {
    const box = currentTarget.getBoundingClientRect();
    setPointedAt(Math.min(LAST_PLACE, Math.max(0, Math.floor(((clientX - box.left) / box.width) * PLACES_OF_THE_HOUR))));
  };
  const answerKey = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    const goes = KEYS_GO[keyboardEvent.key];
    if (goes === undefined || keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey) return;
    keyboardEvent.preventDefault();
    setPointedAt(Math.min(LAST_PLACE, Math.max(0, place + goes)));
  };
  return (
    <section aria-label={titleOfTheTrack(track)} className="flex shrink-0 flex-col gap-1.5 border-b border-studio-area-header-line px-3 py-2.5" data-hour-chart={track.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="min-w-0 truncate text-xs font-medium text-fg" data-hour-title="">
          {titleOfTheTrack(track)}
        </h3>
        <p className="text-2xs text-fg-3">{track.longest === null ? "10 seconds a point." : "Line: median. Band: up to the longest. 10 seconds a point."}</p>
      </div>
      <p className="truncate text-2xs text-fg-2 tabular-nums" data-hour-place={place}>
        {placeWords(track, places, place)}
      </p>
      <div className="flex gap-2">
        <div aria-hidden className="flex w-14 shrink-0 flex-col justify-between text-right text-2xs leading-none text-fg-3 tabular-nums">
          <span>
            {track.words(scale.top)}
            {unitOf(track)}
          </span>
          <span>{scale.bottom === 0 ? "0" : track.words(scale.bottom)}</span>
        </div>
        <div className="relative h-44 min-w-0 flex-1 border-b border-line">
          <div
            role="slider"
            tabIndex={0}
            aria-label={`${titleOfTheTrack(track)} over the past hour`}
            aria-valuemin={0}
            aria-valuemax={LAST_PLACE}
            aria-valuenow={place}
            aria-valuetext={placeWords(track, places, place)}
            onPointerMove={pointAtThePlaceUnder}
            onPointerLeave={() => setPointedAt(null)}
            onKeyDown={answerKey}
            onBlur={() => setPointedAt(null)}
            className="size-full rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <canvas ref={canvasRef} aria-hidden className="size-full" />
          </div>
          {tick !== null && (
            <span aria-hidden className="pointer-events-none absolute left-1 text-2xs text-fg-2" style={{ bottom: `calc(${((tick - scale.bottom) / (scale.top - scale.bottom)) * 100}% + 2px)` }}>
              One tick, {millisecondsWords(tick)} ms
            </span>
          )}
          {marks.map((mark) => {
            const isChosen = mark.some(({ id }) => chosenEdits.has(id));
            return (
              <span key={mark[0].id} className="pointer-events-none absolute inset-y-0 flex w-0 flex-col items-center justify-end" style={{ left: `${shareOfTheHour(places, mark[0].atMs) * 100}%` }}>
                <span aria-hidden className={cn("absolute inset-y-0 w-px", isChosen ? "bg-fg" : "bg-fg-4")} />
                <button
                  type="button"
                  aria-label={markWords(mark)}
                  aria-pressed={isChosen}
                  title={markWords(mark)}
                  onClick={() => onEditsChosen(mark.map(({ id }) => id))}
                  className={cn("pointer-events-auto relative mb-1 h-4.5 min-w-4.5 rounded-full px-1 text-2xs leading-none font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring", isChosen ? "bg-fg text-window" : "border border-line-strong bg-raised text-fg hover:bg-hover")}
                  data-hour-mark={numbersOnTheMark(mark)}
                >
                  {numbersOnTheMark(mark)}
                </button>
              </span>
            );
          })}
        </div>
      </div>
      <div aria-hidden className="ml-16 flex justify-between text-2xs text-fg-3 tabular-nums">
        {QUARTERS.map((share) => (
          <span key={share}>{clockWords(places.endsAtMs - (1 - share) * HOUR_MS)}</span>
        ))}
      </div>
    </section>
  );
}
