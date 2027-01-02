// What the nodes of a comp's graph hold inside them, such as the prims of a scene, carried apart from the graph: tens of
// thousands of rows that stay as they are while the graph changes, so they are read, and handed from Studio to a view, once for
// each revision of them. A node names the revision of what it holds in its `contents_held`.

import type { CompGraph, CompGraphNode, CompGraphReading, NodeContentsOfOneRevision, NodeContentsRows } from "./studio_readings.js";

/** `nodes` with each of them, and of those inside their fragments, as `change` answers it. */
function nodesEachChanged(nodes: readonly CompGraphNode[], change: (node: CompGraphNode) => CompGraphNode): CompGraphNode[] {
  return nodes.map((node) => {
    const changed = change(node);
    return changed.fragment == null ? changed : { ...changed, fragment: { ...changed.fragment, nodes: nodesEachChanged(changed.fragment.nodes, change) } };
  });
}

/** Each of `nodes`, and of those inside their fragments. */
export function everyNodeAmong(nodes: readonly CompGraphNode[]): CompGraphNode[] {
  return nodes.flatMap((node) => [node, ...everyNodeAmong(node.fragment?.nodes ?? [])]);
}

/** `graph` with each of its nodes, those inside its fragments among them, as `change` answers it. */
export function graphWithEachNodeChanged(graph: CompGraph, change: (node: CompGraphNode) => CompGraphNode): CompGraph {
  return { ...graph, nodes: nodesEachChanged(graph.nodes, change) };
}

/** `graph` without the rows of what each node holds, and those rows, by their revision. A node whose rows name no revision keeps them. */
export function graphApartFromWhatItsNodesHold(graph: CompGraph): { graph: CompGraph; contents: ReadonlyMap<string, NodeContentsRows> } {
  const contents = new Map<string, NodeContentsRows>();
  const apart = graphWithEachNodeChanged(graph, (node) => {
    const { contents: rows, ...components } = node.components;
    if (rows == null || components.contents_held == null) return node;
    contents.set(components.contents_held.revision, rows);
    return { ...node, components };
  });
  return { graph: apart, contents };
}

/** One watch of a comp's graph as Studio sends it: each reading with the rows the view does not hold yet, and no row twice. */
export class CompGraphReadingsSentApart {
  private revisionsTheViewHolds: ReadonlySet<string> = new Set();

  /** `reading` as it is sent next. */
  next(reading: CompGraphReading): { reading: CompGraphReading; contents: NodeContentsOfOneRevision[] } {
    if (reading.kind !== "read") return { reading, contents: [] };
    const { graph, contents } = graphApartFromWhatItsNodesHold(reading.graph);
    const notHeldYet = [...contents].filter(([revision]) => !this.revisionsTheViewHolds.has(revision)).map(([revision, rows]) => ({ revision, rows }));
    this.revisionsTheViewHolds = new Set(contents.keys());
    return { reading: { kind: "read", graph }, contents: notHeldYet };
  }
}

/** One watch of a comp's graph as a view receives it: each reading whole again, its nodes' rows the very arrays that arrived with their revision. */
export class CompGraphReadingsJoined {
  private contentsHeld: ReadonlyMap<string, NodeContentsRows> = new Map();

  /** `reading` with what its nodes hold, from `sent` and what arrived before; the rows no node of it names are let go of. */
  next(reading: CompGraphReading, sent: readonly NodeContentsOfOneRevision[]): CompGraphReading {
    if (reading.kind !== "read") return reading;
    const arrived = new Map([...this.contentsHeld, ...sent.map(({ revision, rows }) => [revision, rows] as const)]);
    const stillNamed = new Map<string, NodeContentsRows>();
    const graph = graphWithEachNodeChanged(reading.graph, (node) => {
      const revision = node.components.contents_held?.revision;
      const rows = revision === undefined ? undefined : arrived.get(revision);
      if (revision === undefined || rows === undefined) return node;
      stillNamed.set(revision, rows);
      return { ...node, components: { ...node.components, contents: rows } };
    });
    this.contentsHeld = stillNamed;
    return { kind: "read", graph };
  }
}
