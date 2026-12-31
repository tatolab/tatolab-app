// A selection another view asked to be shown on the graph: the subgraphs to step into for it, and the cards to bring into view.

import type { CompGraph, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { compGraphLevelAtTheSubgraphIds } from "../shared/comp_graph_levels";
import { levelOfTheSelection } from "../shared/nodes_of_the_selection";

/** Where a selection is on a comp's graph: the names of the subgraphs it is inside of, outermost first, and its cards by the names of their nodes. */
export interface PlaceOnTheGraph {
  subgraph_names: readonly string[];
  node_names: readonly string[];
}

function namesOfTheNodesHeld(selection: StudioSelection): readonly string[] {
  switch (selection.kind) {
    case "node":
    case "node_contents_row":
      return [selection.node];
    case "nodes":
      return selection.nodes;
    case "wire":
      return [...new Set([selection.source.node, selection.target.node])];
    case "nothing":
    case "project":
    case "comp":
      return [];
  }
}

/** Where `selection` is on `graph`, the graph of its comp; `null` where the graph no longer holds all of it. */
export function placeOnTheGraph(graph: CompGraph, selection: StudioSelection): PlaceOnTheGraph | null {
  const nodeNames = namesOfTheNodesHeld(selection);
  const level = compGraphLevelAtTheSubgraphIds(graph, levelOfTheSelection(selection));
  if (level === null || nodeNames.length === 0 || !nodeNames.every((name) => level.graph.nodes.some((node) => node.name === name))) return null;
  return { subgraph_names: level.subgraphs_stepped_through.map(({ name }) => name), node_names: nodeNames };
}
