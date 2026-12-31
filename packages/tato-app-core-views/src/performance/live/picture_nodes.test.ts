import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { pictureNodesOf, pictureNodeToBeginWith } from "./picture_nodes";

const node = (name: string, type: string, fragment: unknown = null) => ({ id: `id of ${name}`, name, kind: fragment === null ? "node" : "fragment", ports: { inputs: [], outputs: [{ name: "out", pin_type: { type } }] }, fragment });
const link = (from: string, to: string) => ({ source: { node: from, port: "out" }, target: { node: to, port: "in" } });

/** Render, then the look, a subgraph whose Bloom reads Blur, then the title, a subgraph of Letters, which nothing reads. */
const graph = JSON.parse(
  JSON.stringify({
    nodes: [node("Level", "float"), node("Render", "texture"), node("look", "texture", { nodes: [node("Blur", "texture"), node("Bloom", "texture")], links: [link("Blur", "Bloom")] }), node("title", "texture", { nodes: [node("Letters", "texture")], links: [] })],
    links: [link("Render", "look"), link("look", "title"), link("Level", "title")],
  }),
) satisfies CompGraph;

const nodes = pictureNodesOf(new Map([["main", graph], ["gone", null]]));

test("each node that puts out a picture is found in its subgraph, and one inside a subgraph another reads feeds it", () => {
  expect(nodes.map(({ name, level, feedsAnother }) => [name, level, feedsAnother])).toEqual([
    ["Render", [], true],
    ["Blur", ["id of look"], true],
    ["Bloom", ["id of look"], true],
    ["Letters", ["id of title"], false],
  ]);
});

test("the one selected in Studio is the one to begin with, else the last of the chain", () => {
  expect(pictureNodeToBeginWith(nodes, { kind: "node", comp: "main", node: "Bloom", level: ["id of look"] })?.name).toBe("Bloom");
  expect(pictureNodeToBeginWith(nodes, { kind: "node", comp: "main", node: "Bloom" })?.name).toBe("Letters");
  expect(pictureNodeToBeginWith(nodes.slice(0, 2), null)?.name).toBe("Render");
  expect(pictureNodeToBeginWith([], null)).toBeNull();
});
