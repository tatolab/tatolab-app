import type { TotalOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { barTheKeyMovesTo, flameGraphBarsOf, type FlameGraphBar } from "./flame_graph_layout";
import { totalsMadeUp } from "./recording_made_up_test_support";

const { totals } = totalsMadeUp();
const RUNS = 0;
const RENDER = 2;
const UPLOAD = 3;

function total(name: string, insideOf: number | null, lasted: number): TotalOfRecordedBlocks {
  return { name, kind: insideOf === null ? "node" : "blocks", row: 1, node: name, inside_of: insideOf, block_count: 1, lasted_ns_in_all: lasted, lasted_ns_outside_of_those_inside: 0, median_lasted_ns: lasted, longest_lasted_ns: lasted, median_graphics_work: null, bytes_uploaded_in_all: null };
}

test("a step is below its run, as wide as its share of it, and a pass on the graphics card is none of its time", () => {
  expect(flameGraphBarsOf(totals, null)).toEqual([
    { place: RUNS, depth: 0, from: 0, width: 1 },
    { place: RENDER, depth: 1, from: 0, width: 0.25 },
    { place: UPLOAD, depth: 2, from: 0, width: 0.05 },
  ]);
});

test("nodes are side by side, and steps that took longer in all than their run share its width", () => {
  const bars = flameGraphBarsOf([total("one", null, 60), total("decode", 0, 90), total("other", null, 40), total("sort", 0, 30)], null);
  expect(bars.map(({ place, from, width }) => [place, from, width].map((number) => Math.round(number * 1_000) / 1_000))).toEqual([
    [0, 0, 0.6],
    [2, 0.6, 0.4],
    [1, 0, 0.45],
    [3, 0.45, 0.15],
  ]);
});

test("the total chosen fills the width under what it is inside of", () => {
  expect(flameGraphBarsOf(totals, UPLOAD).map(({ place, depth, width }) => [place, depth, width])).toEqual([[RUNS, 0, 1], [RENDER, 1, 1], [UPLOAD, 2, 1]]);
});

test("the arrow keys go up to what a bar is inside of, down into it, and to the bar beside it", () => {
  const bars = flameGraphBarsOf([total("one", null, 60), total("decode", 0, 30), total("other", null, 40), total("sort", 2, 30)], null);
  const from = (place: number): FlameGraphBar => bars.find((bar) => bar.place === place) ?? { place, depth: 0, from: 0, width: 0 };
  expect(barTheKeyMovesTo(bars, from(0), "ArrowRight")?.place).toBe(2);
  expect(barTheKeyMovesTo(bars, from(2), "ArrowDown")?.place).toBe(3);
  expect(barTheKeyMovesTo(bars, from(3), "ArrowUp")?.place).toBe(2);
  expect(barTheKeyMovesTo(bars, from(2), "ArrowRight")).toBeNull();
  expect(barTheKeyMovesTo(bars, from(1), "ArrowDown")).toBeNull();
});
