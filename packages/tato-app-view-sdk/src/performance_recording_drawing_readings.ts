// What a performance recording holds, as a view draws it: arrays of numbers, one place in each for a
// block, a stretch of a line, a picture or a tick. Times are nanoseconds after the recording began.

import type { KindOfARecordedRow, LogLevel, PackageOfARecording, PackageThatDiffers, RowOfARecording, WhatARecordedTickCountsOnTheWire } from "@tatolab/runtime-client/contract";

export type { KindOfARecordedRow, LogLevel, PackageOfARecording, PackageThatDiffers, RowOfARecording, WhatARecordedTickCountsOnTheWire };

/** Set in a block's `marks` when it ended by raising. */
export const MARK_OF_A_BLOCK_THAT_RAISED = 1;
/** Set in a block's `marks` when its process died in it. */
export const MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED = 2;
/** Set in a block's `marks` when it is a point, at a moment and taking no time. */
export const MARK_OF_A_POINT = 4;

/** The blocks and points on a stretch of a recording, by row, then depth, then time. */
export type RecordedBlocks = {
  count: number;
  began_after_ns: Float64Array;
  lasted_ns: Float64Array;
  /** Not a number for a block on no tick. */
  tick: Float64Array;
  /** The index in the stretch's `rows` of the block's row. */
  row: Uint32Array;
  /** The index in the stretch's `names` of the block's name. */
  name: Uint32Array;
  /** How many blocks it is; one of several has the name and tick of the longest. */
  stands_for: Uint32Array;
  /** How many messages were passed over or lost at it, or, on an `events_lost` row, how many events were lost in it. */
  messages: Uint32Array;
  beat_epoch: Uint32Array;
  /** How many blocks of its row it is inside of. */
  depth: Uint16Array;
  /** What `tick` counts: 0 nothing, 1 the project's beat, 2 its steps, 3 the node's own interval. */
  tick_counts: Uint8Array;
  /** The `MARK_OF_A_…` numbers of what holds of it, added together. */
  marks: Uint8Array;
};

/** The numbers on a stretch of a recording, by row, then time; each stands until the next of its row, and a row's first may be from before the stretch. */
export type RecordedLines = {
  count: number;
  after_ns: Float64Array;
  lowest: Float64Array;
  highest: Float64Array;
  last: Float64Array;
  row: Uint32Array;
  /** How many numbers it is. */
  stands_for: Uint32Array;
};

/** Which part of a performance recording a view draws, and how many pixels wide: blocks thinner than one come as one. */
export type PerformanceRecordingStretchAsked = { from_ns: number; to_ns: number | null; pixels: number };

/** What is on a stretch of a performance recording, with every row of the recording, as the runtime's `read_recording_stretch` answers it. */
export type PerformanceRecordingStretch = {
  recording_lasted_ns: number;
  from_ns: number;
  to_ns: number;
  rows: RowOfARecording[];
  names: string[];
  blocks: RecordedBlocks;
  lines: RecordedLines;
};

/** When one node of a performance recording finished each picture, and when each tick of the project's beat, or step of it, began, as the runtime's `read_recording_pictures` answers it. */
export type PerformanceRecordingPictures = {
  /** The index of the node's row in a stretch's `rows`; `null` when no node ran. */
  row: number | null;
  picture_count: number;
  finished_after_ns: Float64Array;
  /** Not a number for a picture on no tick. */
  picture_tick: Float64Array;
  /** What `picture_tick` counts, as a block's `tick_counts` does. */
  picture_tick_counts: Uint8Array;
  tick_count: number;
  tick_began_after_ns: Float64Array;
  tick: Float64Array;
};

/** Which block of a performance recording a view asks of: the longest on `row`, inside of `depth` others, that began from `from_ns` to `to_ns`, both the same for one known alone. */
export type PerformanceRecordingBlockAsked = { row: number; depth: number; from_ns: number; to_ns: number };

/** The blocks of one row of a performance recording that ran while another block did: how long together and how many, and the one that did for the longest. */
export type RanAtTheSameTime = {
  /** The index of their row in the stretch's `rows`. */
  row: number;
  overlap_ns: number;
  block_count: number;
  name: string;
  began_after_ns: number;
  lasted_ns: number;
};

/** The block at the other end of messages a block of a performance recording read or sent. */
export type BlockAtTheOtherEndOfMessages = {
  /** The index of its row in the stretch's `rows`. */
  row: number;
  depth: number;
  name: string;
  began_after_ns: number;
  lasted_ns: number;
  /** How many of the messages it is at the other end of. */
  message_count: number;
};

