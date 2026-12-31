// The graphics card's passes of each node, read off the graphs of the project's comps, which say
// how long each took for whatever node runs any.

import { fragmentOfTheNode, graphicsTimeOfTheNode, type CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { CompGraphsWatched } from "./comp_graphs_watched";

/** One pass the graphics card ran for a node, by the average over the last second it ran in. */
export interface GraphicsPassOfANode {
  readonly name: string;
  readonly averageMs: number;
}

/** The passes of each node that has any, by the node's id. */
export type GraphicsPassesByNode = ReadonlyMap<string, readonly GraphicsPassOfANode[]>;

/** The passes of each of `nodes` and of those in the subgraphs among them, the node's id with each. */
function passesIn(nodes: readonly CompGraphNode[]): readonly (readonly [string, readonly GraphicsPassOfANode[]])[] {
  return nodes.flatMap((node) => {
    const passes = graphicsTimeOfTheNode(node)?.passes.map(({ name, times }) => ({ name, averageMs: times.average_ms })) ?? [];
    return [...(passes.length === 0 ? [] : [[node.id, passes] as const]), ...passesIn(fragmentOfTheNode(node)?.nodes ?? [])];
  });
}

/** The graphics passes of each node of `graphs`. */
export const graphicsPassesOf = (graphs: CompGraphsWatched): GraphicsPassesByNode => new Map([...graphs.values()].flatMap((graph) => passesIn(graph?.nodes ?? [])));
