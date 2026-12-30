// The numbers of a performance recording as the runtime's answers carry them, base64 of one
// little-endian array after another, read into the typed arrays a view draws from.

import type { PerformanceRecordingPictures, PerformanceRecordingStretch } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Effect } from "effect";
import type { ReadRecordingPicturesToolResult, ReadRecordingStretchToolResult } from "./tatolab_runtime_control_operation_call.js";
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
