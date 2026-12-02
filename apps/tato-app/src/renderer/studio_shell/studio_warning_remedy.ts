// The actions that fix a warning, carried out through the backend from the warning's dialog and the Warnings panel alike.

import { describeBackendRejection } from "../backend/tatolab_backend";
import type { StudioWarningRemedy } from "../presentation/studio_warnings_presentation";
import { useTatolabWindowEnvironment } from "../setup_and_settings/tatolab_window_context";

/** Carries out a warning's remedy, telling `onRefused` the desktop's words when it refuses. */
export function useStudioWarningRemedy(onRefused: (because: string) => void): (remedy: StudioWarningRemedy) => void {
  const { backend } = useTatolabWindowEnvironment();
  return (remedy) => {
    switch (remedy) {
      case "open_where_tato_studio_camera_is_allowed":
        backend.openWhereTatoStudioCameraIsAllowed().catch((rejection: unknown) => onRefused(describeBackendRejection(rejection)));
        return;
    }
  };
}
