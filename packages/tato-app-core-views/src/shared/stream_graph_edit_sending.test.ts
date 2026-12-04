import type { StreamGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { streamGraphEditRefusalOf, streamGraphGestureSent, type StreamGraphTransactionSender } from "./stream_graph_edit_sending";

const RENAME_THE_GLOW: StreamGraphAction = { operation: "rename_node", stream: "s-uuid", node: "n-uuid", name: "shine" };

/** A sender that records each transaction it is given and answers that it applied nothing. */
function recordingSender() {
  const sent: { projectFolder: string; operations: readonly StreamGraphAction[]; mode: string; idempotencyKey: string }[] = [];
  const sendTheTransaction: StreamGraphTransactionSender = async (projectFolder, operations, mode, idempotencyKey) => {
    sent.push({ projectFolder, operations, mode, idempotencyKey });
    return { kind: "applied", transaction: { mode, transaction: `t-${sent.length}`, commit: null, operations: [], added_nodes: [], connected_links: [], added_groups: [], added_notes: [] } };
  };
  return { sent, sendTheTransaction };
}

test("a gesture is sent once, committed, inside the subgraph its level names, under a key of its own", async () => {
  const { sent, sendTheTransaction } = recordingSender();
  await streamGraphGestureSent(sendTheTransaction, "/show", [RENAME_THE_GLOW], ["sub-uuid"]);
  await streamGraphGestureSent(sendTheTransaction, "/show", [RENAME_THE_GLOW]);
  expect(sent.map(({ projectFolder, operations, mode }) => ({ projectFolder, operations, mode }))).toEqual([
    { projectFolder: "/show", operations: [{ ...RENAME_THE_GLOW, level: ["sub-uuid"] }], mode: "commit" },
    { projectFolder: "/show", operations: [RENAME_THE_GLOW], mode: "commit" },
  ]);
  expect(sent[0]?.idempotencyKey).not.toBe(sent[1]?.idempotencyKey);
});

test("a gesture Studio cannot send says why, and reaches no runtime", async () => {
  const { sent, sendTheTransaction } = recordingSender();
  const noProject = await streamGraphGestureSent(sendTheTransaction, null, [RENAME_THE_GLOW]);
  const noteInASubgraph = await streamGraphGestureSent(sendTheTransaction, "/show", [{ operation: "remove_note", stream: "s-uuid", note: "note-1" }], ["sub-uuid"]);
  expect(sent).toEqual([]);
  expect(streamGraphEditRefusalOf(noProject)).toMatchObject({ lead: "Studio didn't send the edit:", words: "The runtime lists this stream in no project, so Studio has no project to edit it in." });
  expect(streamGraphEditRefusalOf(noteInASubgraph)).toMatchObject({ words: "The runtime keeps a note only on the stream's own level, not inside a subgraph." });
});
