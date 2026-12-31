import type { NodeOfOneTick } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import type { FiguresOfANode, NodeOfTheMinute } from "./nodes_of_the_minute";
import { nodesOfTheTick, nodesOfTheTickInOrder, stepsOfTheSecond } from "./nodes_of_a_tick";

const figures = (medianMs: number | null, longest: readonly number[] = []): FiguresOfANode => ({ medianMs, longestMs: null, processorMs: null, graphicsMs: null, runsASecond: null, ticksSkipped: null, minute: { median: new Float64Array(), longest: Float64Array.from(longest), graphics: new Float64Array() } });
const ofTheMinute = (node: string, comp: string, medianMs: number | null): NodeOfTheMinute => ({ id: `${comp} ${node}`, node: { node_id: `id of ${node}`, node, comp, runs: "on_each_tick_or_message" }, comp, runsIn: [], figures: figures(medianMs) });
const ran = (node: string, path: string, took_ms: number, runs = 1): NodeOfOneTick => ({ node_id: `id of ${node}`, node: path, runs, began_at_us: 0, took_ms });

test("a node is compared with as many runs as it had, by its own median where its comp is placed twice", () => {
  const minute = [ofTheMinute("Blur", "left", 1), ofTheMinute("Blur", "right", 5), ofTheMinute("Mix", "main", 2)];
  const nodes = nodesOfTheTick([ran("Blur", "right/Blur", 6), ran("Blur", "left/Blur", 6), ran("Mix", "main/Mix", 5, 2), ran("New", "main/New", 3)], minute);
  expect(nodes.map(({ name, medianMs, overMs }) => [name, medianMs, overMs])).toEqual([
    ["Blur", 5, 1],
    ["Blur", 1, 5],
    ["Mix", 2, 1],
    ["main/New", null, null],
  ]);
  expect(nodesOfTheTickInOrder(nodes, "over", true).map(({ overMs }) => overMs)).toEqual([5, 1, 1, null]);
  expect(nodesOfTheTickInOrder(nodes, "over", false).at(-1)?.name).toBe("main/New");
  expect(nodesOfTheTickInOrder(nodes, "node", false).map(({ name }) => name)).toEqual(["Blur", "Blur", "main/New", "Mix"]);
});

test("the steps of a second are those that finished in it, the one furthest over its median first", () => {
  const steps = [
    { name: "sort", ownShare: null, figures: figures(1, [1, 1.5]) },
    { name: "draw", ownShare: null, figures: figures(3, [3, 30]) },
    { name: "load", ownShare: null, figures: figures(null, [9, Number.NaN]) },
  ];
  expect(stepsOfTheSecond(steps, 1)).toEqual([
    { name: "draw", longestMs: 30, medianMs: 3 },
    { name: "sort", longestMs: 1.5, medianMs: 1 },
  ]);
});
