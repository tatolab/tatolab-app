// The levels of a comp's graph the canvas can show: the comp's own, and the inside of each subgraph
// stepped into from it, reached by the names of the subgraph nodes stepped through and edited by their UUIDs.

import { fragmentKindOfTheNode, fragmentOfTheNode, jsonObjectMembersOf, type CompGraph, type CompGraphNode, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { selectionOfTheNodes } from "./nodes_of_the_selection";

/** One level of a comp's graph: what the canvas draws there, and the subgraph nodes stepped through to reach it, outermost first. */
export interface CompGraphLevel {
  graph: CompGraph;
  subgraphs_stepped_through: readonly CompGraphNode[];
}

/** The deepest level of `graph` that `subgraphNamesSteppedThrough` reaches, each name a subgraph node of the level before; the names past one the graph no longer holds are dropped. */
export function compGraphLevelReached(graph: CompGraph, subgraphNamesSteppedThrough: readonly string[]): CompGraphLevel {
  let level: CompGraph = graph;
  const steppedThrough: CompGraphNode[] = [];
  for (const subgraphName of subgraphNamesSteppedThrough) {
    const subgraph = level.nodes.find((node) => node.name === subgraphName);
    const fragment = subgraph === undefined ? null : fragmentOfTheNode(subgraph);
    if (subgraph === undefined || fragment === null) break;
    steppedThrough.push(subgraph);
    // A subgraph's inside holds no canvas notes: they are the comp's own level's, under its `studio`.
    level = { ...graph, nodes: fragment.nodes, links: fragment.links, groups: fragment.groups ?? [], studio: undefined };
  }
  return { graph: level, subgraphs_stepped_through: steppedThrough };
}

/** The level of `graph` that `level`, the path of subgraph node UUIDs from the stream's own level inward, reaches; `null` when one of them is no subgraph of the level before. */
export function compGraphLevelAtTheSubgraphIds(graph: CompGraph, level: readonly string[]): CompGraphLevel | null {
  let levelReached: CompGraphLevel = { graph, subgraphs_stepped_through: [] };
  for (const subgraphId of level) {
    const subgraphName = levelReached.graph.nodes.find((node) => node.id === subgraphId && fragmentOfTheNode(node) !== null)?.name;
    if (subgraphName === undefined) return null;
    levelReached = compGraphLevelReached(graph, [...levelReached.subgraphs_stepped_through.map((subgraph) => subgraph.name), subgraphName]);
  }
  return levelReached;
}

/** Whether the runtime edits the inside of `subgraph`: a comp of its own project placed by reference, never an import's comp or a graph generator's output. */
export function isTheInsideOfTheSubgraphEdited(subgraph: CompGraphNode): boolean {
  return fragmentOfTheNode(subgraph) !== null && fragmentKindOfTheNode(subgraph) === "placed_comp" && theImportAPlacedCompIsOf(subgraph) === null;
}

/** The import whose stream `subgraph` places, from the `stream.from` of its input values; `null` for a stream of its own project. */
function theImportAPlacedCompIsOf(subgraph: CompGraphNode): string | null {
  const placedComp = jsonObjectMembersOf(subgraph.input_values)["comp"];
  if (placedComp === null || typeof placedComp !== "object" || Array.isArray(placedComp)) return null;
  const importedFrom = placedComp["from"];
  return typeof importedFrom === "string" ? importedFrom : null;
}

/** The first subgraph stepped through whose inside the runtime edits nothing in, a graph generator's output or an import's comp, which keeps every level inside it read only; `null` when each is a comp of the project. */
export function theSubgraphKeepingTheLevelReadOnly(subgraphsSteppedThrough: readonly CompGraphNode[]): { subgraph: CompGraphNode; depth: number } | null {
  const depth = subgraphsSteppedThrough.findIndex((subgraph) => !isTheInsideOfTheSubgraphEdited(subgraph));
  const subgraph = subgraphsSteppedThrough[depth];
  return subgraph === undefined ? null : { subgraph, depth };
}

/** The `level` a graph action names to edit inside the first `depth` subgraphs stepped through: their UUIDs, outermost first. */
export function levelOfTheSubgraphsSteppedThrough(subgraphsSteppedThrough: readonly CompGraphNode[], depth: number = subgraphsSteppedThrough.length): string[] {
  return subgraphsSteppedThrough.slice(0, depth).map((subgraph) => subgraph.id);
}

/** The selection of the subgraph node stepped out of when the canvas steps from inside `subgraphsSteppedThrough` back to `depthReached`, at the level it is drawn; `null` when no subgraph is stepped out of. */
export function selectionOfTheSubgraphSteppedOutOf(stream: string, subgraphsSteppedThrough: readonly CompGraphNode[], depthReached: number): StudioSelection | null {
  const subgraphSteppedOutOf = subgraphsSteppedThrough[depthReached];
  if (subgraphSteppedOutOf === undefined) return null;
  return selectionOfTheNodes(stream, [subgraphSteppedOutOf.name], levelOfTheSubgraphsSteppedThrough(subgraphsSteppedThrough, depthReached));
}

/** Why the inside of `subgraph`, a graph generator's output or an import's stream, is read only, in words for the strip over it. */
export function whyTheInsideOfTheSubgraphIsReadOnly(subgraph: CompGraphNode): string {
  return fragmentKindOfTheNode(subgraph) === "placed_comp"
    ? "A stream of an imported project. Open the import as its own project to edit it, or unlock it to edit a copy here."
    : `Made by ${subgraph.type}. Refresh it from its code, or unlock it to edit its nodes.`;
}
