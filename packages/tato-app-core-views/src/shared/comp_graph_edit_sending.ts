// A gesture's graph actions sent to the runtime as one transaction under a key of its own, and what the runtime
// or Studio said refusing the latest one, with the edit the runtime suggested, which is sent as the runtime named it.

import { newGestureIdempotencyKey, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { NodeGraphCanvasEditAnswer, NodeGraphWireLetGo } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { GraphEditMode, JsonValue, ProjectGraphTransactionApplying, CompGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { suggestedGraphEditOf, type SuggestedGraphEdit } from "@tatolab/tato-app-view-sdk/suggested_graph_edit_of_a_refusal";
import { useCallback, useRef, useState } from "react";
import { compGraphActionsAtTheLevel } from "./comp_graph_edits";

/** The edit a refusal suggests, with the one key it is sent under however often it is taken, so it applies once. */
export interface SuggestedGraphEditToSend {
  edit: SuggestedGraphEdit;
  idempotencyKey: string;
}

/** Why the latest edit did not apply: the window's lead, then the refusal's own words, the edit the runtime suggested, `null` when it suggested none, and where the wire it drew was let go of on a pin, `null` for any other edit. */
export interface CompGraphEditRefusal {
  lead: string;
  words: string;
  suggestedEdit: SuggestedGraphEditToSend | null;
  wireLetGo: NodeGraphWireLetGo | null;
}

/** Why an edit did not apply, as `applying` says it, the runtime's words unchanged, and the edit its refusal suggests; `null` when it applied. */
export function compGraphEditRefusalOf(applying: ProjectGraphTransactionApplying): { lead: string; words: string; suggestedEdit: SuggestedGraphEdit | null } | null {
  switch (applying.kind) {
    case "applied":
      return null;
    case "refused":
      return { lead: "The runtime refused the edit:", words: applying.refusal.runtime_words, suggestedEdit: suggestedGraphEditOf(applying.refusal.suggested_call) };
    case "not_sent":
      return { lead: "Studio didn't send the edit:", words: applying.because, suggestedEdit: null };
  }
}

const NO_PROJECT_TO_EDIT_IN = "The runtime lists this comp in no project, so Studio has no project to edit it in.";

/** How a gesture's transaction reaches the runtime: a view's connection or the window's own host services, each sending `operations` to `projectFolder` in `mode` under `idempotencyKey`. */
export type CompGraphTransactionSender = (projectFolder: string, operations: readonly CompGraphAction[], mode: GraphEditMode, idempotencyKey: string) => Promise<ProjectGraphTransactionApplying>;

/**
 * Sends one gesture's `operations` to `projectFolder`'s runtime through `sendTheTransaction` as one committed transaction under a key of its own, inside the subgraph
 * `level` names when given, answering what the runtime applied, its refusal, or why Studio never sent it; the one path the views' gestures and the window's menus edit a graph by.
 */
export function compGraphGestureSent(
  sendTheTransaction: CompGraphTransactionSender,
  projectFolder: string | null,
  operations: readonly CompGraphAction[],
  level: readonly string[] = [],
): Promise<ProjectGraphTransactionApplying> {
  if (projectFolder === null) return Promise.resolve({ kind: "not_sent", because: NO_PROJECT_TO_EDIT_IN });
  const operationsAtTheLevel = compGraphActionsAtTheLevel(operations, level);
  if ("because" in operationsAtTheLevel) return Promise.resolve({ kind: "not_sent", because: operationsAtTheLevel.because });
  return sendTheTransaction(projectFolder, operationsAtTheLevel, "commit", newGestureIdempotencyKey());
}

/**
 * Sends each gesture's actions to `projectFolder`'s runtime as one transaction, inside the subgraph `level` names when given, answering whether it applied, and a suggested
 * edit as the runtime named it, level and all; the refusal of the latest one sent, until a later one applies. A suggested edit Studio did not send stays offered under its key.
 */
export function useCompGraphEditsSentToTheRuntime(
  connection: Pick<TatoAppViewConnection, "transactInTheProject">,
  projectFolder: string | null,
): {
  /** `whenApplied` hears the operations the runtime applied, as it cast them, once it applies the gesture. */
  sendTheGesture: (operations: readonly CompGraphAction[], level?: readonly string[], whenApplied?: (appliedOperations: readonly JsonValue[]) => void, wireLetGo?: NodeGraphWireLetGo | null) => Promise<NodeGraphCanvasEditAnswer>;
  /** `wireLetGo` keeps a refused wire's place for what is said when the suggested edit does not apply either. */
  sendTheSuggestedEdit: (suggested: SuggestedGraphEditToSend, wireLetGo?: NodeGraphWireLetGo | null) => Promise<NodeGraphCanvasEditAnswer>;
  /** Puts away the refusal shown, once the person is done reading it. */
  putAwayTheRefusal: () => void;
  refusalOfTheLatestEdit: CompGraphEditRefusal | null;
} {
  const [refusalOfTheLatestEdit, setRefusalOfTheLatestEdit] = useState<CompGraphEditRefusal | null>(null);
  const latestGestureNumber = useRef(0);
  const sendAndKeepTheRefusal = useCallback(
    async (sending: () => Promise<ProjectGraphTransactionApplying>, suggestedEditSent: SuggestedGraphEditToSend | null, wireLetGo: NodeGraphWireLetGo | null, whenApplied?: (appliedOperations: readonly JsonValue[]) => void): Promise<NodeGraphCanvasEditAnswer> => {
      latestGestureNumber.current += 1;
      const gestureNumber = latestGestureNumber.current;
      const applying = await sending();
      const refusal = compGraphEditRefusalOf(applying);
      if (gestureNumber === latestGestureNumber.current) {
        const suggestedEdit =
          applying.kind === "not_sent" && suggestedEditSent !== null
            ? suggestedEditSent
            : refusal?.suggestedEdit
              ? { edit: refusal.suggestedEdit, idempotencyKey: newGestureIdempotencyKey() }
              : null;
        setRefusalOfTheLatestEdit(refusal === null ? null : { lead: refusal.lead, words: refusal.words, suggestedEdit, wireLetGo });
      }
      if (applying.kind === "applied") whenApplied?.(applying.transaction.operations);
      return refusal === null ? "applied" : "refused";
    },
    [],
  );
  const sendTheGesture = useCallback(
    async (operations: readonly CompGraphAction[], level: readonly string[] = [], whenApplied?: (appliedOperations: readonly JsonValue[]) => void, wireLetGo: NodeGraphWireLetGo | null = null): Promise<NodeGraphCanvasEditAnswer> => {
      if (operations.length === 0) return "applied";
      return sendAndKeepTheRefusal(
        () => compGraphGestureSent((folder, operationsSent, mode, idempotencyKey) => connection.transactInTheProject(folder, operationsSent, { mode, idempotencyKey }), projectFolder, operations, level),
        null,
        wireLetGo,
        whenApplied,
      );
    },
    [connection, projectFolder, sendAndKeepTheRefusal],
  );
  const sendTheSuggestedEdit = useCallback(
    async (suggested: SuggestedGraphEditToSend, wireLetGo: NodeGraphWireLetGo | null = null): Promise<NodeGraphCanvasEditAnswer> => {
      return sendAndKeepTheRefusal(async (): Promise<ProjectGraphTransactionApplying> => {
        if (projectFolder === null) return { kind: "not_sent", because: NO_PROJECT_TO_EDIT_IN };
        return connection.transactInTheProject(projectFolder, suggested.edit.operations, { mode: suggested.edit.mode, idempotencyKey: suggested.idempotencyKey });
      }, suggested, wireLetGo);
    },
    [connection, projectFolder, sendAndKeepTheRefusal],
  );
  const putAwayTheRefusal = useCallback(() => setRefusalOfTheLatestEdit(null), []);
  return { sendTheGesture, sendTheSuggestedEdit, putAwayTheRefusal, refusalOfTheLatestEdit };
}
