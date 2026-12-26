import type { NodeGraphCanvasEditAnswer } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { useCallback, useRef, useState } from "react";
import type { SuggestedGraphEditToSend } from "./comp_graph_edit_sending";

/** The view's surface the person was editing, the graph's canvas or the outliner's tree, which takes the focus back once the fix applies and what offered it is gone. */
const THE_VIEWS_EDITING_SURFACE = "[data-node-graph-editable], [role='tree'] [tabindex='0']";

/** Takes the edit a refusal suggests through `sendTheSuggestedEdit`, one at a time, saying whether one is being applied, and gives the focus back to what the person was editing once it applies. */
export function useTakingTheSuggestedEdit(sendTheSuggestedEdit: (suggested: SuggestedGraphEditToSend) => Promise<NodeGraphCanvasEditAnswer>): {
  isTheFixBeingApplied: boolean;
  takeTheFix: (suggested: SuggestedGraphEditToSend) => void;
} {
  const [isTheFixBeingApplied, setIsTheFixBeingApplied] = useState(false);
  const isSending = useRef(false);
  const takeTheFix = useCallback(
    (suggested: SuggestedGraphEditToSend) => {
      if (isSending.current) return;
      isSending.current = true;
      setIsTheFixBeingApplied(true);
      void sendTheSuggestedEdit(suggested)
        .then((answer) => {
          if (answer === "applied") document.querySelector<HTMLElement>(THE_VIEWS_EDITING_SURFACE)?.focus();
        })
        .finally(() => {
          isSending.current = false;
          setIsTheFixBeingApplied(false);
        });
    },
    [sendTheSuggestedEdit],
  );
  return { isTheFixBeingApplied, takeTheFix };
}
