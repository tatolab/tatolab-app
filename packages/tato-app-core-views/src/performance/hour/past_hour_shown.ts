// The past hour of the nodes and wires a view shows, read again as each ten seconds of it end.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { ProjectPastHour } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useEffect, useRef, useState } from "react";

const READ_AGAIN_AFTER_MS = 10_000;

/** The past hour of a project as it was last read. */
export interface PastHourShown {
  /** What was read last and the clock time then, `null` until something was. */
  readonly lastRead: { readonly read: ProjectPastHour; readonly atMs: number } | null;
  /** Why the latest try read nothing, `null` where it did. */
  readonly notReadBecause: string | null;
}

/** The past hour of the nodes of the ids `nodes` and the wires of the links `wires` of the project in `projectFolder`, once read left as it is while `isPaused`; `null` before the first answer. */
export function usePastHour(connection: TatoAppViewConnection, projectFolder: string, nodes: readonly string[], wires: readonly string[], isPaused: boolean): PastHourShown | null {
  const [shown, setShown] = useState<({ projectFolder: string } & PastHourShown) | null>(null);
  const asked = JSON.stringify([nodes, wires]);
  const readLast = useRef<string | null>(null);
  useEffect(() => {
    const [nodesAsked, wiresAsked]: [string[], string[]] = JSON.parse(asked);
    if (nodesAsked.length + wiresAsked.length === 0) return;
    const what = JSON.stringify([projectFolder, asked]);
    let isStillAsked = true;
    let waitsForTheNext: ReturnType<typeof setTimeout> | undefined;
    const isAllRead = () => isPaused && readLast.current === what;
    const readOnceMore = async () => {
      if (!document.hidden || readLast.current !== what) {
        const reading = await connection.readThePastHour(projectFolder, { nodes: nodesAsked, wires: wiresAsked });
        if (!isStillAsked) return;
        if (reading.kind === "read") readLast.current = what;
        const readNow = reading.kind === "read" ? { lastRead: { read: reading.read, atMs: Date.now() }, notReadBecause: null } : null;
        const because = reading.kind === "read" ? null : reading.because;
        setShown((before) => ({ projectFolder, ...(readNow ?? { lastRead: before?.projectFolder === projectFolder ? before.lastRead : null, notReadBecause: because }) }));
      }
      if (!isAllRead()) waitsForTheNext = setTimeout(() => void readOnceMore(), READ_AGAIN_AFTER_MS);
    };
    if (!isAllRead()) void readOnceMore();
    return () => {
      isStillAsked = false;
      clearTimeout(waitsForTheNext);
    };
  }, [connection, projectFolder, asked, isPaused]);
  return shown?.projectFolder === projectFolder ? shown : null;
}
