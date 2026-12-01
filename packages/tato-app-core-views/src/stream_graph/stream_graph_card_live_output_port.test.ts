import { describe, expect, it } from "vitest";
import type { PortViewerMessageReading, StreamGraphPort } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { liveOutputOfTheCard, NUMBER_LINE_VALUES_DRAWN, NumberLineValues, numberTheMessageCarries, pointsOfTheNumberLine } from "./stream_graph_card_live_output_port";

const nodeWithOutputs = (outputs: StreamGraphPort[]) => aGraphNode("node", { id: "id-node", type: "Node", kind: "shader", outputs });

function aChannelsBlock(sampleRate: number, channelSamples: number[][]): PortViewerMessageReading {
  return {
    message: "channels_block",
    start_sample: 0,
    sample_rate: sampleRate,
    channel_count: channelSamples.length,
    samples_per_channel: channelSamples[0]?.length ?? 0,
    sample_type: "f64",
    channel_waveforms: [],
    channel_samples: channelSamples.map((samples) => Float32Array.from(samples)),
  };
}

describe("what a card draws live of its node", () => {
  it("is the pictures on its first Texture output, whatever order its ports come in", () => {
    const node = nodeWithOutputs([aGraphPort("level", { pin_type: { type: "float" } }), aGraphPort("result", { pin_type: { type: "texture" }, flow: "stream" })]);
    expect(liveOutputOfTheCard(node)).toEqual({ port: "result", pin_type: { type: "texture" }, draws: "picture" });
  });

  it("is a line of the values of its first Float or Integer output where none may carry a picture", () => {
    expect(liveOutputOfTheCard(nodeWithOutputs([aGraphPort("name", { pin_type: { type: "string" } }), aGraphPort("level", { pin_type: { type: "float" } })]))).toEqual({ port: "level", pin_type: { type: "float" }, draws: "number_line" });
    expect(liveOutputOfTheCard(nodeWithOutputs([aGraphPort("count", { pin_type: { type: "integer" } })]))).toEqual({ port: "count", pin_type: { type: "integer" }, draws: "number_line" });
  });

  it("is nothing for a node with no output, or none it draws", () => {
    expect(liveOutputOfTheCard(nodeWithOutputs([]))).toBeNull();
    expect(liveOutputOfTheCard(nodeWithOutputs([aGraphPort("name", { pin_type: { type: "string" } })]))).toBeNull();
  });
});

describe("the number a message of a number output carries", () => {
  it("is the one sample of a Channels block of one channel at no regular rate", () => {
    expect(numberTheMessageCarries(aChannelsBlock(0, [[0.25]]))).toBe(0.25);
  });

  it("is none for audio, a block of several channels, or another message", () => {
    expect(numberTheMessageCarries(aChannelsBlock(48_000, [[0.25, 0.5]]))).toBeNull();
    expect(numberTheMessageCarries(aChannelsBlock(0, [[1], [0], [0], [1]]))).toBeNull();
    expect(numberTheMessageCarries({ message: "records_message", record: 3 })).toBeNull();
  });
});

describe("a card's line of a number output", () => {
  it("keeps only the latest values, oldest first", () => {
    const line = new NumberLineValues();
    for (let value = 0; value < NUMBER_LINE_VALUES_DRAWN + 5; value += 1) line.add(value);
    expect(line.values).toHaveLength(NUMBER_LINE_VALUES_DRAWN);
    expect(line.values[0]).toBe(5);
    expect(line.values.at(-1)).toBe(NUMBER_LINE_VALUES_DRAWN + 4);
  });

  it("draws the newest value at the right edge, the highest at the top and the lowest at the bottom", () => {
    const points = pointsOfTheNumberLine([2, 4, 3], 238, 40);
    expect(points.at(-1)).toEqual({ x: 238, y: 20 });
    expect(points[0]).toEqual({ x: 234, y: 40 });
    expect(points[1]?.y).toBe(0);
  });

  it("runs a line of equal values through the middle", () => {
    expect(pointsOfTheNumberLine([1, 1], 119, 40).map((point) => point.y)).toEqual([20, 20]);
    expect(pointsOfTheNumberLine([], 119, 40)).toEqual([]);
  });
});
