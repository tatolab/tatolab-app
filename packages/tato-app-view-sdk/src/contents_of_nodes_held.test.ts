import { expect, it } from "vitest";
import { aCompGraph, aGraphNode } from "./comp_graph_builders.js";
import { CompGraphReadingsJoined, CompGraphReadingsSentApart } from "./contents_of_nodes_held.js";
import type { CompGraphReading, NodeContentsRows } from "./studio_readings.js";

const CHAIR: NodeContentsRows = [{ path: "/World/Chair", kind: "Mesh", properties: {} }];
const SOFA: NodeContentsRows = [{ path: "/World/Sofa", kind: "Mesh", properties: {} }];

/** A graph whose Scene node, inside a placed comp, holds `rows` of `revision`. */
function graphHolding(revision: string, rows: NodeContentsRows): CompGraphReading {
  const scene = aGraphNode("scene", { components: { contents: rows, contents_held: { rows: rows.length, revision } } });
  return { kind: "read", graph: aCompGraph([aGraphNode("street", { kind: "fragment", fragment: { nodes: [scene], links: [] } })], []) };
}

it("sends a node's rows once for each revision of them, and the view reads every graph whole", () => {
  const sent = new CompGraphReadingsSentApart();
  const joined = new CompGraphReadingsJoined();
  const rowsSent: string[][] = [];
  const crossed = (reading: CompGraphReading): CompGraphReading => {
    const next = sent.next(reading);
    expect(JSON.stringify(next.reading)).not.toContain("/World");
    rowsSent.push(next.contents.map(({ revision }) => revision));
    return joined.next(structuredClone(next.reading), structuredClone(next.contents));
  };
  const readings = [graphHolding("a", CHAIR), graphHolding("a", CHAIR), graphHolding("b", SOFA), { kind: "not_read", because: "no runtime" } as const, graphHolding("b", SOFA), graphHolding("a", CHAIR)];
  expect(readings.map(crossed)).toEqual(readings);
  expect(rowsSent).toEqual([["a"], [], ["b"], [], [], ["a"]]);
});
