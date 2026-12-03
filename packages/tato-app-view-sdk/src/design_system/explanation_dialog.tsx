import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { ActionButton } from "./action_button";
import { RefusalLine } from "./refusal_line";
import type { ControlDataAttributes } from "./support/control_data_attributes";

/** The one action a dialog that explains something offers: its words, or why it cannot act now, and what pressing it does. */
export interface ExplanationDialogAction {
  words: string;
  /** Why it cannot act now, read in its tooltip; `null` while it can. */
  disabledReason: string | null;
  /** What it does, said beside it while the pointer rests on it, as its shortcut. */
  tooltip?: string;
  onPressed: () => void;
  dataAttributes?: ControlDataAttributes;
}

/**
 * Explains one thing in plain words and offers the action that goes with it: a title with an optional icon and a quiet tag such as
 * "Experimental", a picture of where the thing stands now, the explanation's paragraphs, why the last action was refused, and a Close
 * button beside the action. The dialog stays open after the action, so the picture shows what it did.
 */
export function ExplanationDialog({
  isOpen,
  onOpenChange,
  title,
  icon,
  tag = null,
  picture,
  paragraphs,
  refusal = null,
  action,
  ...controlDataAttributes
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  /** Drawn before the title, in the title's colour. */
  icon?: ReactNode;
  /** A word or two beside the title, in a quiet outline, as "Experimental"; `null` for none. */
  tag?: string | null;
  /** Where the thing stands now, drawn over the explanation. */
  picture: ReactNode;
  paragraphs: readonly string[];
  /** Why the last action was refused, led by `lead`; `null` while nothing was. */
  refusal?: { lead: string; words: string } | null;
  action: ExplanationDialogAction;
} & ControlDataAttributes) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-md" {...controlDataAttributes}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg leading-5 font-semibold">
            {icon}
            {title}
            {tag !== null && <span className="rounded-[3px] border border-line px-1.5 py-px text-2xs font-normal text-fg-2">{tag}</span>}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-2 py-2">{picture}</div>
        <DialogDescription render={<div />} className="flex flex-col gap-2 text-sm text-fg-2">
          {paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </DialogDescription>
        {refusal !== null && (
          <div data-explanation-dialog-refusal="">
            <RefusalLine lead={refusal.lead} words={refusal.words} />
          </div>
        )}
        <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0">
          <ActionButton onPressed={() => onOpenChange(false)}>Close</ActionButton>
          <ActionButton appearance="primary" label={action.words} hasFocusOnOpen={action.disabledReason === null} tooltip={action.tooltip} disabledReason={action.disabledReason} onPressed={action.onPressed} {...(action.dataAttributes ?? {})}>
            {action.words}
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
