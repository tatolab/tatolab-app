// The numbers of a performance recording as the runtime's answers carry them, base64 of one
// little-endian array after another, read into the typed arrays a view draws from.

import type { FoundInAPerformanceRecording, PerformanceRecordingBlock, PerformanceRecordingLatePictures, PerformanceRecordingLogLines, PerformanceRecordingMeshes, PerformanceRecordingPictures, PerformanceRecordingShaderNumbers, PerformanceRecordingStretch, PerformanceRecordingTotals, PerformanceRecordingsCompared, PicturesOfANodeTogether, TimesOfRecordedBlocks, WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Effect } from "effect";
import type { BlockAtTheOtherEndOfMessages, CompareRecordingsToolResult, FindRecordedBlockToolResult, ListLatePicturesToolResult, ListRecordedLogLinesToolResult, ReadRecordedBlockToolResult, ReadRecordingPicturesToolResult, ReadRecordingStretchToolResult, TotalRecordedBlocksToolResult, TotalRecordedMeshesToolResult, TotalRecordedShaderNumbersToolResult, WorkOfAGraphicsPass as WorkOfAGraphicsPassOnTheWire } from "./tatolab_runtime_control_operation_call.js";
import { CommandRefused } from "./window_command.js";

type TypedArrayOver<Numbers> = { new (buffer: ArrayBuffer): Numbers; readonly BYTES_PER_ELEMENT: number };

/** The arrays of an answer, each of `count` numbers, taken off its bytes one after another. */
class ArraysOfAnAnswer {
  private readonly bytes: Buffer;
  private bytesRead = 0;

  constructor(
    base64: string,
    readonly count: number,
  ) {
    this.bytes = Buffer.from(base64, "base64");
  }

  next<Numbers>(Numbers: TypedArrayOver<Numbers>): Numbers {
    const numbers = new ArrayBuffer(this.count * Numbers.BYTES_PER_ELEMENT);
    new Uint8Array(numbers).set(this.bytes.subarray(this.bytesRead, this.bytesRead + numbers.byteLength));
    this.bytesRead += numbers.byteLength;
    return new Numbers(numbers);
  }

  /** Whether the arrays taken were all of the answer, and all of them there. */
  get wereAllRead(): boolean {
    return this.bytesRead === this.bytes.byteLength;
  }
}

const NOT_AS_LAID_OUT = new CommandRefused({ words: "The runtime answered with a recording this version of Tato Studio can't read." });

/** The stretch the runtime's `read_recording_stretch` answered, its numbers as arrays; refused when they are not laid out as its contract says. */
export function stretchOfARecordingFrom(answer: ReadRecordingStretchToolResult): Effect.Effect<PerformanceRecordingStretch, CommandRefused> {
  const blocks = new ArraysOfAnAnswer(answer.blocks_base64, answer.block_count);
  const lines = new ArraysOfAnAnswer(answer.lines_base64, answer.line_count);
  // An object's members are read in the order they are written: the order the contract lays them out in.
  const stretch: PerformanceRecordingStretch = {
    recording_lasted_ns: Number(answer.recording_lasted_ns),
    from_ns: Number(answer.from_ns),
    to_ns: Number(answer.to_ns),
    rows: answer.rows,
    names: answer.names,
    blocks: {
      count: blocks.count,
      began_after_ns: blocks.next(Float64Array),
      lasted_ns: blocks.next(Float64Array),
      tick: blocks.next(Float64Array),
      row: blocks.next(Uint32Array),
      name: blocks.next(Uint32Array),
      stands_for: blocks.next(Uint32Array),
      messages: blocks.next(Uint32Array),
      beat_epoch: blocks.next(Uint32Array),
      depth: blocks.next(Uint16Array),
      tick_counts: blocks.next(Uint8Array),
      marks: blocks.next(Uint8Array),
    },
    lines: {
      count: lines.count,
      after_ns: lines.next(Float64Array),
      lowest: lines.next(Float64Array),
      highest: lines.next(Float64Array),
      last: lines.next(Float64Array),
      row: lines.next(Uint32Array),
      stands_for: lines.next(Uint32Array),
    },
  };
  return blocks.wereAllRead && lines.wereAllRead ? Effect.succeed(stretch) : Effect.fail(NOT_AS_LAID_OUT);
}

