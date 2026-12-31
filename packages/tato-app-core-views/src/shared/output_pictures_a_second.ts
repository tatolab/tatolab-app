// How many pictures a second an open project puts out now, read off its live performance: the runs in
// the last second of a node whose picture no other node reads.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useMemo } from "react";
import { useCompGraphs, type CompGraphsWatched } from "../performance/live/comp_graphs_watched";
import { useLivePerformance, type LivePerformanceShown } from "../performance/live/live_performance_shown";
import { nodesOfTheMinute } from "../performance/live/nodes_of_the_minute";
import { pictureNodesTimed } from "../performance/live/picture_nodes";

/** The pictures an output of a project finished in the last second. */
export interface OutputPicturesASecond {
  readonly picturesASecond: number;
  /** The node it is, where the project has more than one output; `null` for its only one. */
  readonly output: string | null;
}

/** What the first output of `graphs` finished in the last second `live` has; `null` where none is measured. */
export function picturesASecondOf(graphs: CompGraphsWatched, live: LivePerformanceShown | null): OutputPicturesASecond | null {
  if (live?.kind !== "measured") return null;
  const outputs = pictureNodesTimed(graphs, live).filter(({ feedsAnother }) => !feedsAnother);
  // Of a comp placed twice, whose nodes each run twice, the first is told of, as on the cards.
  const runsOf = new Map(nodesOfTheMinute(live.held).map(({ node, figures }) => [node.node_id, figures.runsASecond] as const).reverse());
  for (const { nodeId, name } of outputs) {
    const runs = runsOf.get(nodeId) ?? null;
    if (runs !== null) return { picturesASecond: runs, output: outputs.length === 1 ? null : name };
  }
  return null;
}

/** The pictures a second of the project in `projectFolder`, followed as it plays; `null` while none are measured. */
export function useOutputPicturesASecond(connection: Pick<TatoAppViewConnection, "watchLivePerformance" | "watchCompGraph">, listedComps: ListedCompsReading | null, projectFolder: string | null): OutputPicturesASecond | null {
  const live = useLivePerformance(connection, projectFolder, false);
  const graphs = useCompGraphs(connection, listedComps, projectFolder, "kept_up");
  return useMemo(() => picturesASecondOf(graphs, live), [graphs, live]);
}
