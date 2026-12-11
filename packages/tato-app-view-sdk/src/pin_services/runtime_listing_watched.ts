// A listing the runtime answers, as a control watches it: the machine's audio inputs or cameras, or
// the color spaces of a project's OpenColorIO setup. It is listed once the watch starts, and again
// each time the runtime lists streams after it did not, as once it has started, so a menu drawn while
// the runtime was down fills in; a listing that follows something else as well, such as the project's
// history, is listed again each time that moves too.

import { projectOcioChangesIn, type ColorSpacesReading } from "../studio_readings.js";
import type { StopWatching, TatoAppViewConnection } from "../tato_app_view_connection.js";

/** What the watch asks of the frame's connection besides the listing itself. */
export type ListedStreamsWatchedBy = Pick<TatoAppViewConnection, "watchListedStreams">;

/**
 * Hands `listener` each reading `list` answers, the latest asked alone, until the watch stops; `listAgainOn`, when given,
 * watches what else asks for the listing again, calling its `listAgain` each time.
 */
export function watchARuntimeListing<Reading>(
  connection: ListedStreamsWatchedBy,
  list: () => Promise<Reading>,
  listener: (reading: Reading) => void,
  listAgainOn?: (listAgain: () => void) => StopWatching,
): StopWatching {
  let isWatching = true;
  let listingsAsked = 0;
  const listIt = (): void => {
    if (!isWatching) return;
    listingsAsked += 1;
    const listing = listingsAsked;
    void list().then((reading) => {
      if (isWatching && listing === listingsAsked) listener(reading);
    });
  };
  let wasTheRuntimeListingStreams: boolean | null = null;
  const stopWatchingTheStreams = connection.watchListedStreams((streamsReading) => {
    const isTheRuntimeListingStreams = streamsReading.kind === "listed";
    if (wasTheRuntimeListingStreams === false && isTheRuntimeListingStreams) listIt();
    wasTheRuntimeListingStreams = isTheRuntimeListingStreams;
  });
  const stopWatchingTheOtherAsks = listAgainOn?.(listIt);
  listIt();
  return () => {
    isWatching = false;
    stopWatchingTheStreams();
    stopWatchingTheOtherAsks?.();
  };
}

/** What watching a project's color spaces asks of the frame's connection. */
export type ColorSpacesWatchedBy = Pick<TatoAppViewConnection, "watchListedStreams" | "watchProjectTransactions" | "listColorSpacesInTheProject">;

/**
 * Hands `listener` each listing of the color spaces of the project at `projectFolder`: listed once the watch starts, again as the
 * runtime starts listing streams, and again each time the project names another OpenColorIO setup, an undo or a redo of one
 * included, after the first reading of its history.
 */
export function watchTheColorSpacesOfTheProject(connection: ColorSpacesWatchedBy, projectFolder: string, listener: (reading: ColorSpacesReading) => void): StopWatching {
  const watchTheProjectsOcioChanges = (changed: () => void): StopWatching => {
    let changesSoFar: string | null = null;
    return connection.watchProjectTransactions(projectFolder, (reading) => {
      const changesNow = projectOcioChangesIn(reading);
      if (changesSoFar !== null && changesNow !== changesSoFar) changed();
      changesSoFar = changesNow;
    });
  };
  return watchARuntimeListing(connection, () => connection.listColorSpacesInTheProject(projectFolder), listener, watchTheProjectsOcioChanges);
}
