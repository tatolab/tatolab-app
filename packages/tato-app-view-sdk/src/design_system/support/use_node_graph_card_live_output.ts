import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NodeGraphTheOneCardSelectedContext } from "./node_graph_flow_elements";

/** How long the pointer rests on a card before it draws its live output, so a sweep across the graph opens no output on every card it crosses. */
export const NODE_GRAPH_CARD_LIVE_OUTPUT_SHOWN_AFTER_RESTING_MS = 300;

/** How long a card keeps drawing its live output once the pointer leaves it, so the pointer crossing its edge and back keeps the same output open. */
export const NODE_GRAPH_CARD_LIVE_OUTPUT_KEPT_AFTER_LEAVING_MS = 250;

/** Whether the pointer has rested on an element, and the pointer handlers that tell it the pointer rests on it or left. */
export type NodeGraphPointerRestedOn = {
  isRestedOn: boolean;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/**
 * Whether the pointer rests on an element of the canvas: from `NODE_GRAPH_CARD_LIVE_OUTPUT_SHOWN_AFTER_RESTING_MS` after it
 * enters until `NODE_GRAPH_CARD_LIVE_OUTPUT_KEPT_AFTER_LEAVING_MS` after it leaves, so a sweep across the graph rests on
 * nothing it crosses, and crossing the element's edge and back keeps it rested on.
 */
export function useNodeGraphPointerRestedOn(): NodeGraphPointerRestedOn {
  const [isRestedOn, setIsRestedOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTheTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stopTheTimer, [stopTheTimer]);
  const onPointerEnter = useCallback(() => {
    stopTheTimer();
    timer.current = setTimeout(() => setIsRestedOn(true), NODE_GRAPH_CARD_LIVE_OUTPUT_SHOWN_AFTER_RESTING_MS);
  }, [stopTheTimer]);
  const onPointerLeave = useCallback(() => {
    stopTheTimer();
    timer.current = setTimeout(() => setIsRestedOn(false), NODE_GRAPH_CARD_LIVE_OUTPUT_KEPT_AFTER_LEAVING_MS);
  }, [stopTheTimer]);
  return { isRestedOn, onPointerEnter, onPointerLeave };
}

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
