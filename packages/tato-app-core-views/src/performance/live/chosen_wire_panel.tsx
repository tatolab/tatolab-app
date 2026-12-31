import { KeyValueRows, type KeyValueRow } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import { pinTypeWords } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import { cn } from "cn";
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { countWords } from "../timeline/recorded_words";
import { rateWords, whenTheSecondWasWords } from "./live_words";
import { mostInASecond, paintTheMinute } from "./wire_minute_painting";
import { rateOf, SECONDS_OF_THE_MINUTE, type FiguresOfAWire, type WireOfTheMinute } from "./wires_of_the_minute";

const LAST_SECOND = SECONDS_OF_THE_MINUTE - 1;
const SECONDS_NAMED = ["1 min ago", "45 s", "30 s", "15 s", "now"];

/** What became of messages, each by its name and its color. */
const WHAT_BECAME_OF_MESSAGES = [
  { count: "read", name: "Read", swatch: "bg-(--studio-wire-read)" },
  { count: "passed_over", name: "Passed over", swatch: "bg-(--studio-wire-passed-over)" },
  { count: "dropped", name: "Dropped", swatch: "bg-warn" },
] as const;

/** What the second `second` of `figures` came to, in words. */
function secondWords(figures: FiguresOfAWire, second: number): string {
  if (rateOf(figures, "read", second) === null) return `${whenTheSecondWasWords(second)}: not measured`;
  return `${whenTheSecondWasWords(second)}: ${WHAT_BECAME_OF_MESSAGES.map(({ count, name }) => `${rateWords(rateOf(figures, count, second))} ${name.toLowerCase()}`).join(", ")}`;
}

/** The second the arrow keys, Home and End move to from `second`, or `null` for any other key. */
function secondTheKeyMovesTo(key: string, second: number): number | null {
  if (key === "ArrowLeft") return Math.max(0, second - 1);
  if (key === "ArrowRight") return Math.min(LAST_SECOND, second + 1);
  if (key === "Home") return 0;
  return key === "End" ? LAST_SECOND : null;
}

/** A wire's minute, a bar a second, with what the second pointed at or stepped to with the arrow keys came to, the last until one is. */
function MinuteChart({ figures, title }: { figures: FiguresOfAWire; title: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pointedAt, setPointedAt] = useState<number | null>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintTheMinute(canvas, figures, pointedAt), [figures, pointedAt]),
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
        <h3 className="min-w-0 truncate text-xs font-medium text-fg">{title}, a second</h3>
        <span className="text-2xs text-fg-2 tabular-nums" data-live-wire-second={second}>
          {secondWords(figures, second)}
        </span>
        <span className="ml-auto flex gap-3 text-2xs text-fg-2">
          {WHAT_BECAME_OF_MESSAGES.map(({ name, swatch }) => (
            <span key={name} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 rounded-[2px]", swatch)} />
              {name}
            </span>
          ))}
        </span>
      </div>
      <div className="flex gap-2">
        <span className="w-8 shrink-0 text-right text-2xs leading-none text-fg-3 tabular-nums">{rateWords(mostInASecond(figures))}</span>
        <div className="min-w-0 flex-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label={`${title}, each second of the last minute`}
            aria-valuemin={0}
            aria-valuemax={LAST_SECOND}
            aria-valuenow={second}
            aria-valuetext={secondWords(figures, second)}
            onPointerMove={pointAtTheSecondUnder}
            onPointerLeave={() => setPointedAt(null)}
            onKeyDown={answerKey}
            onBlur={() => setPointedAt(null)}
            className="h-18 rounded-sm border-b border-line outline-none focus-visible:ring-1 focus-visible:ring-ring"
            data-live-wire-minute=""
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

/** The first second of the minute a message was dropped in, in words, or that none was. */
function firstDropWords(figures: FiguresOfAWire): string {
  for (let second = 0; second < SECONDS_OF_THE_MINUTE; second += 1) if ((rateOf(figures, "dropped", second) ?? 0) > 0) return whenTheSecondWasWords(second);
  return "None in this minute";
}

function ageWords({ ageOfTheLastReadMs, ageOfTheOldestReadMs }: FiguresOfAWire): string {
  if (ageOfTheLastReadMs === null) return "Not measured";
  const latest = `${Math.round(ageOfTheLastReadMs)} ms`;
  return ageOfTheOldestReadMs === null ? latest : `${latest}, ${Math.round(ageOfTheOldestReadMs)} ms at most`;
}

/** The wire chosen in the list: its minute, larger, beside what else is known of it. */
export function ChosenWirePanel({ wire }: { wire: WireOfTheMinute }) {
  const title = `${wire.wire.source.node} to ${wire.wire.target.node}`;
  const { carries } = wire.wire;
  const { figures } = wire;
  const facts: readonly KeyValueRow[] = [
    ["Carries", carries === undefined || carries === null ? wire.carries : pinTypeWords(carries)],
    ...(figures === null
      ? []
      : ([
          ["First drop", firstDropWords(figures)],
          ["Age", <span title="How old the content was as it was read, in the last second">{ageWords(figures)}</span>],
          ["In all", <span title="Since this wire was made">{`${countWords(figures.totals.dropped)} dropped of ${countWords(figures.totals.sent)} sent`}</span>],
        ] satisfies KeyValueRow[])),
  ];
  return (
    <section aria-label={title} className="flex shrink-0 flex-wrap gap-x-6 gap-y-3 border-t border-studio-area-header-line px-3 py-2.5" data-live-wire-chosen={wire.id}>
      {figures === null ? (
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xs font-medium text-fg">{title}</h3>
          <p className="mt-1 text-2xs text-fg-2">Worked out at each read, so no messages are sent on it.</p>
        </div>
      ) : (
        <MinuteChart figures={figures} title={title} />
      )}
      <div className="w-72 max-w-full text-2xs">
        <KeyValueRows rows={facts} />
      </div>
    </section>
  );
}
