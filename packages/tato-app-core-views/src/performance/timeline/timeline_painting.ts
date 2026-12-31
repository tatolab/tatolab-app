// Paints the part of a recording's timeline that shows: the ruler's lines, the blocks, the stepped
// lines of numbers, the newest picture, and hatching where events were lost.

import { MARK_OF_A_BLOCK_THAT_RAISED, MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED, MARK_OF_A_POINT, type PerformanceRecordingBlockAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { isLate, ticksToWrite } from "./beat_ticks";
import type { CanvasToPaint } from "../canvas_painting";
import { paintTheMessageArrows, type MessageArrow } from "./message_arrows";
import { endOfTheBlock, firstBlockEndingFrom, firstPlaceWhere, laneDrawn, type WhatIsDrawn } from "./recorded_lanes";
import { countWords, type WordsOfABlock } from "./recorded_words";
import { lengthOfTheStretch, type StretchInView } from "./stretch_in_view";
import { topOfTheLane, type BlocksRow, type LookOfARowsBlocks, type NumbersRow, type PlacedTimelineRow, type TimelineRow } from "./timeline_rows";

/** How tall a block is, in points; the rest of its lane keeps it apart from the next. */
const BLOCK_HEIGHT = 18;
/** The narrowest a block is drawn, so none vanishes, and a point. */
const NARROWEST_BLOCK = 1;
const POINT_WIDTH = 3;
/** How wide a block is before a gap keeps it apart from the next, and before its name is written in it. */
const WIDE_ENOUGH_FOR_A_GAP = 3;
const WIDE_ENOUGH_FOR_WORDS = 26;
const WORDS_INSET = 4;
const FONT_SIZE = 11;
/** How far apart ticks are before each gets a line. */
const TICK_LINES_APART = 40;
/** How far apart the hatching's lines are. */
const HATCHING_APART = 7;

/** The block chosen, named by its lane and when it began, since each stretch read has arrays of its own. */
export interface ChosenBlock {
  /** What it said when it was chosen. */
  words: WordsOfABlock;
  rowKey: string;
  depth: number;
  began_after_ns: number;
  ended_after_ns: number;
  /** What the runtime is asked of it; `null` for a picture, a marker, an edit, a log line, or lost events. */
  asked: PerformanceRecordingBlockAsked | null;
  /** Whether `words` are of one block, whatever it is drawn as one with. */
  is_known_by_itself: boolean;
}

export interface TimelineToPaint {
  rows: readonly PlacedTimelineRow[];
  /** How far down the rows the canvas begins. */
  scrolledDown: number;
  drawn: WhatIsDrawn;
  tickNs: number | null;
  inView: StretchInView;
  chosen: ChosenBlock | null;
  /** The stretch chosen by dragging across it. */
  stretch: StretchInView | null;
  /** The messages the block chosen read and sent. */
  arrows: readonly MessageArrow[];
}

/** What a block says: a name, cut where the block ends, or a number, left out where it does not fit, since part of one reads as another. */
interface WordsOnABlock {
  words: string;
  isANumber: boolean;
}

/** What the runtime calls a core, before its number. */
const BEFORE_THE_NUMBER_OF_A_CORE = "core ";
/** What it calls the time a thread had more to do and was on no core. */
const WAITING_FOR_A_CORE = "waiting for a core";

/** Whether a block of a thread, named `name`, is time on a core: any other is a wait for one, or was not seen. */
function isOnACore(name: string): boolean {
  return name.startsWith(BEFORE_THE_NUMBER_OF_A_CORE);
}

/** What a block named `name` says: of a core, only its number, which fits where its name would be cut to say none. */
function wordsOnTheBlock(look: LookOfARowsBlocks, name: string): WordsOnABlock {
  const isACore = look === "cores" && isOnACore(name);
  return isACore ? { words: name.slice(BEFORE_THE_NUMBER_OF_A_CORE.length), isANumber: true } : { words: name, isANumber: false };
}

/** Writes words in blocks, measuring each only once. */
class WordsInBlocks {
  private readonly widthOfEach = new Map<string, number>();

  constructor(private readonly drawing: CanvasRenderingContext2D) {}

  write({ words, isANumber }: WordsOnABlock, left: number, middle: number, room: number): void {
    const width = this.widthOfEach.get(words) ?? this.drawing.measureText(words).width;
    this.widthOfEach.set(words, width);
    const shown = width <= room ? words : isANumber ? "" : words.slice(0, Math.floor((words.length * room) / width));
    if (shown !== "") this.drawing.fillText(shown, left, middle);
  }
}

/** Paints one timeline on one canvas, once. */
class TimelinePainting {
  private readonly drawing: CanvasRenderingContext2D;
  private readonly pointsPerNs: number;
  private readonly words: WordsInBlocks;

  constructor(
    private readonly canvas: CanvasToPaint,
    private readonly timeline: TimelineToPaint,
  ) {
    this.drawing = canvas.drawing;
    this.pointsPerNs = canvas.width / lengthOfTheStretch(timeline.inView);
    this.drawing.font = `${FONT_SIZE}px ${canvas.fontFamily}`;
    this.drawing.textBaseline = "middle";
    this.words = new WordsInBlocks(this.drawing);
  }

  paint(): void {
    const rowsShown = this.timeline.rows.filter(({ row, top }) => top + row.height > this.timeline.scrolledDown && top < this.timeline.scrolledDown + this.canvas.height);
    this.paintTickLines(rowsShown);
    for (const { row, top } of rowsShown) this.paintARow(row, top - this.timeline.scrolledDown);
    this.hatchWhereEventsWereLost();
    paintTheMessageArrows(this.canvas, this.timeline.arrows, (ns) => this.across(ns), this.timeline.scrolledDown);
    if (this.timeline.stretch !== null) paintTheStretch(this.canvas, this.across(this.timeline.stretch.from_ns), this.across(this.timeline.stretch.to_ns));
  }

  private across(ns: number): number {
    return (ns - this.timeline.inView.from_ns) * this.pointsPerNs;
  }

  private paintTickLines(rowsShown: readonly PlacedTimelineRow[]): void {
    const { tickNs, inView, scrolledDown } = this.timeline;
    const { pictures } = this.timeline.drawn;
    if (tickNs === null) return;
    this.drawing.strokeStyle = this.canvas.colors.tickLine;
    this.drawing.lineWidth = 1;
    this.drawing.setLineDash([3, 3]);
    this.drawing.beginPath();
    for (const tick of ticksToWrite(pictures, tickNs, inView.from_ns, inView.to_ns, TICK_LINES_APART / this.pointsPerNs)) {
      const across = Math.round(this.across(tick.began_after_ns)) + 0.5;
      for (const { row, top } of rowsShown) {
        if (row.kind === "group") continue;
        this.drawing.moveTo(across, top - scrolledDown);
        this.drawing.lineTo(across, top - scrolledDown + row.height);
      }
    }
    this.drawing.stroke();
    this.drawing.setLineDash([]);
  }

  private paintARow(row: TimelineRow, top: number): void {
    const { colors, width } = this.canvas;
    if (row.kind === "group") {
      this.drawing.fillStyle = colors.heading;
      this.drawing.fillRect(0, top, width, row.height);
    } else if (row.kind === "blocks") for (let depth = 0; depth < row.depths; depth += 1) this.paintALane(row, depth, top + topOfTheLane(depth));
    else this.paintNumbers(row, top + topOfTheLane(0));
    this.drawing.fillStyle = colors.line;
    this.drawing.fillRect(0, top + row.height - 1, width, 1);
  }

  /** The color of a block named `name`, which tells time on a core from time without one. */
  private colorOf(look: LookOfARowsBlocks, name: string): string {
    const { colors } = this.canvas;
    if (look === "cores") return isOnACore(name) ? colors.steps : name === WAITING_FOR_A_CORE ? colors.waitedForACore : colors.picture;
    return look === "events_lost" ? colors.eventsLost : colors[look];
  }

  /** Paints a block from `left`, `width` wide, with `words` in it when they fit. */
  private paintABlock(left: number, top: number, width: number, words: WordsOnABlock): void {
    const shownFrom = Math.max(left, -1);
    const shownTo = Math.min(left + width, this.canvas.width + 1);
    this.drawing.fillRect(shownFrom, top, Math.max(shownTo - shownFrom - (width > WIDE_ENOUGH_FOR_A_GAP ? 1 : 0), NARROWEST_BLOCK), BLOCK_HEIGHT);
    if (shownTo - shownFrom < WIDE_ENOUGH_FOR_WORDS) return;
    const color = this.drawing.fillStyle;
    this.drawing.fillStyle = this.canvas.colors.words;
    this.words.write(words, Math.max(shownFrom, 0) + WORDS_INSET, top + BLOCK_HEIGHT / 2 + 0.5, shownTo - Math.max(shownFrom, 0) - 2 * WORDS_INSET);
    this.drawing.fillStyle = color;
  }

  private paintALane(row: BlocksRow, depth: number, top: number): void {
    const { drawn, inView, chosen, tickNs } = this.timeline;
    const { blocks, names } = drawn.held.stretch;
    const isThePicture = row.recordedRow === null;
    const lane = laneDrawn(drawn, row.recordedRow, depth);
    let paintedUpTo = Number.NEGATIVE_INFINITY;
    for (let place = firstBlockEndingFrom(lane, inView.from_ns); place < lane.end; place += 1) {
      const began = lane.began_after_ns[place] ?? 0;
      if (began > inView.to_ns) break;
      const lasted = lane.lasted_ns[place] ?? 0;
      const marks = isThePicture ? 0 : (blocks.marks[place] ?? 0);
      const isWrong = isThePicture ? isLate(lasted, tickNs) && place + 1 < lane.end : (marks & (MARK_OF_A_BLOCK_THAT_RAISED | MARK_OF_A_BLOCK_WHOSE_PROCESS_DIED)) !== 0;
      const left = this.across(began);
      const width = Math.max(lasted * this.pointsPerNs, (marks & MARK_OF_A_POINT) !== 0 ? POINT_WIDTH : NARROWEST_BLOCK);
      // Where several end within one point across, only the first is painted, and any that went wrong.
      if (left + width <= paintedUpTo && !isWrong) continue;
      const name = isThePicture ? "" : (names[blocks.name[place] ?? 0] ?? "");
      this.drawing.fillStyle = this.colorOf(row.look, name);
      this.paintABlock(left, top, width, isThePicture ? { words: this.tickOfThePicture(place), isANumber: true } : wordsOnTheBlock(row.look, name));
      if (isWrong) this.markWrong(left, top, width);
      paintedUpTo = Math.ceil(left + width);
    }
    // By its own time, as it may be drawn as one with its neighbors.
    if (chosen !== null && chosen.rowKey === row.key && chosen.depth === depth) this.outline(this.across(chosen.began_after_ns), top, Math.max((chosen.ended_after_ns - chosen.began_after_ns) * this.pointsPerNs, POINT_WIDTH));
  }

  private tickOfThePicture(place: number): string {
    const tick = this.timeline.drawn.pictures.picture_tick[place] ?? Number.NaN;
    return Number.isNaN(tick) ? "" : countWords(tick);
  }

  /** A block that raised, one whose process died in it, and a picture that stood too long have a red foot, kept apart by a line of the ground. */
  private markWrong(left: number, top: number, width: number): void {
    const color = this.drawing.fillStyle;
    this.drawing.fillStyle = this.canvas.colors.wrong;
    this.drawing.clearRect(left, top + BLOCK_HEIGHT - 4, Math.max(width, NARROWEST_BLOCK), 1);
    this.drawing.fillRect(left, top + BLOCK_HEIGHT - 3, Math.max(width - 1, NARROWEST_BLOCK), 3);
    this.drawing.fillStyle = color;
  }

  private outline(left: number, top: number, width: number): void {
    this.drawing.strokeStyle = this.canvas.colors.chosen;
    this.drawing.lineWidth = 2;
    const shownFrom = Math.max(left, -4);
    this.drawing.strokeRect(shownFrom - 1, top, Math.max(Math.min(left + width, this.canvas.width + 4) - shownFrom, 2) + 1, BLOCK_HEIGHT);
  }

  /** Paints the numbers of `row` as one stepped line, filled down to nothing. */
  private paintNumbers(row: NumbersRow, top: number): void {
    const { lines } = this.timeline.drawn.held.stretch;
    const places = this.timeline.drawn.held.numbersOfEachRow.get(row.recordedRow);
    if (places === undefined) return;
    const { inView } = this.timeline;
    const range = row.highest - row.lowest || 1;
    const downTo = (number: number): number => top + (1 - (number - row.lowest) / range) * BLOCK_HEIGHT;
    const nothing = downTo(0);
    this.drawing.fillStyle = this.canvas.colors.numbers;
    const first = Math.max(firstPlaceWhere(places, (place) => (lines.after_ns[place] ?? 0) > inView.from_ns) - 1, places.first);
    for (let place = first; place < places.end; place += 1) {
      const from = lines.after_ns[place] ?? 0;
      if (from > inView.to_ns) break;
      const left = Math.max(this.across(from), 0);
      const right = place + 1 < places.end ? Math.min(this.across(lines.after_ns[place + 1] ?? 0), this.canvas.width) : this.canvas.width;
      const isOne = (lines.stands_for[place] ?? 1) === 1;
      const [highest, lowest] = isOne ? [lines.last[place] ?? 0, lines.last[place] ?? 0] : [lines.highest[place] ?? 0, lines.lowest[place] ?? 0];
      const upTo = Math.min(downTo(highest), nothing - 1);
      this.drawing.fillRect(left, upTo, Math.max(right - left, NARROWEST_BLOCK), Math.max(nothing, downTo(lowest)) - upTo);
    }
  }

  private hatchWhereEventsWereLost(): void {
    const { drawn, inView } = this.timeline;
    const lostOn = drawn.held.stretch.rows.findIndex((row) => row.kind === "events_lost");
    if (lostOn === -1) return;
    const lane = laneDrawn(drawn, lostOn, 0);
    const { height, width, colors } = this.canvas;
    this.drawing.strokeStyle = colors.wrong;
    this.drawing.lineWidth = 1;
    for (let place = lane.first; place < lane.end; place += 1) {
      const from = lane.began_after_ns[place] ?? 0;
      const to = endOfTheBlock(lane, place);
      if (to < inView.from_ns || from > inView.to_ns) continue;
      const left = Math.max(this.across(from), 0);
      const right = Math.max(Math.min(this.across(to), width), left + 2);
      this.drawing.save();
      this.drawing.beginPath();
      this.drawing.rect(left, 0, right - left, height);
      this.drawing.clip();
      this.drawing.fillStyle = colors.wrong;
      this.drawing.globalAlpha = 0.15;
      this.drawing.fillRect(left, 0, right - left, height);
      this.drawing.globalAlpha = 0.45;
      this.drawing.beginPath();
      // Counted from the canvas's corner, so the lines of two stretches meet.
      for (let at = Math.floor((left - height) / HATCHING_APART) * HATCHING_APART; at < right; at += HATCHING_APART) {
        this.drawing.moveTo(at, height);
        this.drawing.lineTo(at + height, 0);
      }
      this.drawing.stroke();
      this.drawing.restore();
    }
  }
}

/** Tints the stretch chosen, from `from` to `to` points across, between two lines. */
export function paintTheStretch({ drawing, width, height, colors }: CanvasToPaint, from: number, to: number): void {
  const left = Math.max(from, 0);
  const right = Math.min(Math.max(to, from + 1), width);
  if (right <= 0 || left >= width) return;
  drawing.fillStyle = colors.chosen;
  drawing.globalAlpha = 0.1;
  drawing.fillRect(left, 0, right - left, height);
  drawing.globalAlpha = 0.6;
  if (from >= 0) drawing.fillRect(Math.round(from), 0, 1, height);
  if (to <= width) drawing.fillRect(Math.max(Math.round(to) - 1, 0), 0, 1, height);
  drawing.globalAlpha = 1;
}

/** Paints `timeline` on `canvas`. */
export function paintTheTimeline(canvas: CanvasToPaint, timeline: TimelineToPaint): void {
  new TimelinePainting(canvas, timeline).paint();
}
