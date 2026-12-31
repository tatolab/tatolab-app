// How a live figure is said: a whole number of messages, a time, a value a node reports, and how long ago a second was.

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

const asReported = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
const threeFigures = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });

/** A value as a node reported it, to a thousandth, or to three figures where that is needed to tell it from none. */
export const valueWords = (value: number): string => (Math.abs(value) < 0.1 ? threeFigures : asReported).format(value);

/** `share`, from 0 to 1, as "42% of it". */
export const shareWords = (share: number): string => `${Math.round(share * 100)}% of it`;

/** What stands in a cell nothing measures. */
export const NOTHING_MEASURED = "–";

/** `ms` as a figure under a heading that says milliseconds, to a tenth, or a hundredth where that is needed to tell it from none; a dash for none measured. */
export function millisecondsWords(ms: number | null): string {
  if (ms === null) return NOTHING_MEASURED;
  if (ms > 0 && ms < 0.005) return "<0.01";
  return (ms < 0.1 ? hundredths : tenths).format(ms);
}

/** `ms` as a figure standing alone, as "4.8 ms"; a dash for none measured. */
export const timeWords = (ms: number | null): string => (ms === null ? NOTHING_MEASURED : `${millisecondsWords(ms)} ms`);
