// The past hour of the nodes and wires a view shows, read again as each ten seconds of it end.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { ProjectPastHourReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useRef, useState } from "react";

const READ_AGAIN_AFTER_MS = 10_000;

/** The past hour of a project as it was read, and the clock time then. */
export type PastHourShown = { readonly reading: ProjectPastHourReading; readonly readAtMs: number };

/** The past hour of the nodes of the ids `nodes` and the wires of the links `wires` of the project in `projectFolder`, read once while `isPaused`; what was read before stays until others are, and `null` is before the first. */
export function usePastHour(connection: TatoAppViewConnection, projectFolder: string, nodes: readonly string[], wires: readonly string[], isPaused: boolean): PastHourShown | null {
  const [shown, setShown] = useState<({ projectFolder: string } & PastHourShown) | null>(null);
  const asked = JSON.stringify([nodes, wires]);
  const readLast = useRef<string | null>(null);
  useEffect(() => {
    let isStillAsked = true;
    let waitsForTheNext: ReturnType<typeof setTimeout> | undefined;
    const [nodesAsked, wiresAsked]: [string[], string[]] = JSON.parse(asked);
    const what = `${projectFolder} ${asked}`;
    const readOnceMore = async () => {
      if (!document.hidden || readLast.current !== what) {
        const reading = await connection.readThePastHour(projectFolder, { nodes: nodesAsked, wires: wiresAsked });
        if (!isStillAsked) return;
        readLast.current = what;
        setShown({ projectFolder, reading, readAtMs: Date.now() });
      }
      if (!isPaused) waitsForTheNext = setTimeout(() => void readOnceMore(), READ_AGAIN_AFTER_MS);
    };
    // Pausing leaves what is shown as it is.
    if (!isPaused || readLast.current !== what) void readOnceMore();
    return () => {
      isStillAsked = false;
      clearTimeout(waitsForTheNext);
    };
  }, [connection, projectFolder, asked, isPaused]);
  return shown?.projectFolder === projectFolder ? shown : null;
}
