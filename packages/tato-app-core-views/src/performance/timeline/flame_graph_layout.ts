// Where the bars of a flame graph go: each node's runs along the top, the steps inside of them below,
// as wide as the time they took in all.

import type { TotalOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";

/** One total as a bar: from where to where, as shares of the graph's width, and how many it is below the top. */
export interface FlameGraphBar {
  /** The total's index. */
  place: number;
  depth: number;
  from: number;
  width: number;
}

/** The narrowest bar that is drawn, as a share of the graph's width. */
const NARROWEST_BAR = 0.001;

/** The totals that `place` is inside of, the outermost first. */
export function totalsAround(totals: readonly TotalOfRecordedBlocks[], place: number): number[] {
  const around: number[] = [];
  for (let next = totals[place]?.inside_of ?? null; next !== null; next = totals[next]?.inside_of ?? null) around.unshift(next);
  return around;
}

/**
 * The bars of `totals`, by row and then across, with the time of `filledBy` filling the width under what it is inside
 * of, or, for `null`, all the nodes side by side. A step that ran on several threads at once can take longer in all
 * than its run, and then those inside of the run share its width.
 */
export function flameGraphBarsOf(totals: readonly TotalOfRecordedBlocks[], filledBy: number | null): FlameGraphBar[] {
  const insideOfEach = new Map<number | null, number[]>();
  totals.forEach(({ kind, inside_of: insideOf }, place) => {
    if (kind !== "node" && kind !== "blocks") return;
    const beside = insideOfEach.get(insideOf);
    if (beside === undefined) insideOfEach.set(insideOf, [place]);
    else beside.push(place);
  });
  const timeOf = (place: number): number => totals[place]?.lasted_ns_in_all ?? 0;
  const bars: FlameGraphBar[] = [];
  const addThoseInsideOf = (around: number | null, depth: number, from: number, width: number): void => {
    const inside = insideOfEach.get(around) ?? [];
    const time = Math.max(inside.reduce((sum, place) => sum + timeOf(place), 0), around === null ? 0 : timeOf(around));
    let at = from;
    for (const place of inside) {
      const itsWidth = time === 0 ? 0 : (timeOf(place) / time) * width;
      if (itsWidth >= NARROWEST_BAR) add(place, depth, at, itsWidth);
      at += itsWidth;
    }
  };
  const add = (place: number, depth: number, from: number, width: number): void => {
    bars.push({ place, depth, from, width });
    addThoseInsideOf(place, depth + 1, from, width);
  };
  if (filledBy === null) addThoseInsideOf(null, 0, 0, 1);
  else {
    const around = totalsAround(totals, filledBy);
    around.forEach((place, depth) => bars.push({ place, depth, from: 0, width: 1 }));
    add(filledBy, around.length, 0, 1);
  }
  return bars.sort((one, other) => one.depth - other.depth || one.from - other.from);
}

const KEYS_BETWEEN_BARS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const;
export type KeyBetweenBars = (typeof KEYS_BETWEEN_BARS)[number];

export function keyBetweenBars(key: string): KeyBetweenBars | null {
  return KEYS_BETWEEN_BARS.find((each) => each === key) ?? null;
}

/** The bar `key` moves to from `bar`: beside it on its row, the one it is inside of, or the first inside of it; `null` for none. */
export function barTheKeyMovesTo(bars: readonly FlameGraphBar[], bar: FlameGraphBar, key: KeyBetweenBars): FlameGraphBar | null {
  if (key === "ArrowUp") return bars.find(({ depth, from, width }) => depth === bar.depth - 1 && from <= bar.from && from + width > bar.from) ?? null;
  if (key === "ArrowDown") return bars.find(({ depth, from }) => depth === bar.depth + 1 && from >= bar.from && from < bar.from + bar.width) ?? null;
  const beside = bars[bars.indexOf(bar) + (key === "ArrowLeft" ? -1 : 1)];
  return beside?.depth === bar.depth ? beside : null;
}
