import type { PastHourMeasured, ProjectTransaction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { editsOfTheHour, marksOfTheEdits, numbersOnTheMark, wordsOfTheEdit } from "./edits_of_the_hour";
import { atEachPlace, endOfThePlaceMs, isBrokenAfter, placesOfTheHour, PLACES_OF_THE_HOUR, shareOfTheHour, stretchesNotMeasured } from "./places_of_the_hour";
import { firstAndLastWords, scaleOfTheTrack, titleOfTheTrack, tracksOfTheHour } from "./tracks_of_the_hour";

const NOW_MS = 1_800_000_000_000;

/** Points that ended `agoSeconds` before now, each with all ten of its seconds unless `measured` says otherwise. */
const pointsAgo = (agoSeconds: readonly number[], measured: readonly number[] = agoSeconds.map(() => 10)): PastHourMeasured["points"] => ({
  ended_at_us: agoSeconds.map((ago) => 9_000_000_000 - ago * 1_000_000),
  ended_at_unix_ms: agoSeconds.map((ago) => NOW_MS - ago * 1000),
  seconds_measured: [...measured],
  ticks_skipped_for_the_graphics_card: agoSeconds.map(() => 0),
});

const AT_REST = { ticks_skipped: [0, 0], pictures: [0, 0], median_gap_ms: [null, null], ninety_ninth_percentile_gap_ms: [null, null], longest_gap_ms: [null, null] };

const RENDER: PastHourMeasured["nodes"][number] = {
  ...AT_REST,
  node_id: "render",
  node: "Render",
  runs: [500, 250],
  median_ms: [4, 6],
  ninety_ninth_percentile_ms: [5, 7],
  longest_ms: [9, 30],
  processor_ms_a_second: [100, 50],
  graphics_ms_a_second: [null, null],
  pictures: [600, 300],
  median_gap_ms: [16.7, 33.4],
  longest_gap_ms: [20, 90],
  values: [{ name: "loss", last_value: [-0.5, 0.0002] }],
};

test("each point has its place counted back from now, and a stop leaves places not measured", () => {
  const places = placesOfTheHour(pointsAgo([3_700, 60, 50, 20, 10], [10, 10, 10, 4, 10]), NOW_MS);
  expect(places.placeOf).toEqual([PLACES_OF_THE_HOUR - 1 - 370, 353, 354, 357, 358]);
  expect(places.endsAtMs).toBe(NOW_MS);
  expect(endOfThePlaceMs(places, 353)).toBe(NOW_MS - 60_000);
  expect(stretchesNotMeasured(places)).toEqual([{ from: 355, to: 358 }]);
  expect([353, 354, 357].map((place) => isBrokenAfter(places, place))).toEqual([false, true, true]);
  expect([...atEachPlace(places, [9, 1, null, 3, 4n]).slice(353, 359)]).toEqual([1, Number.NaN, Number.NaN, Number.NaN, 3, 4]);
  expect(shareOfTheHour(places, NOW_MS - 30 * 60_000)).toBe(0.5);
});

test("points before a computer slept are where the clock has them, and a second missed is no gap", () => {
  const points = pointsAgo([1_220, 1_210, 10, 0], [10, 10, 9, 10]);
  // The clock the points are timed by stood still for the twenty minutes.
  const places = placesOfTheHour({ ...points, ended_at_us: [0, 10e6, 20e6, 30e6] }, NOW_MS);
  expect(places.placeOf).toEqual([237, 238, 358, 359]);
  expect(stretchesNotMeasured(places)).toEqual([{ from: 239, to: 358 }]);
});

test("a node's tracks are its times a run, its pictures and its values, and none for what nothing measured", () => {
  const measured: PastHourMeasured = { points: pointsAgo([10, 0], [10, 5]), nodes: [RENDER], wires: [] };
  const places = placesOfTheHour(measured.points, NOW_MS);
  const tracks = tracksOfTheHour(measured, places, ["render"], false);
  expect(tracks.map((track) => [titleOfTheTrack(track), firstAndLastWords(track)])).toEqual([
    ["Render, ms a run", { first: "4.0", last: "6.0" }],
    ["Render, processor ms a run", { first: "2.0", last: "1.0" }],
    ["Render, pictures a second", { first: "60", last: "60" }],
    ["Render, ms between pictures", { first: "16.7", last: "33.4" }],
    ["Render, loss", { first: "-0.5", last: "0.0002" }],
  ]);
  const [time, , , , loss] = tracks;
  expect(time && scaleOfTheTrack(time).top).toBeGreaterThanOrEqual(30);
  expect(loss && scaleOfTheTrack(loss).bottom).toBeLessThanOrEqual(-0.5);
  expect(tracksOfTheHour(measured, places, ["render"], true).map(({ figure }) => figure)).toEqual(["ms between pictures", "pictures a second"]);
});

test("tracks follow the order the nodes were added in, and each wire of a link has its own", () => {
  const wireTo = (target: string) => ({ link: "l", source: { node_id: "a", node: "Camera", port: "picture" }, target: { node_id: target, node: target, port: "picture" }, sent: [600, 600], read: [600, 590], passed_over: [0, 0], dropped: [0, 10], median_age_ms: [3, 3], longest_age_ms: [5, 5] });
  const measured: PastHourMeasured = { points: pointsAgo([10, 0]), nodes: [RENDER, { ...RENDER, node_id: "mix", node: "Mix" }], wires: [wireTo("Mix"), wireTo("Send")] };
  const places = placesOfTheHour(measured.points, NOW_MS);
  expect([...new Set(tracksOfTheHour(measured, places, ["mix", "render"], false).map(({ of }) => of))]).toEqual(["Mix", "Render"]);
  const ofTheWires = tracksOfTheHour(measured, places, ["l"], false);
  expect(new Set(ofTheWires.map(({ id }) => id)).size).toBe(8);
  expect(ofTheWires.slice(0, 4).map((track) => [track.figure, firstAndLastWords(track).last])).toEqual([
    ["sent a second", "60"],
    ["read a second", "59"],
    ["dropped a second", "1.0"],
    ["ms old as it was read", "3.0"],
  ]);
});

const editAgo = (id: string, agoMs: number, operations: ProjectTransaction["operations"], more: Partial<ProjectTransaction> = {}): ProjectTransaction => ({
  transaction: id,
  applied_at: new Date(NOW_MS - agoMs).toISOString(),
  author_kind: "person",
  author_name: "Sam",
  operations,
  takes_back: [],
  format_version: 1,
  commit: id,
  parent_commit: null,
  inverse_operations: [],
  idempotency_key: null,
  undo_state: "applied",
  undoes: null,
  redoes: null,
  accepts_change: null,
  ...more,
});
const SETS_THE_RATE = { operation: "set_node_input_value", comp: "main", node: "n", input: "rate", from: 1, to: 2 };

test("the hour's edits are numbered from the oldest, without those before it and those that only move cards", () => {
  const newestFirst = [
    editAgo("undone", 1_000, [{ ...SETS_THE_RATE, from: 2, to: 1 }], { undoes: "first" }),
    editAgo("moved", 2_000, [{ operation: "set_studio_fields", comp: "main", node: "n" }]),
    editAgo("first", 3_000, [SETS_THE_RATE]),
    editAgo("before", 3_700_000, [SETS_THE_RATE]),
  ];
  const edits = editsOfTheHour(newestFirst, NOW_MS - 3_600_000, new Map([["n", "Render"]]));
  expect(edits.map(({ id, number }) => [id, number])).toEqual([["first", 1], ["undone", 2]]);
  expect(edits.map(wordsOfTheEdit)).toEqual(["Set Render.rate to 2", "Undo: Set Render.rate to 1"]);
});

test("edits within a minute of a mark's first share it, and those further apart do where they would overlap", () => {
  const edits = editsOfTheHour([0, 200_000, 230_000, 259_000, 500_000].map((ago) => editAgo(`${ago}`, ago, [SETS_THE_RATE])), 0, new Map());
  expect(marksOfTheEdits(edits, 0).map(numbersOnTheMark)).toEqual(["1", "2–4", "5"]);
  expect(marksOfTheEdits(edits, 250_000).map(numbersOnTheMark)).toEqual(["1–2", "3–5"]);
});
