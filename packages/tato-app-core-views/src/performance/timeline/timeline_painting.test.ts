import { expect, test } from "vitest";
import { timeBetweenTicks } from "./beat_ticks";
import { longestGapAtEachPoint } from "./overview_painting";
import { laneOfTheNewestPicture, stretchByLane } from "./recorded_lanes";
import { LASTED_NS, MS, picturesMadeUp, recordingMadeUp } from "./recording_made_up_test_support";
import type { StretchInView } from "./stretch_in_view";
import { paintTheTimeline } from "./timeline_painting";
import { placedOneBelowAnother, timelineRowsOf } from "./timeline_rows";

const COLORS = {
  runs: "runs",
  read: "read",
  passedOver: "passedOver",
  dropped: "dropped",
  steps: "steps",
  graphics: "graphics",
  notes: "notes",
  eventsLost: "eventsLost",
  waitedForACore: "waitedForACore",
  picture: "picture",
  numbers: "numbers",
  onTime: "onTime",
  wrong: "wrong",
  words: "words",
  quietWords: "quietWords",
  line: "line",
  tickLine: "tickLine",
  heading: "heading",
  chosen: "chosen",
};

/** What was painted of the recording made up between two moments, 1,000 points wide. */
function painted(fromNs: number, toNs: number, stretch: StretchInView | null = null) {
  const filled: { color: string; left: number; width: number }[] = [];
  const words: string[] = [];
  const clippedTo: number[][] = [];
  const target: Record<string, unknown> = {
    fillStyle: "",
    fillRect: (left: number, _top: number, width: number) => filled.push({ color: String(target.fillStyle), left: Math.round(left), width: Math.round(width) }),
    fillText: (shown: string) => words.push(shown),
    measureText: (measured: string) => ({ width: measured.length * 7 }),
    rect: (left: number, top: number, width: number, height: number) => clippedTo.push([Math.round(left), top, Math.round(width), height]),
  };
  const drawing: CanvasRenderingContext2D = new Proxy(Object.create(null), {
    get: (_target, property) => Reflect.get(target, property) ?? (() => undefined),
    set: (_target, property, value) => Reflect.set(target, property, value),
  });
  const held = stretchByLane(recordingMadeUp());
  const pictures = picturesMadeUp();
  const { placed: rows } = placedOneBelowAnother(timelineRowsOf(held, pictures.row, new Set()));
  paintTheTimeline(
    { drawing, width: 1_000, height: 500, colors: COLORS, fontFamily: "sans" },
    {
      rows,
      scrolledDown: 0,
      drawn: { held, pictures, newestPicture: laneOfTheNewestPicture(pictures, LASTED_NS) },
      tickNs: timeBetweenTicks(pictures),
      inView: { from_ns: fromNs, to_ns: toNs },
      chosen: null,
      stretch,
      arrows: [],
    },
  );
  return { of: (color: string) => filled.filter((rect) => rect.color === color), words, clippedTo };
}

test("blocks are painted where they began, as long as they lasted, only those in view", () => {
  const { of } = painted(20 * MS, 40 * MS);
  expect(of("runs").filter(({ width }) => width > 1)).toEqual([
    { color: "runs", left: 0, width: 199 },
    { color: "runs", left: 500, width: 199 },
  ]);
  expect(of("steps")).toHaveLength(2);
});

test("a picture that stood too long and a step that raised have a red foot", () => {
  const { of } = painted(0, LASTED_NS);
  expect(of("wrong").map(({ left }) => left)).toEqual(expect.arrayContaining([260, 310]));
});

test("a number that does not fit its block is left out rather than cut into another", () => {
  expect(painted(0, LASTED_NS / 4).words).toContain("500");
  expect(painted(0, 4 * LASTED_NS).words.filter((shown) => /^\d+$/.test(shown) && shown.length < 3)).toEqual([]);
});

test("a stretch where events were lost is hatched over every row", () => {
  expect(painted(50 * MS, 100 * MS).clippedTo).toEqual([[200, 0, 200, 500]]);
  expect(painted(0, 50 * MS).clippedTo).toEqual([]);
});

test("a gap between two pictures shows for as long as it lasted in the overview", () => {
  const gaps = longestGapAtEachPoint(picturesMadeUp(), LASTED_NS, 100);
  expect([...gaps.slice(27, 47)].every((gap) => gap === 20 * MS)).toBe(true);
  expect(gaps[47]).toBe(10 * MS);
  expect(gaps[5]).toBe(0);
});

test("the stretch chosen is tinted as far as it is in view, between lines where it begins and ends", () => {
  const ofTheStretch = (stretch: StretchInView) => painted(20 * MS, 40 * MS, stretch).of(COLORS.chosen);
  expect(ofTheStretch({ from_ns: 25 * MS, to_ns: 30 * MS })).toEqual([
    { color: "chosen", left: 250, width: 250 },
    { color: "chosen", left: 250, width: 1 },
    { color: "chosen", left: 499, width: 1 },
  ]);
  expect(ofTheStretch({ from_ns: 10 * MS, to_ns: 30 * MS })).toEqual([
    { color: "chosen", left: 0, width: 500 },
    { color: "chosen", left: 499, width: 1 },
  ]);
  expect(ofTheStretch({ from_ns: 1 * MS, to_ns: 3 * MS })).toEqual([]);
});

test("time a thread waited for a core stands out from time on one, and from time not seen", () => {
  const { of, words } = painted(0, 10 * MS);
  expect(words).toContain("5");
  expect(of("waitedForACore")).toEqual([{ color: "waitedForACore", left: 400, width: 99 }]);
  expect(of("picture")).toContainEqual({ color: "picture", left: 500, width: 499 });
});
