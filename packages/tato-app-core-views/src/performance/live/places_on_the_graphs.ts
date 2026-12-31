// Where a node or a wire measured as it runs is in the graphs a person edits: the runtime names a node by its id and a
// wire by the two nodes it joins, wherever they are, and Studio selects either by its comp, the subgraphs it is inside
// of and the names in that graph.

import { fragmentOfTheNode, graphInterfacePortOfTheNode, type CompGraph, type CompGraphNode, type ListedCompsReading, type MeasuredWire, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { compGraphLevelAtTheSubgraphIds } from "../../shared/comp_graph_levels";
import { isTheSameLevel, levelOfTheSelection, selectionOfTheNodes } from "../../shared/nodes_of_the_selection";
import { linkOfTheSelection, selectionOfTheLink, type SelectedWire } from "../../shared/wire_of_the_selection";
import type { CompGraphsWatched } from "./comp_graphs_watched";

type Link = CompGraph["links"][number];
type EndOfALink = Link["source"];

/** The nodes and links drawn together: those of a comp, or of a subgraph `placedBy` a node of the graph above. */
interface GraphDrawn {
  readonly comp: string;
  /** The subgraphs it is inside of, by id from the outermost. */
  readonly level: readonly string[];
  readonly nodes: readonly CompGraphNode[];
  readonly links: readonly Link[];
  readonly placedBy: { readonly node: CompGraphNode; readonly above: GraphDrawn } | null;
}

function insideOf(node: CompGraphNode, above: GraphDrawn): GraphDrawn | null {
  const fragment = fragmentOfTheNode(node);
  return fragment === null ? null : { comp: above.comp, level: [...above.level, node.id], nodes: fragment.nodes, links: fragment.links, placedBy: { node, above } };
}

/** `graph` and every graph inside it, itself first. */
function withThoseInside(graph: GraphDrawn): readonly GraphDrawn[] {
  return [graph, ...graph.nodes.flatMap((node) => {
    const inside = insideOf(node, graph);
    return inside === null ? [] : withThoseInside(inside);
  })];
}

const everyGraphDrawn = (graphs: CompGraphsWatched): readonly GraphDrawn[] => [...graphs].flatMap(([comp, graph]) => (graph === null ? [] : withThoseInside({ comp, level: [], nodes: graph.nodes, links: graph.links, placedBy: null })));

/** The comps of the project in `projectFolder`, as `listedComps` has them. */
export function compsOfTheProject(listedComps: ListedCompsReading | null, projectFolder: string): readonly string[] {
  if (listedComps?.kind !== "listed") return [];
  return listedComps.comps.filter(({ location }) => location?.project_directory === projectFolder).map(({ comp }) => comp);
}

/** What selects the node `nodeId`; `null` where none of `graphs` has it. */
export function selectionOfAMeasuredNode(graphs: CompGraphsWatched, nodeId: string): StudioSelection | null {
  for (const { comp, level, nodes } of everyGraphDrawn(graphs)) {
    const node = nodes.find(({ id }) => id === nodeId);
    if (node !== undefined) return selectionOfTheNodes(comp, [node.name], level);
  }
  return null;
}

/** The id of the one node `selection` holds; `null` where it holds none that `graphs` has. */
export function idOfTheSelectedNode(graphs: CompGraphsWatched, selection: StudioSelection | null): string | null {
  const graph = selection?.kind === "node" ? graphs.get(selection.comp) : null;
  if (selection?.kind !== "node" || graph == null) return null;
  return compGraphLevelAtTheSubgraphIds(graph, levelOfTheSelection(selection))?.graph.nodes.find(({ name }) => name === selection.node)?.id ?? null;
}

type Side = "source" | "target";

/** One port of a node that runs, as the runtime names it. */
const portThatRuns = (nodeId: string, port: string): string => JSON.stringify([nodeId, port]);

/** The ports that run which the `side` of a link of `graph` at `end` stands for: its own node's, those behind a subgraph's port, or those outside the subgraph that one of its own ports leads to. */
function portsBehind(graph: GraphDrawn, side: Side, end: EndOfALink, seen: ReadonlySet<string> = new Set()): readonly string[] {
  const otherSide: Side = side === "source" ? "target" : "source";
  const node = graph.nodes.find(({ name }) => name === end.node);
  const here = JSON.stringify([graph.level, end.node, end.port, side]);
  // A subgraph can pass what it is sent straight back to itself.
  if (node === undefined || seen.has(here)) return [];
  const seenNow = new Set([...seen, here]);
  const inside = insideOf(node, graph);
  if (inside !== null) {
    // What a subgraph sends comes from the link into its output, and what it is sent goes where the links from its input do.
    const portNodes = new Set(inside.nodes.filter((within) => isThePort(within, side === "source" ? "output" : "input", end.port)).map(({ name }) => name));
    return inside.links.filter((link) => portNodes.has(link[otherSide].node)).flatMap((link) => portsBehind(inside, side, link[side], seenNow));
  }
  const port = graphInterfacePortOfTheNode(node);
  if (port !== null && graph.placedBy !== null) {
    const { node: subgraph, above } = graph.placedBy;
    return above.links
      .filter((link) => link[otherSide].node === subgraph.name && link[otherSide].port === port.port)
      .flatMap((link) => portsBehind(above, side, link[side], seenNow));
  }
  return [portThatRuns(node.id, end.port)];
}

function isThePort(node: CompGraphNode, direction: "input" | "output", name: string): boolean {
  const port = graphInterfacePortOfTheNode(node);
  return port !== null && port.direction === direction && port.port === name;
}

const idsOfTheLinks = ({ links }: GraphDrawn): ReadonlySet<string> => new Set(links.map(({ id }) => id));

/** A test for the measured wires that `link` of `graph`, whose links have the ids `linkIds`, draws, or draws a part of. */
function wiresDrawnBy(graph: GraphDrawn, link: Link, linkIds: ReadonlySet<string>): (wire: MeasuredWire) => boolean {
  const sources = new Set(portsBehind(graph, "source", link.source));
  const targets = new Set(portsBehind(graph, "target", link.target));
  return ({ link: linkId, source, target }) => {
    // The ports of a wire a variable carries are not those its link is drawn between, and its id is.
    if (link.id !== "" && link.id === linkId) return true;
    // Two wires to different members of one port have the same ports.
    return !linkIds.has(linkId) && sources.has(portThatRuns(source.node_id, source.port)) && targets.has(portThatRuns(target.node_id, target.port));
  };
}

/** What selects `wire` where it is drawn outermost, which is where both its ends are; `null` where no link of `graphs` draws it. */
export function selectionOfAMeasuredWire(graphs: CompGraphsWatched, wire: MeasuredWire): SelectedWire | null {
  for (const graph of everyGraphDrawn(graphs)) {
    const linkIds = idsOfTheLinks(graph);
    const link = graph.links.find((drawn) => wiresDrawnBy(graph, drawn, linkIds)(wire));
    if (link !== undefined) return selectionOfTheLink(graph.comp, link, graph.level);
  }
  return null;
}

/** A link, and a test for the measured wires it draws, or draws a part of. */
export interface LinkAndItsWires {
  readonly link: Link;
  readonly isDrawnByIt: (wire: MeasuredWire) => boolean;
}

/** Each link drawn at `level`, by the ids of the subgraphs it is inside of, of the comp `graph`. */
export function linksAndTheirWires(graph: CompGraph, level: readonly string[]): readonly LinkAndItsWires[] {
  const drawn = everyGraphDrawn(new Map([["", graph]])).find((each) => isTheSameLevel(each.level, level));
  if (drawn === undefined) return [];
  const linkIds = idsOfTheLinks(drawn);
  return drawn.links.map((link) => ({ link, isDrawnByIt: wiresDrawnBy(drawn, link, linkIds) }));
}

/** Those of `wires` that the link `selection` holds draws, or draws a part of. */
export function measuredWiresOfTheSelection<Wire extends { readonly wire: MeasuredWire }>(graphs: CompGraphsWatched, selection: StudioSelection | null, wires: readonly Wire[]): readonly Wire[] {
  if (selection?.kind !== "wire") return [];
  const graph = everyGraphDrawn(graphs).find(({ comp, level }) => comp === selection.comp && isTheSameLevel(level, levelOfTheSelection(selection)));
  const link = graph === undefined ? undefined : linkOfTheSelection(graph.links, selection);
  if (graph === undefined || link === undefined) return [];
  const isDrawnByTheLink = wiresDrawnBy(graph, link, idsOfTheLinks(graph));
  return wires.filter(({ wire }) => isDrawnByTheLink(wire));
}
