// What Studio says of each warning that holds: in the Warnings panel of the status bar, and in the dialog shown when it starts holding.

import type { StudioWarning } from "../../shared/tatolab_backend_contract";

/** The one action that fixes a warning, which the window carries out: opening where the person allows Tato Studio Camera. */
export type StudioWarningRemedy = "open_where_tato_studio_camera_is_allowed";

/** A warning's title, what it tells the person to do about it, and the action that does it, `null` when the person must do it themselves. */
export interface StudioWarningWords {
  title: string;
  explanation: string;
  remedy: { kind: StudioWarningRemedy; words: string } | null;
}

/** Where macOS lets the person allow Tato Studio Camera, as System Settings names it. */
const WHERE_TATO_STUDIO_CAMERA_IS_ALLOWED = "System Settings › General › Login Items & Extensions › Camera Extensions";

/** The words of `studioWarning`. */
export function presentStudioWarning(studioWarning: Pick<StudioWarning, "kind" | "detail">): StudioWarningWords {
  switch (studioWarning.kind) {
    case "viewer_frames_copied_on_x11":
      return {
        title: "Running on X11",
        explanation:
          "Tato Studio is running on X11. Viewer performance may be reduced. Log in with the “Ubuntu” session (Wayland) from the gear on the login screen for full-speed viewers.",
        remedy: null,
      };
    case "tato_studio_camera_waiting_for_approval":
      return {
        title: "Allow Tato Studio Camera",
        explanation: `Other apps can't see Tato Studio Camera until you turn it on in ${WHERE_TATO_STUDIO_CAMERA_IS_ALLOWED}.`,
        remedy: { kind: "open_where_tato_studio_camera_is_allowed", words: "Open System Settings" },
      };
    case "tato_studio_camera_not_running":
      return {
        title: "Tato Studio Camera didn't start",
        explanation: `macOS didn't start Tato Studio Camera, so other apps can't see it. Turn it off and on again in ${WHERE_TATO_STUDIO_CAMERA_IS_ALLOWED}.`,
        remedy: { kind: "open_where_tato_studio_camera_is_allowed", words: "Open System Settings" },
      };
    case "tato_studio_camera_waiting_for_restart":
      return {
        title: "Restart to finish setting up Tato Studio Camera",
        explanation: "macOS starts Tato Studio Camera after your Mac restarts. Until then, other apps can't see it.",
        remedy: null,
      };
    case "tato_studio_camera_refused":
      return {
        title: "Tato Studio Camera couldn't turn on",
        explanation: `${studioWarning.detail ?? "macOS refused to turn it on"}.`,
        remedy: null,
      };
  }
}

/** What a screen reader hears of the status bar's warnings button, as "1 warning". */
export function studioWarningsButtonWordsOf(studioWarnings: readonly StudioWarning[]): string {
  return studioWarnings.length === 1 ? "1 warning" : `${studioWarnings.length} warnings`;
}

/** The first warning whose dialog is still to be shown, or `null` when none is. */
export function studioWarningWhoseDialogIsDue(studioWarnings: readonly StudioWarning[]): StudioWarning | null {
  return studioWarnings.find((studioWarning) => studioWarning.first_open_dialog_due) ?? null;
}
