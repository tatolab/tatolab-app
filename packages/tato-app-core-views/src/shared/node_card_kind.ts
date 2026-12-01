// What kind a node is, as its card's header marks it: the Stream graph's cards and the Outliner's rows both read it here.

import type { NodeGraphCardKind } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { fragmentKindOfTheNode, fragmentOfTheNode, type StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";

/**
 * What kind of node `node` is: a subgraph by how it came to be, any other node by how the runtime says its code runs, with a
 * function's language; `unknown` where the runtime names no kind, as for a type nothing registers.
 */
export function cardKindOf(node: StreamGraphNode): NodeGraphCardKind {
  if (fragmentOfTheNode(node) !== null)
    return { look: fragmentKindOfTheNode(node) === "placed_stream" ? "placed_stream" : "subgraph" };
  switch (node.kind) {
    case "process":
    case "shader":
      return { look: node.kind };
    case "function":
      return { look: "function", language: node.language ?? null };
    case "fragment":
      return { look: "subgraph" };
    case undefined:
    case null:
      return { look: "unknown" };
  }
}