/** What a pass on the graphics card was given and what the card counted in it. All but `bytes_uploaded` and those `for_rays` are only of a recording that counts the card's work, and each is `null` where it does not apply: a pass that draws has no workgroups, and one that computes no triangles. */
export type WorkOfAGraphicsPass = {
  draws: number | null;
  instances: number | null;
  /** The size of the picture it drew into, in pixels. */
  picture_width: number | null;
  picture_height: number | null;
  /** The vertices its draws were made of, one drawn twice counted twice. */
  vertices: number | null;
  /** How many times the vertex shader ran, which a card may do once for a vertex several triangles share. */
  vertex_shader_runs: number | null;
  /** The triangles those made, or the lines or points. */
  triangles: number | null;
  /** Those left once the ones outside the picture were dropped and the ones across its edge cut. */
  triangles_after_clipping: number | null;
  pixel_shader_runs: number | null;
  /** How often it ran for each pixel of the picture, or pictures, the pass drew into. */
  pixel_shader_runs_for_each_pixel: number | null;
  dispatches: number | null;
  /** The workgroups those dispatches were of in all. */
  workgroups: number | null;
  compute_shader_runs: number | null;
  /** The ray queries its compute shader started; `null` for a pass whose shader starts none, and for rays another kind of shader traces. */
  rays_traced: number | null;
  /** The bytes it copied from memory the processor writes into the card's own. */
  bytes_uploaded: number | null;
  /** The triangles whose structures, which rays are traced through, it built from nothing. */
  triangles_built_for_rays: number | null;
  /** The triangles it moved in structures built before, which costs less than building them. */
  triangles_refitted_for_rays: number | null;
  /** The copies of meshes it placed in the scenes rays are traced through. */
  instances_placed_for_rays: number | null;
  /** The structure it traced its rays through, `null` for a pass that traced none or may trace through several: the triangles in it, each mesh's once however often it is placed. */
  structure_triangles: number | null;
  /** The meshes placed in it where a ray may hit them, each copy counted. */
  structure_placings: number | null;
  structure_bytes: number | null;
  /** How many of the boxes around its placed meshes a point between them lies in on average; `null` too where the node that built it said no boxes. */
  structure_boxes_around_a_point: number | null;
  /** How many of those boxes a ray through all of it, with nothing in its way, passes through on average. */
  structure_boxes_met_by_a_ray: number | null;
};

/** What a performance recording counts of what the graphics card does, asked for as it starts: each pass, as well as each mesh a pass draws by itself, or the numbers the pixel shaders tell. Each of the last two counts each pass too. */
export type WhatARecordingCounts = { counts_graphics_work?: boolean; counts_each_mesh?: boolean; counts_shader_numbers?: boolean };

/** What the graphics card counted of one mesh in one pass over a whole performance recording. */
export type TotalOfARecordedMesh = {
  /** The name its node calls it by; `null` for all the pass drew that its node named no mesh of. */
  mesh: string | null;
  pass: string;
  node: string;
  counted_in_passes: number;
  /** The most instances of it the pass drew at once. */
  instances: number;
  triangles: number;
  triangles_after_clipping: number;
  pixel_shader_runs: number;
};

/** The meshes of a performance recording that counted each, as the runtime's `total_recorded_meshes` answers them: those drawn with the most triangles for each run of the pixel shader first. */
export type PerformanceRecordingMeshes = {
  meshes: TotalOfARecordedMesh[];
  /** Whether there are more than the runtime answers at once. */
  more: boolean;
};

/** What the pixel shader of one pass told of one number over a whole performance recording. */
export type TotalOfARecordedShaderNumber = {
  /** The name its shader tells it by. */
  number: string;
  pass: string;
  node: string;
  counted_in_passes: number;
  /** How many times it was told in all. */
  told: number;
  average: number;
  most: number;
};

/** The numbers the shaders of a performance recording that added them up told, as the runtime's `total_recorded_shader_numbers` answers them, by node, pass and name. */
export type PerformanceRecordingShaderNumbers = {
  numbers: TotalOfARecordedShaderNumber[];
  /** Whether there are more than the runtime answers at once. */
  more: boolean;
};

