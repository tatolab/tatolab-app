import { SegmentedChoiceControl, type SegmentedChoice } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";

/** How long a live tab shows. */
export type HowLongIsShown = "five_seconds" | "minute" | "hour";

const MINUTE_OR_HOUR = [
  { choice: "minute", label: "1 min" },
  { choice: "hour", label: "1 hour" },
] as const satisfies readonly SegmentedChoice<HowLongIsShown>[];

const CHOICES = { minute_or_hour: MINUTE_OR_HOUR, seconds_too: [{ choice: "five_seconds", label: "5 s" }, ...MINUTE_OR_HOUR] } as const satisfies Record<string, readonly SegmentedChoice<HowLongIsShown>[]>;

/** The choice of how long a tab shows, five seconds too where it `hasSeconds`, at the end of its row. */
export function ShowTheLast({ lasts, hasSeconds = false, onChosen }: { lasts: HowLongIsShown; hasSeconds?: boolean; onChosen: (lasts: HowLongIsShown) => void }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-2 text-2xs text-fg-3">
      Show the last
      <SegmentedChoiceControl label="Show the last" choices={CHOICES[hasSeconds ? "seconds_too" : "minute_or_hour"]} chosen={lasts} onChosen={onChosen} dataAttributeOfEachSegment="data-performance-lasts" />
    </span>
  );
}
