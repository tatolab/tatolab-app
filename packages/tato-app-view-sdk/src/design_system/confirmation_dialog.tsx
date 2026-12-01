import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { ActionButton } from "./action_button";
import { PendingActionWords } from "./pending_action_words";
import { RefusalLine } from "./refusal_line";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/** The words of a question asked before an action: the question, what answering it does, the word of the button that answers yes, and of the one that answers no (Cancel when left out). */
export interface ConfirmationQuestion {
  title: string;
  explanation: string;
  confirmWords: string;
  dismissWords?: string;
}

/**
 * Asks before an action: the question and what it does, the button that answers no (which holds focus as it opens,
 * so Return never confirms by accident) and the button that does it. An action that takes a while keeps the dialog
 * open with `pendingWords` in its button's place, and one that was refused says why, with `otherAction` beside it.
 */
export function ConfirmationDialog({
  isOpen,
  onOpenChange,
  onClosedCompletely,
  question,
  isDestructive = false,
  onConfirmed,
  confirmDataAttributes = {},
  pendingWords = null,
  refusal = null,
  otherAction = null,
  ...controlDataAttributes
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Once it has finished closing, so its words stay through the closing animation. */
  onClosedCompletely?: () => void;
  /** `null` while there is nothing to ask. */
  question: ConfirmationQuestion | null;
  isDestructive?: boolean;
  onConfirmed: () => void;
  /** The confirm button's own `data-*` attributes. */
  confirmDataAttributes?: ControlDataAttributes;
  /** What stands in the confirm button's place while the action runs, as "Updating…"; the dialog then stays open. `null` while nothing runs. */
  pendingWords?: string | null;
  /** Why the action was refused, led by `lead`; `null` while nothing was. */
  refusal?: { lead: string; words: string } | null;
  /** A second way on, between the no button and the confirm button, as "Open anyway" after a refusal; `null` for none. */
  otherAction?: { words: string; onPressed: () => void; dataAttributes?: ControlDataAttributes } | null;
} & ControlDataAttributes) {
  const isPending = pendingWords !== null;
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isOpening) => (isOpening || !isPending) && onOpenChange(isOpening)}
      onOpenChangeComplete={(hasOpened) => {
        if (!hasOpened) onClosedCompletely?.();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-md" {...controlDataAttributes}>
        {question !== null && (
          <>
            <DialogHeader>
              <DialogTitle className="text-lg leading-5 font-semibold">{question.title}</DialogTitle>
              <DialogDescription className="text-sm text-fg-2">{question.explanation}</DialogDescription>
            </DialogHeader>
            {refusal !== null && (
              <div data-confirmation-dialog-refusal="">
                <RefusalLine lead={refusal.lead} words={refusal.words} />
              </div>
            )}
            <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0">
              <ActionButton hasFocusOnOpen {...(pendingWords === null ? {} : { label: question.dismissWords ?? "Cancel" })} disabledReason={pendingWords} onPressed={() => onOpenChange(false)}>
                {question.dismissWords ?? "Cancel"}
              </ActionButton>
              {otherAction !== null && !isPending && (
                <ActionButton onPressed={otherAction.onPressed} {...(otherAction.dataAttributes ?? {})}>
                  {otherAction.words}
                </ActionButton>
              )}
              {pendingWords !== null ? (
                <PendingActionWords words={pendingWords} />
              ) : (
                <ActionButton appearance={isDestructive ? "destructive" : "primary"} onPressed={onConfirmed} {...confirmDataAttributes}>
                  {question.confirmWords}
                </ActionButton>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
