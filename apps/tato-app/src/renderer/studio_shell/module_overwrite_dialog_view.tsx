import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { FormDialog, FormDialogFooter } from "@tatolab/tato-app-view-sdk/design_system/form_dialog";

/** What an Update of a module edited since its copy waits on: the module's title, and each file of its folder edited since, by its path inside the folder. */
export interface ModuleUpdateWaitingOnTheOverwrite {
  title: string;
  edited_files: readonly string[];
}

/**
 * The dialog an Update of a module edited since its copy waits on while `waiting` names one, listing the files edited since: Keep my edits leaves the module as it
 * is, and Overwrite updates it over them. `description` says where the update copies from.
 */
export function ModuleOverwriteDialog({
  dialogKind,
  waiting,
  description,
  onKeepTheEdits,
  onOverwrite,
}: {
  /** The dialog's `data-module-overwrite-dialog`, as `module_manager`. */
  dialogKind: string;
  waiting: ModuleUpdateWaitingOnTheOverwrite | null;
  description: string;
  onKeepTheEdits: () => void;
  onOverwrite: () => void;
}) {
  return (
    <FormDialog
      isOpen={waiting !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onKeepTheEdits();
      }}
      title={waiting === null ? "" : `Update ${waiting.title}`}
      description={description}
      footer={
        waiting !== null && (
          <FormDialogFooter>
            <ActionButton className="ml-auto" hasFocusOnOpen onPressed={onKeepTheEdits} data-module-overwrite-keep-my-edits="">
              Keep my edits
            </ActionButton>
            <ActionButton appearance="destructive" onPressed={onOverwrite} data-module-overwrite-confirm="">
              Overwrite
            </ActionButton>
          </FormDialogFooter>
        )
      }
      data-module-overwrite-dialog={dialogKind}
    >
      {waiting !== null && (
        <ul className="flex flex-col gap-0.5 px-6 py-4 font-mono text-xs text-fg-2">
          {waiting.edited_files.map((editedFile) => (
            <li key={editedFile}>{editedFile}</li>
          ))}
        </ul>
      )}
    </FormDialog>
  );
}