/** One block of a performance recording beside every other of its name on its row, and what ran while it did, as the runtime's `read_recorded_block` answers it. */
export type PerformanceRecordingBlock = {
  name: string;
  began_after_ns: number;
  lasted_ns: number;
  /** The tick it was on and what that counts; `null` for a block on none. */
  tick: { index: number; counts: WhatARecordedTickCountsOnTheWire } | null;
  /** How long after the first run on its tick it began; `null` when that is not known. */
  began_after_its_tick_ns: number | null;
  /** The processor time its thread spent in it; `null` where that was not measured. */
  processor_time_ns: number | null;
  /** The numbers of the processor cores its thread was on as it began and as it ended; `null` for anything but a node's run, and where the system did not say. */
  core_it_began_on: number | null;
  core_it_ended_on: number | null;
  median_lasted_ns: number;
  /** What the graphics card did in it; `null` for anything but a pass, and for a pass of a recording that counts none of it. */
  graphics_work: WorkOfAGraphicsPass | null;
  /** Every block of its name on its row, itself too, by when it began. */
  of_its_name: { count: number; began_after_ns: Float64Array; lasted_ns: Float64Array; depth: Uint16Array };
  /** What ran while it did, by row, the row that did for the longest first. */
  running_at_the_same_time: RanAtTheSameTime[];
  /** What sent the messages it read. */
  read_messages_of: BlockAtTheOtherEndOfMessages[];
  /** What read the messages it sent. */
  sent_messages_to: BlockAtTheOtherEndOfMessages[];
};

/** The part of a performance recording from one moment to a later one. */
export type PerformanceRecordingPart = { from_ns: number; to_ns: number };

/** The blocks of one name, node and kind of a performance recording, inside of the same others, together. */
export type TotalOfRecordedBlocks = {
  /** Their name: the node's own for its runs. */
  name: string;
  kind: KindOfARecordedRow;
  /** The index of the first row any of them is on, in the stretch's `rows`. */
  row: number;
  /** The node they are of; `null` for none. */
  node: string | null;
  /** The index in `totals` of those they are inside of, which is before them; `null` for none. */
  inside_of: number | null;
  block_count: number;
  /** How long they took in all, the time outside of the part left out. */
  lasted_ns_in_all: number;
  /** How much of that no block inside of them was running. */
  lasted_ns_outside_of_those_inside: number;
  /** Each of these is of whole blocks. */
  median_lasted_ns: number;
  longest_lasted_ns: number;
  /** The middle one of each count of what the graphics card did in them; `null` where the recording has none. */
  median_graphics_work: WorkOfAGraphicsPass | null;
  /** Each count added up, but for the sizes of their pictures and the runs for each pixel. */
  graphics_work_in_all: WorkOfAGraphicsPass | null;
};

/** What the time of a part of a performance recording went to, as the runtime's `total_recorded_blocks` answers it. */
export type PerformanceRecordingTotals = {
  /** Those that took the longest in all, each after those it is inside of. */
  totals: TotalOfRecordedBlocks[];
  /** Whether there are more than the runtime answers at once. */
  more: boolean;
};

/** How long some blocks of one performance recording took. */
export type TimesOfRecordedBlocks = {
  block_count: number;
  lasted_ns_in_all: number;
  median_lasted_ns: number;
  /** The time 99 in 100 of them took no longer than. */
  ninety_ninth_lasted_ns: number;
  longest_lasted_ns: number;
  /** The middle one of each count of what the graphics card did on one of those ticks; `null` where the recording has none. */
  median_graphics_work: WorkOfAGraphicsPass | null;
  /** Each count added up over the whole recording, but for the sizes of their pictures and the runs for each pixel. */
  graphics_work_in_all: WorkOfAGraphicsPass | null;
};

/** The blocks of one name, node and kind, inside of the same others, in two performance recordings; a side with none is `null`. */
export type ComparedTimesOfRecordedBlocks = {
  /** Their name: the node's own for its runs. */
  name: string;
  kind: KindOfARecordedRow;
  /** The node they are of; `null` for none. */
  node: string | null;
  /** The index in `times` of those they are inside of, which is before them; `null` for none. */
  inside_of: number | null;
  a: TimesOfRecordedBlocks | null;
  b: TimesOfRecordedBlocks | null;
};

/** The pictures one node finished in a performance recording, and the gaps from each to the next. */
export type PicturesOfANodeTogether = {
  node: string;
  /** The index of the node's row in the stretch's `rows`. */
  row: number;
  picture_count: number;
  per_second: number;
  median_gap_ns: number;
  /** The gap 99 in 100 of them are no longer than. */
  ninety_ninth_gap_ns: number;
  longest_gap_ns: number;
};

/** An input whose value was one thing as a performance recording began and another as a second did, each as JSON text; `null` for none, or one a wire fed. */
export type InputValueThatDiffers = { node: string; input: string; a: string | null; b: string | null };

