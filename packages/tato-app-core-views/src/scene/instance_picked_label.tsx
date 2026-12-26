import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { copyPickedInTheView, copyPickedWords, copyPlaceWords, copySizeWords } from "./copy_picked";
import { isOnTheView, pointInTheView, type EditorViewReported } from "./editor_view_report";

/**
 * Beside the copy of the Instances node `node` last picked, where the editor view `reported` draws it, a label naming the node, which copy
 * it is, and its place and size; nothing while none is picked, once it has left, or while it is out of view.
 */
export function InstancePickedLabel({ node, reported }: { node: CompGraphNode; reported: EditorViewReported }) {
  const picked = copyPickedInTheView(reported, node);
  if (picked === null || picked === "left") return null;
  const at = pointInTheView(reported, picked.position);
  if (at === null || !isOnTheView(at, reported.width, reported.height)) return null;
  // The label stands on the side of the copy with more room, so it stays whole in the view.
  const isOnTheRight = at.x < reported.width / 2;
  const isBelow = at.y < reported.height / 2;
  return (
    <div
      role="status"
      className="pointer-events-none absolute flex max-w-[45%] flex-col rounded-md border border-line bg-raised px-2 py-1 text-xs text-fg shadow-md"
      style={{
        left: `${(at.x / reported.width) * 100}%`,
        top: `${(at.y / reported.height) * 100}%`,
        transform: `translate(${isOnTheRight ? "16px" : "calc(-100% - 16px)"}, ${isBelow ? "16px" : "calc(-100% - 16px)"})`,
      }}
      data-scene-instance-picked={picked.index}
    >
      <span className="truncate tabular-nums">{`${nodeTitle(node.name, node.type)} · ${copyPickedWords(node, picked)}`}</span>
      <span className="truncate font-mono text-fg-2 tabular-nums">{`at ${copyPlaceWords(picked)} · size ${copySizeWords(picked)}`}</span>
    </div>
  );
}
