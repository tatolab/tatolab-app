import type { TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { useCallback, useEffect, useState } from "react";

/** What a Scene view shows beside the scene's objects, each `true` while shown; kept in the view's area. */
export interface ShownWithTheScene {
  readonly ground_grid: boolean;
  readonly rendered_picture: boolean;
}

function shownWithTheSceneIn(settings: ViewSettings): ShownWithTheScene {
  return { ground_grid: settings?.ground_grid !== false, rendered_picture: settings?.rendered_picture !== false };
}

/** What the area's settings say is shown, and what shows or hides one of them, at once and remembered. */
export function useWhatIsShownWithTheScene(connection: TatoAppViewConnection): [ShownWithTheScene, (change: Partial<ShownWithTheScene>) => void] {
  const settings = useViewReading(connection.watchSettings);
  const [shown, setShown] = useState(() => shownWithTheSceneIn(settings));
  useEffect(() => setShown(shownWithTheSceneIn(settings)), [settings]);
  const show = useCallback(
    (change: Partial<ShownWithTheScene>) => {
      const next = { ...shown, ...change };
      setShown(next);
      void connection.rememberSettings({ ...next });
    },
    [connection, shown],
  );
  return [shown, show];
}
