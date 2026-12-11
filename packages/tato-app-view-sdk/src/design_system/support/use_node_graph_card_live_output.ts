import { useContext, useSyncExternalStore } from "react";
import { NodeGraphTheOneCardSelectedContext } from "./node_graph_flow_elements";
import { useNodeGraphPointerRestedOn } from "./use_node_graph_pointer_rested_on";

/** What a card does to draw its live output: whether it draws it now, and the pointer handlers that tell it the pointer rests on it or left. */
export type NodeGraphCardLiveOutputShown = {
  isShown: boolean;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/**
 * Whether a card draws its node's live output: while the pointer has rested on it, and while it is the one card selected. With
 * several cards selected none draws it for being selected, since each output a card draws holds a read of its node open.
 */
export function useNodeGraphCardLiveOutputShown(nodeId: string): NodeGraphCardLiveOutputShown {
  const theOneCardSelected = useContext(NodeGraphTheOneCardSelectedContext);
  const isTheOneCardSelected = useSyncExternalStore(theOneCardSelected.watch, () => theOneCardSelected.current() === nodeId);
  const { isRestedOn, onPointerEnter, onPointerLeave } = useNodeGraphPointerRestedOn();
  return { isShown: isRestedOn || isTheOneCardSelected, onPointerEnter, onPointerLeave };
}
