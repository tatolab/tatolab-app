import { expect, test } from "vitest";
import { areNodeTimesShown, isTheSamePlaceLeft, settingsWithNodeTimesShown, settingsWithTheCompLeft, COMPS_WHOSE_PLACE_LEFT_IS_KEPT, whereTheCompWasLeft } from "./comp_graph_where_left";

const MAIN_LEFT = { viewport: { x: -120, y: 40, zoom: 1.25 }, selected_node: "kaleidoscope" };

test("keeps where each project was left beside the others, and reads back only a record of the right shape", () => {
  const withMain = settingsWithTheCompLeft({ where_each_comp_was_left: {} }, "pattern-main", MAIN_LEFT);
  const withBoth = settingsWithTheCompLeft(withMain, "pattern-recorder", { viewport: { x: 0, y: 0, zoom: 0.5 }, selected_node: null });
  expect(whereTheCompWasLeft(withBoth, "pattern-main")).toEqual(MAIN_LEFT);
  expect(whereTheCompWasLeft(withBoth, "pattern-recorder")).toEqual({ viewport: { x: 0, y: 0, zoom: 0.5 }, selected_node: null });
  expect(whereTheCompWasLeft(withBoth, "pattern-two")).toBeNull();
  expect(whereTheCompWasLeft(null, "pattern-main")).toBeNull();
  expect(whereTheCompWasLeft({ where_each_comp_was_left: { "pattern-main": { viewport: { x: 0, y: 0, zoom: 0 }, selected_node: null } } }, "pattern-main")).toBeNull();
});

test("keeps a selection left before the canvas was framed, with no viewport yet", () => {
  const selectedOnly = settingsWithTheCompLeft(null, "pattern-main", { viewport: null, selected_node: "kaleidoscope" });
  expect(whereTheCompWasLeft(selectedOnly, "pattern-main")).toEqual({ viewport: null, selected_node: "kaleidoscope" });
});

test("keeps the newest records up to the limit, dropping the project left longest ago, and tells two records that say the same apart from two that don't", () => {
  let settings = settingsWithTheCompLeft(null, "comp-0", MAIN_LEFT);
  for (let compNumber = 1; compNumber <= COMPS_WHOSE_PLACE_LEFT_IS_KEPT; compNumber += 1) settings = settingsWithTheCompLeft(settings, `comp-${compNumber}`, MAIN_LEFT);
  expect(whereTheCompWasLeft(settings, "comp-0")).toBeNull();
  expect(whereTheCompWasLeft(settings, "comp-1")).toEqual(MAIN_LEFT);
  expect(whereTheCompWasLeft(settings, `comp-${COMPS_WHOSE_PLACE_LEFT_IS_KEPT}`)).toEqual(MAIN_LEFT);
  expect(isTheSamePlaceLeft(MAIN_LEFT, { ...MAIN_LEFT, viewport: { ...MAIN_LEFT.viewport } })).toBe(true);
  expect(isTheSamePlaceLeft(MAIN_LEFT, { ...MAIN_LEFT, viewport: null })).toBe(false);
  expect(isTheSamePlaceLeft(MAIN_LEFT, { ...MAIN_LEFT, selected_node: null })).toBe(false);
});

test("no card shows its node's time until it is turned on, which leaves the rest of the settings as they are", () => {
  const settings = settingsWithTheCompLeft(null, "pattern-main", MAIN_LEFT);
  expect([areNodeTimesShown(null), areNodeTimesShown(settings)]).toEqual([false, false]);
  const withTimes = settingsWithNodeTimesShown(settings, true);
  expect(areNodeTimesShown(withTimes)).toBe(true);
  expect(whereTheCompWasLeft(withTimes, "pattern-main")).toEqual(MAIN_LEFT);
  expect(areNodeTimesShown(settingsWithNodeTimesShown(withTimes, false))).toBe(false);
});
