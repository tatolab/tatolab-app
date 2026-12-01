import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import type { PortViewerMessageReading, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { outputPortCarryingAPictureOf } from "../viewer/node_visualizer_subject";

/** What a card draws live of its node: the pictures on an output that may carry them, or the recent values of a number output as a line; with the pin type the output carries. */
export type StreamGraphCardLiveOutput = { port: string; pin_type: PinType | null; draws: "picture" | "number_line" };

/** What `node`'s card draws live: its first output that may carry a picture, or else its first Float or Integer output; `null` for a node with neither. */
export function liveOutputOfTheCard(node: StreamGraphNode): StreamGraphCardLiveOutput | null {
  const pictureOutput = outputPortCarryingAPictureOf(node);
  if (pictureOutput !== undefined) return { port: pictureOutput.name, pin_type: pictureOutput.pin_type ?? null, draws: "picture" };
  const numberOutput = node.ports.outputs.find((outputPort) => outputPort.pin_type?.type === "float" || outputPort.pin_type?.type === "integer");
  return numberOutput === undefined ? null : { port: numberOutput.name, pin_type: numberOutput.pin_type ?? null, draws: "number_line" };
}

/** The number one message of a number output carries: a number travels as a Channels block of one sample on one channel, at no regular rate; `null` for any other message. */
export function numberTheMessageCarries(reading: PortViewerMessageReading): number | null {
  if (reading.message !== "channels_block" || reading.channel_count !== 1 || reading.sample_rate !== 0) return null;
  const sample = reading.channel_samples[0]?.[0];
  return sample === undefined || !Number.isFinite(sample) ? null : sample;
}

/** How many of a number output's latest values a card's line draws. */
export const NUMBER_LINE_VALUES_DRAWN = 120;

/** The latest values of a number output, oldest first, at most `NUMBER_LINE_VALUES_DRAWN` of them. */
export class NumberLineValues {
  readonly #values: number[] = [];

  add(value: number): void {
    this.#values.push(value);
    if (this.#values.length > NUMBER_LINE_VALUES_DRAWN) this.#values.shift();
  }

  get values(): readonly number[] {
    return this.#values;
  }
}

/**
 * Where each of `values` is drawn in a box `width` by `height`: the newest at the right edge, one step of the box's width per value
 * the line holds when full, and the lowest and highest value in it at the bottom and top; a line of equal values runs through the middle.
 */
export function pointsOfTheNumberLine(values: readonly number[], width: number, height: number): { x: number; y: number }[] {
  if (values.length === 0) return [];
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const step = width / (NUMBER_LINE_VALUES_DRAWN - 1);
  const firstX = width - step * (values.length - 1);
  return values.map((value, place) => ({
    x: firstX + step * place,
    y: highest === lowest ? height / 2 : height - ((value - lowest) / (highest - lowest)) * height,
  }));
}
