// The rows a recording's timeline draws, top to bottom: a group for each node, which folds, and under
// it a row for its runs, its passes on the graphics card, its steps and each value it reported; then what
// the machine gave them: processor cores, memory and disk, and the graphics card.

import type { KindOfARecordedRow, RowOfARecording } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { StretchByLane } from "./recorded_lanes";
import { rangeWords } from "./recorded_words";

/** How tall a group's heading is, and how far one block of a row is below the one it is inside of. */
export const GROUP_HEADING_HEIGHT = 26;
export const LANE_HEIGHT = 19;
/** The room above a row's first lane, and below its last. */
export const ROOM_ABOVE_THE_LANES = 3;
const ROOM_BELOW_THE_LANES = 4;

/** What a row's blocks are, which picks their color: a node's runs, its steps, work on the graphics card, where its thread was, or something the runtime noted. */
export type LookOfARowsBlocks = "picture" | "runs" | "steps" | "graphics" | "cores" | "notes" | "events_lost";

interface RowOfAnyKind {
  key: string;
  label: string;
  height: number;
}

export interface GroupHeadingRow extends RowOfAnyKind {
  kind: "group";
  isFolded: boolean;
}
export interface BlocksRow extends RowOfAnyKind {
  kind: "blocks";
  look: LookOfARowsBlocks;
  /** The index of the recording's row; `null` for the newest picture. */
  recordedRow: number | null;
  /** The name of the group it is in. */
  group: string;
  depths: number;
}
export interface NumbersRow extends RowOfAnyKind {
  kind: "numbers";
  recordedRow: number;
  /** The numbers its line is drawn between, nothing among them. */
  lowest: number;
  highest: number;
  /** The lowest and highest numbers read, with their unit, as "1,695 to 1,905 MHz". */
  rangeRead: string;
}
export type TimelineRow = GroupHeadingRow | BlocksRow | NumbersRow;

/** A row and how far down the timeline it is. */
export interface PlacedTimelineRow {
  row: TimelineRow;
  top: number;
}

const ROWS_OF_BLOCKS: Partial<Record<KindOfARecordedRow, { label: string; look: LookOfARowsBlocks }>> = {
  node: { label: "Runs", look: "runs" },
  graphics_passes: { label: "Graphics passes", look: "graphics" },
  compute_passes: { label: "Compute passes", look: "graphics" },
  transfer_passes: { label: "Transfers", look: "graphics" },
  waits: { label: "Waits on the card", look: "notes" },
  requests_handled: { label: "Requests handled", look: "runs" },
  waits_for_locks: { label: "Waits for locks", look: "notes" },
  shader_compiles: { label: "Shader compiles", look: "steps" },
  submissions: { label: "Submissions", look: "notes" },
  blocks: { label: "Steps", look: "steps" },
  thread_on_its_cores: { label: "Cores", look: "cores" },
  messages: { label: "Messages", look: "notes" },
  log_lines: { label: "Log lines", look: "notes" },
  edits: { label: "Edits", look: "notes" },
  markers: { label: "Markers", look: "notes" },
  events_lost: { label: "Events lost", look: "events_lost" },
};

/** What the rows of a kind are labeled. */
export function labelOfTheKind(kind: KindOfARecordedRow): string {
  return ROWS_OF_BLOCKS[kind]?.label ?? "";
}

const NEWEST_PICTURE_GROUP = "newest_picture";
/** What a group of no node is headed. */
const LABEL_OF_A_GROUP: Partial<Record<KindOfARecordedRow, string>> = {
  moments_of_the_project: "Project",
  threads_of_the_project: "Processor cores",
  graphics_card: "Graphics card",
};
/** The groups of what the machine gave the project, under every other, top to bottom. */
const GROUPS_OF_THE_MACHINE: readonly KindOfARecordedRow[] = ["threads_of_the_project", "process", "graphics_card"];

function heightOfLanes(lanes: number): number {
  return ROOM_ABOVE_THE_LANES + lanes * LANE_HEIGHT + ROOM_BELOW_THE_LANES;
}

/** The index of the row heading the group `row` is in: its process's, or the one right under the project's, as a node's or that of the moments of no node. */
function headingOfTheGroupOf(rows: readonly RowOfARecording[], row: number): number {
  let heading = row;
  if (rows[row]?.kind === "figure_of_a_process") return rows[row].under ?? row;
  for (let under = rows[heading]?.under ?? 0; under !== 0; under = rows[heading]?.under ?? 0) heading = under;
  return heading;
}

/** What the group headed by `heading` is labeled. */
function labelOfTheGroup({ kind, name }: RowOfARecording): string {
  return kind === "process" ? `Process: ${name}` : (LABEL_OF_A_GROUP[kind] ?? name);
}

/** The name of the node the row `row` is of, or whose thread it is of; `null` for one of no node. */
export function nodeOfTheRow(rows: readonly RowOfARecording[], row: number): string | null {
  const recorded = rows[row];
  if (recorded?.kind === "thread_on_its_cores") return recorded.name;
  const heading = rows[headingOfTheGroupOf(rows, row)];
  return heading?.kind === "node" ? heading.name : null;
}

/** The key of the group that holds the row `row` of the recording. */
export function groupOfTheRow(rows: readonly RowOfARecording[], row: number): string {
  return `group ${headingOfTheGroupOf(rows, row)}`;
}

/** The key of the row drawn for the row `row` of the recording. */
export function keyOfTheRow(row: number): string {
  return `row ${row}`;
}

