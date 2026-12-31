import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { EdgeChange, NodeChange } from "@xyflow/react";
import type { NodeGraphCanvasNode } from "./node_graph_canvas_contract";
import type { NodeGraphFlowNode, NodeGraphLinkFlowEdge } from "./node_graph_flow_elements";
import type { NodeGraphCanvasSelection } from "./use_node_graph_box_selection";

/** Whether `selectedIds` holds exactly the nodes of `nodeIds`, in any order. */
function holdsTheSameNodes(selectedIds: ReadonlySet<string>, nodeIds: readonly string[]): boolean {
  return selectedIds.size === nodeIds.length && nodeIds.every((nodeId) => selectedIds.has(nodeId));
}

/** Whether `selectedBefore` and `selectedAfter` hold the same ids. */
function holdsTheSameIds(selectedBefore: ReadonlySet<string>, selectedAfter: ReadonlySet<string>): boolean {
  return selectedBefore.size === selectedAfter.size && [...selectedAfter].every((id) => selectedBefore.has(id));
}

/** What is selected on the canvas, its cards, notes and links, kept to the cards the caller selects and to the cards in the graph; the cards' changes reach `tellTheCaller`, the one picked last at the end, and a link selected alone reaches `onLinkSelected`. */
export function useNodeGraphSelection(selectedNodeIds: readonly string[], nodeById: ReadonlyMap<string, NodeGraphCanvasNode>, tellTheCaller: (nodeIds: readonly string[]) => void, selectedLinkId: string | null, onLinkSelected: ((linkId: string) => void) | null) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set(selectedNodeIds));
  const [selectedNoteIds, setSelectedNoteIds] = useState<ReadonlySet<string>>(new Set());
  const [selectedLinkIds, setSelectedLinkIds] = useState<ReadonlySet<string>>(new Set(selectedLinkId === null ? [] : [selectedLinkId]));

  /** The cards the caller was told of and has not yet given back, the oldest first: it can answer after more were selected. */
  const cardsToldOf = useRef<readonly (readonly string[])[]>([]);
  const onNodesSelected = useCallback(
    (nodeIds: readonly string[]) => {
      cardsToldOf.current = [...cardsToldOf.current, nodeIds];
      tellTheCaller(nodeIds);
    },
    [tellTheCaller],
  );

  /** The link the caller was last told is selected alone, or last selected itself. */
  const linkTheCallerHas = useRef(selectedLinkId);
  useEffect(() => {
    const linkItHad = linkTheCallerHas.current;
    if (linkItHad === selectedLinkId) return;
    linkTheCallerHas.current = selectedLinkId;
    if (selectedLinkId !== null) {
      setSelectedLinkIds(new Set([selectedLinkId]));
      setSelectedNoteIds(new Set());
    } else setSelectedLinkIds((selectedBefore) => (linkItHad !== null && selectedBefore.size === 1 && selectedBefore.has(linkItHad) ? new Set() : selectedBefore));
  }, [selectedLinkId]);
  const linkSelectedAlone = selectedLinkIds.size === 1 && selectedIds.size === 0 && selectedNoteIds.size === 0 ? ([...selectedLinkIds][0] ?? null) : null;
  const tellOfTheLinkSelectedAlone = useEffectEvent(() => {
    if (onLinkSelected === null || linkTheCallerHas.current === linkSelectedAlone) return;
    linkTheCallerHas.current = linkSelectedAlone;
    if (linkSelectedAlone !== null) onLinkSelected(linkSelectedAlone);
    else if (selectedIds.size === 0) onNodesSelected([]);
  });
  useEffect(() => tellOfTheLinkSelectedAlone(), [linkSelectedAlone]);

  // A box can step more than once between two renders, so it is compared with the cards it selected last, not the render's.
  const cardIdsSelectedLast = useRef(selectedIds);
  cardIdsSelectedLast.current = selectedIds;
  const takeUpTheCardsOfTheCaller = useEffectEvent(() => {
    if (holdsTheSameNodes(cardIdsSelectedLast.current, selectedNodeIds)) {
      cardsToldOf.current = [];
      return;
    }
    const givenBack = cardsToldOf.current.findIndex((nodeIds) => holdsTheSameNodes(new Set(nodeIds), selectedNodeIds));
    cardsToldOf.current = cardsToldOf.current.slice(givenBack + 1);
    if (givenBack !== -1 && cardsToldOf.current.length > 0) return;
    cardsToldOf.current = [];
    setSelectedIds(new Set(selectedNodeIds));
    // What was selected with the cards goes with them: a link left alone would be told of as if it were picked.
    setSelectedLinkIds(new Set(selectedLinkId === null ? [] : [selectedLinkId]));
    setSelectedNoteIds(new Set());
  });
  useEffect(() => takeUpTheCardsOfTheCaller(), [selectedNodeIds]);
  useEffect(() => {
    setSelectedIds((selectedBefore) => {
      const stillInTheGraph = [...selectedBefore].filter((nodeId) => nodeById.has(nodeId));
      return stillInTheGraph.length === selectedBefore.size ? selectedBefore : new Set(stillInTheGraph);
    });
  }, [nodeById]);

  const followTheSelectionChanges = useCallback(
    (changes: NodeChange<NodeGraphFlowNode>[]) => {
      const noteSelectionChanges = changes.flatMap((change) => (change.type === "select" && change.id.startsWith("note:") ? [change] : []));
      if (noteSelectionChanges.length > 0) {
        setSelectedNoteIds((selectedBefore) => {
          const selectedAfter = new Set(selectedBefore);
          for (const change of noteSelectionChanges) {
            if (change.selected) selectedAfter.add(change.id.slice("note:".length));
            else selectedAfter.delete(change.id.slice("note:".length));
          }
          return selectedAfter;
        });
      }
      const selectionChanges = changes.flatMap((change) => (change.type === "select" && nodeById.has(change.id) ? [change] : []));
      if (selectionChanges.length > 0) {
        const selectedAfter = new Set(selectedIds);
        for (const change of selectionChanges) {
          if (change.selected) selectedAfter.add(change.id);
          else selectedAfter.delete(change.id);
        }
        if (holdsTheSameNodes(selectedIds, [...selectedAfter])) return;
        setSelectedIds(selectedAfter);
        const clickedLast = [...selectionChanges].reverse().find((change) => change.selected)?.id ?? null;
        onNodesSelected(clickedLast === null ? [...selectedAfter] : [...[...selectedAfter].filter((nodeId) => nodeId !== clickedLast), clickedLast]);
      }
    },
    [onNodesSelected, nodeById, selectedIds],
  );

  const selectWhatTheBoxHolds = useCallback(
    ({ cardIds, noteIds, linkIds }: NodeGraphCanvasSelection) => {
      setSelectedNoteIds((selectedBefore) => (holdsTheSameIds(selectedBefore, noteIds) ? selectedBefore : noteIds));
      setSelectedLinkIds((selectedBefore) => (holdsTheSameIds(selectedBefore, linkIds) ? selectedBefore : linkIds));
      const cardIdsInTheGraph = [...cardIds].filter((nodeId) => nodeById.has(nodeId));
      if (holdsTheSameNodes(cardIdsSelectedLast.current, cardIdsInTheGraph)) return;
      const cardIdsSelected = new Set(cardIdsInTheGraph);
      cardIdsSelectedLast.current = cardIdsSelected;
      setSelectedIds(cardIdsSelected);
      onNodesSelected(cardIdsInTheGraph);
    },
    [nodeById, onNodesSelected],
  );

  const followTheLinkChanges = useCallback((changes: EdgeChange<NodeGraphLinkFlowEdge>[]) => {
    const selectionChanges = changes.flatMap((change) => (change.type === "select" ? [change] : []));
    if (selectionChanges.length === 0) return;
    setSelectedLinkIds((selectedBefore) => {
      const selectedAfter = new Set(selectedBefore);
      for (const change of selectionChanges) {
        if (change.selected) selectedAfter.add(change.id);
        else selectedAfter.delete(change.id);
      }
      return selectedAfter;
    });
  }, []);

  const selectNothing = useCallback(() => {
    linkTheCallerHas.current = null;
    onNodesSelected([]);
    setSelectedLinkIds(new Set());
    setSelectedNoteIds(new Set());
    setSelectedIds(new Set());
  }, [onNodesSelected]);
  const clearTheSelectionAfterADelete = useCallback(() => {
    setSelectedLinkIds(new Set());
    setSelectedNoteIds(new Set());
    if (selectedIds.size > 0) {
      setSelectedIds(new Set());
      onNodesSelected([]);
    }
  }, [selectedIds, onNodesSelected]);
  const selectTheRightClickedCard = useCallback(
    (nodeId: string) => {
      if (selectedIds.has(nodeId)) return;
      setSelectedIds(new Set([nodeId]));
      setSelectedLinkIds(new Set());
      setSelectedNoteIds(new Set());
      onNodesSelected([nodeId]);
    },
    [selectedIds, onNodesSelected],
  );
  const selectTheRightClickedNote = useCallback(
    (noteId: string) => {
      if (selectedNoteIds.has(noteId)) return;
      setSelectedNoteIds(new Set([noteId]));
      setSelectedLinkIds(new Set());
      if (selectedIds.size > 0) {
        setSelectedIds(new Set());
        onNodesSelected([]);
      }
    },
    [selectedIds, selectedNoteIds, onNodesSelected],
  );
  const selectTheRightClickedLink = useCallback(
    (linkId: string) => {
      if (selectedLinkIds.has(linkId)) return;
      setSelectedLinkIds(new Set([linkId]));
      setSelectedNoteIds(new Set());
      if (selectedIds.size > 0) {
        setSelectedIds(new Set());
        onNodesSelected([]);
      }
    },
    [selectedIds, selectedLinkIds, onNodesSelected],
  );

  return { selectedIds, selectedNoteIds, selectedLinkIds, followTheSelectionChanges, selectWhatTheBoxHolds, followTheLinkChanges, selectNothing, clearTheSelectionAfterADelete, selectTheRightClickedCard, selectTheRightClickedNote, selectTheRightClickedLink };
}
