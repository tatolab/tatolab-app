// A listing the runtime answers, as a control watches it: the machine's audio inputs or cameras, or
// the colour spaces of a project's OpenColorIO setup. It is listed once the watch starts, and again
// each time the runtime lists streams after it did not, as once it has started, so a menu drawn while
// the runtime was down fills in; a listing that follows something else as well, such as the project's
// history, is listed again each time that moves too.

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
