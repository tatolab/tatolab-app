// What two performance recordings beside each other come to: the figures compared, each node with its
// steps and passes, what differs between the two, and all of it as a table for a spreadsheet.

import type { ComparedTimesOfRecordedBlocks, PerformanceRecordingPictures, PerformanceRecordingsCompared, SavedRecordingOnTheWire, TimesOfRecordedBlocks, WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { COUNTS_IN_ALL, COUNTS_OF_GRAPHICS_WORK, countsAnyOfThemHas, wordsOfTheCount, type CountOfGraphicsWork } from "../graphics_work";
import { countsGraphicsWorkWords, eventsLostOf, eventsLostWords, lengthWords, packageWords, rangeOfTheCardWords, recordedForMsOf } from "../performance_recording_words";
import { isLate, timeBetweenTicks } from "../timeline/beat_ticks";
import { countWords, durationWords } from "../timeline/recorded_words";
import { labelOfTheKind } from "../timeline/timeline_rows";

/** Something of each of the two recordings compared. */
export interface OfEachSide<What> {
  a: What;
  b: What;
}

/** The pictures of a node read of each recording; `null` for one with fewer than two. */
export type PicturesOfEachSide = OfEachSide<PerformanceRecordingPictures | null>;

/** A figure how long blocks took is compared by. */
export type ComparedFigure = "median_lasted_ns" | "ninety_ninth_lasted_ns" | "longest_lasted_ns" | "lasted_ns_in_all";

export const COMPARED_FIGURES: readonly { figure: ComparedFigure; label: string }[] = [
  { figure: "median_lasted_ns", label: "Median" },
  { figure: "ninety_ninth_lasted_ns", label: "99th percentile" },
  { figure: "longest_lasted_ns", label: "Longest" },
  { figure: "lasted_ns_in_all", label: "Total" },
];

/** A node in either recording: its runs, and its steps, passes and waits, the longest first. */
export interface ComparedNode {
  /** Its place among the nodes read, the same with the sides swapped. */
  key: number;
  /** `null` for what is of no node. */
  name: string | null;
  runs: ComparedTimesOfRecordedBlocks | null;
  parts: ComparedTimesOfRecordedBlocks[];
}

/** The nodes `times` are of, in its order, what is of no node last. */
export function comparedNodesOf(times: readonly ComparedTimesOfRecordedBlocks[]): ComparedNode[] {
  const nodes: ComparedNode[] = [];
  const nodeOfEachTime: ComparedNode[] = [];
  const added = (name: string | null): ComparedNode => {
    const node: ComparedNode = { key: nodes.length, name, runs: null, parts: [] };
    nodes.push(node);
    return node;
  };
  for (const time of times) {
    const name = time.kind === "node" ? time.name : time.node;
    const around = time.inside_of === null ? undefined : nodeOfEachTime[time.inside_of];
    // Two nodes may share a name, one renamed between the recordings: each keeps its own runs.
    const node = around ?? nodes.find((known) => known.name === name && (time.kind !== "node" || known.runs === null)) ?? added(name);
    nodeOfEachTime.push(node);
    if (time.kind === "node") node.runs = time;
    else node.parts.push(time);
  }
  return nodes.sort((one, other) => Number(one.name === null) - Number(other.name === null));
}

/** The node of `nodes` whose runs, or one of whose steps and passes, have the median furthest from the other recording's; `null` for no nodes. */
export function theNodeThatDiffersMost(nodes: readonly ComparedNode[]): ComparedNode | null {
  const furthestIn = ({ runs, parts }: ComparedNode): number => Math.max(0, ...[runs, ...parts].map((time) => (time === null || time.a === null || time.b === null ? 0 : Math.abs(time.b.median_lasted_ns - time.a.median_lasted_ns))));
  return nodes.reduce<ComparedNode | null>((most, node) => (most === null || furthestIn(node) > furthestIn(most) ? node : most), null);
}

/** `compared` with the second recording first. */
export function withTheSidesSwapped({ pictures, times, more_times, input_values: values, packages_that_differ: packages }: PerformanceRecordingsCompared): PerformanceRecordingsCompared {
  return {
    pictures: { a: pictures.b, b: pictures.a },
    times: times.map((time) => ({ ...time, a: time.b, b: time.a })),
    more_times,
    input_values: values === null ? null : { that_differ: values.that_differ.map((value) => ({ ...value, a: value.b, b: value.a })), nodes_only_in_a: values.nodes_only_in_b, nodes_only_in_b: values.nodes_only_in_a, more: values.more },
    packages_that_differ: packages === null ? null : packages.map(({ name, a, b }) => ({ name, a: b, b: a })),
  };
}

/** A figure of each side and how much more B's is than A's, `null` where a side has none. */
export interface FigureOfEachSide extends OfEachSide<number | null> {
  difference: number | null;
}

/** The figure `figureOf` reads of each of `sides`. */
export function figureOfEachSide<What>({ a, b }: OfEachSide<What | null>, figureOf: (side: What) => number | null): FigureOfEachSide {
  const [ofA, ofB] = [a === null ? null : figureOf(a), b === null ? null : figureOf(b)];
  return { a: ofA, b: ofB, difference: ofA === null || ofB === null ? null : ofB - ofA };
}

/** `difference` with its sign, in `words`, as "+1.2 ms", "−70" or "0", which one too small for `words` to show is too. */
export function differenceWords(difference: number, words: (figure: number) => string): string {
  return words(Math.abs(difference)) === words(0) ? "0" : `${difference > 0 ? "+" : "−"}${words(Math.abs(difference))}`;
}

const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** How many of the gaps between `pictures` are late ones; `null` on no beat. */
function latePicturesOf(pictures: PerformanceRecordingPictures): number | null {
  const tickNs = timeBetweenTicks(pictures);
  if (tickNs === null) return null;
  let late = 0;
  for (let place = 1; place < pictures.picture_count; place += 1) {
    if (isLate((pictures.finished_after_ns[place] ?? 0) - (pictures.finished_after_ns[place - 1] ?? 0), tickNs)) late += 1;
  }
  return late;
}

/** The number a picture's `picture_tick_counts` says its tick is one of the beat's with. */
const COUNTS_THE_BEAT = 1;

/** How many ticks from the first of `pictures` to the last have none; `null` for pictures on no beat. */
function ticksSkippedIn(pictures: PerformanceRecordingPictures): number | null {
  const withAPicture = new Set<number>();
  let [first, last] = [Infinity, -Infinity];
  for (let place = 0; place < pictures.picture_count; place += 1) {
    const tick = pictures.picture_tick[place] ?? 0;
    if (pictures.picture_tick_counts[place] !== COUNTS_THE_BEAT) continue;
    withAPicture.add(tick);
    [first, last] = [Math.min(first, tick), Math.max(last, tick)];
  }
  if (withAPicture.size === 0) return null;
  return pictures.tick.reduce((skipped, tick) => skipped + (tick > first && tick < last && !withAPicture.has(tick) ? 1 : 0), 0);
}

/** One figure of the pictures of each recording, and how it is worded. */
export interface PicturesFigure {
  heading: string;
  /** What the heading leaves unsaid. */
  explanation: string;
  /** Whether it is a time, in nanoseconds. */
  isATime: boolean;
  figures: FigureOfEachSide;
  words: (figure: number) => string;
}

/** The figures of the pictures of each recording: those the runtime worked out, and those its ticks give. */
export function figuresOfThePictures(together: PerformanceRecordingsCompared["pictures"], pictures: PicturesOfEachSide): PicturesFigure[] {
  const time = { isATime: true, words: durationWords };
  const count = { isATime: false, words: countWords };
  return [
    { heading: "Pictures a second", explanation: "How many the node finished a second, from the first to the last", isATime: false, words: (figure) => oneDecimal.format(figure), figures: figureOfEachSide(together, (side) => side.per_second) },
    { heading: "Median gap", explanation: "The time between two pictures half of them are within", ...time, figures: figureOfEachSide(together, (side) => side.median_gap_ns) },
    { heading: "99th percentile", explanation: "The time between two pictures 99 in 100 are within", ...time, figures: figureOfEachSide(together, (side) => side.ninety_ninth_gap_ns) },
    { heading: "Longest gap", explanation: "The longest time between two pictures", ...time, figures: figureOfEachSide(together, (side) => side.longest_gap_ns) },
    { heading: "Over 1.5 ticks", explanation: "How many pictures came more than one and a half ticks after the one before", ...count, figures: figureOfEachSide(pictures, latePicturesOf) },
    { heading: "Ticks skipped", explanation: "How many ticks finished no picture", ...count, figures: figureOfEachSide(pictures, ticksSkippedIn) },
  ];
}

/** One count of what the graphics card did in a pass in each recording: the figure, and each side as it is stated. */
export interface ComparedCountOfGraphicsWork {
  count: CountOfGraphicsWork;
  sides: FigureOfEachSide;
  stated: OfEachSide<string | null>;
  /** Whether it is the median of each tick, rather than of the whole recording. */
  isOfEachTick: boolean;
}

/** What the graphics card did in the blocks of `time` in each recording, the counts either has: on a tick, then, for what a pass may do now and then, in all. */
export function comparedGraphicsWorkOf({ a, b }: ComparedTimesOfRecordedBlocks): ComparedCountOfGraphicsWork[] {
  const comparedIn = (works: OfEachSide<WorkOfAGraphicsPass | null>, counts: readonly CountOfGraphicsWork[], isOfEachTick: boolean) =>
    countsAnyOfThemHas([works.a, works.b], counts).map((count): ComparedCountOfGraphicsWork => ({ count, sides: figureOfEachSide(works, count.figure), stated: { a: wordsOfTheCount(count, works.a), b: wordsOfTheCount(count, works.b) }, isOfEachTick }));
  return [
    ...comparedIn({ a: a?.median_graphics_work ?? null, b: b?.median_graphics_work ?? null }, COUNTS_OF_GRAPHICS_WORK, true),
    ...comparedIn({ a: a?.graphics_work_in_all ?? null, b: b?.graphics_work_in_all ?? null }, COUNTS_IN_ALL, false),
  ];
}

/** Something stated of both recordings, and what it is in each; `null` where a recording does not say. */
export interface StatedOfBoth extends OfEachSide<string | null> {
  what: string;
}

/** JSON text as a person reads it: words without their quotes, anything else as it is. */
function wordsOfAJsonText(text: string | null): string | null {
  if (text === null || !text.startsWith('"')) return text;
  try {
    const read: unknown = JSON.parse(text);
    return typeof read === "string" ? read : text;
  } catch {
    // A long one is cut short, so it is no JSON.
    return text;
  }
}

/** An input's name in words, as "Draw scale" of `draw_scale`. */
function wordsOfAnInputsName(name: string): string {
  const words = name.replaceAll("_", " ");
  return `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`;
}

/** What the recordings are of and were made on, those that differ apart from those that are the same. */
export function whatDiffersBetween(recordings: OfEachSide<SavedRecordingOnTheWire>, { input_values: values, packages_that_differ: packages }: PerformanceRecordingsCompared): { thatDiffer: StatedOfBoth[]; thatAreTheSame: StatedOfBoth[] } {
  const statedOf = ({ project_name, comp_name, beat, runtime_version, graphics_device, ended }: SavedRecordingOnTheWire): Record<string, string | null> => ({
    Project: project_name,
    Comp: comp_name,
    Beat: beat == null ? null : `${twoDecimals.format(beat.frames / beat.per_seconds)} ticks a second`,
    Runtime: runtime_version,
    "Graphics card": graphics_device?.name ?? null,
    Driver: graphics_device?.driver ?? null,
    "Graphics clock": rangeOfTheCardWords(ended?.graphics_card?.clock_mhz, "MHz"),
    Temperature: rangeOfTheCardWords(ended?.graphics_card?.temperature_celsius, "°C"),
  });
  const [ofA, ofB] = [statedOf(recordings.a), statedOf(recordings.b)];
  const howEachWasRecorded = ({ a, b }: OfEachSide<SavedRecordingOnTheWire>): StatedOfBoth[] => {
    const lengthOf = (recording: SavedRecordingOnTheWire) => lengthWords(recordedForMsOf(recording) ?? 0);
    const lostOf = (recording: SavedRecordingOnTheWire) => {
      const lost = eventsLostOf(recording);
      return lost === null ? null : eventsLostWords(lost);
    };
    return [
      { what: "Length", a: lengthOf(a), b: lengthOf(b) },
      { what: "Lost while recording", a: lostOf(a), b: lostOf(b) },
      { what: "Recorded with", a: countsGraphicsWorkWords(a), b: countsGraphicsWorkWords(b) },
    ];
  };
  const stated = [...Object.entries(ofA).map(([what, a]): StatedOfBoth => ({ what, a, b: ofB[what] ?? null })), ...howEachWasRecorded(recordings)].filter(({ a, b }) => a !== null || b !== null);
  const nodesOnlyIn = (names: readonly string[], a: string, b: string): StatedOfBoth[] => names.map((what) => ({ what, a, b }));
  return {
    thatDiffer: [
      ...(values?.that_differ ?? []).map(({ node, input, a, b }): StatedOfBoth => ({ what: `${node}, ${wordsOfAnInputsName(input)}`, a: wordsOfAJsonText(a), b: wordsOfAJsonText(b) })),
      ...nodesOnlyIn(values?.nodes_only_in_a ?? [], "in the comp", "not in the comp"),
      ...nodesOnlyIn(values?.nodes_only_in_b ?? [], "not in the comp", "in the comp"),
      ...(packages ?? []).map(({ name, a, b }): StatedOfBoth => ({ what: name, a: a == null ? "no node of it" : packageWords(a), b: b == null ? "no node of it" : packageWords(b) })),
      ...stated.filter(({ a, b }) => a !== b),
    ],
    thatAreTheSame: stated.filter(({ a, b }) => a === b),
  };
}

/** The name of what `time` is inside of, for a step inside of another step; empty for one inside of none or of its node's run. */
export function whatItIsInsideOf(times: readonly ComparedTimesOfRecordedBlocks[], time: ComparedTimesOfRecordedBlocks): string {
  const around = time.inside_of === null ? undefined : times[time.inside_of];
  return around === undefined || around.kind === "node" ? "" : around.name;
}

const NS_IN_A_MILLISECOND = 1_000_000;

/** What a spreadsheet takes a cell beginning with for a formula. */
const BEGINS_A_FORMULA = /^[=+\-@\t\r]/;

/** A cell of comma-separated text: quoted where it holds a comma, a quote or a line's end, and words a spreadsheet would run as a formula kept words by an apostrophe before them. */
function cellOf(value: string | number | null): string {
  const text = typeof value === "string" && BEGINS_A_FORMULA.test(value) ? `'${value}` : String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Everything compared as comma-separated text, one figure on a line: whose it is, its unit, A's, B's and how much more B's is. */
export function tableOfEverythingCompared(recordings: OfEachSide<SavedRecordingOnTheWire>, compared: PerformanceRecordingsCompared, pictures: PicturesOfEachSide): string {
  type Line = readonly (string | number | null)[];
  const lineOf = (whose: Line, figure: string, isATime: boolean, { a, b, difference }: FigureOfEachSide): Line => {
    const inItsUnit = (number: number | null) => (number === null || !isATime ? number : number / NS_IN_A_MILLISECOND);
    return [...whose, figure, isATime ? "ms" : "", inItsUnit(a), inItsUnit(b), inItsUnit(difference)];
  };
  const { a: ofA, b: ofB } = compared.pictures;
  const picturesOf = [...new Set([ofA?.node, ofB?.node])].filter((node) => node !== undefined).join(" and ");
  const lines: Line[] = [
    ["Node", "Name", "Inside of", "Kind", "Figure", "Unit", `A: ${recordings.a.name}`, `B: ${recordings.b.name}`, "B minus A"],
    ...figuresOfThePictures(compared.pictures, pictures).map(({ heading, isATime, figures }) => lineOf([picturesOf, "", "", "Pictures"], heading, isATime, figures)),
    ...compared.times.flatMap((time) => {
      const isTheRuns = time.kind === "node";
      const whose = [isTheRuns ? time.name : time.node, isTheRuns ? "" : time.name, whatItIsInsideOf(compared.times, time), labelOfTheKind(time.kind)];
      return [
        lineOf(whose, "Count", false, figureOfEachSide<TimesOfRecordedBlocks>(time, (side) => side.block_count)),
        ...COMPARED_FIGURES.map(({ figure, label }) => lineOf(whose, label, true, figureOfEachSide<TimesOfRecordedBlocks>(time, (side) => side[figure]))),
        ...comparedGraphicsWorkOf(time).map(({ count, sides, isOfEachTick }): Line => [...whose, isOfEachTick ? `${count.heading}, median of each tick` : count.heading, count.unit, sides.a, sides.b, sides.difference]),
      ];
    }),
    ...whatDiffersBetween(recordings, compared).thatDiffer.map(({ what, a, b }): Line => [what, "", "", "Differs", "", "", a, b, null]),
  ];
  return lines.map((line) => `${line.map(cellOf).join(",")}\r\n`).join("");
}
