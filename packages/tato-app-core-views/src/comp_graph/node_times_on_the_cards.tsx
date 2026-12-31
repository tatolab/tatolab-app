import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useLivePerformance } from "../performance/live/live_performance_shown";
import { timeWords } from "../performance/live/live_words";
import { nodesOfTheMinute } from "../performance/live/nodes_of_the_minute";

const NO_TIMES: ReadonlyMap<string, string> = new Map();

/** The time of each node that is measured, in words, by the node's id. */
const NodeTimesContext = createContext<ReadonlyMap<string, string>>(NO_TIMES);

/** `children`, a graph whose cards read the times of the nodes of the project in `projectFolder` as they are measured; none are for `null`. */
export function WithTheNodeTimes({ connection, projectFolder, children }: { connection: TatoAppViewConnection; projectFolder: string | null; children: ReactNode }) {
  const live = useLivePerformance(connection, projectFolder, false);
  const times = useMemo(() => {
    if (projectFolder === null || live?.kind !== "measured") return NO_TIMES;
    // A comp placed twice runs each of its nodes twice; its card shows the one the Performance view opens on, the first.
    return new Map(nodesOfTheMinute(live.held).map(({ node, figures }) => [node.node_id, timeWords(figures.medianMs)] as const).reverse());
  }, [projectFolder, live]);
  return <NodeTimesContext value={times}>{children}</NodeTimesContext>;
}

/** The time of the node `nodeId` on its card; nothing for one that is not measured, as a subgraph. */
export function TimeOfTheNodeOnItsCard({ nodeId }: { nodeId: string }) {
  const words = useContext(NodeTimesContext).get(nodeId);
  if (words === undefined) return null;
  return (
    <span className="rounded-sm bg-studio-graph-tools px-1 font-mono text-xs text-fg-2 tabular-nums" title="The median time of a run in the last minute" data-comp-graph-node-time={nodeId}>
      {words}
    </span>
  );
}
