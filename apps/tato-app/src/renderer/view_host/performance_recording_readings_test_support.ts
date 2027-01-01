// What a test's host answers of a performance recording.

import type { FoundInAPerformanceRecording, PerformanceRecordingBlock, PerformanceRecordingLatePictures, PerformanceRecordingLogLines, PerformanceRecordingMeshes, PerformanceRecordingPart, PerformanceRecordingPictures, PerformanceRecordingSearch, PerformanceRecordingShaderNumbers, PerformanceRecordingStretch, PerformanceRecordingTotals, PerformanceRecordingsCompared } from "@tatolab/tato-app-view-sdk/studio_readings";

/** A stretch from `fromNs` of a recording with nothing on it but its project's row. */
export function anEmptyStretchFrom(fromNs: number): PerformanceRecordingStretch {
  return {
    recording_lasted_ns: 100,
    from_ns: fromNs,
    to_ns: 100,
    rows: [{ name: "Virtual set", kind: "project" }],
    names: [],
    blocks: {
      count: 0,
      began_after_ns: new Float64Array(),
      lasted_ns: new Float64Array(),
      tick: new Float64Array(),
      row: new Uint32Array(),
      name: new Uint32Array(),
      stands_for: new Uint32Array(),
      messages: new Uint32Array(),
      beat_epoch: new Uint32Array(),
      depth: new Uint16Array(),
      tick_counts: new Uint8Array(),
      marks: new Uint8Array(),
    },
    lines: { count: 0, after_ns: new Float64Array(), lowest: new Float64Array(), highest: new Float64Array(), last: new Float64Array(), row: new Uint32Array(), stands_for: new Uint32Array() },
  };
}

/** One picture the node of `row` finished, on one tick. */
export function aPictureOfTheRow(row: number | null): PerformanceRecordingPictures {
  return { row, picture_count: 1, finished_after_ns: Float64Array.of(16), picture_tick: Float64Array.of(7), picture_tick_counts: Uint8Array.of(1), tick_count: 1, tick_began_after_ns: Float64Array.of(2), tick: Float64Array.of(7) };
}

/** The one block of its name, which began at `beganAfterNs`. */
export function aBlockBeginningAt(beganAfterNs: number): PerformanceRecordingBlock {
  return {
    name: "render",
    began_after_ns: beganAfterNs,
    lasted_ns: 5,
    tick: { index: 7, counts: "beat" },
    began_after_its_tick_ns: 2,
    processor_time_ns: null,
    core_it_began_on: 5,
    core_it_ended_on: 7,
    median_lasted_ns: 5,
    graphics_work: null,
    of_its_name: { count: 1, began_after_ns: Float64Array.of(beganAfterNs), lasted_ns: Float64Array.of(5), depth: Uint16Array.of(0) },
    running_at_the_same_time: [{ row: 3, overlap_ns: 4, block_count: 1, name: "find people", began_after_ns: 41, lasted_ns: 9 }],
    read_messages_of: [{ row: 1, depth: 0, name: "Camera", began_after_ns: 30, lasted_ns: 5, message_count: 2 }],
    sent_messages_to: [],
  };
}

/** The totals of a part that one run fills. */
export function totalsOfThePart({ from_ns, to_ns }: PerformanceRecordingPart): PerformanceRecordingTotals {
  const lasted = to_ns - from_ns;
  return { totals: [{ name: "Scene Render", kind: "node", row: 1, node: "Scene Render", inside_of: null, block_count: 1, lasted_ns_in_all: lasted, lasted_ns_outside_of_those_inside: lasted, median_lasted_ns: lasted, longest_lasted_ns: lasted, median_graphics_work: null, graphics_work_in_all: null }], more: false };
}

/** Two recordings compared, in which `a` and `b` name the one step each had alone. */
export function theTwoCompared(a: string, b: string): PerformanceRecordingsCompared {
  const times = { block_count: 1, lasted_ns_in_all: 5, median_lasted_ns: 5, ninety_ninth_lasted_ns: 5, longest_lasted_ns: 5, median_graphics_work: null, graphics_work_in_all: null };
  return {
    pictures: { a: null, b: null },
    times: [
      { name: a, kind: "blocks", node: null, inside_of: null, a: times, b: null },
      { name: b, kind: "blocks", node: null, inside_of: null, a: null, b: times },
    ],
    more_times: false,
    input_values: null,
    packages_that_differ: null,
  };
}

/** The one log line of a part, written as it begins. */
export function logLinesOfThePart({ from_ns }: PerformanceRecordingPart): PerformanceRecordingLogLines {
  return { log_lines: [{ written_after_ns: from_ns, level: "warn", words: "late by 3 ms", node: null, row: 2 }], more: false };
}

/** The late pictures of a node named for its row: none of its two. */
export function noLatePicturesOfTheRow(row: number | null): PerformanceRecordingLatePictures {
  return { node: `row ${row ?? "that finishes last"}`, picture_count: 2, median_gap_ns: 16, late_after_ns: 24, late_picture_count: 0, late_pictures: [] };
}

/** The meshes of a recording that drew one. */
export const THE_ROAD_ALONE: PerformanceRecordingMeshes = { meshes: [{ mesh: "/Street/Road", pass: "Opaque", node: "Scene Render", counted_in_passes: 2, instances: 1, triangles: 256, triangles_after_clipping: 200, pixel_shader_runs: 900 }], more: false };

/** The numbers of a recording whose shaders told one. */
export const THE_LIGHTS_ALONE: PerformanceRecordingShaderNumbers = { numbers: [{ number: "lights", pass: "Opaque", node: "Scene Render", counted_in_passes: 2, told: 900, average: 1.5, most: 4 }], more: false };

/** The one block a search finds, named by its words where it was looked for. */
export function theBlockFound({ words, from_ns }: PerformanceRecordingSearch): FoundInAPerformanceRecording {
  return { block_count: 1, block: { number: 1, row: 1, depth: 0, name: words, began_after_ns: from_ns, lasted_ns: 5 } };
}
