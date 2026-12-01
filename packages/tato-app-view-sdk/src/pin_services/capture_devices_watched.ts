// The machine's capture devices, its audio inputs or its cameras, as a control watches them: listed
// through the runtime once the watch starts, and again each time the runtime lists streams after it
// did not, as once it has started, so a menu drawn while the runtime was down fills in.

import type { StopWatching, TatoAppViewConnection } from "../tato_app_view_connection.js";

/** What the watch asks of the frame's connection besides the listing itself. */
export type ListedStreamsWatchedBy = Pick<TatoAppViewConnection, "watchListedStreams">;

/** Hands `listener` each reading `listTheDevices` answers, the latest asked alone, until the watch stops. */
export function watchTheCaptureDevices<Reading>(connection: ListedStreamsWatchedBy, listTheDevices: () => Promise<Reading>, listener: (reading: Reading) => void): StopWatching {
  let isWatching = true;
  let listingsAsked = 0;
  const listThem = (): void => {
    listingsAsked += 1;
    const listing = listingsAsked;
    void listTheDevices().then((reading) => {
      if (isWatching && listing === listingsAsked) listener(reading);
    });
  };
  let wasTheRuntimeListingStreams: boolean | null = null;
  const stopWatchingTheStreams = connection.watchListedStreams((streamsReading) => {
    const isTheRuntimeListingStreams = streamsReading.kind === "listed";
    if (wasTheRuntimeListingStreams === false && isTheRuntimeListingStreams) listThem();
    wasTheRuntimeListingStreams = isTheRuntimeListingStreams;
  });
  listThem();
  return () => {
    isWatching = false;
    stopWatchingTheStreams();
  };
}
