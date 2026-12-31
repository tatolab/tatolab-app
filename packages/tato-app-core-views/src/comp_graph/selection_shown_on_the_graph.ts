// A selection another view asked to be shown on the graph: the subgraphs to step into for it, and the cards to bring into view.

import type { NodeGraphCanvasCardsToBringIntoView } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { CompGraph, StudioSelection, ViewOpenedOn } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useMemo, useRef, useState } from "react";
import { compGraphLevelAtTheSubgraphIds } from "../shared/comp_graph_levels";
import { levelOfTheSelection } from "../shared/nodes_of_the_selection";

/** Where a selection is on a comp's graph: the names of the subgraphs it is inside of, outermost first, and its cards by the names of their nodes. */
interface PlaceOnTheGraph {
  subgraph_names: readonly string[];
  node_names: readonly string[];
}

function namesOfTheNodesHeld(selection: StudioSelection): readonly string[] {
  switch (selection.kind) {
    case "node":
    case "node_contents_row":
      return [selection.node];
    case "nodes":
      return selection.nodes;
    case "wire":
      return [...new Set([selection.source.node, selection.target.node])];
    case "nothing":
    case "project":
    case "comp":
      return [];
  }
}

/** Where `selection` is on `graph`, the graph of its comp; `null` where the graph no longer holds all of it. */
function placeOnTheGraph(graph: CompGraph, selection: StudioSelection): PlaceOnTheGraph | null {
  const nodeNames = namesOfTheNodesHeld(selection);
  const level = compGraphLevelAtTheSubgraphIds(graph, levelOfTheSelection(selection));
  if (level === null || nodeNames.length === 0 || !nodeNames.every((name) => level.graph.nodes.some((node) => node.name === name))) return null;
  return { subgraph_names: level.subgraphs_stepped_through.map(({ name }) => name), node_names: nodeNames };
}

/**
 * The cards to bring into view for the selection the graph of `comp` was last opened on, once its subgraphs are stepped
 * into. Each opening is taken once: never the one in `openingBefore`, taken before this was drawn, and one is let go of
 * where something else is selected by now. `openingBefore` is `null` until it is known.
 */
export function useSelectionShownOnTheGraph({
  openedOn,
  openingBefore,
  comp,
  selection,
  graph,
  takeTheOpening,
  stepInside,
}: {
  openedOn: ViewOpenedOn;
  openingBefore: { readonly taken: string | null } | null;
  comp: string;
  selection: StudioSelection | null;
  graph: CompGraph | null;
  takeTheOpening: (openingId: string) => void;
  stepInside: (subgraphNames: readonly string[]) => void;
}): NodeGraphCanvasCardsToBringIntoView | null {
  const [asked, setAsked] = useState<{ ask: string; node_ids: readonly string[] } | null>(null);
  const takenLast = useRef<string | null>(null);
  const takenBefore = openingBefore?.taken ?? null;
  const isKnownWhatWasTaken = openingBefore !== null;
  useEffect(() => {
    if (openedOn?.kind !== "selection" || !isKnownWhatWasTaken || selection === null || graph === null) return;
    const { opening_id: openingId, selection: selectionToShow } = openedOn;
    if ("comp" in selectionToShow && selectionToShow.comp !== comp) return;
    if (takenLast.current === openingId || takenBefore === openingId) return;
    takenLast.current = openingId;
    takeTheOpening(openingId);
    const place = JSON.stringify(selection) === JSON.stringify(selectionToShow) ? placeOnTheGraph(graph, selectionToShow) : null;
    if (place === null) return;
    stepInside(place.subgraph_names);
    setAsked({ ask: openingId, node_ids: place.node_names });
  }, [openedOn, isKnownWhatWasTaken, takenBefore, selection, graph, comp, takeTheOpening, stepInside]);
  return useMemo(() => (asked === null ? null : { ...asked, onBrought: (ask) => setAsked((waiting) => (waiting?.ask === ask ? null : waiting)) }), [asked]);
}