/** The pictures the runtime's `read_recording_pictures` answered, their numbers as arrays; refused when they are not laid out as its contract says. */
export function picturesOfARecordingFrom(answer: ReadRecordingPicturesToolResult): Effect.Effect<PerformanceRecordingPictures, CommandRefused> {
  const pictures = new ArraysOfAnAnswer(answer.pictures_base64, answer.picture_count);
  const ticks = new ArraysOfAnAnswer(answer.ticks_base64, answer.tick_count);
  const [finished_after_ns, picture_tick] = [pictures.next(Float64Array), pictures.next(Float64Array)];
  // How many times the beat had changed by each picture, which no view draws.
  pictures.next(Uint32Array);
  const read: PerformanceRecordingPictures = {
    row: answer.row ?? null,
    picture_count: pictures.count,
    finished_after_ns,
    picture_tick,
    picture_tick_counts: pictures.next(Uint8Array),
    tick_count: ticks.count,
    tick_began_after_ns: ticks.next(Float64Array),
    tick: ticks.next(Float64Array),
  };
  // And by each tick.
  ticks.next(Uint32Array);
  return pictures.wereAllRead && ticks.wereAllRead ? Effect.succeed(read) : Effect.fail(NOT_AS_LAID_OUT);
}

function numberOrNull(answered: number | bigint | null | undefined): number | null {
  return answered == null ? null : Number(answered);
}

/** How often the pixel shader of the one pass `work` is of ran for each pixel; `null` for one that draws nothing, or into pictures of several sizes. */
function runsForEachPixelIn(work: WorkOfAGraphicsPassOnTheWire | null | undefined): number | null {
  const pixels = Number(work?.picture_width ?? 0) * Number(work?.picture_height ?? 0);
  return work?.pixel_shader_runs == null || pixels === 0 ? null : Number(work.pixel_shader_runs) / pixels;
}

/** How often a pixel shader ran for each pixel, of what the runtime answers for each million. */
function runsForEachPixelOfAMillion(answered: number | bigint | null | undefined): number | null {
  return answered == null ? null : Number(answered) / 1_000_000;
}

/** What the runtime answers for each thousand, for each one. */
function ofEachOfAThousand(answered: number | bigint | null | undefined): number | null {
  return answered == null ? null : Number(answered) / 1_000;
}

function graphicsWorkFrom(work: WorkOfAGraphicsPassOnTheWire | null | undefined, runsForEachPixel: number | null): WorkOfAGraphicsPass | null {
  if (work == null) return null;
  return {
    draws: numberOrNull(work.draws),
    instances: numberOrNull(work.instances),
    picture_width: numberOrNull(work.picture_width),
    picture_height: numberOrNull(work.picture_height),
    vertices: numberOrNull(work.vertices),
    vertex_shader_runs: numberOrNull(work.vertex_shader_runs),
    triangles: numberOrNull(work.triangles),
    triangles_after_clipping: numberOrNull(work.triangles_after_clipping),
    pixel_shader_runs: numberOrNull(work.pixel_shader_runs),
    pixel_shader_runs_for_each_pixel: runsForEachPixel,
    dispatches: numberOrNull(work.dispatches),
    workgroups: numberOrNull(work.workgroups),
    compute_shader_runs: numberOrNull(work.compute_shader_runs),
    rays_traced: numberOrNull(work.rays_traced),
    bytes_uploaded: numberOrNull(work.bytes_uploaded),
    triangles_built_for_rays: numberOrNull(work.triangles_built_for_rays),
    triangles_refitted_for_rays: numberOrNull(work.triangles_refitted_for_rays),
    instances_placed_for_rays: numberOrNull(work.instances_placed_for_rays),
    structure_triangles: numberOrNull(work.structure_triangles),
    structure_placings: numberOrNull(work.structure_placings),
    structure_bytes: numberOrNull(work.structure_bytes),
    structure_boxes_around_a_point: ofEachOfAThousand(work.structure_boxes_around_1000_points),
    structure_boxes_met_by_a_ray: ofEachOfAThousand(work.structure_boxes_met_by_1000_rays),
  };
}

function atTheOtherEndOfMessages({ row, depth, name, began_after_ns, lasted_ns, message_count }: BlockAtTheOtherEndOfMessages): PerformanceRecordingBlock["read_messages_of"][number] {
  return { row, depth, name, began_after_ns: Number(began_after_ns), lasted_ns: Number(lasted_ns), message_count };
}

