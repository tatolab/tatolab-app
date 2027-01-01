// What the mock's saved performance recordings hold: a virtual set as a real recording of one reads,
// its render node held up once in a while, its slower model nodes, and a node of the project's own,
// answered a stretch at a time with blocks thinner than a pixel as one, as the runtime does.

import {
  MARK_OF_A_POINT,
  type BlockAtTheOtherEndOfMessages,
  type FoundInAPerformanceRecording,
  type KindOfARecordedRow,
  type PerformanceRecordingBlock,
  type PerformanceRecordingBlockAsked,
  type LatePictureOfARecording,
  type PerformanceRecordingLatePictures,
  type PerformanceRecordingLogLines,
  type PerformanceRecordingPart,
  type PerformanceRecordingPictures,
  type PerformanceRecordingSearch,
  type PerformanceRecordingStretch,
  type PerformanceRecordingStretchAsked,
  type PerformanceRecordingTotals,
  type RanAtTheSameTime,
  type LogLevel,
  type RowOfARecording,
  type WorkOfAGraphicsPass,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { COUNTED_NOTHING, mockGraphicsWorkInAll, mockGraphicsWorkOf } from "./mock_graphics_work";

const MILLISECOND = 1_000_000;
const SECOND = 1_000 * MILLISECOND;
const TICK_NS = 1_000_000_000 / 60;
const FIRST_TICK = 8_410;
/** A tick in this many has its render node wait for a picture that is late. */
const TICKS_BETWEEN_TWO_LATE_ONES = 53;
const LATE_BY_NS = 24 * MILLISECOND;
const LOST_IN_ONE_STRETCH_NS = 100 * MILLISECOND;

interface MockBlock {
  row: number;
  depth: number;
  name: string;
  from: number;
  lasted: number;
  tick: number | null;
  messages: number;
  marks: number;
}

/** A mock recording's contents, answered as the runtime answers a saved one's. */
export interface MockPerformanceRecordingContents {
  stretchOf(asked: PerformanceRecordingStretchAsked): PerformanceRecordingStretch;
  picturesOf(row: number | null): PerformanceRecordingPictures;
  blockOf(asked: PerformanceRecordingBlockAsked): PerformanceRecordingBlock;
  totalsOf(part: PerformanceRecordingPart): PerformanceRecordingTotals;
  logLinesOf(part: PerformanceRecordingPart): PerformanceRecordingLogLines;
  latePicturesOf(row: number | null): PerformanceRecordingLatePictures;
  foundBy(search: PerformanceRecordingSearch): FoundInAPerformanceRecording;
}

/** A marker put in a mock recording while it was under way, and how long after it began. */
export interface MockMarker {
  name: string;
  afterMs: number;
}

/** The recording as it is made up: its rows, then the blocks and numbers on them. */
class MockRecordingMadeUp {
  readonly rows: RowOfARecording[] = [{ name: "Virtual set", kind: "project" }];
  readonly blocks: MockBlock[] = [];
  /** Rows of nodes, each run of the first sending the run of the second on its tick a message. */
  readonly wires: { sender: number; reader: number }[] = [];
  readonly numbers: { row: number; at: number; number: number }[] = [];
  drawScale = 1;
  countsGraphicsWork = false;

  /** What the graphics card did in the pass `name`; all but its uploads left out where the recording counts none. */
  graphicsWorkOf(name: string): WorkOfAGraphicsPass | null {
    const work = mockGraphicsWorkOf(name, this.drawScale);
    if (work === null || this.countsGraphicsWork) return work;
    return work.bytes_uploaded === null ? null : { ...COUNTED_NOTHING, bytes_uploaded: work.bytes_uploaded };
  }

  addRow(name: string, kind: KindOfARecordedRow, under: number): number {
    this.rows.push({ name, kind, under });
    return this.rows.length - 1;
  }

  addBlock(row: number, name: string, from: number, lasted: number, tick: number | null, more: Partial<MockBlock> = {}): void {
    this.blocks.push({ row, depth: 0, name, from: Math.round(from), lasted: Math.round(lasted), tick, messages: 0, marks: 0, ...more });
  }
}

const RENDER_PASSES = ["Shadow maps", "Depth prepass", "Opaque", "Reflections", "Ambient occlusion", "Lighting", "Transparents", "Bloom", "Tone map"] as const;

const CARD_FIGURES: readonly { name: string; at: (second: number) => number }[] = [
  { name: "busy, all programs, %", at: (second) => 58 + ((second * 7) % 11) },
  { name: "clock, MHz", at: (second) => (second < 6 ? 1_905 : 1_695) },
  { name: "temperature, °C", at: (second) => Math.min(71, 64 + second) },
  { name: "power, W", at: (second) => 240 + ((second * 13) % 40) },
  { name: "memory, all programs, GB", at: () => 7.4 },
  { name: "memory, runtime only, GB", at: () => 4.1 },
];

/** The passes of one tick of the render node, one after another from `from`, each `longer` times its usual; answers when the last finished. */
function addRenderPasses(recording: MockRecordingMadeUp, row: number, from: number, tick: number, longer: number): number {
  let at = from;
  RENDER_PASSES.forEach((pass, index) => {
    const lasted = (0.35 + 0.22 * ((index * 7 + tick) % 5)) * longer * MILLISECOND;
    recording.addBlock(row, pass, at, lasted, tick);
    at += lasted;
  });
  return at;
}

/** Where the thread of `run` was while it ran: on one core, or for one that `waited` on a second after it had waited for it. */
function addTheCoresOfARun(recording: MockRecordingMadeUp, thread: number, run: MockBlock, core: number, waited: boolean): void {
  const waitedFor = waited ? run.lasted * 0.2 : 0;
  const onTheFirst = waited ? run.lasted * 0.4 : run.lasted;
  recording.addBlock(thread, `core ${core % 24}`, run.from, onTheFirst, null);
  if (!waited) return;
  recording.addBlock(thread, "waiting for a core", run.from + onTheFirst, waitedFor, null);
  recording.addBlock(thread, `core ${(core + 1) % 24}`, run.from + onTheFirst + waitedFor, run.lasted - onTheFirst - waitedFor, null);
}

/** How many times longer the passes take of a scene drawn in full than of one drawn at two thirds of the size. */
const PASSES_LONGER_IN_FULL = 2.2;

function recordingMadeUp(lastedNs: number, eventsLost: number, markersAdded: readonly MockMarker[], isDrawnInFull: boolean): { recording: MockRecordingMadeUp; compositor: number } {
  const recording = new MockRecordingMadeUp();
  const render = recording.addRow("Scene Render", "node", 0);
  const renderPasses = recording.addRow("graphics card", "graphics_passes", render);
  const renderBlocks = recording.addRow("blocks", "blocks", render);
  const depth = recording.addRow("Estimate Depth", "node", 0);
  const depthBlocks = recording.addRow("blocks", "blocks", depth);
  const segment = recording.addRow("Segment Body Parts", "node", 0);
  const segmentBlocks = recording.addRow("blocks", "blocks", segment);
  const passedOver = recording.addRow("messages", "messages", segment);
  const segmentLog = recording.addRow("log lines", "log_lines", segment);
  const compositor = recording.addRow("Compositor", "node", 0);
  const compositorPasses = recording.addRow("graphics card", "graphics_passes", compositor);
  const count = recording.addRow("Count People", "node", 0);
  const countBlocks = recording.addRow("blocks", "blocks", count);
  const countValues = recording.addRow("values", "values", count);
  const people = recording.addRow("people", "value", countValues);
  const speaker = recording.addRow("Speaker", "node", 0);
  const speakerValues = recording.addRow("values", "values", speaker);
  const soundQueued = recording.addRow("sound queued, ms", "value", speakerValues);
  const ofTheProject = recording.addRow("of the project", "moments_of_the_project", 0);
  const markers = recording.addRow("markers", "markers", ofTheProject);
  const edits = recording.addRow("edits", "edits", ofTheProject);
  const card = recording.addRow("graphics card", "graphics_card", 0);
  const figures = CARD_FIGURES.map(({ name, at }) => ({ row: recording.addRow(name, "figure_of_the_graphics_card", card), at }));
  for (let second = 0; second * SECOND < lastedNs; second += 1) {
    for (const { row, at } of figures) recording.numbers.push({ row, at: second * SECOND + MILLISECOND, number: at(second) });
  }
  const threads = recording.addRow("this project's threads", "threads_of_the_project", 0);
  const processes = recording.addRow("memory and disk", "processes_of_the_project", 0);
  for (const [whose, held, grows] of [
    ["runtime, every project", 1.9, 0],
    ["Count People", 0.8, 0.02],
  ] as const) {
    const process = recording.addRow(whose, "process", processes);
    const memory = recording.addRow("memory, GB", "figure_of_a_process", process);
    const read = recording.addRow("read from disk, MB/s", "figure_of_a_process", process);
    const written = recording.addRow("written to disk, MB/s", "figure_of_a_process", process);
    for (let third = 0; (third * SECOND) / 3 < lastedNs; third += 1) {
      const at = (third * SECOND) / 3 + MILLISECOND;
      recording.numbers.push({ row: memory, at, number: held + third * grows }, { row: read, at, number: third < 3 ? 42 : 0 }, { row: written, at, number: grows === 0 ? 0 : 18 + (third % 4) });
    }
  }
  recording.wires.push({ sender: render, reader: compositor }, { sender: render, reader: count });
  if (eventsLost > 0) {
    const lost = recording.addRow("events lost", "events_lost", ofTheProject);
    recording.addBlock(lost, "events lost", lastedNs * 0.4, LOST_IN_ONE_STRETCH_NS, null, { messages: eventsLost });
  }
  if (markersAdded.length === 0) recording.addBlock(markers, "Camera moved", lastedNs * 0.25, 0, null, { marks: MARK_OF_A_POINT });
  for (const { name, afterMs } of markersAdded) recording.addBlock(markers, name, afterMs * MILLISECOND, 0, null, { marks: MARK_OF_A_POINT });
  for (const [index, share] of [0.52, 0.523, 0.61].entries()) recording.addBlock(edits, index === 2 ? "Add Glow" : "Set Bloom of Scene Render", lastedNs * share, 0, null, { marks: MARK_OF_A_POINT });

  for (let at = 0.3 * SECOND, index = 0; at < lastedNs; at += 0.42 * SECOND, index += 1) {
    recording.addBlock(segmentLog, LOG_WORDS[index % LOG_WORDS.length] ?? "", at, 0, null, { marks: MARK_OF_A_POINT });
  }

  let renderIsFreeAt = 0;
  let segmentIsFreeAt = 0;
  for (let index = 0; index * TICK_NS < lastedNs; index += 1) {
    const tick = FIRST_TICK + index;
    const tickAt = index * TICK_NS;
    // Drawn in full, a picture takes two ticks, so every other one is passed over.
    if (!isDrawnInFull || index % 2 === 0) {
      const waited = index % TICKS_BETWEEN_TWO_LATE_ONES === 37 ? LATE_BY_NS : 0.12 * MILLISECOND;
      const runAt = Math.max(tickAt, renderIsFreeAt);
      const drewFor = 4.2 * MILLISECOND;
      recording.addBlock(render, "Scene Render", runAt, waited + drewFor, tick);
      recording.addBlock(renderBlocks, "take_up", runAt + 0.05 * MILLISECOND, waited, tick);
      recording.addBlock(renderBlocks, "encode", runAt + waited + 0.1 * MILLISECOND, drewFor - 1.2 * MILLISECOND, tick);
      recording.addBlock(renderBlocks, "bind", runAt + waited + 0.3 * MILLISECOND, 0.6 * MILLISECOND, tick, { depth: 1 });
      renderIsFreeAt = runAt + waited + drewFor;
      const renderedAt = addRenderPasses(recording, renderPasses, renderIsFreeAt, tick, isDrawnInFull ? PASSES_LONGER_IN_FULL : 1);
      recording.addBlock(compositor, "Compositor", renderIsFreeAt + 0.2 * MILLISECOND, 0.3 * MILLISECOND, tick);
      recording.addBlock(compositorPasses, "Join", renderedAt + 0.1 * MILLISECOND, 0.4 * MILLISECOND, tick);
    }
    recording.addBlock(depth, "Estimate Depth", tickAt + 0.8 * MILLISECOND, 3.3 * MILLISECOND, tick);
    recording.addBlock(depthBlocks, "model", tickAt + 1 * MILLISECOND, 2.8 * MILLISECOND, tick);
    if (tickAt >= segmentIsFreeAt) {
      recording.addBlock(segment, "Segment Body Parts", tickAt + 0.4 * MILLISECOND, 45 * MILLISECOND, tick);
      recording.addBlock(segmentBlocks, "model", tickAt + 1.4 * MILLISECOND, 43 * MILLISECOND, tick);
      segmentIsFreeAt = tickAt + 45.4 * MILLISECOND;
    } else {
      recording.addBlock(passedOver, "messages passed over", tickAt + 5 * MILLISECOND, 0, null, { messages: 1, marks: MARK_OF_A_POINT });
    }
    recording.addBlock(count, "Count People", tickAt + 7 * MILLISECOND, 3.9 * MILLISECOND, tick);
    recording.addBlock(countBlocks, "find people", tickAt + 7.2 * MILLISECOND, 3.3 * MILLISECOND, tick);
    if (index % 30 === 0) recording.numbers.push({ row: people, at: tickAt + 10 * MILLISECOND, number: 2 + ((index / 30) % 3) });
  }
  for (let at = 1 * MILLISECOND, index = 0; at < lastedNs; at += 10.67 * MILLISECOND, index += 1) {
    recording.addBlock(speaker, "Speaker", at, 0.7 * MILLISECOND, null);
    recording.numbers.push({ row: soundQueued, at, number: 43 - (index % 4) * 5 });
  }
  const runs = recording.blocks.filter(({ row }) => recording.rows[row]?.kind === "node");
  for (const [place, node] of [...new Set(runs.map(({ row }) => row))].entries()) {
    const thread = recording.addRow(recording.rows[node]?.name ?? "", "thread_on_its_cores", threads);
    runs.filter(({ row }) => row === node).forEach((run, index) => addTheCoresOfARun(recording, thread, run, place * 2 + Math.floor(index / 40) * 3, index % 9 === 4));
  }
  recording.blocks.sort((one, other) => one.row - other.row || one.depth - other.depth || one.from - other.from);
  recording.numbers.sort((one, other) => one.row - other.row || one.at - other.at);
  return { recording, compositor };
}

interface MockBlockDrawn extends MockBlock {
  standsFor: number;
  longest: number;
}

/** `blocks` on the stretch, those thinner than a pixel that begin in one as one, with the name and tick of the longest. */
function blocksDrawn(blocks: readonly MockBlock[], from: number, to: number, pixelNs: number): MockBlockDrawn[] {
  const drawn: MockBlockDrawn[] = [];
  let pixelOfTheLast: string | null = null;
  for (const block of blocks) {
    if (block.from > to || block.from + block.lasted < from) continue;
    const itsPixel: string | null = block.lasted < pixelNs ? `${block.row} ${block.depth} ${Math.floor(block.from / pixelNs)}` : null;
    const last = drawn.at(-1);
    if (last !== undefined && itsPixel !== null && itsPixel === pixelOfTheLast) {
      if (block.lasted > last.longest) Object.assign(last, { name: block.name, tick: block.tick, longest: block.lasted });
      last.lasted = Math.max(last.lasted, block.from + block.lasted - last.from);
      last.messages += block.messages;
      last.marks |= block.marks;
      last.standsFor += 1;
    } else drawn.push({ ...block, standsFor: 1, longest: block.lasted });
    pixelOfTheLast = itsPixel;
  }
  return drawn;
}

const KINDS_TOTALED: readonly KindOfARecordedRow[] = ["node", "blocks", "graphics_passes"];

/** What the time of `part` went to, each node's steps inside of its runs. */
function totalsOfThePart(recording: MockRecordingMadeUp, part: PerformanceRecordingPart): PerformanceRecordingTotals {
  const { rows, blocks } = recording;
  interface Together {
    row: number;
    name: string;
    around: Together | null;
    times: number[];
    lasted: number;
    lastedInside: number;
  }
  const together = new Map<string, Together>();
  const lastOfEachDepth = new Map<string, { block: MockBlock; together: Together }>();
  const inOrder = blocks.filter(({ row }) => KINDS_TOTALED.includes(rows[row]?.kind ?? "project")).sort((one, other) => one.from - other.from || one.depth - other.depth || one.row - other.row);
  for (const block of inOrder) {
    const lasted = Math.min(block.from + block.lasted, part.to_ns) - Math.max(block.from, part.from_ns);
    if (lasted <= 0) continue;
    const isAStep = rows[block.row]?.kind === "blocks";
    const outside = block.depth > 0 ? lastOfEachDepth.get(`${block.row} ${block.depth - 1}`) : isAStep ? lastOfEachDepth.get(`${nodeOf(rows, block.row)} 0`) : undefined;
    const around = outside !== undefined && outside.block.from + outside.block.lasted >= block.from + block.lasted ? outside.together : null;
    const key = `${block.row} ${block.name} ${around === null ? "" : `${around.row} ${around.name}`}`;
    const its = together.get(key) ?? { row: block.row, name: block.name, around, times: [], lasted: 0, lastedInside: 0 };
    together.set(key, its);
    lastOfEachDepth.set(`${block.row} ${block.depth}`, { block, together: its });
    its.times.push(block.lasted);
    its.lasted += lasted;
    if (around !== null) around.lastedInside += lasted;
  }
  const longestFirst = [...together.values()].sort((one, other) => other.lasted - one.lasted);
  return {
    totals: longestFirst.map(({ row, name, around, times, lasted, lastedInside }) => {
      const node = rows[nodeOf(rows, row)];
      const sorted = times.sort((one, other) => one - other);
      const work = recording.graphicsWorkOf(name);
      return {
        name,
        kind: rows[row]?.kind ?? "blocks",
        row,
        node: node?.kind === "node" ? node.name : null,
        inside_of: around === null ? null : longestFirst.indexOf(around),
        block_count: times.length,
        lasted_ns_in_all: lasted,
        lasted_ns_outside_of_those_inside: lasted - lastedInside,
        median_lasted_ns: sorted[Math.floor((sorted.length - 1) / 2)] ?? 0,
        longest_lasted_ns: sorted.at(-1) ?? 0,
        median_graphics_work: work,
        graphics_work_in_all: work === null ? null : mockGraphicsWorkInAll(work, times.length),
      };
    }),
    more: false,
  };
}

const LOG_WORDS = ["found 3 people", "a frame arrived 12 ms after its tick, so the one before it was segmented again in its place", "the model's answer was not read: it holds no mask"] as const;
const LEVEL_OF_EACH_OF_THE_LOG_WORDS: readonly LogLevel[] = ["info", "warn", "error"];

function logLinesOfThePart({ rows, blocks }: MockRecordingMadeUp, part: PerformanceRecordingPart): PerformanceRecordingLogLines {
  return {
    log_lines: blocks
      .filter(({ row, from }) => rows[row]?.kind === "log_lines" && from >= part.from_ns && from <= part.to_ns)
      .map(({ row, from, name }) => ({ written_after_ns: from, level: LEVEL_OF_EACH_OF_THE_LOG_WORDS[LOG_WORDS.findIndex((words) => words === name)] ?? null, words: name, node: rows[nodeOf(rows, row)]?.name ?? null, row })),
    more: false,
  };
}

/** How long at least one outermost block of a row of `kinds` was running in `gap`. */
function timeAnyRan({ rows, blocks }: MockRecordingMadeUp, gap: PerformanceRecordingPart, kinds: readonly KindOfARecordedRow[]): number {
  let [ran, until] = [0, gap.from_ns];
  for (const block of blocks.filter(({ row, depth }) => depth === 0 && kinds.includes(rows[row]?.kind ?? "project")).sort((one, other) => one.from - other.from)) {
    const from = Math.max(block.from, until);
    const to = Math.min(block.from + block.lasted, gap.to_ns);
    if (to <= from) continue;
    ran += to - from;
    until = to;
  }
  return ran;
}

/** The pictures of `pictures` that came later than one and a half times the median gap, as the runtime takes it. */
function latePicturesAmong(recording: MockRecordingMadeUp, pictures: PerformanceRecordingPictures): PerformanceRecordingLatePictures {
  const finished = [...pictures.finished_after_ns];
  const gaps = finished.slice(1).map((at, index) => ({ from_ns: finished[index] ?? 0, to_ns: at, tick: pictures.picture_tick[index + 1] ?? 0 }));
  const lengthOf = (gap: PerformanceRecordingPart) => gap.to_ns - gap.from_ns;
  const sorted = gaps.map(lengthOf).sort((one, other) => one - other);
  const median = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
  const late = gaps.filter((gap) => lengthOf(gap) > 1.5 * median).sort((one, other) => lengthOf(other) - lengthOf(one));
  return {
    node: recording.rows[pictures.row ?? 0]?.name ?? null,
    picture_count: finished.length,
    median_gap_ns: median,
    late_after_ns: 1.5 * median,
    late_picture_count: late.length,
    late_pictures: late.map((gap): LatePictureOfARecording => {
      const nodesRan = timeAnyRan(recording, gap, ["node"]);
      return {
        finished_after_ns: gap.to_ns,
        gap_ns: lengthOf(gap),
        tick: { index: gap.tick, counts: "beat" },
        nodes_ran_for_ns: nodesRan,
        processor_time_of_the_runs_that_ended_ns: Math.round(nodesRan * 0.4),
        graphics_card_ran_passes_for_ns: timeAnyRan(recording, gap, ["graphics_passes"]),
        waited_on_the_graphics_card_for_ns: 0,
        shaders_compiled_for_ns: 0,
        ran_the_longest: totalsOfThePart(recording, gap)
          .totals.filter(({ inside_of }) => inside_of === null)
          .slice(0, 8)
          .map(({ name, kind, node, block_count, lasted_ns_in_all }) => ({ name, kind, node, block_count, lasted_ns_in_all })),
      };
    }),
  };
}

function foundInTheRecording({ blocks }: MockRecordingMadeUp, { words, number, from_ns }: PerformanceRecordingSearch): FoundInAPerformanceRecording {
  const found = blocks.filter(({ name }) => name.toLowerCase().includes(words.toLowerCase())).sort((one, other) => one.from - other.from);
  const place = number === null ? Math.max(found.findIndex(({ from }) => from >= from_ns), 0) : number - 1;
  const block = found[place];
  return { block_count: found.length, block: block === undefined ? null : { number: place + 1, row: block.row, depth: block.depth, name: block.name, began_after_ns: block.from, lasted_ns: block.lasted } };
}

const KINDS_THAT_RUN: readonly KindOfARecordedRow[] = ["node", "graphics_passes"];

/** The node whose row `row` is, or is under. */
function nodeOf(rows: readonly RowOfARecording[], row: number): number {
  let node = row;
  while (node !== 0 && rows[node]?.kind !== "node") node = rows[node]?.under ?? 0;
  return node;
}

/** What ran on each other row while `block` did, the row that did for the longest first. */
function whatRanDuring({ rows, blocks }: MockRecordingMadeUp, block: MockBlock): RanAtTheSameTime[] {
  const overlapWith = (other: MockBlock) => Math.min(other.from + other.lasted, block.from + block.lasted) - Math.max(other.from, block.from);
  return rows
    .flatMap(({ kind }, row): RanAtTheSameTime[] => {
      if (!KINDS_THAT_RUN.includes(kind) || row === block.row || row === nodeOf(rows, block.row)) return [];
      const during = blocks.filter((other) => other.row === row && other.depth === 0 && overlapWith(other) > 0).sort((one, other) => overlapWith(other) - overlapWith(one));
      const [longest] = during;
      if (longest === undefined) return [];
      return [{ row, overlap_ns: during.reduce((sum, other) => sum + overlapWith(other), 0), block_count: during.length, name: longest.name, began_after_ns: longest.from, lasted_ns: longest.lasted }];
    })
    .sort((one, other) => other.overlap_ns - one.overlap_ns);
}

/** The runs on the tick of `block` that are at the other end of the wires `wiredTo` answers for its row. */
function atTheOtherEndOfTheWires({ blocks }: MockRecordingMadeUp, block: MockBlock, wiredTo: (row: number) => number[]): BlockAtTheOtherEndOfMessages[] {
  return wiredTo(block.row).flatMap((row) =>
    blocks.filter((other) => other.row === row && other.tick === block.tick).map((other) => ({ row, depth: other.depth, name: other.name, began_after_ns: other.from, lasted_ns: other.lasted, message_count: 1 })),
  );
}

/** The block `asked` of the recording, beside every other of its name on its row. */
function blockOfTheRecording(recording: MockRecordingMadeUp, asked: PerformanceRecordingBlockAsked): PerformanceRecordingBlock {
  const onItsRow = recording.blocks.filter((block) => block.row === asked.row);
  const [block] = onItsRow.filter((held) => held.depth === asked.depth && held.from >= asked.from_ns && held.from <= asked.to_ns).sort((one, other) => other.lasted - one.lasted);
  if (block === undefined) throw `no block of row ${asked.row} began then`;
  const ofItsName = onItsRow.filter((other) => other.name === block.name).sort((one, other) => one.from - other.from);
  const times = ofItsName.map((other) => other.lasted).sort((one, other) => one - other);
  const isOnTheCard = recording.rows[block.row]?.kind === "graphics_passes";
  return {
    name: block.name,
    began_after_ns: block.from,
    lasted_ns: block.lasted,
    tick: block.tick === null ? null : { index: block.tick, counts: "beat" },
    began_after_its_tick_ns: block.tick === null ? null : Math.max(block.from - Math.round((block.tick - FIRST_TICK) * TICK_NS), 0),
    processor_time_ns: isOnTheCard || block.lasted === 0 ? null : block.name === "take_up" ? Math.min(block.lasted, 0.1 * MILLISECOND) : block.lasted * 0.9,
    core_it_began_on: recording.rows[block.row]?.kind === "node" ? 5 : null,
    core_it_ended_on: recording.rows[block.row]?.kind === "node" ? 7 : null,
    median_lasted_ns: times[Math.floor((times.length - 1) / 2)] ?? 0,
    graphics_work: recording.graphicsWorkOf(block.name),
    of_its_name: { count: ofItsName.length, began_after_ns: Float64Array.from(ofItsName, (other) => other.from), lasted_ns: Float64Array.from(ofItsName, (other) => other.lasted), depth: Uint16Array.from(ofItsName, (other) => other.depth) },
    running_at_the_same_time: whatRanDuring(recording, block),
    read_messages_of: atTheOtherEndOfTheWires(recording, block, (row) => recording.wires.filter(({ reader }) => reader === row).map(({ sender }) => sender)),
    sent_messages_to: atTheOtherEndOfTheWires(recording, block, (row) => recording.wires.filter(({ sender }) => sender === row).map(({ reader }) => reader)),
  };
}

/** The contents of a mock recording `recordedForMs` long, with `eventsLost` lost in one stretch of it and `markersAdded` in it, and with `countsGraphicsWork` what the graphics card did in each pass. */
export function mockPerformanceRecordingContentsOf(recordedForMs: number, eventsLost: number, markersAdded: readonly MockMarker[], isDrawnInFull: boolean, countsGraphicsWork: boolean): MockPerformanceRecordingContents {
  const lastedNs = recordedForMs * MILLISECOND;
  const { recording, compositor } = recordingMadeUp(lastedNs, eventsLost, markersAdded, isDrawnInFull);
  recording.drawScale = isDrawnInFull ? 1 : 0.67;
  recording.countsGraphicsWork = countsGraphicsWork;
  const picturesOf = (row: number | null): PerformanceRecordingPictures => {
    const node = row ?? compositor;
    const passes = recording.rows.findIndex((held) => held.under === node && held.kind === "graphics_passes");
    const finishedByTick = new Map<number, number>();
    for (const block of recording.blocks) {
      if (block.row === (passes === -1 ? node : passes) && block.tick !== null) finishedByTick.set(block.tick, Math.max(finishedByTick.get(block.tick) ?? 0, block.from + block.lasted));
    }
    const pictures = [...finishedByTick].sort(([, one], [, other]) => one - other);
    const ticks = Array.from({ length: Math.ceil(lastedNs / TICK_NS) }, (_nothing, index) => index);
    return {
      row: node,
      picture_count: pictures.length,
      finished_after_ns: Float64Array.from(pictures, ([, finishedAt]) => finishedAt),
      picture_tick: Float64Array.from(pictures, ([tick]) => tick),
      picture_tick_counts: new Uint8Array(pictures.length).fill(1),
      tick_count: ticks.length,
      tick_began_after_ns: Float64Array.from(ticks, (index) => index * TICK_NS),
      tick: Float64Array.from(ticks, (index) => FIRST_TICK + index),
    };
  };
  return {
    stretchOf: (asked) => {
      const toNs = asked.to_ns ?? lastedNs;
      const pixelNs = Math.max(1, Math.ceil((toNs - asked.from_ns) / asked.pixels));
      const drawn = blocksDrawn(recording.blocks, asked.from_ns, toNs, pixelNs);
      const names = [...new Set(drawn.map((block) => block.name))];
      const lines = recording.numbers.filter((held, index) => {
        const next = recording.numbers[index + 1];
        const standsUntil = next?.row === held.row ? next.at : lastedNs;
        return held.at <= toNs && standsUntil >= asked.from_ns;
      });
      return {
        recording_lasted_ns: lastedNs,
        from_ns: asked.from_ns,
        to_ns: toNs,
        rows: recording.rows,
        names,
        blocks: {
          count: drawn.length,
          began_after_ns: Float64Array.from(drawn, (block) => block.from),
          lasted_ns: Float64Array.from(drawn, (block) => block.lasted),
          tick: Float64Array.from(drawn, (block) => block.tick ?? Number.NaN),
          row: Uint32Array.from(drawn, (block) => block.row),
          name: Uint32Array.from(drawn, (block) => names.indexOf(block.name)),
          stands_for: Uint32Array.from(drawn, (block) => block.standsFor),
          messages: Uint32Array.from(drawn, (block) => block.messages),
          beat_epoch: new Uint32Array(drawn.length),
          depth: Uint16Array.from(drawn, (block) => block.depth),
          tick_counts: Uint8Array.from(drawn, (block) => (block.tick === null ? 0 : 1)),
          marks: Uint8Array.from(drawn, (block) => block.marks),
        },
        lines: {
          count: lines.length,
          after_ns: Float64Array.from(lines, (line) => line.at),
          lowest: Float64Array.from(lines, (line) => line.number),
          highest: Float64Array.from(lines, (line) => line.number),
          last: Float64Array.from(lines, (line) => line.number),
          row: Uint32Array.from(lines, (line) => line.row),
          stands_for: new Uint32Array(lines.length).fill(1),
        },
      };
    },
    blockOf: (asked) => blockOfTheRecording(recording, asked),
    totalsOf: (part) => totalsOfThePart(recording, part),
    logLinesOf: (part) => logLinesOfThePart(recording, part),
    foundBy: (search) => foundInTheRecording(recording, search),
    picturesOf,
    latePicturesOf: (row) => latePicturesAmong(recording, picturesOf(row)),
  };
}
