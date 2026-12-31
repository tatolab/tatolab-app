// What can be drawn of a node or a wire over the past hour, each a figure every ten seconds: a middle one
// with the longest beside it where the runtime gives both.

import type { NodeOverThePastHour, PastHourMeasured, WireOverThePastHour } from "@tatolab/tato-app-view-sdk/studio_readings";
import { countWords } from "../timeline/recorded_words";
import { millisecondsWords, NOTHING_MEASURED, valueWords } from "../live/live_words";
import { topOfTheScale } from "../live/node_minute_painting";
import { endWords } from "../live/wires_of_the_minute";
import { atEachPlace, type PlacesOfTheHour } from "./places_of_the_hour";

/** What a figure is of, which its color goes by. */
type WhatATrackIsOf = "time" | "graphics" | "pictures" | "messages" | "value";

/** One line that can be drawn over the hour. */
export interface TrackOfTheHour {
  readonly id: string;
  /** The node or wire it is of. */
  readonly of: string;
  /** What it is of the node or wire, with its unit, as "graphics ms a run". */
  readonly figure: string;
  readonly kind: WhatATrackIsOf;
  readonly line: Float64Array;
  /** The longest at each place, where the line is the median. */
  readonly longest: Float64Array | null;
  /** Whether it is a time that a tick of the project's clock can be set against. */
  readonly isInMs: boolean;
  /** What a figure of it is under a heading that gives its unit. */
  readonly words: (figure: number) => string;
}

/** What `track` is called: whose it is, then what of it. */
export const titleOfTheTrack = ({ of, figure }: TrackOfTheHour): string => `${of}, ${figure}`;

const isAny = (line: Float64Array): boolean => line.some((figure) => !Number.isNaN(figure));
const isAnyBut0 = (line: Float64Array): boolean => line.some((figure) => figure > 0);

/** A rate to a tenth, or whole where it is none or ten and up. */
const rateWords = (rate: number): string => (rate === 0 || rate >= 10 ? countWords(rate) : millisecondsWords(rate));

/** `line` with each figure turned into another by what is at its place in `by`. */
const eachBy = (line: Float64Array, by: Float64Array | Uint8Array, turned: (figure: number, by: number) => number): Float64Array => line.map((figure, place) => turned(figure, by[place] ?? Number.NaN));

const aSecond = (count: number, seconds: number): number => (seconds > 0 ? count / seconds : Number.NaN);

/** Everything the hour tells of the node `did`, `onlyItsPictures` where that is all to be shown. */
function tracksOfANode(did: NodeOverThePastHour, places: PlacesOfTheHour, onlyItsPictures: boolean): readonly TrackOfTheHour[] {
  const lineOf = (column: readonly (number | bigint | null)[]) => atEachPlace(places, column);
  const runs = lineOf(did.runs);
  const runsASecond = eachBy(runs, places.secondsMeasured, aSecond);
  const aRun = (msASecond: readonly (number | null)[]) => eachBy(lineOf(msASecond), runsASecond, (ms, ran) => (ran > 0 ? ms / ran : Number.NaN));
  const track = (figure: string, kind: WhatATrackIsOf, line: Float64Array, more: Partial<TrackOfTheHour> = {}): TrackOfTheHour => ({ id: JSON.stringify(["node", did.node_id, kind, figure]), of: did.node, figure, kind, line, longest: null, isInMs: false, words: rateWords, ...more });
  const inMs = { isInMs: true, words: (ms: number) => millisecondsWords(ms) };
  const pictures = eachBy(lineOf(did.pictures), places.secondsMeasured, aSecond);
  const tracksOfItsPictures = isAnyBut0(pictures) ? [track("pictures a second", "pictures", pictures), track("ms between pictures", "pictures", lineOf(did.median_gap_ms), { ...inMs, longest: lineOf(did.longest_gap_ms) })] : [];
  // The Frames tab is about the time between pictures, so that comes first there.
  if (onlyItsPictures) return tracksOfItsPictures.filter(({ line }) => isAny(line)).reverse();
  const ticksSkipped = lineOf(did.ticks_skipped);
  return [
    track("ms a run", "time", lineOf(did.median_ms), { ...inMs, longest: lineOf(did.longest_ms) }),
    track("processor ms a run", "time", aRun(did.processor_ms_a_second), inMs),
    track("graphics ms a run", "graphics", aRun(did.graphics_ms_a_second), inMs),
    ...tracksOfItsPictures,
    ...(isAnyBut0(ticksSkipped) ? [track("ticks skipped a second", "time", eachBy(ticksSkipped, places.secondsMeasured, aSecond))] : []),
    ...did.values.map(({ name, last_value }) => track(name, "value", lineOf(last_value), { words: valueWords })),
  ].filter(({ line }) => isAny(line));
}

