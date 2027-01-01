// A listing the runtime answers, as a control watches it: the machine's audio inputs or cameras, or
// the color spaces of a project's OpenColorIO setup. It is listed once the watch starts, and again
// each time the runtime lists comps after it did not, as once it has started, so a menu drawn while
// the runtime was down fills in; a listing that follows something else as well, such as the project's
// history, is listed again each time that moves too.

import { transactionsHolding, type ColorSpacesReading } from "../studio_readings.js";
import type { StopWatching, TatoAppViewConnection } from "../tato_app_view_connection.js";

/** What the watch asks of the frame's connection besides the listing itself. */
export type ListedCompsWatchedBy = Pick<TatoAppViewConnection, "watchListedComps">;

/**
 * Hands `listener` each reading `list` answers, the latest asked alone, until the watch stops; `listAgainOn`, when given,
 * watches what else asks for the listing again, calling its `listAgain` each time.
 */
export function watchARuntimeListing<Reading>(
  connection: ListedCompsWatchedBy,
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
  let wasTheRuntimeListingProjects: boolean | null = null;
  const stopWatchingTheProjects = connection.watchListedComps((compsReading) => {
    const isTheRuntimeListingProjects = compsReading.kind === "listed";
    if (wasTheRuntimeListingProjects === false && isTheRuntimeListingProjects) listIt();
    wasTheRuntimeListingProjects = isTheRuntimeListingProjects;
  });
  const stopWatchingTheOtherAsks = listAgainOn?.(listIt);
  listIt();
  return () => {
    isWatching = false;
    stopWatchingTheProjects();
    stopWatchingTheOtherAsks?.();
  };
}

/**
 * Calls `changed` each time the history of the project at `projectFolder` gains a transaction holding an operation named
 * `operationName`, or an undo or a redo of one, after its first reading.
 */
export function watchTransactionsHolding(connection: Pick<TatoAppViewConnection, "watchProjectTransactions">, projectFolder: string, operationName: string, changed: () => void): StopWatching {
  let changesSoFar: string | null = null;
  return connection.watchProjectTransactions(projectFolder, (reading) => {
    const changesNow = transactionsHolding(reading, operationName);
    if (changesSoFar !== null && changesNow !== changesSoFar) changed();
    changesSoFar = changesNow;
  });
}

/** What watching a project's color spaces asks of the frame's connection. */
export type ColorSpacesWatchedBy = Pick<TatoAppViewConnection, "watchListedComps" | "watchProjectTransactions" | "listColorSpacesInTheProject">;

/**
 * Hands `listener` each listing of the color spaces of the project at `projectFolder`: listed once the watch starts, again as the
 * runtime starts listing comps, and again each time the project names another OpenColorIO setup, an undo or a redo of one
 * included, after the first reading of its history.
 */
export function watchTheColorSpacesOfTheProject(connection: ColorSpacesWatchedBy, projectFolder: string, listener: (reading: ColorSpacesReading) => void): StopWatching {
  return watchARuntimeListing(connection, () => connection.listColorSpacesInTheProject(projectFolder), listener, (listAgain) => watchTransactionsHolding(connection, projectFolder, "set_project_ocio", listAgain));
}
