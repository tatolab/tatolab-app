import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { PropertyRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useMemo } from "react";
import { useLivePerformance } from "../performance/live/live_performance_shown";
import { timeWords } from "../performance/live/live_words";
import { nodesOfTheMinute } from "../performance/live/nodes_of_the_minute";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import { PERFORMANCE_VIEW_TYPE_ID } from "../shared/performance_view_type";
import { useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";

/** What a run of `node`, in the subgraph of `comp` at `level`, takes as its project plays, as the Performance view has it, with a way to it there; nothing while the node is not measured. */
export function PerformanceSection({ connection, projectFolder, comp, level, node }: { connection: TatoAppViewConnection; projectFolder: string | null; comp: string; level: readonly string[]; node: Pick<CompGraphNode, "id" | "name"> }) {
  const live = useLivePerformance(connection, projectFolder, false);
  const nodes = useMemo(() => (live?.kind === "measured" ? nodesOfTheMinute(live.held) : []), [live]);
  const [refusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const figures = nodes.find(({ node: measured }) => measured.node_id === node.id)?.figures;
  const selection = selectionOfTheNodes(comp, [node.name], level);
  if (figures === undefined || selection === null) return null;
  const rows = [
    { label: "Time a run", meaning: "The median time of a run in the last minute", ms: figures.medianMs },
    { label: "Graphics a run", meaning: "The graphics card's time on a run in the last minute", ms: figures.graphicsMs },
  ];
  return (
    <PropertySection title="Performance" hasColumnRules data-properties-section="performance">
      {rows.map(({ label, meaning, ms }) => (
        <PropertyRow key={label} label={label} meaning={meaning} data-properties-performance={label}>
          {(fieldId) => (
            <output id={fieldId} aria-live="off" className="font-mono text-xs text-fg-2 tabular-nums">
              {timeWords(ms)}
            </output>
          )}
        </PropertyRow>
      ))}
      <ActionButton size="small" className="self-start" onPressed={() => showTheRefusalOf("It isn't shown:", connection.openView(PERFORMANCE_VIEW_TYPE_ID, { kind: "selection", selection }))} data-properties-open-in-performance="">
        Open in Performance
      </ActionButton>
      {refusal !== null && <RefusalLine layout="under_field" lead={refusal.lead} words={refusal.because} />}
    </PropertySection>
  );
}
