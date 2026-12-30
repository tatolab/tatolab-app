import { PropertyRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { cn } from "cn";
import { FRAME_BUDGET_AT_60_FPS_MS, graphicsTimesShown, nodeTimingsShown, type NodeTimingShown } from "./node_timings_shown";

/** The 60 fps frame budget in words, as a marked row names what it went over. */
const FRAME_BUDGET_WORDS = `over ${FRAME_BUDGET_AT_60_FPS_MS.toFixed(1)} ms`;

/**
 * The timings the selected node reports while its project runs, such as Scene Render's whole frame, and how long the graphics card
 * took over its frame and each pass, as the runtime measures it for every node; each averaged over a second, the last for a timing and the last it ran in for the
 * graphics card, and read again each second. One longer than a frame at 60 fps is marked, and each draws a bar of its length against its section's longest, so
 * the pass that took a lost frame stands out. Nothing for a node with neither.
 */
export function NodeTimingsSection({ node }: { node: Pick<CompGraphNode, "name" | "components"> }) {
  return (
    <>
      <SectionOfTimings title="Timings" averagedOver="last second" timings={nodeTimingsShown(node)} data-properties-section="timings" />
      <SectionOfTimings title="Graphics time" averagedOver="last second it ran" timings={graphicsTimesShown(node)} data-properties-section="graphics-time" />
    </>
  );
}

function SectionOfTimings({ title, averagedOver, timings, "data-properties-section": section }: { title: string; averagedOver: string; timings: readonly NodeTimingShown[]; "data-properties-section": string }) {
  if (timings.length === 0) return null;
  return (
    <PropertySection title={title} aside={averagedOver} hasColumnRules data-properties-section={section}>
      {timings.map(({ name, words, isOverTheFrameBudget, shareOfTheLongest }, place) => (
        <PropertyRow key={`${place} ${name}`} label={name} data-properties-timing={name} data-properties-timing-over-the-frame-budget={isOverTheFrameBudget ? "" : undefined}>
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
