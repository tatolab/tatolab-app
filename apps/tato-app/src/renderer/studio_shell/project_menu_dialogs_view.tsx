import { compDisplayNameRefusal } from "../presentation/comp_menu_presentation";
import { NameFormDialog } from "./name_form_dialog_view";
import { ConfirmationDialog } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import type { CompMenuQuestion } from "./studio_window_model";

/** What the Stream menu's dialogs change through the runtime: a create or a rename resolves once it has and rejects in the runtime's words; a delete shows its own refusal. */
export interface CompEditsOfTheCompMenu {
  createComp(displayName: string): Promise<void>;
  renameComp(stream: string, displayName: string): Promise<void>;
  deleteComp(stream: string): void;
}

/** The Project menu's dialog for `question`: New project's name, Rename project's new name, or Delete project's confirmation naming the project. */
export function ProjectMenuDialogsView({
  question,
  compEdits,
  onClosed,
}: {
  question: CompMenuQuestion | null;
  compEdits: CompEditsOfTheCompMenu;
  onClosed: () => void;
}) {
  if (question?.kind === "name_a_new_comp") {
    return (
      <NameFormDialog
        dialogKind="new_comp"
        words={{ title: "New project", description: "Add an empty project to this project.", actionWords: "Create", pendingWords: "Creating…", refusalLead: "The project wasn't created:" }}
        startingName=""
        nameRefusal={compDisplayNameRefusal}
        nameTheThing={(displayName) => compEdits.createComp(displayName)}
        onClosed={onClosed}
      />
    );
  }
  if (question?.kind === "rename_comp") {
    return (
      <NameFormDialog
        key={question.stream}
        dialogKind="rename_comp"
        words={{ title: "Rename stream", description: "Choose a new name for this stream.", actionWords: "Rename", pendingWords: "Renaming…", refusalLead: "The stream wasn't renamed:" }}
        startingName={question.display_name}
        nameRefusal={compDisplayNameRefusal}
        nameTheThing={(displayName) => compEdits.renameComp(question.stream, displayName)}
        onClosed={onClosed}
      />
    );
  }
  return (
    <ConfirmationDialog
      isOpen={question?.kind === "delete_comp"}
      onOpenChange={(isOpen) => !isOpen && onClosed()}
      question={
        question?.kind === "delete_comp"
          ? {
              title: `Delete “${question.display_name}”?`,
              explanation: "This removes the comp and everything in its graph from the project. You can undo it with Edit › Undo.",
              confirmWords: "Delete",
            }
          : null
      }
      isDestructive
      onConfirmed={() => {
        if (question?.kind === "delete_comp") compEdits.deleteComp(question.stream);
        onClosed();
      }}
      confirmDataAttributes={{ "data-delete-project-action": "delete" }}
      data-delete-stream-dialog=""
    />
  );
}
