// The nodes of a project whose pictures can be followed, and the one to begin with.

import { fragmentOfTheNode, type CompGraph, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { CompGraphsWatched } from "./comp_graphs_watched";
import type { LivePerformanceShown } from "./live_performance_shown";

/** A node that puts out a picture. */
export interface PictureNode {
  readonly nodeId: string;
  readonly name: string;
  /** The comp it is in, by the id Studio lists it under. */
  readonly comp: string;
  /** The subgraphs it is inside of, by id from the outermost. */
  readonly level: readonly string[];
  /** Whether another node that puts out a picture reads from it, or from the subgraph it is inside of. */
  readonly feedsAnother: boolean;
}

/** Those of `nodes`, all in one graph or subgraph, and those of the subgraphs among them. */
function pictureNodesIn({ nodes, links }: Pick<CompGraph, "nodes" | "links">, comp: string, level: readonly string[], doesTheSubgraphFeedAnother: boolean): readonly PictureNode[] {
  const namesOfThose = new Set(nodes.filter(({ ports }) => ports.outputs.some(({ pin_type }) => pin_type?.type === "texture")).map(({ name }) => name));
  return nodes.flatMap((node) => {
    const feedsAnother = doesTheSubgraphFeedAnother || links.some(({ source, target }) => source.node === node.name && namesOfThose.has(target.node));
    const inside = fragmentOfTheNode(node);
    if (inside !== null) return pictureNodesIn(inside, comp, [...level, node.id], feedsAnother);
    return namesOfThose.has(node.name) ? [{ nodeId: node.id, name: node.name, comp, level, feedsAnother }] : [];
  });
}

/** Every node of `graphs` that puts out a picture, those in subgraphs among them. */
export const pictureNodesOf = (graphs: CompGraphsWatched): readonly PictureNode[] => [...graphs].flatMap(([comp, graph]) => (graph === null ? [] : pictureNodesIn(graph, comp, [], false)));

/** A node that puts out a picture, with the comp it runs in as the runtime names it, `null` until it is measured. */
export type PictureNodeNamed = PictureNode & { readonly compName: string | null };

/** The nodes of `graphs` whose pictures the runtime can time: those with runs of their own, not one that paces itself as a camera does or runs inside others. */
export function pictureNodesTimed(graphs: CompGraphsWatched, live: LivePerformanceShown | null): readonly PictureNodeNamed[] {
  const newest = live?.kind === "measured" ? live.held.seconds.at(-1) : undefined;
  const listed = newest === undefined || live?.kind !== "measured" ? undefined : live.held.nodeLists.get(Number(newest.nodes.node_list));
  const measured = new Map(listed?.nodes.map((node) => [node.node_id, node]));
  return pictureNodesOf(graphs).flatMap((node) => {
    const { runs, comp } = measured.get(node.nodeId) ?? {};
    return runs === "on_its_own" || runs === "inside_the_runs_of_others" ? [] : [{ ...node, compName: comp ?? null }];
  });
}

/** Whether `selection` is `node`. */
function isSelected({ comp, name, level }: PictureNode, selection: StudioSelection | null): boolean {
  return selection?.kind === "node" && selection.comp === comp && selection.node === name && (selection.level ?? []).join() === level.join();
}

/** The one of `nodes` to begin with: the one selected in Studio, else one whose picture no other of them reads. */
export function pictureNodeToBeginWith<Node extends PictureNode>(nodes: readonly Node[], selection: StudioSelection | null): Node | null {
  return nodes.find((node) => isSelected(node, selection)) ?? nodes.find(({ feedsAnother }) => !feedsAnother) ?? nodes[0] ?? null;
}
