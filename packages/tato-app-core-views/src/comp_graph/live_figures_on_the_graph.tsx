import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { NodeGraphLinksMarked } from "@tatolab/tato-app-view-sdk/design_system/node_graph_links_marked";
import type { NodeGraphLinkMark } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useLivePerformance } from "../performance/live/live_performance_shown";
import { timeWords } from "../performance/live/live_words";
import { nodesOfTheMinute } from "../performance/live/nodes_of_the_minute";
import { measuredWiresOfEachLink } from "../performance/live/places_on_the_graphs";
import { wiresOfTheMinute } from "../performance/live/wires_of_the_minute";
import { countWords } from "../performance/timeline/recorded_words";
import { linkIdAsTheCanvasKeysIt } from "../shared/comp_graph_edits";

const NO_TIMES: ReadonlyMap<string, string> = new Map();
const NO_MARKS: ReadonlyMap<string, NodeGraphLinkMark> = new Map();

/** The time of each node that is measured, in words, by the node's id. */
const NodeTimesContext = createContext<ReadonlyMap<string, string>>(NO_TIMES);

/** The graph a canvas draws: `level`, by the ids of the subgraphs it is inside of, of the comp `comp`. */
interface GraphOnTheCanvas {
  readonly comp: CompGraph;
  readonly level: readonly string[];
}

/** How many messages each link of `graph` dropped in the last minute, for each that dropped any, by the id the canvas has it by. */
export function dropsOfEachLink({ comp, level }: GraphOnTheCanvas, held: LivePerformanceHeld): readonly (readonly [string, number])[] {
  const wiresThatDropped = wiresOfTheMinute(held).filter(({ figures }) => figures !== null && figures.droppedInTheMinute > 0);
  return measuredWiresOfEachLink(comp, level, wiresThatDropped).map(({ link, wires }) => [linkIdAsTheCanvasKeysIt(link), wires.reduce((sum, { figures }) => sum + (figures?.droppedInTheMinute ?? 0), 0)]);
}

function markOfDrops(dropped: number): NodeGraphLinkMark {
  const count = countWords(dropped);
  return { words: `${count} dropped`, description: `${count} ${dropped === 1 ? "message" : "messages"} dropped in the last minute` };
}

/**
 * `children`, a canvas of `graph`, a comp's of the project in `projectFolder`: each link that dropped messages in the last minute says
 * how many, and each card, while `areTimesShown`, the time of its node, as the project is measured. Neither is for `null`.
 */
export function WithTheLiveFigures({ connection, projectFolder, graph, areTimesShown, children }: { connection: TatoAppViewConnection; projectFolder: string | null; graph: GraphOnTheCanvas | null; areTimesShown: boolean; children: ReactNode }) {
  const live = useLivePerformance(connection, projectFolder, false);
  const held = projectFolder !== null && live?.kind === "measured" ? live.held : null;
  const times = useMemo(() => {
    if (held === null || !areTimesShown) return NO_TIMES;
    // A comp placed twice runs each of its nodes twice; its card shows the one the Performance view opens on, the first.
    return new Map(nodesOfTheMinute(held).map(({ node, figures }) => [node.node_id, timeWords(figures.medianMs)] as const).reverse());
  }, [held, areTimesShown]);
  // Compared as text, so the links are drawn again only when a figure on them changes, and not each second.
  const drops = useMemo(() => JSON.stringify(held === null || graph === null ? [] : dropsOfEachLink(graph, held)), [held, graph]);
  const marks = useMemo(() => {
    const dropsRead: readonly (readonly [string, number])[] = JSON.parse(drops);
    return dropsRead.length === 0 ? NO_MARKS : new Map(dropsRead.map(([linkId, dropped]) => [linkId, markOfDrops(dropped)]));
  }, [drops]);
  return (
    <NodeTimesContext value={times}>
      <NodeGraphLinksMarked marks={marks}>{children}</NodeGraphLinksMarked>
    </NodeTimesContext>
  );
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
