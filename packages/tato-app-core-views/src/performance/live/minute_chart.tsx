// The last minute of one figure or more, drawn large, with a readout of the second pointed at.

import { cn } from "cn";
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";

const LAST_SECOND = SECONDS_OF_THE_MINUTE - 1;
const SECONDS_NAMED = ["1 min ago", "45 s", "30 s", "15 s", "now"];

/** The second the arrow keys, Home and End move to from `second`, or `null` for any other key. */
function secondTheKeyMovesTo(key: string, second: number): number | null {
  if (key === "ArrowLeft") return Math.max(0, second - 1);
  if (key === "ArrowRight") return Math.min(LAST_SECOND, second + 1);
  if (key === "Home") return 0;
  return key === "End" ? LAST_SECOND : null;
}

/** A minute under `title`, painted by `paint`, with what the second pointed at or stepped to with the arrow keys came to, the last until one is. */
export function MinuteChart({
  title,
  label,
  mostWords,
  drawn,
  secondWords,
  paint,
}: {
  title: string;
  /** The chart's accessible name. */
  label: string;
  /** What the top of the chart is. */
  mostWords: string;
  /** What is drawn, each by its name and its color. */
  drawn: readonly { name: string; swatch: string }[];
  /** What the second `second` came to, in words. */
  secondWords: (second: number) => string;
  /** Paints the minute, the second `secondPointedAt` marked. It paints again each time it is another function. */
  paint: (canvas: CanvasToPaint, secondPointedAt: number | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paint(canvas, pointedAt), [paint, pointedAt]),
  );
  const second = pointedAt ?? LAST_SECOND;
  const pointAtTheSecondUnder = ({ currentTarget, clientX }: PointerEvent<HTMLDivElement>) => {
    const box = currentTarget.getBoundingClientRect();
    setPointedAt(Math.min(LAST_SECOND, Math.max(0, Math.floor(((clientX - box.left) / box.width) * SECONDS_OF_THE_MINUTE))));
  };
  const answerKey = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    const movedTo = secondTheKeyMovesTo(keyboardEvent.key, second);
    if (movedTo === null) return;
    keyboardEvent.preventDefault();
    setPointedAt(movedTo);
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 className="min-w-0 truncate text-xs font-medium text-fg">{title}</h3>
        <span className="text-2xs text-fg-2 tabular-nums" data-minute-second={second}>
          {secondWords(second)}
        </span>
        <span className="ml-auto flex gap-3 text-2xs text-fg-2">
          {drawn.map(({ name, swatch }) => (
            <span key={name} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 rounded-[2px]", swatch)} />
              {name}
            </span>
          ))}
        </span>
      </div>
      <div className="flex gap-2">
        <span className="w-11 shrink-0 text-right text-2xs leading-none text-fg-3 tabular-nums">{mostWords}</span>
        <div className="min-w-0 flex-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={LAST_SECOND}
            aria-valuenow={second}
            aria-valuetext={secondWords(second)}
            onPointerMove={pointAtTheSecondUnder}
            onPointerLeave={() => setPointedAt(null)}
            onKeyDown={answerKey}
            onBlur={() => setPointedAt(null)}
            className="h-18 rounded-sm border-b border-line outline-none focus-visible:ring-1 focus-visible:ring-ring"
            data-minute-chart=""
          >
            <canvas ref={canvasRef} aria-hidden className="size-full" />
          </div>
          <div aria-hidden className="mt-1 flex justify-between text-2xs text-fg-3">
            {SECONDS_NAMED.map((words) => (
              <span key={words}>{words}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
