import { aGraphNode } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { FRAME_BUDGET_AT_60_FPS_MS, nodeTimingsShown } from "./node_timings_shown";

const sceneRender = (timings: { name: string; average_ms: number }[]) =>
  aGraphNode("scene", {
    id: "id-scene",
    type: "tatolab.scene:SceneRender",
    kind: "process",
    components: { state: "Running", metrics: { frames_dropped: 0, dropped_bags_by_link: {}, refused_bags_by_output_port: {}, written_bags_by_output_port: {}, timings } },
  });

test("each timing shows its average to two places, in the order the node reported it", () => {
  const shown = nodeTimingsShown(sceneRender([{ name: "whole frame", average_ms: 11.154 }, { name: "colour draw", average_ms: 6.005 }]));

  expect(shown.map(({ name, words }) => [name, words])).toEqual([
    ["whole frame", "11.15 ms"],
    ["colour draw", "6.00 ms"],
  ]);
});

test("a timing longer than a frame at 60 fps is marked, and one exactly at it is not", () => {
  const shown = nodeTimingsShown(sceneRender([{ name: "whole frame", average_ms: 19.0 }, { name: "colour draw", average_ms: FRAME_BUDGET_AT_60_FPS_MS }]));

  expect(shown.map(({ isOverTheFrameBudget }) => isOverTheFrameBudget)).toEqual([true, false]);
});

test("each timing's share of the node's longest is what its bar draws", () => {
  const shown = nodeTimingsShown(sceneRender([{ name: "colour draw", average_ms: 8 }, { name: "depth copy", average_ms: 2 }, { name: "whole frame", average_ms: 16 }]));

  expect(shown.map(({ shareOfTheLongest }) => shareOfTheLongest)).toEqual([0.5, 0.125, 1]);
});

test("timings that all read zero draw no bar", () => {
  expect(nodeTimingsShown(sceneRender([{ name: "cards", average_ms: 0 }]))[0]?.shareOfTheLongest).toBe(0);
});

test("a node that reports no timings shows none", () => {
  expect(nodeTimingsShown(aGraphNode("camera", { id: "id-camera", type: "tatolab.ops:Camera", kind: "process", components: { state: "Running" } }))).toEqual([]);
});
