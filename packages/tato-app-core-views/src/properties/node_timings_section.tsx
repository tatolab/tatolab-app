import { PropertyRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import type { StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { cn } from "cn";
import { FRAME_BUDGET_AT_60_FPS_MS, nodeTimingsShown } from "./node_timings_shown";

/** The 60 fps frame budget in words, as a marked row names what it went over. */
const FRAME_BUDGET_WORDS = `over ${FRAME_BUDGET_AT_60_FPS_MS.toFixed(1)} ms`;

/**
 * The timings the selected node reports while its stream runs, such as Scene Render's whole frame and each pass, each averaged over
 * the last second and read again each second; a timing longer than a frame at 60 fps is marked, and each draws a bar of its length
 * against the longest, so the pass that took a lost frame stands out. Nothing for a node that reports none.
 */
export function NodeTimingsSection({ node }: { node: Pick<StreamGraphNode, "name" | "components"> }) {
  const timings = nodeTimingsShown(node);
  if (timings.length === 0) return null;
  return (
    <PropertySection title="Timings" aside="last second" hasColumnRules data-properties-section="timings">
      {timings.map(({ name, words, isOverTheFrameBudget, shareOfTheLongest }) => (
        <PropertyRow key={name} label={name} data-properties-timing={name} data-properties-timing-over-the-frame-budget={isOverTheFrameBudget ? "" : undefined}>
          {() => (
            <span className={cn("flex w-full flex-col gap-1 font-mono text-xs tabular-nums", isOverTheFrameBudget ? "text-warn-text" : "text-fg-2")}>
              <span>{words}</span>
              {isOverTheFrameBudget && <span className="font-sans">{FRAME_BUDGET_WORDS}</span>}
              <span aria-hidden className="block h-0.5 w-full overflow-hidden bg-line-strong">
                <span data-properties-timing-share className={cn("block h-full", isOverTheFrameBudget ? "bg-warn-text" : "bg-fg-3")} style={{ width: `${(shareOfTheLongest * 100).toFixed(1)}%` }} />
              </span>
            </span>
          )}
        </PropertyRow>
      ))}
    </PropertySection>
  );
}
