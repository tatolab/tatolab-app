import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { NodeGraphFigure } from "@tatolab/tato-app-view-sdk/design_system/node_graph_figure";
import { NodeGraphLinksMarked } from "@tatolab/tato-app-view-sdk/design_system/node_graph_links_marked";
import type { NodeGraphLinkMark } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useLivePerformance } from "../performance/live/live_performance_shown";
import { timeWords } from "../performance/live/live_words";
import { nodesOfTheMinute } from "../performance/live/nodes_of_the_minute";
import { linksAndTheirWires, type LinkAndItsWires } from "../performance/live/places_on_the_graphs";
import { hasNoWireDropped, wiresOfTheMinute } from "../performance/live/wires_of_the_minute";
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

/** How many messages each of `links` dropped in the last minute, for each that dropped any, by the id the canvas has it by. */
export function dropsOfEachLink(links: readonly LinkAndItsWires[], held: LivePerformanceHeld): readonly (readonly [string, number])[] {
  if (hasNoWireDropped(held)) return [];
  const wiresThatDropped = wiresOfTheMinute(held).flatMap(({ wire, figures }) => (figures !== null && figures.droppedInTheMinute > 0 ? [{ wire, dropped: figures.droppedInTheMinute }] : []));
  return links.flatMap(({ link, isDrawnByIt }) => {
    const dropped = wiresThatDropped.reduce((sum, each) => (isDrawnByIt(each.wire) ? sum + each.dropped : sum), 0);
    return dropped === 0 ? [] : [[linkIdAsTheCanvasKeysIt(link), dropped] as const];
  });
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
  const links = useMemo(() => (graph === null ? [] : linksAndTheirWires(graph.comp, graph.level)), [graph]);
  const marks = useMemo(() => {
    const drops = held === null ? [] : dropsOfEachLink(links, held);
    return drops.length === 0 ? NO_MARKS : new Map(drops.map(([linkId, dropped]) => [linkId, markOfDrops(dropped)]));
  }, [held, links]);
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
    <NodeGraphFigure title="The median time of a run in the last minute" data-comp-graph-node-time={nodeId}>
      {words}
    </NodeGraphFigure>
  );
}