/** The block the runtime's `read_recorded_block` answered, its numbers as arrays; refused when they are not laid out as its contract says. */
export function blockOfARecordingFrom(answer: ReadRecordedBlockToolResult): Effect.Effect<PerformanceRecordingBlock, CommandRefused> {
  const ofItsName = new ArraysOfAnAnswer(answer.of_its_name_base64, answer.of_its_name_count);
  const [namedBegan, namedLasted] = [ofItsName.next(Float64Array), ofItsName.next(Float64Array)];
  // The tick of each, and how many times the beat had changed by it, which no view draws.
  ofItsName.next(Float64Array);
  ofItsName.next(Uint32Array);
  const { tick, tick_counts: counts } = answer;
  const read: PerformanceRecordingBlock = {
    name: answer.name,
    began_after_ns: Number(answer.began_after_ns),
    lasted_ns: Number(answer.lasted_ns),
    tick: tick == null || counts == null ? null : { index: Number(tick), counts },
    began_after_its_tick_ns: numberOrNull(answer.began_after_its_tick_ns),
    processor_time_ns: numberOrNull(answer.processor_time_ns),
    core_it_began_on: answer.core_it_began_on ?? null,
    core_it_ended_on: answer.core_it_ended_on ?? null,
    median_lasted_ns: Number(answer.median_lasted_ns),
    graphics_work: graphicsWorkFrom(answer.graphics_work, runsForEachPixelIn(answer.graphics_work)),
    of_its_name: { count: ofItsName.count, began_after_ns: namedBegan, lasted_ns: namedLasted, depth: ofItsName.next(Uint16Array) },
    running_at_the_same_time: answer.running_at_the_same_time.map(({ row, overlap_ns, block_count, name, began_after_ns, lasted_ns }) => ({
      row,
      overlap_ns: Number(overlap_ns),
      block_count,
      name,
      began_after_ns: Number(began_after_ns),
      lasted_ns: Number(lasted_ns),
    })),
    read_messages_of: answer.read_messages_of.map(atTheOtherEndOfMessages),
    sent_messages_to: answer.sent_messages_to.map(atTheOtherEndOfMessages),
  };
  return ofItsName.wereAllRead ? Effect.succeed(read) : Effect.fail(NOT_AS_LAID_OUT);
}

/** The totals the runtime's `total_recorded_blocks` answered. */
export function totalsOfARecordingFrom({ totals, more }: TotalRecordedBlocksToolResult): PerformanceRecordingTotals {
  return {
    totals: totals.map((total) => ({
      name: total.name,
      kind: total.kind,
      row: total.row,
      node: total.node ?? null,
      inside_of: total.inside_of ?? null,
      block_count: total.block_count,
      lasted_ns_in_all: Number(total.lasted_ns_in_all),
      lasted_ns_outside_of_those_inside: Number(total.lasted_ns_outside_of_those_inside),
      median_lasted_ns: Number(total.median_lasted_ns),
      longest_lasted_ns: Number(total.longest_lasted_ns),
      median_graphics_work: graphicsWorkFrom(total.median_graphics_work, runsForEachPixelOfAMillion(total.median_pixel_shader_runs_for_each_million_pixels)),
      graphics_work_in_all: graphicsWorkFrom(total.graphics_work_in_all, null),
    })),
    more,
  };
}

function picturesTogetherFrom(together: CompareRecordingsToolResult["pictures"]["a"]): PicturesOfANodeTogether | null {
  if (together == null) return null;
  const { node, row, picture_count, per_second, median_gap_ns, ninety_ninth_gap_ns, longest_gap_ns } = together;
  return { node, row, picture_count, per_second, median_gap_ns: Number(median_gap_ns), ninety_ninth_gap_ns: Number(ninety_ninth_gap_ns), longest_gap_ns: Number(longest_gap_ns) };
}

function timesOfOneSideFrom(times: CompareRecordingsToolResult["times"][number]["a"]): TimesOfRecordedBlocks | null {
  if (times == null) return null;
  return {
    block_count: times.block_count,
    lasted_ns_in_all: Number(times.lasted_ns_in_all),
    median_lasted_ns: Number(times.median_lasted_ns),
    ninety_ninth_lasted_ns: Number(times.ninety_ninth_lasted_ns),
    longest_lasted_ns: Number(times.longest_lasted_ns),
    median_graphics_work: graphicsWorkFrom(times.median_graphics_work, runsForEachPixelOfAMillion(times.median_pixel_shader_runs_for_each_million_pixels)),
    graphics_work_in_all: graphicsWorkFrom(times.graphics_work_in_all, null),
  };
}

