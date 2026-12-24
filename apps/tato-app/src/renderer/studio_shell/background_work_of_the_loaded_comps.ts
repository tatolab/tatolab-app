// The background work every node of every loaded comp reports, read from the comps' graphs, whichever
// of them the window shows.

import { useEffect, useState } from "react";
import { jsonTextOf, type ListedComp } from "@tatolab/tato-app-view-sdk/studio_readings";
import { backgroundWorkReportedIn, type BackgroundWorkOfANode } from "../presentation/studio_activity_presentation";
import { doesTheRuntimePushTheChangesOf } from "../view_host/comp_graph_readings";
import type { StudioViewHostServices } from "../view_host/studio_view_contract";

/** Joins comp ids, which hold no line break, into one value an effect can compare. */
const BETWEEN_COMP_IDS = "\n";

/** The background work the nodes of the comps `listedComps` lists loaded report; the same array until any of it changes. */
export function useBackgroundWorkOfTheLoadedComps(viewHostServices: Pick<StudioViewHostServices, "watchCompGraph">, listedComps: readonly ListedComp[] | null): readonly BackgroundWorkOfANode[] {
  const [backgroundWork, setBackgroundWork] = useState<readonly BackgroundWorkOfANode[]>([]);
  const loadedComps = (listedComps ?? [])
    .filter(doesTheRuntimePushTheChangesOf)
    .map((listedComp) => listedComp.comp)
    .join(BETWEEN_COMP_IDS);
  useEffect(() => {
    const workByComp = new Map<string, BackgroundWorkOfANode[]>();
    const keepOnlyAChange = () => {
      const workNow = [...workByComp.values()].flat();
      setBackgroundWork((workBefore) => (jsonTextOf(workNow) === jsonTextOf(workBefore) ? workBefore : workNow));
    };
    const stopsWatching = loadedComps
      .split(BETWEEN_COMP_IDS)
      .filter((comp) => comp !== "")
      .map((comp) =>
        viewHostServices.watchCompGraph(comp, (reading) => {
          if (reading.kind !== "read") return;
          workByComp.set(comp, backgroundWorkReportedIn(comp, reading.graph));
          keepOnlyAChange();
        }),
      );
    keepOnlyAChange();
    return () => {
      for (const stopWatching of stopsWatching) stopWatching();
    };
  }, [viewHostServices, loadedComps]);
  return backgroundWork;
}
