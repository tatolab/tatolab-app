// The graphs of every comp of a project, read again as each changes.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { fragmentOfTheNode, type CompGraph, type ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useMemo, useState } from "react";
import { compsOfTheProject } from "./places_on_the_graphs";

/** The graph of each comp of a project, by the id Studio lists the comp under; `null` for one that can't be read. */
export type CompGraphsWatched = ReadonlyMap<string, CompGraph | null>;

/** Whether `graphs` has the graph of every comp of the project in `projectFolder`, or that it can't be read. */
export const isEveryGraphRead = (graphs: CompGraphsWatched, listedComps: ListedCompsReading | null, projectFolder: string): boolean => listedComps?.kind === "listed" && compsOfTheProject(listedComps, projectFolder).every((comp) => graphs.has(comp));

/** Each of `nodes`, and of those in the subgraphs among them, by its id. */
const nameOfEachOf = (nodes: CompGraph["nodes"]): readonly (readonly [string, string])[] => nodes.flatMap((node) => [[node.id, node.name] as const, ...nameOfEachOf(fragmentOfTheNode(node)?.nodes ?? [])]);

/** The name of every node of `graphs`, those in subgraphs among them, by its id. */
export const namesOfTheNodes = (graphs: CompGraphsWatched): ReadonlyMap<string, string> => new Map([...graphs.values()].flatMap((graph) => nameOfEachOf(graph?.nodes ?? [])));

const compsNamedIn = (comps: string): readonly string[] => JSON.parse(comps);

const NO_GRAPHS: CompGraphsWatched = new Map();

/** Whether the graphs are read again as each changes, only until each has been read, or not at all. */
export type WatchOfTheCompGraphs = "kept_up" | "read_once" | "left_as_read";

/** The graphs of the comps of the project in `projectFolder`, watched as `watch` says, and otherwise as they were last read. */
export function useCompGraphs(connection: Pick<TatoAppViewConnection, "watchCompGraph">, listedComps: ListedCompsReading | null, projectFolder: string | null, watch: WatchOfTheCompGraphs): CompGraphsWatched {
  // The list of comps is read again with every edit, and most leave the project's comps as they are.
  const comps = useMemo(() => JSON.stringify(projectFolder === null ? [] : compsOfTheProject(listedComps, projectFolder)), [listedComps, projectFolder]);
  const [read, setRead] = useState<{ comps: string; graphs: CompGraphsWatched }>({ comps, graphs: NO_GRAPHS });
  const isWatching = watch === "kept_up" || (watch === "read_once" && (read.comps !== comps || compsNamedIn(comps).some((comp) => !read.graphs.has(comp))));
  useEffect(() => {
    if (!isWatching) return;
    const watched = compsNamedIn(comps);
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
