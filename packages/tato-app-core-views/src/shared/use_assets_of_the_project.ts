import { useCallback } from "react";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { ProjectAsset, ProjectAssetsReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** Stops nothing: with no project folder, or no need of them, there are no assets to watch. */
const NO_ASSETS_TO_WATCH: StopWatching = () => undefined;
const NO_ASSETS: readonly ProjectAsset[] = [];

/** The assets the runtime lists for the project in `projectFolder` while `areTheyNeeded`; none until the first listing arrives, while `projectFolder` is `null`, and while the runtime lists none. */
export function useAssetsOfTheProject(connection: Pick<TatoAppViewConnection, "watchProjectAssets">, projectFolder: string | null, areTheyNeeded: boolean): readonly ProjectAsset[] {
  const watchTheProjectsAssets = useCallback(
    (listener: (reading: ProjectAssetsReading) => void): StopWatching => (projectFolder === null || !areTheyNeeded ? NO_ASSETS_TO_WATCH : connection.watchProjectAssets(projectFolder, listener)),
    [connection, projectFolder, areTheyNeeded],
  );
  const reading = useViewReading(watchTheProjectsAssets);
  return reading?.kind === "listed" ? reading.listing.assets : NO_ASSETS;
}
