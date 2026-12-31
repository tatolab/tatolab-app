// The arrows of the messages the chosen block read and sent, from the block that sent each to the one
// that read it.

import type { PerformanceRecordingBlock } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { CanvasToPaint } from "../canvas_painting";
import { groupOfTheRow, keyOfTheRow, LANE_HEIGHT, type LaneOfTheTimeline, type PlacedTimelineRow } from "./timeline_rows";
import type { StretchByLane } from "./recorded_lanes";

/** Where one end of an arrow is: a moment, and how far down the rows. */
interface ArrowEnd {
  at_ns: number;
  down: number;
}
export interface MessageArrow {
  from: ArrowEnd;
  to: ArrowEnd;
}

type BlockAtAnEnd = { row: number; depth: number; began_after_ns: number; lasted_ns: number };

const LINE_WIDTH = 1.5;
const HEAD_LENGTH = 7;
const HEAD_HALF_WIDTH = 3.5;
/** The most, and the least, an arrow bends sideways before it goes up or down. */
const MOST_BEND = 60;
const LEAST_BEND = 14;

/** How far down the rows the middle of the lane of `block` is, that of its group's heading while it is folded; `null` when neither shows. */
function middleOfTheLaneOf({ row, depth }: BlockAtAnEnd, whole: StretchByLane, rows: readonly PlacedTimelineRow[], lanes: readonly LaneOfTheTimeline[]): number | null {
  const lane = lanes.find((each) => each.row.key === keyOfTheRow(row) && each.depth === depth);
  if (lane !== undefined) return lane.top + LANE_HEIGHT / 2;
  const heading = rows.find((each) => each.row.key === groupOfTheRow(whole.stretch.rows, row));
  return heading === undefined ? null : heading.top + heading.row.height / 2;
}

/** The arrows of the messages `block`, which is at `at`, read and sent. */
export function arrowsOfTheMessagesOf(block: PerformanceRecordingBlock, at: { row: number; depth: number }, whole: StretchByLane, rows: readonly PlacedTimelineRow[], lanes: readonly LaneOfTheTimeline[]): MessageArrow[] {
  const chosen: BlockAtAnEnd = { ...at, began_after_ns: block.began_after_ns, lasted_ns: block.lasted_ns };
  const arrowBetween = (sender: BlockAtAnEnd, reader: BlockAtAnEnd): MessageArrow[] => {
    const from = middleOfTheLaneOf(sender, whole, rows, lanes);
    const to = middleOfTheLaneOf(reader, whole, rows, lanes);
    if (from === null || to === null) return [];
    // A reader already running took the message up while its sender still ran.
    const sentBy = Math.min(sender.began_after_ns + sender.lasted_ns, Math.max(reader.began_after_ns, sender.began_after_ns));
    return [{ from: { at_ns: sentBy, down: from }, to: { at_ns: reader.began_after_ns, down: to } }];
  };
  return [...block.read_messages_of.flatMap((sender) => arrowBetween(sender, chosen)), ...block.sent_messages_to.flatMap((reader) => arrowBetween(chosen, reader))];
}

/** Paints `arrows`, `acrossOf` answering how far across a moment is and the canvas beginning `scrolledDown` the rows. */
export function paintTheMessageArrows({ drawing, width, colors }: CanvasToPaint, arrows: readonly MessageArrow[], acrossOf: (ns: number) => number, scrolledDown: number): void {
  drawing.strokeStyle = colors.chosen;
  drawing.fillStyle = colors.chosen;
  drawing.lineWidth = LINE_WIDTH;
  for (const { from, to } of arrows) {
    const [left, right] = [acrossOf(from.at_ns), acrossOf(to.at_ns)];
    if (Math.max(left, right) < 0 || Math.min(left, right) > width) continue;
    const [fromDown, toDown] = [from.down - scrolledDown, to.down - scrolledDown];
    const bend = Math.min(Math.max(Math.abs(right - left) / 2, LEAST_BEND), MOST_BEND);
    drawing.beginPath();
    drawing.moveTo(left, fromDown);
    drawing.bezierCurveTo(left + bend, fromDown, right - HEAD_LENGTH - bend, toDown, right - HEAD_LENGTH, toDown);
    drawing.stroke();
    drawing.beginPath();
    drawing.moveTo(right, toDown);
    drawing.lineTo(right - HEAD_LENGTH, toDown - HEAD_HALF_WIDTH);
    drawing.lineTo(right - HEAD_LENGTH, toDown + HEAD_HALF_WIDTH);
    drawing.fill();
  }
}
