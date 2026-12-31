// The past hour as every chart of it has it: 360 places of ten seconds each, the newest last, up to now.

import type { PastHourMeasured } from "@tatolab/tato-app-view-sdk/studio_readings";

const PLACE_MS = 10_000;
export const HOUR_MS = 60 * 60 * 1000;
export const PLACES_OF_THE_HOUR = HOUR_MS / PLACE_MS;

/** Where the points the runtime kept are in the hour. */
export interface PlacesOfTheHour {
  /** The clock time the hour ends at, in milliseconds since 1970. */
  readonly endsAtMs: number;
  /** The place of each point, negative for one before the hour. */
  readonly placeOf: readonly number[];
  /** How many seconds of each place were measured, 0 where the project was stopped. */
  readonly secondsMeasured: Uint8Array;
}

/** The places of `points`, in the hour up to `nowMs` of the clock. */
export function placesOfTheHour(points: PastHourMeasured["points"], nowMs: number): PlacesOfTheHour {
  const newestMs = Number(points.ended_at_unix_ms.at(-1) ?? nowMs);
  const placesSince = Math.max(0, Math.floor((nowMs - newestMs) / PLACE_MS));
  // By the clock the edits go by: the one the points are timed by stands still while a computer sleeps.
  const placeOf = points.ended_at_unix_ms.map((endedAtMs) => PLACES_OF_THE_HOUR - 1 - placesSince - Math.round((newestMs - Number(endedAtMs)) / PLACE_MS));
  const secondsMeasured = new Uint8Array(PLACES_OF_THE_HOUR);
  for (const [point, place] of placeOf.entries()) if (place >= 0 && place < PLACES_OF_THE_HOUR) secondsMeasured[place] = Number(points.seconds_measured[point] ?? 0);
  return { endsAtMs: newestMs + placesSince * PLACE_MS, placeOf, secondsMeasured };
}

/** The figure of each point of `column` at its place, `NaN` at a place with none. */
export function atEachPlace({ placeOf }: PlacesOfTheHour, column: readonly (number | bigint | null)[]): Float64Array {
  const line = new Float64Array(PLACES_OF_THE_HOUR).fill(Number.NaN);
  for (const [point, place] of placeOf.entries()) if (place >= 0 && place < PLACES_OF_THE_HOUR) line[place] = Number(column[point] ?? Number.NaN);
  return line;
}

/** The fewest seconds measured of a place that has no gap: an edit that takes the runtime long can hold one up. */
const SECONDS_WITHOUT_A_GAP = PLACE_MS / 1000 - 1;

const hasAGap = ({ secondsMeasured }: Pick<PlacesOfTheHour, "secondsMeasured">, place: number): boolean => (secondsMeasured[place] ?? 0) < SECONDS_WITHOUT_A_GAP;

/** Whether the project was stopped for some of the time between `place` and the next. */
export const isBrokenAfter = (places: PlacesOfTheHour, place: number): boolean => hasAGap(places, place) || hasAGap(places, place + 1);

/** The stretches between the first place measured and the last with time not measured in them, each by its first place and the one after its last. */
export function stretchesNotMeasured({ secondsMeasured }: PlacesOfTheHour): readonly { from: number; to: number }[] {
  const first = secondsMeasured.findIndex((seconds) => seconds > 0);
  const last = secondsMeasured.reduce((lastYet, seconds, place) => (seconds > 0 ? place : lastYet), -1);
  const stretches: { from: number; to: number }[] = [];
  for (let place = first + 1; place < last; place += 1) {
    if (!hasAGap({ secondsMeasured }, place)) continue;
    const before = stretches.at(-1);
    if (before?.to === place) before.to = place + 1;
    else stretches.push({ from: place, to: place + 1 });
  }
  return stretches;
}

/** The clock time the place `place` ends at. */
export const endOfThePlaceMs = ({ endsAtMs }: PlacesOfTheHour, place: number): number => endsAtMs - (PLACES_OF_THE_HOUR - 1 - place) * PLACE_MS;

/** How far across the hour the clock time `atMs` is, from 0 to 1. */
export const shareOfTheHour = ({ endsAtMs }: PlacesOfTheHour, atMs: number): number => Math.min(1, Math.max(0, 1 - (endsAtMs - atMs) / HOUR_MS));

/** The clock time `atMs` in hours and minutes, with seconds where `withSeconds`. */
export const clockWords = (atMs: number, withSeconds = false): string => new Date(atMs).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", ...(withSeconds ? { second: "2-digit" } : {}) });
