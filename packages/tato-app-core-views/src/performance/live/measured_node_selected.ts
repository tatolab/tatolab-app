// A node measured as it runs, found in the graphs a person edits: the runtime names it by its id,
// and Studio selects it by its comp, the subgraphs it is inside of and its name.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { fragmentOfTheNode, type CompGraphNode, type CompGraphReading, type ListedCompsReading, type MeasuredNode, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { selectionOfTheNodes } from "../../shared/nodes_of_the_selection";

/** The subgraphs of `nodes` the node `nodeId` is inside of, by id from the outermost, and its name; `null` where it is not. */
function whereTheNodeIs(nodes: readonly CompGraphNode[], nodeId: string): { level: readonly string[]; name: string } | null {
  const here = nodes.find((node) => node.id === nodeId);
  if (here !== undefined) return { level: [], name: here.name };
  for (const subgraph of nodes) {
    const inside = whereTheNodeIs(fragmentOfTheNode(subgraph)?.nodes ?? [], nodeId);
    if (inside !== null) return { level: [subgraph.id, ...inside.level], name: inside.name };
  }
  return null;
}

/** `comp`'s graph as Studio reads it now; `null` where it does not. */
function graphReadOnce(connection: TatoAppViewConnection, comp: string): Promise<CompGraphReading | null> {
  return new Promise((answer) => {
    let stopWatching: (() => void) | null = null;
    const answered = (reading: CompGraphReading | null) => {
      answer(reading);
      // The first reading may come before the watch is handed back.
      queueMicrotask(() => stopWatching?.());
    };
    stopWatching = connection.watchCompGraph(comp, answered, () => answered(null));
  });
}

/** The comps of the project in `projectFolder`, as `listedComps` has them. */
export function compsOfTheProject(listedComps: ListedCompsReading | null, projectFolder: string): readonly string[] {
  if (listedComps?.kind !== "listed") return [];
  return listedComps.comps.filter(({ location }) => location?.project_directory === projectFolder).map(({ comp }) => comp);
}

/** What selects `node` in the project in `projectFolder`; `null` where no graph of a comp of it holds the node. */
export async function selectionOfAMeasuredNode(connection: TatoAppViewConnection, listedComps: ListedCompsReading | null, projectFolder: string, node: MeasuredNode): Promise<StudioSelection | null> {
  const comps = compsOfTheProject(listedComps, projectFolder);
  const graphs = await Promise.all(comps.map(async (comp) => ({ comp, reading: await graphReadOnce(connection, comp) })));
  for (const { comp, reading } of graphs) {
    const place = reading?.kind === "read" ? whereTheNodeIs(reading.graph.nodes, node.node_id) : null;
    if (place !== null) return selectionOfTheNodes(comp, [place.name], place.level);
  }
  return null;
}
