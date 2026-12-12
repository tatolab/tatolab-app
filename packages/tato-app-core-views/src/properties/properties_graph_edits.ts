// What Properties sends the runtime for each edit of the graph, and what it shows of a node's links. A
// value set on an input goes through the frame's store of input values, never from here.

import type { StreamGraph, StreamGraphAction, StreamGraphLink, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";

/** One end of a link of the node's port, at the node on its other side. */
export interface LinkedEndOfAPort {
  link: StreamGraphLink;
  node: StreamGraphNode;
  port: string;
}

/** The link ends joined to the node's `portName`: each output feeding an input, or each input an output feeds. */
export function linkedEndsOfThePort(graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode, direction: "input" | "output", portName: string): LinkedEndOfAPort[] {
  return graph.links.flatMap((link) => {
    const isThisPort = direction === "input" ? link.target.node === node.name && link.target.port === portName : link.source.node === node.name && link.source.port === portName;
    if (!isThisPort) return [];
    const otherName = direction === "input" ? link.source.node : link.target.node;
    const otherNode = graph.nodes.find((candidate) => candidate.name === otherName);
    return otherNode === undefined ? [] : [{ link, node: otherNode, port: direction === "input" ? link.source.port : link.target.port }];
  });
}

/** The edit that takes out the link from `drivenBy`, a node's output, into `node`'s input `input`. */
export function linkDrivingTheInputTakenOut(stream: string, drivenBy: { node: Pick<StreamGraphNode, "id">; port: string }, node: Pick<StreamGraphNode, "id">, input: string): StreamGraphAction[] {
  return [{ operation: "disconnect", comp: stream, source: { node: drivenBy.node.id, port: drivenBy.port }, target: { node: node.id, port: input } }];
}
