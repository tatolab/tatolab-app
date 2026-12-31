// The graphs of every comp of a project, read again as each changes.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { fragmentOfTheNode, type CompGraph, type ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useMemo, useState } from "react";
import { compsOfTheProject } from "./measured_node_selected";

/** The graph of each comp of a project, by the id Studio lists the comp under; `null` for one that can't be read. */
export type CompGraphsWatched = ReadonlyMap<string, CompGraph | null>;

/** Whether `graphs` has the graph of every comp of the project in `projectFolder`, or that it can't be read. */
export const isEveryGraphRead = (graphs: CompGraphsWatched, listedComps: ListedCompsReading | null, projectFolder: string): boolean => listedComps?.kind === "listed" && compsOfTheProject(listedComps, projectFolder).every((comp) => graphs.has(comp));

/** Each of `nodes`, and of those in the subgraphs among them, by its id. */
const nameOfEachOf = (nodes: CompGraph["nodes"]): readonly (readonly [string, string])[] => nodes.flatMap((node) => [[node.id, node.name] as const, ...nameOfEachOf(fragmentOfTheNode(node)?.nodes ?? [])]);

/** The name of every node of `graphs`, those in subgraphs among them, by its id. */
export const namesOfTheNodes = (graphs: CompGraphsWatched): ReadonlyMap<string, string> => new Map([...graphs.values()].flatMap((graph) => nameOfEachOf(graph?.nodes ?? [])));

const NO_GRAPHS: CompGraphsWatched = new Map();

/** The graphs of the comps of the project in `projectFolder`, read while `isWatching`, and as they were last read while it is not. */
export function useCompGraphs(connection: TatoAppViewConnection, listedComps: ListedCompsReading | null, projectFolder: string | null, isWatching: boolean): CompGraphsWatched {
  // The list of comps is read again with every edit, and most leave the project's comps as they are.
  const comps = useMemo(() => JSON.stringify(projectFolder === null ? [] : compsOfTheProject(listedComps, projectFolder)), [listedComps, projectFolder]);
  const [read, setRead] = useState<{ comps: string; graphs: CompGraphsWatched }>({ comps, graphs: NO_GRAPHS });
  useEffect(() => {
    if (!isWatching) return;
    const watched: readonly string[] = JSON.parse(comps);
    const stopWatchingEach = watched.map((comp) =>
      connection.watchCompGraph(comp, (reading) => {
        const graph = reading.kind === "read" ? reading.graph : null;
        setRead((before) => ({ comps, graphs: new Map(before.comps === comps ? before.graphs : NO_GRAPHS).set(comp, graph) }));
      }),
    );
    return () => {
      for (const stopWatching of stopWatchingEach) stopWatching();
    };
  }, [connection, comps, isWatching]);
  return read.comps === comps ? read.graphs : NO_GRAPHS;
}