/** What the row of numbers `recorded` is labeled, and the unit they are in: a figure of the machine is named "memory, all programs, GB". */
function labelAndUnitOfNumbers({ kind, name }: RowOfARecording): { label: string; unit: string } {
  if (kind === "frames_in_flight") return { label: "Frames in flight", unit: "" };
  if (kind !== "figure_of_the_graphics_card" && kind !== "figure_of_a_process") return { label: name, unit: "" };
  const unitAt = name.lastIndexOf(", ");
  const label = unitAt === -1 ? name : name.slice(0, unitAt);
  return { label: `${label.slice(0, 1).toUpperCase()}${label.slice(1)}`, unit: unitAt === -1 ? "" : name.slice(unitAt + 2) };
}

/** The row drawn for the recording's row `recordedRow`; `null` for one that holds nothing, or that this version of Studio does not know. */
function rowDrawnFor(wholeRecording: StretchByLane, recordedRow: number, group: string): TimelineRow | null {
  const { rows, lines } = wholeRecording.stretch;
  const recorded = rows[recordedRow];
  if (recorded === undefined) return null;
  const key = keyOfTheRow(recordedRow);
  const numbers = wholeRecording.numbersOfEachRow.get(recordedRow);
  if (numbers !== undefined) {
    let [lowest, highest] = [Infinity, -Infinity];
    for (let place = numbers.first; place < numbers.end; place += 1) {
      lowest = Math.min(lowest, lines.lowest[place] ?? 0);
      highest = Math.max(highest, lines.highest[place] ?? 0);
    }
    const { label, unit } = labelAndUnitOfNumbers(recorded);
    return { kind: "numbers", key, label, recordedRow, lowest: Math.min(lowest, 0), highest: Math.max(highest, 0), rangeRead: rangeWords(lowest, highest, unit), height: heightOfLanes(1) };
  }
  const depths = wholeRecording.blocksOfEachRow.get(recordedRow)?.length ?? 0;
  const drawnAs = ROWS_OF_BLOCKS[recorded.kind];
  if (depths === 0 || drawnAs === undefined) return null;
  const label = recorded.kind === "thread_on_its_cores" ? recorded.name : drawnAs.label;
  return { kind: "blocks", key, look: drawnAs.look, label, recordedRow, group, depths, height: heightOfLanes(depths) };
}

/**
 * The rows drawn for the recording `wholeRecording` is all of: the newest picture of the node of `picturesRow`, then
 * each group with its rows, those of the machine last, unless `foldedGroups` holds its key. A row that holds nothing is left out, and a group of such rows.
 */
export function timelineRowsOf(wholeRecording: StretchByLane, picturesRow: number | null, foldedGroups: ReadonlySet<string>): TimelineRow[] {
  const { rows } = wholeRecording.stretch;
  const groups: { key: string; label: string; rows: TimelineRow[]; ofTheMachine: number }[] = [];
  const picturesOf = picturesRow === null ? undefined : rows[picturesRow];
  if (picturesOf !== undefined) {
    groups.push({ key: NEWEST_PICTURE_GROUP, label: `${picturesOf.name}, picture`, rows: [{ kind: "blocks", key: "newest picture", label: "Newest picture", look: "picture", recordedRow: null, group: picturesOf.name, depths: 1, height: heightOfLanes(1) }], ofTheMachine: -1 });
  }
  const groupOfEachHeading = new Map<number, (typeof groups)[number]>();
  rows.forEach((_recorded, recordedRow) => {
    if (recordedRow === 0) return;
    const heading = headingOfTheGroupOf(rows, recordedRow);
    const headedBy = rows[heading];
    const label = headedBy === undefined ? "" : labelOfTheGroup(headedBy);
    const group = groupOfEachHeading.get(heading) ?? { key: `group ${heading}`, label, rows: [], ofTheMachine: headedBy === undefined ? -1 : GROUPS_OF_THE_MACHINE.indexOf(headedBy.kind) };
    if (!groupOfEachHeading.has(heading)) {
      groupOfEachHeading.set(heading, group);
      groups.push(group);
    }
    const drawn = rowDrawnFor(wholeRecording, recordedRow, label);
    if (drawn !== null) group.rows.push(drawn);
  });
  groups.sort((one, other) => one.ofTheMachine - other.ofTheMachine);
  return groups.flatMap((group): TimelineRow[] => {
    if (group.rows.length === 0) return [];
    const isFolded = foldedGroups.has(group.key);
    return [{ kind: "group", key: group.key, label: group.label, isFolded, height: GROUP_HEADING_HEIGHT }, ...(isFolded ? [] : group.rows)];
  });
}

/** `rows` one below another. */
export function placedOneBelowAnother(rows: readonly TimelineRow[]): { placed: PlacedTimelineRow[]; height: number } {
  let height = 0;
  const placed = rows.map((row) => {
    const top = height;
    height += row.height;
    return { row, top };
  });
  return { placed, height };
}

/** One lane of blocks: its row, how many blocks its own are inside of, and how far down the timeline it is. */
export interface LaneOfTheTimeline {
  row: BlocksRow;
  depth: number;
  top: number;
}

/** The lanes of blocks on `rows`, top to bottom. */
export function lanesOf(rows: readonly PlacedTimelineRow[]): LaneOfTheTimeline[] {
  return rows.flatMap(({ row, top }) => (row.kind === "blocks" ? Array.from({ length: row.depths }, (_none, depth) => ({ row, depth, top: top + topOfTheLane(depth) })) : []));
}

/** Where the lane of the blocks inside of `depth` others begins in its row. */
export function topOfTheLane(depth: number): number {
  return ROOM_ABOVE_THE_LANES + depth * LANE_HEIGHT;
}
