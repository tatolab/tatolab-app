// A small recording made up for the timeline's tests: one node, its steps, a step inside of one, the core its thread was on, its
// pictures on a beat of 10 ms, a value it reported, a marker, a stretch where events were lost, and the clock of
// the graphics card.

import type { FoundInAPerformanceRecording, PerformanceRecordingBlock, PerformanceRecordingBlockAsked, PerformanceRecordingLatePictures, PerformanceRecordingLogLines, PerformanceRecordingPictures, PerformanceRecordingSearch, PerformanceRecordingStretch, PerformanceRecordingTotals, RowOfARecording, TotalOfRecordedBlocks, WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { MARK_OF_A_BLOCK_THAT_RAISED, MARK_OF_A_POINT } from "@tatolab/tato-app-view-sdk/studio_readings";

export const MS = 1_000_000;
export const LASTED_NS = 100 * MS;

const ROWS: RowOfARecording[] = [
  { name: "Virtual set", kind: "project" },
  { name: "Scene Render", kind: "node", under: 0 },
  { name: "passes", kind: "graphics_passes", under: 1 },
  { name: "steps", kind: "blocks", under: 1 },
  { name: "instances", kind: "value", under: 1 },
  { name: "of the project", kind: "moments_of_the_project", under: 0 },
  { name: "markers", kind: "markers", under: 5 },
  { name: "events lost", kind: "events_lost", under: 5 },
  { name: "graphics card", kind: "graphics_card", under: 0 },
  { name: "clock, MHz", kind: "figure_of_the_graphics_card", under: 8 },
  { name: "this project's threads", kind: "threads_of_the_project", under: 0 },
  { name: "Scene Render", kind: "thread_on_its_cores", under: 10 },
  { name: "memory and disk", kind: "processes_of_the_project", under: 0 },
  { name: "runtime, every project", kind: "process", under: 12 },
  { name: "memory, GB", kind: "figure_of_a_process", under: 13 },
  { name: "Compositor", kind: "node", under: 0 },
];
const NAMES = ["Scene Render", "render", "upload", "Before the cue", "events lost", "core 5", "waiting for a core", "not seen"];

type BlockMadeUp = { row: number; depth?: number; began: number; lasted: number; name: number; tick?: number; marks?: number; messages?: number };

const BLOCKS: BlockMadeUp[] = [
  ...Array.from({ length: 10 }, (_none, tick): BlockMadeUp => ({ row: 1, began: tick * 10, lasted: 4, name: 0, tick: tick + 500 })),
  { row: 3, began: 1, lasted: 2, name: 1, tick: 500 },
  { row: 3, began: 31, lasted: 2, name: 1, tick: 503, marks: MARK_OF_A_BLOCK_THAT_RAISED },
  { row: 3, depth: 1, began: 31.5, lasted: 1, name: 2, tick: 503 },
  { row: 6, began: 45, lasted: 0, name: 3, marks: MARK_OF_A_POINT },
  { row: 7, began: 60, lasted: 10, name: 4, messages: 1_200 },
  { row: 11, began: 0, lasted: 4, name: 5 },
  { row: 11, began: 4, lasted: 1, name: 6 },
  { row: 11, began: 5, lasted: 5, name: 7 },
];

/** The recording made up, from `fromNs` to `toNs`, whatever is on it, each of its node's runs being `runsStandFor` drawn as one. */
export function recordingMadeUp(fromNs = 0, toNs = LASTED_NS, runsStandFor = 1): PerformanceRecordingStretch {
  const numbers = (of: (block: BlockMadeUp) => number): number[] => BLOCKS.map(of);
  return {
    recording_lasted_ns: LASTED_NS,
    from_ns: fromNs,
    to_ns: toNs,
    rows: ROWS,
    names: NAMES,
    blocks: {
      count: BLOCKS.length,
      began_after_ns: Float64Array.from(numbers((block) => block.began * MS)),
      lasted_ns: Float64Array.from(numbers((block) => block.lasted * MS)),
      tick: Float64Array.from(numbers((block) => block.tick ?? Number.NaN)),
      row: Uint32Array.from(numbers((block) => block.row)),
      name: Uint32Array.from(numbers((block) => block.name)),
      stands_for: Uint32Array.from(numbers((block) => (block.row === 1 ? runsStandFor : 1))),
      messages: Uint32Array.from(numbers((block) => block.messages ?? 0)),
      beat_epoch: Uint32Array.from(numbers(() => 0)),
      depth: Uint16Array.from(numbers((block) => block.depth ?? 0)),
      tick_counts: Uint8Array.from(numbers((block) => (block.tick === undefined ? 0 : 1))),
      marks: Uint8Array.from(numbers((block) => block.marks ?? 0)),
    },
    lines: {
      count: 5,
      after_ns: Float64Array.from([5 * MS, 50 * MS, MS, MS, 60 * MS]),
      lowest: Float64Array.from([2, 7, 1_905, 1.2, 1.5]),
      highest: Float64Array.from([2, 7, 1_905, 1.2, 1.5]),
      last: Float64Array.from([2, 7, 1_905, 1.2, 1.5]),
      row: Uint32Array.from([4, 4, 9, 14, 14]),
      stands_for: Uint32Array.from([1, 1, 1, 1, 1]),
    },
  };
}

/** Its node's pictures: one finished 6 ms into each tick, but for tick 503, which finished none. */
export function picturesMadeUp(): PerformanceRecordingPictures {
  const ticks = Array.from({ length: 10 }, (_none, tick) => tick);
  const finishing = ticks.filter((tick) => tick !== 3);
  return {
    row: 1,
    picture_count: finishing.length,
    finished_after_ns: Float64Array.from(finishing, (tick) => (tick * 10 + 6) * MS),
    picture_tick: Float64Array.from(finishing, (tick) => tick + 500),
    picture_tick_counts: Uint8Array.from(finishing, () => 1),
    tick_count: ticks.length,
    tick_began_after_ns: Float64Array.from(ticks, (tick) => tick * 10 * MS),
    tick: Float64Array.from(ticks, (tick) => tick + 500),
  };
}

/** What is read of a block asked for: the render node's `render` of tick 503, which took five times its usual, while its passes ran; of several, one beginning 2 ms in. */
export function blockMadeUp({ from_ns: fromNs, to_ns: toNs }: PerformanceRecordingBlockAsked): PerformanceRecordingBlock {
  const from_ns = fromNs === toNs ? fromNs : fromNs + 2 * MS;
  return {
    name: "render",
    began_after_ns: from_ns,
    lasted_ns: 10 * MS,
    tick: { index: 503, counts: "beat" },
    began_after_its_tick_ns: MS,
    processor_time_ns: 0.5 * MS,
    core_it_began_on: 5,
    core_it_ended_on: 7,
    median_lasted_ns: 2 * MS,
    graphics_work: null,
    of_its_name: { count: 3, began_after_ns: Float64Array.of(1 * MS, 21 * MS, from_ns), lasted_ns: Float64Array.of(2 * MS, 2 * MS, 10 * MS), depth: Uint16Array.of(0, 1, 0) },
    running_at_the_same_time: [
      { row: 1, overlap_ns: 8 * MS, block_count: 2, name: "Scene Render", began_after_ns: 40 * MS, lasted_ns: 4 * MS },
      { row: 2, overlap_ns: 3 * MS, block_count: 5, name: "Bloom", began_after_ns: 33 * MS, lasted_ns: 1 * MS },
    ],
    read_messages_of: [{ row: 1, depth: 0, name: "Scene Render", began_after_ns: 20 * MS, lasted_ns: 4 * MS, message_count: 2 }],
    sent_messages_to: [{ row: 3, depth: 1, name: "upload", began_after_ns: 31.5 * MS, lasted_ns: 1 * MS, message_count: 1 }],
  };
}

function totalMadeUp(total: Pick<TotalOfRecordedBlocks, "name" | "kind" | "row" | "inside_of" | "block_count">, lasted: number, own: number, median: number, longest: number): TotalOfRecordedBlocks {
  return { ...total, node: "Scene Render", lasted_ns_in_all: lasted * MS, lasted_ns_outside_of_those_inside: own * MS, median_lasted_ns: median * MS, longest_lasted_ns: longest * MS, median_graphics_work: null, graphics_work_in_all: null };
}

const COUNTED_NOTHING: WorkOfAGraphicsPass = {
  draws: null,
  instances: null,
  picture_width: null,
  picture_height: null,
  vertices: null,
  vertex_shader_runs: null,
  triangles: null,
  triangles_after_clipping: null,
  pixel_shader_runs: null,
  pixel_shader_runs_for_each_pixel: null,
  dispatches: null,
  workgroups: null,
  compute_shader_runs: null,
  rays_traced: null,
  bytes_uploaded: null,
  triangles_built_for_rays: null,
  triangles_refitted_for_rays: null,
  instances_placed_for_rays: null,
  structure_triangles: null,
  structure_placings: null,
  structure_bytes: null,
  structure_boxes_around_a_point: null,
  structure_boxes_met_by_a_ray: null,
};

/** What the graphics card did in a pass that drew `triangles` into a picture of 1920 by 1080, its pixel shader running twice for each pixel. */
export function drawingMadeUp(triangles: number): WorkOfAGraphicsPass {
  return { ...COUNTED_NOTHING, draws: 24, instances: 120, picture_width: 1920, picture_height: 1080, vertices: 3 * triangles, vertex_shader_runs: 2 * triangles, triangles, triangles_after_clipping: triangles - 1_000, pixel_shader_runs: 2 * 1920 * 1080, pixel_shader_runs_for_each_pixel: 2 };
}

/** What it did in one that computed, and uploaded 3 MB. */
export const COMPUTING_MADE_UP: WorkOfAGraphicsPass = { ...COUNTED_NOTHING, dispatches: 1, workgroups: 32_400, compute_shader_runs: 2_073_600, bytes_uploaded: 3_000_000 };

/** What the time of the recording made up went to: a step inside of a step inside of the runs, and a pass on the graphics card. */
export function totalsMadeUp(): PerformanceRecordingTotals {
  return {
    totals: [
      totalMadeUp({ name: "Scene Render", kind: "node", row: 1, inside_of: null, block_count: 10 }, 40, 30, 4, 4),
      totalMadeUp({ name: "Bloom", kind: "graphics_passes", row: 2, inside_of: null, block_count: 5 }, 12, 12, 2, 6),
      totalMadeUp({ name: "render", kind: "blocks", row: 3, inside_of: 0, block_count: 2 }, 10, 8, 2, 8),
      totalMadeUp({ name: "upload", kind: "blocks", row: 3, inside_of: 2, block_count: 1 }, 2, 2, 2, 2),
    ],
    more: false,
  };
}

/** Two log lines: one of no node, and one of the render node. */
export function logLinesMadeUp(): PerformanceRecordingLogLines {
  return {
    log_lines: [
      { written_after_ns: 45 * MS, level: null, words: "Before the cue", node: null, row: 6 },
      { written_after_ns: 70 * MS, level: "warn", words: "late by 3 ms", node: "Scene Render", row: 3 },
    ],
    more: true,
  };
}

/** The late pictures of the recording made up: the one of tick 504, two ticks after the one before, in whose gap a step ran twice, and one of no tick that says no processor time. */
export function latePicturesMadeUp(): PerformanceRecordingLatePictures {
  const times = { nodes_ran_for_ns: 8 * MS, graphics_card_ran_passes_for_ns: 12 * MS, waited_on_the_graphics_card_for_ns: 3 * MS, shaders_compiled_for_ns: 0 };
  return {
    node: "Scene Render",
    picture_count: 9,
    median_gap_ns: 10 * MS,
    late_after_ns: 15 * MS,
    late_picture_count: 3,
    late_pictures: [
      {
        ...times,
        finished_after_ns: 46 * MS,
        gap_ns: 20 * MS,
        tick: { index: 504, counts: "beat" },
        processor_time_of_the_runs_that_ended_ns: 7 * MS,
        ran_the_longest: [
          { name: "Bloom", kind: "graphics_passes", node: "Scene Render", block_count: 2, lasted_ns_in_all: 12 * MS },
          { name: "Scene Render", kind: "node", node: "Scene Render", block_count: 1, lasted_ns_in_all: 8 * MS },
        ],
      },
      { ...times, finished_after_ns: 96 * MS, gap_ns: 16 * MS, tick: null, processor_time_of_the_runs_that_ended_ns: null, ran_the_longest: [] },
    ],
  };
}

/** What a search of the recording made up finds, as the runtime does. */
export function foundInTheOneMadeUp({ words, number, from_ns }: PerformanceRecordingSearch): FoundInAPerformanceRecording {
  const found = BLOCKS.map(({ row, depth = 0, name, began, lasted }) => ({ row, depth, name: NAMES[name] ?? "", began_after_ns: began * MS, lasted_ns: lasted * MS }))
    .filter(({ name }) => name.toLowerCase().includes(words.toLowerCase()))
    .sort((one, other) => one.began_after_ns - other.began_after_ns);
  const place = number === null ? Math.max(found.findIndex((block) => block.began_after_ns >= from_ns), 0) : number - 1;
  const block = found[place];
  return { block_count: found.length, block: block === undefined ? null : { ...block, number: place + 1 } };
}