/** The two recordings the runtime's `compare_recordings` answered beside each other. */
export function recordingsComparedFrom({ pictures, times, more_times, input_values: values, packages_that_differ }: CompareRecordingsToolResult): PerformanceRecordingsCompared {
  return {
    pictures: { a: picturesTogetherFrom(pictures.a), b: picturesTogetherFrom(pictures.b) },
    times: times.map(({ name, kind, node, inside_of, a, b }) => ({ name, kind, node: node ?? null, inside_of: inside_of ?? null, a: timesOfOneSideFrom(a), b: timesOfOneSideFrom(b) })),
    more_times,
    input_values: values == null ? null : { ...values, that_differ: values.that_differ.map(({ node, input, a, b }) => ({ node, input, a: a ?? null, b: b ?? null })) },
    packages_that_differ: packages_that_differ ?? null,
  };
}

/** The log lines the runtime's `list_recorded_log_lines` answered. */
export function logLinesOfARecordingFrom({ log_lines: lines, more }: ListRecordedLogLinesToolResult): PerformanceRecordingLogLines {
  return { log_lines: lines.map(({ written_after_ns, level, words, node, row }) => ({ written_after_ns: Number(written_after_ns), level: level ?? null, words, node: node ?? null, row })), more };
}

/** The late pictures the runtime's `list_late_pictures` answered. */
export function latePicturesOfARecordingFrom({ node, picture_count, median_gap_ns, late_after_ns, late_picture_count, late_pictures: pictures }: ListLatePicturesToolResult): PerformanceRecordingLatePictures {
  return {
    node: node ?? null,
    picture_count,
    median_gap_ns: Number(median_gap_ns),
    late_after_ns: Number(late_after_ns),
    late_picture_count,
    late_pictures: pictures.map((picture) => ({
      finished_after_ns: Number(picture.finished_after_ns),
      gap_ns: Number(picture.gap_ns),
      tick: picture.tick == null || picture.tick_counts == null ? null : { index: Number(picture.tick), counts: picture.tick_counts },
      nodes_ran_for_ns: Number(picture.nodes_ran_for_ns),
      processor_time_of_the_runs_that_ended_ns: numberOrNull(picture.processor_time_of_the_runs_that_ended_ns),
      graphics_card_ran_passes_for_ns: Number(picture.graphics_card_ran_passes_for_ns),
      waited_on_the_graphics_card_for_ns: Number(picture.waited_on_the_graphics_card_for_ns),
      shaders_compiled_for_ns: Number(picture.shaders_compiled_for_ns),
      ran_the_longest: picture.ran_the_longest.map(({ name, kind, node: whose, block_count, lasted_ns_in_all }) => ({ name, kind, node: whose ?? null, block_count, lasted_ns_in_all: Number(lasted_ns_in_all) })),
    })),
  };
}

/** The meshes the runtime's `total_recorded_meshes` answered. */
export function meshesOfARecordingFrom({ meshes, more }: TotalRecordedMeshesToolResult): PerformanceRecordingMeshes {
  return {
    meshes: meshes.map((total) => ({
      mesh: total.mesh ?? null,
      pass: total.pass,
      node: total.node,
      counted_in_passes: Number(total.counted_in_passes),
      instances: Number(total.instances),
      triangles: Number(total.triangles),
      triangles_after_clipping: Number(total.triangles_after_clipping),
      pixel_shader_runs: Number(total.pixel_shader_runs),
    })),
    more,
  };
}

/** The numbers the runtime's `total_recorded_shader_numbers` answered. */
export function shaderNumbersOfARecordingFrom({ numbers, more }: TotalRecordedShaderNumbersToolResult): PerformanceRecordingShaderNumbers {
  return {
    numbers: numbers.map((total) => ({
      number: total.number,
      pass: total.pass,
      node: total.node,
      counted_in_passes: Number(total.counted_in_passes),
      told: Number(total.told),
      average: Number(total.average_in_thousandths) / 1_000,
      most: Number(total.most),
    })),
    more,
  };
}

/** What the runtime's `find_recorded_block` answered. */
export function foundInARecordingFrom({ block_count, block }: FindRecordedBlockToolResult): FoundInAPerformanceRecording {
  return {
    block_count,
    block: block == null ? null : { number: block.number, row: block.row, depth: block.depth, name: block.name, began_after_ns: Number(block.began_after_ns), lasted_ns: Number(block.lasted_ns) },
  };
}
