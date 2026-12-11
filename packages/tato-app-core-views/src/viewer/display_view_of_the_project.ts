import { displayViewOfTheProjectIn, type ColorSpacesReading, type StopWatching, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { watchTheColorSpacesOfTheProject } from "@tatolab/tato-app-view-sdk/pin_services/runtime_listing_watched";
import type { ListedStreamsReading, PortViewerDisplayView } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo } from "react";

/** The folder of the project the runtime lists `stream` under, or `null` while it lists no such stream. */
export function projectFolderOfTheStream(listedStreams: ListedStreamsReading | null, stream: string): string | null {
  if (listedStreams?.kind !== "listed") return null;
  return listedStreams.streams.find((listed) => listed.stream === stream)?.location?.project_directory ?? null;
}

/** The display view the project at `projectFolder` shows a picture on unless a node names another, followed as its OpenColorIO setup changes; `null` while it is not listed, or for no project. */
export function useTheDisplayViewOfTheProject(connection: TatoAppViewConnection, projectFolder: string | null): PortViewerDisplayView | null {
  const watchTheColorSpaces = useCallback(
    (listener: (reading: ColorSpacesReading) => void): StopWatching => (projectFolder === null ? () => undefined : watchTheColorSpacesOfTheProject(connection, projectFolder, listener)),
    [connection, projectFolder],
  );
  const reading = useViewReading(watchTheColorSpaces);
  const displayView = reading?.kind === "listed" ? displayViewOfTheProjectIn(reading.listing) : null;
  const display = displayView?.display ?? null;
  const view = displayView?.view ?? null;
  return useMemo(() => (display === null || view === null ? null : { display, view }), [display, view]);
}
