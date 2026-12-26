import { isOnTheView, pointInTheView, type EditorViewReported } from "./editor_view_report";
import type { Vector } from "./vectors";

/** Under the prim selected, at `pivot` in the editor view `reported`, what drives it, in the gizmo's place: a drag would only be driven back. */
export function DrivenByLabel({ reported, pivot, words }: { reported: EditorViewReported; pivot: Vector; words: string }) {
  const at = pointInTheView(reported, pivot);
  if (at === null || !isOnTheView(at, reported.width, reported.height)) return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute max-w-[45%] truncate rounded-md border border-line bg-raised px-2 py-1 text-xs text-fg shadow-md"
      style={{ left: `${(at.x / reported.width) * 100}%`, top: `${(at.y / reported.height) * 100}%`, transform: `translate(-50%, ${at.y < reported.height / 2 ? "28px" : "calc(-100% - 28px)"})` }}
      data-scene-driven-by=""
    >
      {words}
    </div>
  );
}
