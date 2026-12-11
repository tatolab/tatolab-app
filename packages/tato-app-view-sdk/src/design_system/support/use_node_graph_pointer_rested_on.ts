import { useCallback, useEffect, useRef, useState } from "react";

/** How long the pointer rests on a card or a link before it counts as resting there, so a sweep across the graph opens no live read on everything it crosses. */
export const NODE_GRAPH_POINTER_RESTS_AFTER_MS = 300;

/** How long the pointer still counts as resting on a card or a link once it leaves, so crossing its edge and back keeps the same live read open. */
export const NODE_GRAPH_POINTER_REST_KEPT_AFTER_LEAVING_MS = 250;

/** Whether the pointer has rested on an element, and the pointer handlers that tell it the pointer rests on it or left. */
export type NodeGraphPointerRestedOn = {
  isRestedOn: boolean;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/**
 * Whether the pointer rests on an element of the canvas: from `NODE_GRAPH_POINTER_RESTS_AFTER_MS` after it
 * enters until `NODE_GRAPH_POINTER_REST_KEPT_AFTER_LEAVING_MS` after it leaves, so a sweep across the graph rests on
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
    timer.current = setTimeout(() => setIsRestedOn(true), NODE_GRAPH_POINTER_RESTS_AFTER_MS);
  }, [stopTheTimer]);
  const onPointerLeave = useCallback(() => {
    stopTheTimer();
    timer.current = setTimeout(() => setIsRestedOn(false), NODE_GRAPH_POINTER_REST_KEPT_AFTER_LEAVING_MS);
  }, [stopTheTimer]);
  return { isRestedOn, onPointerEnter, onPointerLeave };
}
