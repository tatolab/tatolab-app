// What the wires carrying something of every instance hold now, as rows of a table: one instance a row, one wire a column.

import type { PortViewerMessageReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** What one wire's latest message holds of every instance: a text each, or `numbers_each` numbers each, one after another; or why its rows can't be listed. */
export type InstancesColumnRead =
  | { kind: "texts"; texts: readonly string[] }
  | { kind: "numbers"; numbers: Float32Array; numbers_each: number }
  | { kind: "not_listed"; because: string };

/** What `reading`, a wire's latest message, holds of every instance. */
export function instancesColumnOf(reading: PortViewerMessageReading): InstancesColumnRead {
  if (reading.message === "records_message") {
    const texts = typeof reading.record === "object" && reading.record !== null && !Array.isArray(reading.record) ? reading.record["value"] : null;
    if (Array.isArray(texts)) return { kind: "texts", texts: texts.map((text) => (typeof text === "string" ? text : JSON.stringify(text))) };
  }
  if (reading.message === "array_frame") {
    const [attribute] = reading.attributes;
    if (attribute?.residency === "gpu") return { kind: "not_listed", because: "on the GPU" };
    if (attribute?.row_numbers != null) return { kind: "numbers", numbers: attribute.row_numbers, numbers_each: attribute.shape[1] ?? 1 };
  }
  return { kind: "not_listed", because: reading.message === "unreadable" ? reading.because : "not a list" };
}

/** How many rows `column` holds; `null` where they can't be listed. */
function rowsIn(column: InstancesColumnRead): number | null {
  if (column.kind === "not_listed") return null;
  return column.kind === "texts" ? column.texts.length : Math.floor(column.numbers.length / Math.max(1, column.numbers_each));
}

/** How many instances `columns` hold: none where any holds none, since a Tensor can't be empty and holds one of no size then, or else the most any holds. */
export function instancesCountOf(columns: readonly InstancesColumnRead[]): number {
  const counts = columns.map(rowsIn).filter((count) => count !== null);
  return counts.length === 0 || counts.includes(0) ? 0 : Math.max(...counts);
}

/** The numbers `column` holds of the instance `row`: its own, or the only ones for all; empty for a column of texts, and past its end. */
export function numbersOfTheInstance(column: InstancesColumnRead, row: number): readonly number[] {
  if (column.kind !== "numbers") return [];
  const own = rowsIn(column) === 1 ? 0 : row;
  return [...column.numbers.subarray(own * column.numbers_each, (own + 1) * column.numbers_each)];
}

/** What `column` holds of the instance `row`, in words, a number to two places. */
export function instanceCellWords(column: InstancesColumnRead, row: number): string {
  if (column.kind === "not_listed") return column.because;
  if (column.kind === "texts") return (column.texts.length === 1 ? column.texts[0] : column.texts[row]) ?? "";
  return numbersOfTheInstance(column, row)
    .map((number) => (Number.isFinite(number) ? (Number(number.toFixed(2)) || 0).toFixed(2) : String(number)))
    .join(", ");
}

/** Where each instance stands among them seen flat: across and up along the two axes they spread the most along, each from 0 to 1. */
export interface InstancesSeenFlat {
  readonly across_axis: string;
  readonly up_axis: string;
  /** Across then up of each instance, one after another. */
  readonly places: Float32Array;
}

const AXIS_NAMES = ["X", "Y", "Z"];

/** The first `count` instances placed by `positions`, seen flat, both axes at one scale and in the middle; `null` where they hold fewer than two numbers each. */
export function instancesSeenFlat(positions: InstancesColumnRead, count: number): InstancesSeenFlat | null {
  if (positions.kind !== "numbers" || positions.numbers_each < 2) return null;
  const { numbers, numbers_each: each } = positions;
  const placed = Math.min(count, Math.floor(numbers.length / each));
  const lowest = [Infinity, Infinity, Infinity];
  const highest = [-Infinity, -Infinity, -Infinity];
  const axes = AXIS_NAMES.slice(0, each).map((_, axis) => axis);
  for (let row = 0; row < placed; row += 1) {
    for (const axis of axes) {
      const at = numbers[row * each + axis] ?? 0;
      if (!Number.isFinite(at)) continue;
      lowest[axis] = Math.min(lowest[axis] ?? at, at);
      highest[axis] = Math.max(highest[axis] ?? at, at);
    }
  }
  const spread = (axis: number) => Math.max(0, (highest[axis] ?? 0) - (lowest[axis] ?? 0));
  // Of the axis they spread the least along, nothing is seen; Y stays up wherever it is seen.
  const unseen = axes.length < 3 ? null : axes.reduce((least, axis) => (spread(axis) < spread(least) ? axis : least), 1);
  const seen = axes.filter((axis) => axis !== unseen);
  const [across = 0, up = 1] = unseen === 0 ? [2, 1] : seen;
  const scale = Math.max(spread(across), spread(up)) || 1;
  const middleOf = (axis: number) => ((highest[axis] ?? 0) + (lowest[axis] ?? 0)) / 2;
  const places = new Float32Array(placed * 2);
  for (let row = 0; row < placed; row += 1) {
    places[row * 2] = 0.5 + ((numbers[row * each + across] ?? 0) - middleOf(across)) / scale;
    // Seen from above, Z runs toward the person, down the drawing.
    places[row * 2 + 1] = 0.5 + ((up === 2 ? -1 : 1) * ((numbers[row * each + up] ?? 0) - middleOf(up))) / scale;
  }
  return { across_axis: AXIS_NAMES[across] ?? "", up_axis: AXIS_NAMES[up] ?? "", places };
}

/** The instance of `seen` nearest `across` and `up`, no farther than `reach`; `null` for none. */
export function instanceNearest(seen: InstancesSeenFlat, across: number, up: number, reach: number): number | null {
  let nearest: number | null = null;
  let nearestSquared = reach * reach;
  for (let row = 0; row * 2 < seen.places.length; row += 1) {
    const squared = ((seen.places[row * 2] ?? 0) - across) ** 2 + ((seen.places[row * 2 + 1] ?? 0) - up) ** 2;
    if (squared <= nearestSquared) [nearest, nearestSquared] = [row, squared];
  }
  return nearest;
}
