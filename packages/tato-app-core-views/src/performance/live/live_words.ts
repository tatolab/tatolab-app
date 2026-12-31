// How a live figure is said: a whole number of messages, and how long ago a second was.

import { countWords } from "../timeline/recorded_words";
import { SECONDS_OF_THE_MINUTE } from "./seconds_of_the_minute";

/** A rate as whole messages, "<1" for fewer than one that is not none; `""` for none measured. */
export function rateWords(rate: number | null): string {
  if (rate === null) return "";
  return rate > 0 && rate < 0.5 ? "<1" : countWords(Math.round(rate));
}

/** When the second `second` of the minute shown was: "now" for the last, else as "12 s ago". */
export function whenTheSecondWasWords(second: number): string {
  const ago = SECONDS_OF_THE_MINUTE - 1 - second;
  return ago === 0 ? "now" : `${ago} s ago`;
}

const tenths = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hundredths = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** What stands in a cell nothing measures. */
export const NOTHING_MEASURED = "–";

/** `ms` as a figure under a heading that says milliseconds, to a tenth, or a hundredth where that is needed to tell it from none; a dash for none measured. */
export function millisecondsWords(ms: number | null): string {
  if (ms === null) return NOTHING_MEASURED;
  if (ms > 0 && ms < 0.005) return "<0.01";
  return (ms < 0.1 ? hundredths : tenths).format(ms);
}
