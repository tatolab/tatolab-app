import type { ComparedTimesOfRecordedBlocks, PerformanceRecordingsCompared, SavedRecordingOnTheWire, TimesOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { drawingMadeUp, MS, picturesMadeUp } from "../timeline/recording_made_up_test_support";
import { durationWords } from "../timeline/recorded_words";
import { comparedNodesOf, differenceWords, figuresOfThePictures, tableOfEverythingCompared, theNodeThatDiffersMost, whatDiffersBetween, withTheSidesSwapped } from "./recordings_compared";

const took = (milliseconds: number): TimesOfRecordedBlocks => ({ block_count: 2, lasted_ns_in_all: milliseconds * 2 * MS, median_lasted_ns: milliseconds * MS, ninety_ninth_lasted_ns: milliseconds * MS, longest_lasted_ns: milliseconds * MS, median_graphics_work: null, graphics_work_in_all: null });

const time = (name: string, kind: ComparedTimesOfRecordedBlocks["kind"], node: string | null, a: number | null, b: number | null, inside_of: number | null = null): ComparedTimesOfRecordedBlocks => ({ name, kind, node, inside_of, a: a === null ? null : took(a), b: b === null ? null : took(b) });

const COMPARED: PerformanceRecordingsCompared = {
  pictures: {
    a: { node: "Titles", row: 4, picture_count: 9, per_second: 30, median_gap_ns: 33 * MS, ninety_ninth_gap_ns: 34 * MS, longest_gap_ns: 40 * MS },
    b: { node: "Titles", row: 5, picture_count: 9, per_second: 60, median_gap_ns: 16 * MS, ninety_ninth_gap_ns: 17 * MS, longest_gap_ns: 20 * MS },
  },
  times: [
    time("frames in flight", "waits", null, 1, 1),
    time("Titles", "node", "Titles", 8, 7),
    time("Render", "node", "Render", 5, 5),
    time("draw", "blocks", "Render", 4, 4, 2),
    time('Bloom, "wide"', "graphics_passes", "Render", 6, 2),
    time("sort", "blocks", "Render", null, 1, 3),
  ],
  more_times: false,
  input_values: { that_differ: [{ node: "Render", input: "draw_scale", a: "1", b: "0.67" }, { node: "Render", input: "look", a: '"warm"', b: null }], nodes_only_in_a: ["=Grain"], nodes_only_in_b: [], more: false },
  packages_that_differ: [],
};

const recording = (name: string, more: Partial<SavedRecordingOnTheWire> = {}): SavedRecordingOnTheWire => ({
  recording_id: name,
  name,
  is_kept: false,
  project_id: "p",
  project_name: "Virtual set",
  comp_name: "main",
  runtime_version: "0.45.0",
  graphics_device: { name: "RTX 3090", driver: "580" },
  began_at_unix_ms: 1,
  path: `/${name}`,
  bytes: 1,
  ended: { recorded_for_ms: 10_000, because: "stopped", graphics_card: { clock_mhz: { lowest: 1_700, highest: 1_900 } } },
  ...more,
});
const RECORDINGS = { a: recording("Before"), b: recording("After", { ended: { recorded_for_ms: 10_000, because: "stopped", graphics_card: { clock_mhz: { lowest: 1_905, highest: 1_905 } } } }) };

test("each node has its runs, and its steps and passes, what is of no node last", () => {
  const nodes = comparedNodesOf(COMPARED.times);
  expect(nodes.map(({ name, runs, parts }) => [name, runs?.name, parts.map((part) => part.name)])).toEqual([
    ["Titles", "Titles", []],
    ["Render", "Render", ["draw", 'Bloom, "wide"', "sort"]],
    [null, undefined, ["frames in flight"]],
  ]);
  expect(theNodeThatDiffersMost(nodes)?.name, "by its pass, though its runs took as long").toBe("Render");
  expect(theNodeThatDiffersMost([])).toBeNull();
});

test("two nodes of one name, one renamed between the recordings, keep their own runs and steps", () => {
  const nodes = comparedNodesOf([time("Render", "node", "Render", 5, 6), time("Render", "node", "Render", null, 9), time("draw", "blocks", "Render", null, 3, 1), time("draw", "blocks", "Render", 2, 2, 0)]);
  expect(nodes.map(({ key, runs, parts }) => [key, runs?.b, parts.map((part) => part.b)])).toEqual([
    [0, took(6), [took(2)]],
    [1, took(9), [took(3)]],
  ]);
});

test("a difference has its sign, whichever way it goes", () => {
  expect([1.2 * MS, -1.2 * MS, 0].map((difference) => differenceWords(difference, durationWords))).toEqual(["+1.2 ms", "−1.2 ms", "0"]);
  expect(differenceWords(0.03, (figure) => figure.toFixed(1)), "too small to show").toBe("0");
});

test("swapped, B's figures are A's and what only one had is the other's", () => {
  const swapped = withTheSidesSwapped(COMPARED);
  expect(swapped.pictures.a?.per_second).toBe(60);
  expect(swapped.times[5]).toMatchObject({ name: "sort", inside_of: 3, a: took(1), b: null });
  expect(swapped.input_values).toMatchObject({ that_differ: [{ a: "0.67", b: "1" }, { a: null, b: '"warm"' }], nodes_only_in_a: [], nodes_only_in_b: ["=Grain"] });
  expect(withTheSidesSwapped(swapped)).toEqual(COMPARED);
});

test("the late pictures and the ticks skipped are counted from the pictures, and are none for a side without any", () => {
  const figures = figuresOfThePictures(COMPARED.pictures, { a: picturesMadeUp(), b: null });
  expect(figures.map(({ heading, figures: sides }) => [heading, sides.a, sides.b, sides.difference])).toEqual([
    ["Pictures a second", 30, 60, 30],
    ["Median gap", 33 * MS, 16 * MS, -17 * MS],
    ["99th percentile", 34 * MS, 17 * MS, -17 * MS],
    ["Longest gap", 40 * MS, 20 * MS, -20 * MS],
    ["Over 1.5 ticks", 1, null, null],
    ["Ticks skipped", 1, null, null],
  ]);
});

test("what differs lists the inputs, the nodes and what the recordings were made on, apart from what is the same", () => {
  const { thatDiffer, thatAreTheSame } = whatDiffersBetween(RECORDINGS, COMPARED);
  expect(thatDiffer.map(({ what, a, b }) => [what, a, b])).toEqual([
    ["Render, Draw scale", "1", "0.67"],
    ["Render, Look", "warm", null],
    ["=Grain", "in the comp", "not in the comp"],
    ["Card clock", "1,700 to 1,900 MHz", "1,905 MHz"],
  ]);
  expect(thatAreTheSame.map(({ what }) => what)).toEqual(["Project", "Comp", "Runtime", "Graphics card", "Driver", "Length"]);
});

test("the packages that differ are told by version, commit and folder, and those only one was made with", () => {
  const recordings = { a: recording("Before"), b: recording("After") };
  const GRADE = { name: "grade", version: "2.0.0", folder: "/home/sam/grade" };
  const packages_that_differ = [
    { name: "tatolab-scene", a: { name: "tatolab-scene", version: "0.67.9" }, b: { name: "tatolab-scene", version: "0.68.2", commit: "9c41e07b2f6d", changed_since_its_commit: true, folder: "/home/sam/scene" } },
    { name: "grain", a: { name: "grain", version: "1.0.0", commit: "1a2b3c4d5e" }, b: null },
    { name: "grade", a: GRADE, b: GRADE },
  ];
  expect(whatDiffersBetween(recordings, { ...COMPARED, input_values: null, packages_that_differ }).thatDiffer).toEqual([
    { what: "Package tatolab-scene", a: "0.67.9", b: "0.68.2, commit 9c41e07 with changes, from /home/sam/scene" },
    { what: "Package grain", a: "1.0.0, commit 1a2b3c4", b: "no node of it" },
    { what: "Package grade, may differ", a: "2.0.0, from /home/sam/grade", b: "2.0.0, from /home/sam/grade" },
  ]);
  const turned = withTheSidesSwapped({ ...COMPARED, packages_that_differ });
  expect(turned.packages_that_differ?.map(({ name, a, b }) => [name, a?.version, b?.version])).toEqual([["tatolab-scene", "0.68.2", "0.67.9"], ["grain", undefined, "1.0.0"], ["grade", "2.0.0", "2.0.0"]]);
  expect(withTheSidesSwapped({ ...COMPARED, packages_that_differ: null }).packages_that_differ).toBeNull();
});

test("the beat differs where only the project's rate changed, and events lost in only one that says", () => {
  const at = (frames: number, more: Partial<SavedRecordingOnTheWire> = {}) => recording("r", { beat: { frames, per_seconds: 1_001 }, ...more });
  const { thatDiffer } = whatDiffersBetween({ a: at(60_000), b: at(30_000, { ended: { recorded_for_ms: 10_000, because: "stopped", events: { recorded: 9, lost: 2 }, graphics_card: { clock_mhz: { lowest: 1_700, highest: 1_900 } } } }) }, { ...COMPARED, input_values: null });
  expect(thatDiffer).toEqual([
    { what: "Beat", a: "59.94 ticks a second", b: "29.97 ticks a second" },
    { what: "Lost while recording", a: null, b: "2 events lost" },
  ]);
});

test("a recording that counts the graphics card's work differs from one that does not, and the table has a line for each count", () => {
  const recordings = { a: recording("Before"), b: recording("After", { counts_graphics_work: true }) };
  const [opaque] = [time("Opaque", "graphics_passes", "Render", 6, 2)];
  const compared: PerformanceRecordingsCompared = { ...COMPARED, times: opaque === undefined ? [] : [{ ...opaque, b: { ...took(2), median_graphics_work: drawingMadeUp(9_000) } }] };
  expect(whatDiffersBetween(recordings, compared).thatDiffer).toContainEqual({ what: "Recorded with", a: null, b: "card's work counted" });
  const lines = tableOfEverythingCompared(recordings, compared, { a: null, b: null }).split("\r\n");
  expect(lines).toContain('Render,Opaque,,Graphics passes,"Triangles, median of each tick",,,9000,');
  expect(lines).toContain('Render,Opaque,,Graphics passes,"Picture, median of each tick",pixels,,2073600,');
});

test("the table has a line for each figure, times in milliseconds, a name with a comma or a quote quoted", () => {
  const lines = tableOfEverythingCompared(RECORDINGS, COMPARED, { a: picturesMadeUp(), b: picturesMadeUp() }).split("\r\n");
  expect(lines[0]).toBe("Node,Name,Inside of,Kind,Figure,Unit,A: Before,B: After,B minus A");
  expect(lines[1]).toBe("Titles,,,Pictures,Pictures a second,,30,60,30");
  expect(lines).toContain("Titles,,,Runs,Median,ms,8,7,-1");
  expect(lines).toContain('Render,"Bloom, ""wide""",,Graphics passes,Median,ms,6,2,-4');
  expect(lines).toContain("Render,sort,draw,Steps,Total,ms,,2,");
  expect(lines).toContain('"Render, Draw scale",,,Differs,,,1,0.67,');
  expect(lines, "words that would run as a formula").toContain("'=Grain,,,Differs,,,in the comp,not in the comp,");
});
