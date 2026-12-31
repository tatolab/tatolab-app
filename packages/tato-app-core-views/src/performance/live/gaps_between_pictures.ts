// The time between one node's pictures over the last minute: how long each took to come after the one
// before it, which came late, what they come to together, and where each is drawn.

import type { FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import type { ProjectTickAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { isLate } from "../timeline/beat_ticks";

/** The time from one picture to the next, named by when the later one was finished. */
export interface GapBetweenPictures {
  /** On the machine's clock, in milliseconds. */
  readonly endedAtMs: number;
  readonly gapMs: number;
  readonly isLate: boolean;
  /** Whether the project's time was held as the later one was finished. */
  readonly isWhileHeld: boolean;
  /** The tick of the project's clock the later one is of; `null` for one of none. */
  readonly tick: ProjectTickAsked | null;
}

/** What the gaps of the last minute come to; `null` where there are too few pictures to say. */
export interface FiguresOfTheGaps {
  readonly picturesASecond: number;
  readonly medianMs: number | null;
  readonly ninetyNinthPercentileMs: number | null;
  readonly lateCount: number;
}

const A_SECOND_MS = 1_000;
const A_MINUTE_MS = 60_000;

/** How much further the machine's clock is than the newest picture before pictures have stopped coming: they are sent a few times a second. */
const PICTURES_STOPPED_AFTER_MS = 500;

/** The end of the minute shown: the newest picture of `held`, or, once they stop coming, the clock as of `measuredAtMs`, the last it is known of. */
export function endOfTheMinuteShown({ pictures }: FinishedPicturesHeld, measuredAtMs: number): number {
  const newestMs = pictures.at(-1)?.finishedAtMs ?? 0;
  return measuredAtMs - newestMs > PICTURES_STOPPED_AFTER_MS ? measuredAtMs : newestMs;
}

/** The gaps between the pictures of `held` finished in the minute up to `nowMs`, the oldest first. */
export function gapsBetweenPictures({ pictures, tickMs }: FinishedPicturesHeld, nowMs: number): readonly GapBetweenPictures[] {
  return pictures.flatMap(({ finishedAtMs, tick, beatEpoch, isWhileHeld }, place) => {
    const before = pictures[place - 1];
    if (before === undefined || finishedAtMs < nowMs - A_MINUTE_MS) return [];
    const gapMs = finishedAtMs - before.finishedAtMs;
    return [{ endedAtMs: finishedAtMs, gapMs, isLate: isLate(gapMs, tickMs), isWhileHeld, tick: tick === null || beatEpoch === null ? null : { tick, beat_epoch: beatEpoch } }];
  });
}

/** What `share` of `inOrder`, the least first, are no greater than; `null` of none. */
const percentileOf = (inOrder: readonly number[], share: number): number | null => inOrder[Math.max(Math.ceil(share * inOrder.length) - 1, 0)] ?? null;

/** What `gaps` come to, the pictures a second being those of the second up to `nowMs`. */
export function figuresOfTheGaps(gaps: readonly GapBetweenPictures[], nowMs: number): FiguresOfTheGaps {
  const inOrder = gaps.map(({ gapMs }) => gapMs).sort((one, other) => one - other);
  return {
    picturesASecond: gaps.filter(({ endedAtMs }) => endedAtMs > nowMs - A_SECOND_MS).length,
    medianMs: percentileOf(inOrder, 0.5),
    ninetyNinthPercentileMs: percentileOf(inOrder, 0.99),
    lateCount: gaps.filter((gap) => gap.isLate).length,
  };
}

/** The nearest late gap of `gaps` before (-1) or after (1) the one at `place`; with none chosen, the last of all before and the first of all after. `null` for none. */
export function lateGapFrom(gaps: readonly GapBetweenPictures[], place: number | null, direction: -1 | 1): number | null {
  const last = gaps.length - 1;
  const from = place === null ? (direction === 1 ? 0 : last) : place + direction;
  for (let at = from; at >= 0 && at <= last; at += direction) {
    if (gaps[at]?.isLate === true) return at;
  }
  return null;
}

/** The keys that move from gap to gap. */
const KEYS_THAT_MOVE = ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End", "PageDown", "PageUp"];

/** Whether `key` is one that moves from gap to gap. */
export const isAKeyThatMoves = (key: string): boolean => KEYS_THAT_MOVE.includes(key);

/** The gap a key moves to from the one at `place`, or from the last with none chosen: beside it, the late one before or after, or an end; `place` itself where there is no late one, and `null` for another key. */
export function gapTheKeyMovesTo(key: string, gaps: readonly GapBetweenPictures[], place: number | null): number | null {
  const last = gaps.length - 1;
  if (last < 0) return null;
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return place === null ? last : Math.max(place - 1, 0);
    case "ArrowRight":
    case "ArrowUp":
      return place === null ? last : Math.min(place + 1, last);
    case "Home":
      return 0;
    case "End":
      return last;
    case "PageDown":
      return lateGapFrom(gaps, place, -1) ?? place;
    case "PageUp":
      return lateGapFrom(gaps, place, 1) ?? place;
    default:
      return null;
  }
}

/** The part of the machine's clock a chart of gaps shows. */
export interface GapsInView {
  readonly fromMs: number;
  readonly toMs: number;
}

/** The last `lastsMs` up to `nowMs`, or, where the gap chosen ended outside of them, as long a part around it. */
export function partOfTheMinuteInView(lastsMs: number, nowMs: number, chosen: GapBetweenPictures | null): GapsInView {
  if (chosen === null || chosen.endedAtMs > nowMs - lastsMs) return { fromMs: nowMs - lastsMs, toMs: nowMs };
  const fromMs = Math.max(chosen.endedAtMs - lastsMs / 2, nowMs - A_MINUTE_MS);
  return { fromMs, toMs: fromMs + lastsMs };
}

/** One bar of a chart: the gap it is as tall as, by its place, the first and the last of those it stands for, and where it is drawn across. */
export interface BarOfAGap {
  readonly place: number;
  readonly first: number;
  readonly last: number;
  readonly left: number;
  readonly width: number;
}

/** The narrowest a bar is with the room beside it, in points. */
const NARROWEST_STEP = 3;
/** The widest a bar is drawn, in points. */
const WIDEST_BAR = 24;

/** The bars of `gaps` in view on a chart `width` points across: one for each where they fit, else one for the longest of those that share a step. */
export function barsOfTheGaps(gaps: readonly GapBetweenPictures[], { fromMs, toMs }: GapsInView, medianMs: number | null, width: number): readonly BarOfAGap[] {
  const pointsAMs = width / (toMs - fromMs);
  const inView = gaps.map((gap, place) => ({ gap, place })).filter(({ gap }) => gap.endedAtMs > fromMs && gap.endedAtMs <= toMs);
  const step = (medianMs ?? 0) * pointsAMs;
  if (step >= NARROWEST_STEP) {
    const barWidth = Math.min(step - 1, WIDEST_BAR);
    return inView.map(({ gap, place }) => ({ place, first: place, last: place, left: (gap.endedAtMs - fromMs) * pointsAMs - barWidth, width: barWidth }));
  }
  // The steps stay where they are on the clock as the chart moves on, so no bar trades gaps with the next.
  const stepMs = NARROWEST_STEP / pointsAMs;
  const steps = new Map<number, { place: number; first: number; last: number }>();
  for (const { gap, place } of inView) {
    const at = Math.floor(gap.endedAtMs / stepMs);
    const { place: longest, first } = steps.get(at) ?? { place, first: place };
    steps.set(at, { place: gap.gapMs > (gaps[longest]?.gapMs ?? 0) ? place : longest, first, last: place });
  }
  return [...steps].map(([at, step]) => ({ ...step, left: (at * stepMs - fromMs) * pointsAMs, width: NARROWEST_STEP - 1 }));
}

/** Whether `bar` stands for the gap at `place`. */
export const standsFor = ({ first, last }: BarOfAGap, place: number | null): boolean => place !== null && first <= place && place <= last;

/** The gap whose bar is nearest to `across` points; `null` where none is drawn. */
export function gapNearestTo(bars: readonly BarOfAGap[], across: number): number | null {
  const distance = ({ left, width }: BarOfAGap) => Math.abs(left + width / 2 - across);
  return bars.reduce<BarOfAGap | null>((nearest, bar) => (nearest === null || distance(bar) < distance(nearest) ? bar : nearest), null)?.place ?? null;
}
