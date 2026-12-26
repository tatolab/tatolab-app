// Which copy of an Instances node the Scene view's latest pick landed on, as the Scene Render drawing it reports: its
// number among the node's copies, where it is and its size, each as the newest frame drew it.

import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { countWords, instancesReportedBy } from "../shared/instances_node";
import { editorViewReportedBy, type CopyReported, type EditorViewReported } from "./editor_view_report";

/** The copy of `node` picked in the editor view `reported`; "left" once the copy picked is gone, and `null` while the latest pick is on something else. */
export function copyPickedInTheView({ picked, nodes }: EditorViewReported, node: Pick<CompGraphNode, "name">): CopyReported | "left" | null {
  const path = picked?.path ?? null;
  if (path === null || picked?.copy === undefined) return null;
  return nodes.some((prim) => prim.is_its === "copies" && prim.node === node.name && (path === prim.path || path.startsWith(`${prim.path}/`))) ? picked.copy : null;
}

/** The copy of `node` picked in a Scene view of any Scene Render of `graph`, as `copyPickedInTheView` finds it. */
export function copyPickedOfTheNode(graph: Pick<CompGraph, "nodes">, node: Pick<CompGraphNode, "name">): CopyReported | "left" | null {
  for (const renderer of graph.nodes) {
    const reported = editorViewReportedBy(renderer);
    const picked = reported === null ? null : copyPickedInTheView(reported, node);
    if (picked !== null) return picked;
  }
  return null;
}

/** Which of `node`'s copies `copy` is, in words: "instance 212 of 478". */
export function copyPickedWords(node: Pick<CompGraphNode, "components">, copy: CopyReported): string {
  const count = instancesReportedBy(node)?.count;
  const number = countWords(copy.index + 1);
  // The node and the Scene Render report apart, so for a frame the copy may be past the count.
  return count === undefined || copy.index >= count ? `instance ${number}` : `instance ${number} of ${countWords(count)}`;
}

/** `length` to two places, with no trailing zeros and no minus on a zero. */
const lengthWords = (length: number): string => String(Number(length.toFixed(2)) || 0);

/** Where `copy` is, in the scene's units: "1.2, 0, -3.45". */
export function copyPlaceWords({ position }: CopyReported): string {
  return position.map(lengthWords).join(", ");
}

/** The size of `copy`: one number where it is the same along each axis, or three. */
export function copySizeWords({ size }: CopyReported): string {
  const [x, y, z] = size.map(lengthWords);
  return x === y && y === z ? `${x}` : `${x}, ${y}, ${z}`;
}
