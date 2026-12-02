import { useState } from "react";
import { NoticeDialog } from "@tatolab/tato-app-view-sdk/design_system/notice_dialog";
import type { StudioWarning } from "../../shared/tatolab_backend_contract";
import { describeBackendRejection } from "../backend/tatolab_backend";
import { presentStudioWarning, studioWarningWhoseDialogIsDue } from "../presentation/studio_warnings_presentation";
import { useTatolabStatus, useTatolabWindowEnvironment } from "../setup_and_settings/tatolab_window_context";
import { useStudioWarningRemedy } from "./studio_warning_remedy";

/**
 * The dialog of a warning that holds, shown when it is due; acknowledging it in one window closes it in every window. A warning with a remedy offers
 * it as the dialog's primary button.
 */
export function StudioWarningDialogView({ onDismissRefused }: { onDismissRefused: (because: string) => void }) {
  const { backend } = useTatolabWindowEnvironment();
  const carryOutTheRemedy = useStudioWarningRemedy(onDismissRefused);
  const warningWhoseDialogIsDue = studioWarningWhoseDialogIsDue(useTatolabStatus().studio_warnings);
  const [kindAcknowledged, setKindAcknowledged] = useState<StudioWarning["kind"] | null>(null);
  const [warningInTheDialog, setWarningInTheDialog] = useState<StudioWarning | null>(null);
  const shownWarning = warningWhoseDialogIsDue !== null && warningWhoseDialogIsDue.kind !== kindAcknowledged ? warningWhoseDialogIsDue : null;
  if (shownWarning !== null && (shownWarning.kind !== warningInTheDialog?.kind || shownWarning.detail !== warningInTheDialog.detail)) setWarningInTheDialog(shownWarning);
  if (warningWhoseDialogIsDue === null && kindAcknowledged !== null) setKindAcknowledged(null);

  const acknowledge = () => {
    if (shownWarning === null) return;
    setKindAcknowledged(shownWarning.kind);
    backend.dismissTheStudioWarningDialog(shownWarning.kind).catch((rejection: unknown) => onDismissRefused(describeBackendRejection(rejection)));
  };

  const wordsInTheDialog = warningInTheDialog === null ? null : presentStudioWarning(warningInTheDialog);
  const remedy = wordsInTheDialog?.remedy ?? null;
  return (
    <NoticeDialog
      isOpen={shownWarning !== null}
      onAcknowledged={acknowledge}
      onClosedCompletely={() => setWarningInTheDialog(null)}
      notice={wordsInTheDialog === null ? null : { title: wordsInTheDialog.title, explanation: wordsInTheDialog.explanation, acknowledgeWords: remedy === null ? "OK" : "Not Now" }}
      remedy={remedy === null ? null : { words: remedy.words, onPressed: () => carryOutTheRemedy(remedy.kind) }}
      data-studio-warning-dialog={warningInTheDialog?.kind ?? undefined}
    />
  );
}