/** Everything the hour tells of the wire `did`. */
function tracksOfAWire(did: WireOverThePastHour, places: PlacesOfTheHour): readonly TrackOfTheHour[] {
  const of = `${endWords(did.source)} to ${endWords(did.target)}`;
  const lineOf = (column: readonly (number | bigint | null)[]) => atEachPlace(places, column);
  const track = (figure: string, line: Float64Array, more: Partial<TrackOfTheHour> = {}): TrackOfTheHour => ({ id: JSON.stringify(["wire", did.source.node_id, did.source.port, did.target.node_id, did.target.port, figure]), of, figure, kind: "messages", line, longest: null, isInMs: false, words: rateWords, ...more });
  const rateOf = (figure: string, column: readonly (number | bigint | null)[]) => track(figure, eachBy(lineOf(column), places.secondsMeasured, aSecond));
  return [
    rateOf("sent a second", did.sent),
    rateOf("read a second", did.read),
    ...[rateOf("passed over a second", did.passed_over), rateOf("dropped a second", did.dropped)].filter(({ line }) => isAnyBut0(line)),
    track("ms old as it was read", lineOf(did.median_age_ms), { isInMs: true, words: (ms) => millisecondsWords(ms), longest: lineOf(did.longest_age_ms) }),
  ].filter(({ line }) => isAny(line));
}

/** Everything `measured` tells of the nodes of the ids and the wires of the links `drawn` that can be drawn, in their order; of a node only its pictures where `onlyPictures`. */
export function tracksOfTheHour(measured: PastHourMeasured, places: PlacesOfTheHour, drawn: readonly string[], onlyPictures: boolean): readonly TrackOfTheHour[] {
  return drawn.flatMap((id) => [
    ...measured.nodes.filter(({ node_id }) => node_id === id).flatMap((node) => tracksOfANode(node, places, onlyPictures)),
    ...measured.wires.filter(({ link }) => link === id).flatMap((wire) => tracksOfAWire(wire, places)),
  ]);
}

/** The scale of a chart of `track`: 0 at its foot, or under it for one that goes below, and `tickMs` within it where that is given. */
export function scaleOfTheTrack({ line, longest }: TrackOfTheHour, tickMs: number | null = null): { top: number; bottom: number } {
  let [highest, lowest] = [tickMs ?? 0, 0];
  for (const figures of longest === null ? [line] : [line, longest]) {
    for (const figure of figures) {
      if (figure > highest) highest = figure;
      if (figure < lowest) lowest = figure;
    }
  }
  return { top: highest === 0 && lowest < 0 ? 0 : topOfTheScale(highest), bottom: lowest < 0 ? -topOfTheScale(-lowest) : 0 };
}

/** The first figure of `track` in the hour and the last, in words. */
export function firstAndLastWords({ line, words }: TrackOfTheHour): { first: string; last: string } {
  const measured = line.filter((figure) => !Number.isNaN(figure));
  const wordsOf = (figure: number | undefined) => (figure === undefined ? NOTHING_MEASURED : words(figure));
  return { first: wordsOf(measured[0]), last: wordsOf(measured.at(-1)) };
}
