import type { ReactNode } from "react";
import type { NodeGraphLinkMark } from "./support/node_graph_canvas_contract";
import { NodeGraphLinkMarksContext } from "./support/node_graph_flow_elements";

/** `children`, a graph canvas whose links have the `marks`, by the link's id. It goes around the canvas, so marks that change draw only the links again. */
export function NodeGraphLinksMarked({ marks, children }: { marks: ReadonlyMap<string, NodeGraphLinkMark>; children: ReactNode }) {
  return <NodeGraphLinkMarksContext value={marks}>{children}</NodeGraphLinkMarksContext>;
}
