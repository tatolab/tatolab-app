// The project as it was before the newest change an agent made to the comp a Scene view shows, asked for once the person
// chooses Before and kept until the change is accepted or undone or the view closes, so going between the two waits only once.

import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { PendingChange, ProjectBeforeAChangeReading, ProjectTransactionsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useEffect, useState } from "react";
import { pendingChangesInTheComp } from "../comp_graph/comp_graph_pending_changes";

export type BeforeOrAfter = "before" | "after";

const watchNothing = (): StopWatching => () => undefined;

/** The newest pending change of the comp whose asset `compAsset` names, `null` while none waits, whether its scene is shown before it or after, and the project before it, `null` until the runtime has made it. */
export function useTheProjectBeforeTheNewestChange(
  connection: TatoAppViewConnection,
  projectFolder: string | null,
  compAsset: string | null,
): { change: PendingChange | null; beforeOrAfter: BeforeOrAfter; chooseBeforeOrAfter: (chosen: BeforeOrAfter) => void; before: ProjectBeforeAChangeReading | null } {
  const transactions = useViewReading(
    useCallback((listener: (reading: ProjectTransactionsReading) => void): StopWatching => (projectFolder === null ? watchNothing() : connection.watchProjectTransactions(projectFolder, listener)), [connection, projectFolder]),
  );
  const change = transactions?.kind === "read" ? (pendingChangesInTheComp(transactions.project_transactions.pending_changes, compAsset).at(-1) ?? null) : null;
  const changeId = change?.change ?? null;
  const [chosen, setChosen] = useState<BeforeOrAfter>("after");
  // The change Before was chosen for: another change, or none, is shown as the project is until Before is chosen again.
  const [askedFor, setAskedFor] = useState<string | null>(null);
  useEffect(() => {
    setChosen("after");
    setAskedFor(null);
  }, [changeId]);
  const isAsked = changeId !== null && askedFor === changeId;
  const before = useViewReading(
    useCallback(
      (listener: (reading: ProjectBeforeAChangeReading) => void): StopWatching =>
        !isAsked || projectFolder === null ? watchNothing() : connection.watchTheProjectBeforeAChange(projectFolder, changeId, listener, (because) => listener({ kind: "not_shown", because })),
      [connection, projectFolder, changeId, isAsked],
    ),
  );
  const chooseBeforeOrAfter = (choice: BeforeOrAfter) => {
    setChosen(choice);
    if (choice === "before") setAskedFor(changeId);
  };
  return { change, beforeOrAfter: isAsked ? chosen : "after", chooseBeforeOrAfter, before: isAsked ? before : null };
}
