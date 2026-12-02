// The warnings Studio shows while they hold, each with a dialog. Viewers copying their frames through the CPU, outside a Wayland session, shows its
// dialog once per machine. Tato Studio Camera waiting for the person, as the runtime describes it, shows its dialog each time it starts holding in a
// run of the app, since it stops a VirtualCameraSink until the person acts.

import type { StudioWarning, StudioWarningKind, TatoStudioCameraState } from "../shared/tatolab_backend_contract.js";
import type { ViewerImageFrameReading } from "./platform/viewer_image_frame_reading.js";
import type { HeldRememberedSetting } from "./remembered_setting_file.js";
import { succeeded, type Result } from "./result.js";

/** The warning Tato Studio Camera's state holds, with what its source said, or `null` when it needs nothing of the person. */
export function tatoStudioCameraWarningOf(tatoStudioCamera: TatoStudioCameraState | null): { kind: StudioWarningKind; detail: string | null } | null {
  switch (tatoStudioCamera?.state) {
    case "waiting_for_approval":
      return { kind: "tato_studio_camera_waiting_for_approval", detail: null };
    case "not_running":
      return { kind: "tato_studio_camera_not_running", detail: null };
    case "waiting_for_restart":
      return { kind: "tato_studio_camera_waiting_for_restart", detail: null };
    case "refused":
      return { kind: "tato_studio_camera_refused", detail: tatoStudioCamera.because };
    case "not_carried":
    case "turning_on":
    case "running":
    case undefined:
      return null;
  }
}

/** The warnings of this run of the app, and whether each one's dialog was shown. */
export class StudioWarningsOfThisRun {
  private tatoStudioCameraWarning: { kind: StudioWarningKind; detail: string | null } | null = null;
  private tatoStudioCameraDialogShown = false;

  constructor(
    private readonly viewerImageFrameReading: ViewerImageFrameReading,
    private readonly x11WarningDialogShown: HeldRememberedSetting<boolean>,
  ) {}

  /** Keep Tato Studio Camera's state as the runtime last described it, `null` while no runtime describes it; a warning that starts holding shows its dialog again. */
  keepTheTatoStudioCameraState(tatoStudioCamera: TatoStudioCameraState | null): void {
    const warning = tatoStudioCameraWarningOf(tatoStudioCamera);
    if (warning?.kind !== this.tatoStudioCameraWarning?.kind) this.tatoStudioCameraDialogShown = false;
    this.tatoStudioCameraWarning = warning;
  }

  /** Each warning that holds now, which every status carries. */
  warningsNow(): StudioWarning[] {
    const warnings: StudioWarning[] = [];
    if (this.viewerImageFrameReading === "cpu_read") {
      warnings.push({ kind: "viewer_frames_copied_on_x11", first_open_dialog_due: !this.x11WarningDialogShown.valueNow(), detail: null });
    }
    if (this.tatoStudioCameraWarning !== null) warnings.push({ ...this.tatoStudioCameraWarning, first_open_dialog_due: !this.tatoStudioCameraDialogShown });
    return warnings;
  }

  /** Remember that the dialog of `kind` was shown, so no window shows it again; refused when that could not be remembered, though no window shows it again until the app quits. */
  async rememberTheDialogWasShown(kind: StudioWarningKind): Promise<Result<void, string>> {
    switch (kind) {
      case "viewer_frames_copied_on_x11":
        return this.x11WarningDialogShown.setAndRemember(true);
      case "tato_studio_camera_waiting_for_approval":
      case "tato_studio_camera_not_running":
      case "tato_studio_camera_waiting_for_restart":
      case "tato_studio_camera_refused":
        if (this.tatoStudioCameraWarning?.kind === kind) this.tatoStudioCameraDialogShown = true;
        return succeeded(undefined);
    }
  }
}
