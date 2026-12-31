import type { FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import { expect, test } from "vitest";
import { barsOfTheGaps, endOfTheMinuteShown, figuresOfTheGaps, gapNearestTo, gapsBetweenPictures, gapTheKeyMovesTo, lateGapFrom, partOfTheMinuteInView, standsFor } from "./gaps_between_pictures";

/** The pictures finished at each of `atMs`, on ticks 20 ms apart. */
const pictures = (atMs: readonly number[], tickMs: number | null = 20): FinishedPicturesHeld => ({
  tickMs,
  untimed: [],
  pictures: atMs.map((finishedAtMs, place) => ({ finishedAtMs, tick: place + 100, beatEpoch: 1, isWhileHeld: false })),
});

/** A minute of pictures 20 ms apart that ends at 60 s, without those of the ticks in `missed`. */
const minuteWithout = (missed: readonly number[]) => pictures(Array.from({ length: 3_001 }, (_, tick) => tick).filter((tick) => !missed.includes(tick)).map((tick) => tick * 20));



test("a gap is late from more than one and a half ticks, and never on a clock with no tick", () => {
  const at = [0, 20, 50, 80.1, 100];
  expect(gapsBetweenPictures(pictures(at), 100).map(({ gapMs, isLate, tick }) => [Math.round(gapMs), isLate, tick?.tick])).toEqual([
    [20, false, 101],
    [30, false, 102],
    [30, true, 103],
    [20, false, 104],
  ]);
  expect(gapsBetweenPictures(pictures(at, null), 100).some(({ isLate }) => isLate)).toBe(false);
});

test("the figures are of the last minute, and the pictures a second fall as they stop coming", () => {
  const held = minuteWithout([1_000, 2_000, 2_001]);
  const gaps = gapsBetweenPictures(held, 60_000);
  expect(figuresOfTheGaps(gaps, 60_000)).toEqual({ picturesASecond: 50, medianMs: 20, ninetyNinthPercentileMs: 20, lateCount: 2 });
  const halfASecondOn = gapsBetweenPictures(held, 60_500);
  expect(figuresOfTheGaps(halfASecondOn, 60_500).picturesASecond).toBe(25);
  expect(gaps.length - halfASecondOn.length).toBe(24);
  expect(figuresOfTheGaps([], 0)).toEqual({ picturesASecond: 0, medianMs: null, ninetyNinthPercentileMs: null, lateCount: 0 });
});

test("the minute ends with the newest picture, and goes on with the clock once pictures stop coming", () => {
  const held = pictures([980, 1_000]);
  expect([endOfTheMinuteShown(held, 900), endOfTheMinuteShown(held, 1_400), endOfTheMinuteShown(held, 1_600)]).toEqual([1_000, 1_000, 1_600]);
});

test("stepping goes from one late gap to the next over the whole minute, and stays put past the last", () => {
  const gaps = gapsBetweenPictures(minuteWithout([500, 1_500]), 60_000);
  const [first, second] = [lateGapFrom(gaps, null, 1), lateGapFrom(gaps, null, -1)];
  expect([first, second].map((at) => gaps[at ?? -1]?.endedAtMs)).toEqual([501 * 20, 1_501 * 20]);
  expect([lateGapFrom(gaps, first, 1), lateGapFrom(gaps, second, -1), lateGapFrom(gaps, second, 1), lateGapFrom(gaps, first, -1)]).toEqual([second, first, null, null]);
  expect(["PageUp", "PageDown", "ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End", "a"].map((key) => gapTheKeyMovesTo(key, gaps, first))).toEqual([second, first, (first ?? 0) - 1, (first ?? 0) - 1, (first ?? 0) + 1, (first ?? 0) + 1, 0, gaps.length - 1, null]);
  expect(gapTheKeyMovesTo("Home", [], null)).toBeNull();
});

test("every late gap of a minute has a bar though each stands for several pictures, and the bars stay on their pictures as time goes on", () => {
  const held = minuteWithout([500, 1_500, 1_501, 2_900]);
  const lateBarsAt = (nowMs: number) => {
    const gaps = gapsBetweenPictures(held, nowMs);
    const bars = barsOfTheGaps(gaps, { fromMs: nowMs - 60_000, toMs: nowMs }, 20, 600);
    expect(bars.length).toBeLessThanOrEqual(201);
    expect(gaps.every((_, place) => bars.filter((bar) => standsFor(bar, place)).length === 1)).toBe(true);
    return bars.filter((bar) => gaps[bar.place]?.isLate).map((bar) => gaps[bar.place]?.endedAtMs);
  };
  expect(lateBarsAt(60_000)).toEqual([501 * 20, 1_502 * 20, 2_901 * 20]);
  expect(lateBarsAt(60_130)).toEqual([501 * 20, 1_502 * 20, 2_901 * 20]);
});

test("each picture has its own bar where they fit, ending where it finished, and a press takes the nearest", () => {
  const gaps = gapsBetweenPictures(minuteWithout([2_990]), 60_000);
  const bars = barsOfTheGaps(gaps, { fromMs: 59_000, toMs: 60_000 }, 20, 500);
  expect(bars).toHaveLength(49);
  expect(bars.at(-1)).toEqual({ place: gaps.length - 1, first: gaps.length - 1, last: gaps.length - 1, left: 491, width: 9 });
  const late = lateGapFrom(gaps, null, -1);
  expect(gapNearestTo(bars, 409)).toBe(late);
  expect(gapNearestTo([], 10)).toBeNull();
});

test("a gap chosen outside of the seconds shown is brought into view, within the minute", () => {
  const gaps = gapsBetweenPictures(minuteWithout([]), 60_000);
  const chosenAt = (endedAtMs: number) => partOfTheMinuteInView(5_000, 60_000, gaps.find((gap) => gap.endedAtMs === endedAtMs) ?? null);
  expect([chosenAt(-1), chosenAt(58_000), chosenAt(30_000), chosenAt(1_000)]).toEqual([
    { fromMs: 55_000, toMs: 60_000 },
    { fromMs: 55_000, toMs: 60_000 },
    { fromMs: 27_500, toMs: 32_500 },
    { fromMs: 0, toMs: 5_000 },
  ]);
});
