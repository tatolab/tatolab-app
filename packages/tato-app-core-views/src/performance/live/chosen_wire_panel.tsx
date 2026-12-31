import { KeyValueRows, type KeyValueRow } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import { pinTypeWords } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import { useCallback } from "react";
import { ShowOnTheGraphButton } from "./show_on_the_graph_button";
import type { CanvasToPaint } from "../canvas_painting";
import { countWords } from "../timeline/recorded_words";
import { rateWords, whenTheSecondWasWords } from "./live_words";
import { MinuteChart } from "./minute_chart";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";
import { mostInASecond, paintTheMinute } from "./wire_minute_painting";
import { rateOf, type FiguresOfAWire, type WireOfTheMinute } from "./wires_of_the_minute";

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

function WiresMinute({ figures, title }: { figures: FiguresOfAWire; title: string }) {
  return (
    <MinuteChart
      title={`${title}, a second`}
      label={`${title}, each second of the last minute`}
      mostWords={rateWords(mostInASecond(figures))}
      drawn={WHAT_BECAME_OF_MESSAGES}
      secondWords={(second) => secondWords(figures, second)}
      paint={useCallback((canvas: CanvasToPaint, secondPointedAt: number | null) => paintTheMinute(canvas, figures, secondPointedAt), [figures])}
    />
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
export function ChosenWirePanel({ wire, onShownOnTheGraph }: { wire: WireOfTheMinute; onShownOnTheGraph: () => void }) {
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
        <WiresMinute figures={figures} title={title} />
      )}
      <div className="w-72 max-w-full text-2xs">
        <KeyValueRows rows={facts} />
        <ShowOnTheGraphButton onShown={onShownOnTheGraph} />
      </div>
    </section>
  );
}
