import type { ComparedTimesOfRecordedBlocks, PerformanceRecordingsCompared, SavedRecordingOnTheWire, TimesOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { MS, picturesMadeUp } from "../timeline/recording_made_up_test_support";
import { durationWords } from "../timeline/recorded_words";
import { comparedNodesOf, differenceWords, figuresOfThePictures, tableOfEverythingCompared, theNodeThatDiffersMost, whatDiffersBetween, withTheSidesSwapped } from "./recordings_compared";

const took = (milliseconds: number): TimesOfRecordedBlocks => ({ block_count: 2, lasted_ns_in_all: milliseconds * 2 * MS, median_lasted_ns: milliseconds * MS, ninety_ninth_lasted_ns: milliseconds * MS, longest_lasted_ns: milliseconds * MS });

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
  input_values: { that_differ: [{ node: "Render", input: "draw_scale", a: "1", b: "0.67" }, { node: "Render", input: "look", a: '"warm"', b: null }], nodes_only_in_a: ["Grain"], nodes_only_in_b: [], more: false },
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

test("a difference has its sign, whichever way it goes", () => {
  expect([1.2 * MS, -1.2 * MS, 0].map((difference) => differenceWords(difference, durationWords))).toEqual(["+1.2 ms", "−1.2 ms", "0"]);
});

test("swapped, B's figures are A's and what only one had is the other's", () => {
  const swapped = withTheSidesSwapped(COMPARED);
  expect(swapped.pictures.a?.per_second).toBe(60);
  expect(swapped.times[5]).toMatchObject({ name: "sort", inside_of: 3, a: took(1), b: null });
  expect(swapped.input_values).toMatchObject({ that_differ: [{ a: "0.67", b: "1" }, { a: null, b: '"warm"' }], nodes_only_in_a: [], nodes_only_in_b: ["Grain"] });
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
    ["Grain", "in the comp", "not in the comp"],
    ["Graphics clock", "1,700 to 1,900 MHz", "1,905 MHz"],
  ]);
  expect(thatAreTheSame.map(({ what }) => what)).toEqual(["Project", "Runtime", "Graphics card", "Driver", "Length", "Lost while recording"]);
});

test("the table has a line for each figure, times in milliseconds, a name with a comma or a quote quoted", () => {
  const lines = tableOfEverythingCompared(RECORDINGS, COMPARED, { a: picturesMadeUp(), b: picturesMadeUp() }).split("\r\n");
  expect(lines[0]).toBe("Node,Name,Inside of,Kind,Figure,Unit,A: Before,B: After,B minus A");
  expect(lines[1]).toBe("Titles,,,Pictures,Pictures a second,,30,60,30");
  expect(lines).toContain("Titles,,,Runs,Median,ms,8,7,-1");
  expect(lines).toContain('Render,"Bloom, ""wide""",,Graphics passes,Median,ms,6,2,-4');
  expect(lines).toContain("Render,sort,draw,Steps,Total,ms,,2,");
  expect(lines).toContain('"Render, Draw scale",,,Differs,,,1,0.67,');
});
