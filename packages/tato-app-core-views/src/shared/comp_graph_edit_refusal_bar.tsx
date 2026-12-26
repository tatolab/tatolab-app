import type { NodeGraphCanvasEditAnswer } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { CompGraphEditRefusal, SuggestedGraphEditToSend } from "./comp_graph_edit_sending";
import { useTakingTheSuggestedEdit } from "./taking_the_suggested_edit";

/**
 * The bar across the top of a graph's view saying why its latest edit did not apply, in the runtime's words, with the edit the runtime suggested as one action,
 * which waits while the fix is being applied.
 */
export function CompGraphEditRefusalBar({
  refusal,
  sendTheSuggestedEdit,
}: {
  refusal: CompGraphEditRefusal | null;
  sendTheSuggestedEdit: (suggested: SuggestedGraphEditToSend) => Promise<NodeGraphCanvasEditAnswer>;
}) {
  const { isTheFixBeingApplied, takeTheFix } = useTakingTheSuggestedEdit(sendTheSuggestedEdit);
  if (refusal === null) return null;
  const { suggestedEdit } = refusal;
  return (
    <RefusalLine
      layout="bar"
      lead={refusal.lead}
      words={refusal.words}
      action={
        suggestedEdit === null ? undefined : (
          <ActionButton
            size="small"
            tooltip="Makes the edit the runtime suggests, as one step Undo takes back."
            disabledReason={isTheFixBeingApplied ? "Applying the fix…" : null}
            onPressed={() => takeTheFix(suggestedEdit)}
            data-suggested-graph-edit="take"
          >
            Apply the fix
          </ActionButton>
        )
      }
      data-comp-graph-edit-refusal={suggestedEdit === null ? "words_alone" : "with_a_suggested_edit"}
    />
  );
}
