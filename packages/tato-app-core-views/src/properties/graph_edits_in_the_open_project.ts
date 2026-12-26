import { useCallback, useMemo, useRef, useState } from "react";
import { newGestureIdempotencyKey, type TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { CompGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { compGraphActionsAtTheLevel } from "../shared/comp_graph_edits";

/** Where on a node's panel an edit was made, which its refusal shows under: the name, a port or input, or a property of a row the node holds. */
export type PlaceOfAnEdit = "name" | `input:${string}` | `output:${string}` | `contents:${string}`;

/** One edit sent as one commit under its gesture's key. */
interface GraphEditSent {
  nodeId: string;
  place: PlaceOfAnEdit;
  operations: CompGraphAction[];
  idempotencyKey: string;
}

/** The edits of one node: sent in the panel's one order, its refusals kept by place. */
export interface GraphEditsOfTheNode {
  refusalsByPlace: ReadonlyMap<PlaceOfAnEdit, string>;
  commit: (place: PlaceOfAnEdit, operations: CompGraphAction[], idempotencyKey?: string) => Promise<boolean>;
  /** Applies `operations` to the running project alone, recorded nowhere, as a gesture's value on its way to the commit that ends it; whether they were applied, a refusal being left for the commit to show. */
  applyLive: (operations: CompGraphAction[]) => Promise<boolean>;
  keepTheRefusal: (place: PlaceOfAnEdit, refusal: string | null) => void;
}

const NO_REFUSALS: ReadonlyMap<PlaceOfAnEdit, string> = new Map();

/**
 * Sends the panel's edits to the open project in the order they were made, across every node it shows, each as one
 * commit, each refusal kept under its node and place in the runtime's words until a later commit on that node applies. A
 * node's edits at a level, inside a subgraph, carry that level.
 */
export function useGraphEditsInTheOpenProject(connection: Pick<TatoAppViewConnection, "transactInTheProject">, projectFolder: string | null) {
  const [refusalsByNode, setRefusalsByNode] = useState<ReadonlyMap<string, ReadonlyMap<PlaceOfAnEdit, string>>>(new Map());
  const editsInOrder = useRef<Promise<void>>(Promise.resolve());
  const keepTheRefusal = useCallback((nodeId: string, place: PlaceOfAnEdit, refusal: string | null) => {
    setRefusalsByNode((refusalsOfEveryNode) => {
      const refusals = refusalsOfEveryNode.get(nodeId) ?? NO_REFUSALS;
      if (refusal === null && !refusals.has(place)) return refusalsOfEveryNode;
      const changed = new Map(refusals);
      if (refusal === null) changed.delete(place);
      else changed.set(place, refusal);
      return new Map(refusalsOfEveryNode).set(nodeId, changed);
    });
  }, []);
  const clearEveryRefusalOfTheNode = useCallback((nodeId: string) => {
    setRefusalsByNode((refusalsOfEveryNode) => {
      if (!refusalsOfEveryNode.has(nodeId)) return refusalsOfEveryNode;
      const withoutTheNode = new Map(refusalsOfEveryNode);
      withoutTheNode.delete(nodeId);
      return withoutTheNode;
    });
  }, []);
  const sendNow = useCallback(
    async (edit: GraphEditSent): Promise<boolean> => {
      if (projectFolder === null) {
        keepTheRefusal(edit.nodeId, edit.place, "No project is open, so nothing can be edited.");
        return false;
      }
      const applying = await connection.transactInTheProject(projectFolder, edit.operations, { mode: "commit", idempotencyKey: edit.idempotencyKey });
      if (applying.kind === "applied") {
        clearEveryRefusalOfTheNode(edit.nodeId);
        return true;
      }
      keepTheRefusal(edit.nodeId, edit.place, applying.kind === "refused" ? applying.refusal.runtime_words : applying.because);
      return false;
    },
    [connection, projectFolder, keepTheRefusal, clearEveryRefusalOfTheNode],
  );
  const commit = useCallback(
    (nodeId: string, place: PlaceOfAnEdit, operations: CompGraphAction[], idempotencyKey = newGestureIdempotencyKey()): Promise<boolean> => {
      const sending = editsInOrder.current.then(() => sendNow({ nodeId, place, operations, idempotencyKey }));
      editsInOrder.current = sending.then(() => undefined);
      return sending;
    },
    [sendNow],
  );
  const applyLive = useCallback(
    (operations: CompGraphAction[]): Promise<boolean> => {
      if (projectFolder === null) return Promise.resolve(false);
      const applying = editsInOrder.current.then(() => connection.transactInTheProject(projectFolder, operations, { mode: "live", idempotencyKey: null }));
      editsInOrder.current = applying.then(() => undefined);
      return applying.then(({ kind }) => kind === "applied");
    },
    [connection, projectFolder],
  );
  const ofTheNode = useCallback(
    (nodeId: string, level: readonly string[] = []): GraphEditsOfTheNode => ({
      refusalsByPlace: refusalsByNode.get(nodeId) ?? NO_REFUSALS,
      commit: (place, operations, idempotencyKey) => {
        const operationsAtTheLevel = compGraphActionsAtTheLevel(operations, level);
        if (!Array.isArray(operationsAtTheLevel)) {
          keepTheRefusal(nodeId, place, operationsAtTheLevel.because);
          return Promise.resolve(false);
        }
        return commit(nodeId, place, operationsAtTheLevel, idempotencyKey);
      },
      applyLive: (operations) => {
        const operationsAtTheLevel = compGraphActionsAtTheLevel(operations, level);
        return Array.isArray(operationsAtTheLevel) ? applyLive(operationsAtTheLevel) : Promise.resolve(false);
      },
      keepTheRefusal: (place, refusal) => keepTheRefusal(nodeId, place, refusal),
    }),
    [refusalsByNode, commit, applyLive, keepTheRefusal],
  );
  return useMemo(() => ({ ofTheNode }), [ofTheNode]);
}

/** The panel's edits, sent in one order, with each node's refusals kept by place. */
export type GraphEditsInTheOpenProject = ReturnType<typeof useGraphEditsInTheOpenProject>;
