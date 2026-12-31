// The graphics card's passes of each node, read off the graphs of the project's comps, which say
// how long each took for whatever node runs any.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { fragmentOfTheNode, graphicsTimeOfTheNode, type CompGraphNode, type ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useMemo, useState } from "react";
import { compsOfTheProject } from "./measured_node_selected";

/** One pass the graphics card ran for a node, by the average over the last second it ran in. */
export interface GraphicsPassOfANode {
  readonly name: string;
  readonly averageMs: number;
}

/** The passes of each node that has any, by the node's id. */
export type GraphicsPassesByNode = ReadonlyMap<string, readonly GraphicsPassOfANode[]>;

const NO_PASSES: GraphicsPassesByNode = new Map();

/** The passes of each of `nodes` and of those in the subgraphs among them, the node's id with each. */
function passesIn(nodes: readonly CompGraphNode[]): readonly (readonly [string, readonly GraphicsPassOfANode[]])[] {
  return nodes.flatMap((node) => {
    const passes = graphicsTimeOfTheNode(node)?.passes.map(({ name, times }) => ({ name, averageMs: times.average_ms })) ?? [];
    return [...(passes.length === 0 ? [] : [[node.id, passes] as const]), ...passesIn(fragmentOfTheNode(node)?.nodes ?? [])];
  });
}

/** The graphics passes of each node of the project in `projectFolder`, read while `isWatching`, and as they were last read while it is not. */
export function useGraphicsPasses(connection: TatoAppViewConnection, listedComps: ListedCompsReading | null, projectFolder: string | null, isWatching: boolean): GraphicsPassesByNode {
  // The list of comps is read again with every edit, and most leave the project's comps as they are.
  const comps = useMemo(() => JSON.stringify(projectFolder === null ? [] : compsOfTheProject(listedComps, projectFolder)), [listedComps, projectFolder]);
  const [read, setRead] = useState<{ comps: string; byComp: ReadonlyMap<string, GraphicsPassesByNode> }>({ comps, byComp: new Map() });
  useEffect(() => {
    if (!isWatching) return;
    const watched: readonly string[] = JSON.parse(comps);
    const stopWatchingEach = watched.map((comp) =>
      connection.watchCompGraph(comp, (reading) => {
        if (reading.kind !== "read") return;
        const passes = new Map(passesIn(reading.graph.nodes));
        setRead((before) => ({ comps, byComp: new Map(before.comps === comps ? before.byComp : []).set(comp, passes) }));
      }),
    );
    return () => {
      for (const stopWatching of stopWatchingEach) stopWatching();
    };
  }, [connection, comps, isWatching]);
  return useMemo(() => (read.comps === comps ? new Map([...read.byComp.values()].flatMap((ofAComp) => [...ofAComp])) : NO_PASSES), [read, comps]);
}