/** The input values two performance recordings began with. */
export type ComparedInputValues = {
  that_differ: InputValueThatDiffers[];
  nodes_only_in_a: string[];
  nodes_only_in_b: string[];
  /** Whether any of the three has more than the runtime answers at once. */
  more: boolean;
};

/** Two performance recordings beside each other, as the runtime's `compare_recordings` answers them. */
export type PerformanceRecordingsCompared = {
  /** The pictures of the same node in each; `null` for a side with fewer than two. */
  pictures: { a: PicturesOfANodeTogether | null; b: PicturesOfANodeTogether | null };
  /** Those that took the longest in all in either, each after those it is inside of. */
  times: ComparedTimesOfRecordedBlocks[];
  /** Whether there are more times than the runtime answers at once. */
  more_times: boolean;
  /** `null` when either recording kept none, as one an earlier runtime made did not. */
  input_values: ComparedInputValues | null;
  /** The installed packages that were not the same in both, or whose code nothing tells, so that they may not have been; `null` when either recording does not know its packages. */
  packages_that_differ: PackageThatDiffers[] | null;
};

/** One line of the project's log in a performance recording. */
export type RecordedLogLine = {
  written_after_ns: number;
  /** `null` when the recording does not say. */
  level: LogLevel | null;
  words: string;
  /** The node that wrote it; `null` for none. */
  node: string | null;
  /** The index of its row in the stretch's `rows`. */
  row: number;
};

/** The first lines of the project's log written on a part of a performance recording, as the runtime's `list_recorded_log_lines` answers them. */
export type PerformanceRecordingLogLines = {
  log_lines: RecordedLogLine[];
  /** Whether there are more than the runtime answers at once. */
  more: boolean;
};

/** What ran in the gap before a late picture, taken together by name: a node's runs, or one of its passes, waits for the graphics card, shader compiles or steps outside of its runs. */
export type RanBeforeALatePicture = {
  /** Its name: the node's own for its runs. */
  name: string;
  kind: KindOfARecordedRow;
  /** The node it is of; `null` for none. */
  node: string | null;
  block_count: number;
  /** The part of their time inside of the gap. */
  lasted_ns_in_all: number;
};

/** A picture that came late after the one before, and for how much of the gap between them each thing was under way. They run at the same time, so they can add up to more than the gap. */
export type LatePictureOfARecording = {
  finished_after_ns: number;
  /** How long after the one before. */
  gap_ns: number;
  /** The tick it is of and what that counts; `null` for a picture on none. */
  tick: { index: number; counts: WhatARecordedTickCountsOnTheWire } | null;
  /** At least one node was running. */
  nodes_ran_for_ns: number;
  /** The processor time of the runs that ended in the gap, each whole; `null` where the recording does not say. */
  processor_time_of_the_runs_that_ended_ns: number | null;
  /** The graphics card was running the project's passes. */
  graphics_card_ran_passes_for_ns: number;
  /** A thread was waiting for the graphics card. */
  waited_on_the_graphics_card_for_ns: number;
  /** A shader was being compiled. */
  shaders_compiled_for_ns: number;
  /** What ran the longest, the longest first. */
  ran_the_longest: RanBeforeALatePicture[];
};

/** The late pictures of one node in a performance recording, as the runtime's `list_late_pictures` answers them. */
export type PerformanceRecordingLatePictures = {
  /** `null` when no node finished a picture. */
  node: string | null;
  picture_count: number;
  median_gap_ns: number;
  /** The gap a picture is late past. */
  late_after_ns: number;
  /** How many were late, those the runtime left out of `late_pictures` among them. */
  late_picture_count: number;
  /** The longest gap first. */
  late_pictures: LatePictureOfARecording[];
};

/** Which block of a performance recording a view searches for: of those whose name holds `words`, the one `number` says by when they began, the first being 1, or, for `null`, the first that began at `from_ns` or later, else the first of all. */
export type PerformanceRecordingSearch = { words: string; number: number | null; from_ns: number };

/** What a search of a performance recording found, as the runtime's `find_recorded_block` answers it. */
export type FoundInAPerformanceRecording = {
  /** How many blocks have the words in their name. */
  block_count: number;
  /** The one asked for, and which of them it is; `null` when there are none. */
  block: { number: number; row: number; depth: number; name: string; began_after_ns: number; lasted_ns: number } | null;
};

/** What was read of a performance recording, or why not, in Studio's or the runtime's words. */
export type PerformanceRecordingReading<What> = { kind: "read"; read: What } | { kind: "not_read"; because: string };
