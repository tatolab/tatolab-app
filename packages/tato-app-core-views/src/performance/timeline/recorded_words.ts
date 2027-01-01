// What a timeline says of what is on it, in words: a block's facts, and how long and when.

import { MARK_OF_A_BLOCK_THAT_RAISED, MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED, MARK_OF_A_POINT, type WhatARecordedTickCountsOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { WhatIsDrawn } from "./recorded_lanes";
import type { BlocksRow } from "./timeline_rows";

const MICROSECOND_NS = 1_000;
const MILLISECOND_NS = 1_000_000;
const SECOND_NS = 1_000_000_000;

const threeFigures = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });
const wholeNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** How long `ns` is, to three figures, as "42 µs", "23.8 ms" or "1.24 s". */
export function durationWords(ns: number): string {
  if (ns >= SECOND_NS) return `${threeFigures.format(ns / SECOND_NS)} s`;
  if (ns >= MILLISECOND_NS / 10) return `${threeFigures.format(ns / MILLISECOND_NS)} ms`;
  if (ns >= MICROSECOND_NS) return `${threeFigures.format(ns / MICROSECOND_NS)} µs`;
  return `${wholeNumber.format(ns)} ns`;
}

/** When `ns` is after the recording began, as fine as `stretchNs` of it is shown. */
export function momentWords(ns: number, stretchNs: number): string {
  const digits = Math.min(6, Math.max(1, Math.ceil(-Math.log10(stretchNs / SECOND_NS)) + 2));
  return `${(ns / SECOND_NS).toFixed(digits)} s`;
}

/** A count or an index, its thousands apart, as "8,412". */
export function countWords(count: number): string {
  return wholeNumber.format(count);
}

/** What a tick read by itself is called, by what it counts. */
export const TICK_LABELS: Record<WhatARecordedTickCountsOnTheWire, string> = { beat: "Tick", step: "Step", interval: "Its own tick", other: "Tick" };

/** What `tick` is a tick of, by the number a block states it with. */
const WHAT_TICKS_ARE_OF: Record<number, string> = { 1: "tick", 2: "step", 3: "its own tick" };

/** A block's facts: its name, then each fact in words. */
export interface WordsOfABlock {
  name: string;
  facts: string[];
}

/** The facts of the picture at `place`: how long no later one had finished, in time and in ticks. */
function wordsOfThePicture({ newestPicture, pictures }: WhatIsDrawn, place: number, group: string, tickNs: number | null): WordsOfABlock {
  const tick = pictures.picture_tick[place] ?? Number.NaN;
  const lasted = newestPicture.lasted_ns[place] ?? 0;
  const ticksAreOf = WHAT_TICKS_ARE_OF[pictures.picture_tick_counts[place] ?? 0];
  const ticksLong = tickNs === null ? "" : `, ${(lasted / tickNs).toFixed(1)} ticks`;
  return { name: Number.isNaN(tick) || ticksAreOf === undefined ? "Picture" : `Picture of ${ticksAreOf} ${countWords(tick)}`, facts: [`newest for ${durationWords(lasted)}${ticksLong}`, group, `at ${momentWords(newestPicture.began_after_ns[place] ?? 0, MILLISECOND_NS)}`] };
}

/** The facts of the block at `place` of the arrays of `row`'s lane, ticks being `tickNs` apart. */
export function wordsOfTheBlock(drawn: WhatIsDrawn, row: BlocksRow, place: number, tickNs: number | null): WordsOfABlock {
  if (row.recordedRow === null) return wordsOfThePicture(drawn, place, row.group, tickNs);
  const { blocks, names } = drawn.held.stretch;
  const standsFor = blocks.stands_for[place] ?? 1;
  const marks = blocks.marks[place] ?? 0;
  const messages = blocks.messages[place] ?? 0;
  const tick = blocks.tick[place] ?? Number.NaN;
  const ticksAreOf = WHAT_TICKS_ARE_OF[blocks.tick_counts[place] ?? 0];
  const isAPoint = (marks & MARK_OF_A_POINT) !== 0;
  const facts = [
    standsFor > 1 && `${countWords(standsFor)} close together`,
    (!isAPoint || standsFor > 1) && durationWords(blocks.lasted_ns[place] ?? 0),
    `${row.group}, ${row.look === "cores" ? row.label : row.label.toLowerCase()}`,
    messages > 0 && `${countWords(messages)} ${row.look === "events_lost" ? "lost" : messages === 1 ? "message" : "messages"}`,
    !Number.isNaN(tick) && ticksAreOf !== undefined && `${ticksAreOf} ${countWords(tick)}`,
    `at ${momentWords(blocks.began_after_ns[place] ?? 0, MILLISECOND_NS)}`,
    (marks & MARK_OF_A_BLOCK_THAT_RAISED) !== 0 && "raised",
    (marks & MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED) !== 0 && "its process died",
  ];
  return { name: names[blocks.name[place] ?? 0] ?? "", facts: facts.filter((fact): fact is string => fact !== false) };
}

const lineNumber = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4 });
const largeLineNumber = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4, notation: "compact" });

function lineNumberWords(number: number): string {
  return (Math.abs(number) < 10_000 ? lineNumber : largeLineNumber).format(number);
}

/** The lowest and highest numbers of a row in their `unit`, as "0 to 3.2", "1,695 to 1,905 MHz", "64 °C" or "0 to 68%". */
export function rangeWords(lowest: number, highest: number, unit = ""): string {
  const [least, most] = [lineNumberWords(lowest), lineNumberWords(highest)];
  return `${least === most ? most : `${least} to ${most}`}${unit === "" || unit === "%" ? "" : " "}${unit}`;
}
