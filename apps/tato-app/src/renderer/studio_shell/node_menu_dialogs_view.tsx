import { useCallback, useEffect, useState } from "react";
import { ConfirmationDialog } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { JsonValue, StreamGraph, StreamGraphAction, StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "@tatolab/tato-app-core-views/shared/node_words";
import { streamGraphEditRefusalOf, streamGraphGestureSent } from "@tatolab/tato-app-core-views/shared/stream_graph_edit_sending";
import { streamGraphLevelAtTheSubgraphIds } from "@tatolab/tato-app-core-views/shared/stream_graph_levels";
import { nameTheRenamedNodeTook } from "@tatolab/tato-app-core-views/shared/stream_graph_edits";
import { nodeDeletionQuestion, nodeNameRefusal, nodeNoLongerInTheGraphWords, RENAME_NODE_FORM_WORDS } from "../presentation/stream_menu_presentation";
import type { StudioSelection, StudioViewHostServices } from "../view_host/studio_view_contract";
import { NameFormDialog } from "./name_form_dialog_view";
import type { NodeMenuQuestion } from "./studio_window_model";

/** What Project › Node's dialogs read and change through: the stream's graph, the same runtime edit the views send, and the window's selection, which a rename or a delete moves. */
export interface NodeMenuSources {
  projectFolder: string;
  hostServices: Pick<StudioViewHostServices, "watchStreamGraph" | "transactInTheProject">;
  /** Select `selection` in the window, as a view's select does. */
  select(selection: StudioSelection): void;
  /** Show why an edit was refused, in the runtime's words, where the window shows a refused edit. */
  showTheRefusal(refusal: string): void;
}

/** Sends `operations` at `level` as one gesture, through the one path the Stream graph's own edits take: each operation as the runtime applied it, or the words for why it was not applied. */
async function gestureSent(sources: NodeMenuSources, operations: readonly StreamGraphAction[], level: readonly string[]): Promise<{ kind: "applied"; operations: readonly JsonValue[] } | { kind: "refused"; words: string }> {
  const applying = await streamGraphGestureSent(sources.hostServices.transactInTheProject, sources.projectFolder, operations, level);
  const refusal = streamGraphEditRefusalOf(applying);
  if (refusal !== null) return { kind: "refused", words: refusal.words };
  return { kind: "applied", operations: applying.kind === "applied" ? applying.transaction.operations : [] };
}

/** A node a question asks about, as the graph held it when the question opened: its id, its name and title, and the stream asset an edit names. */
interface NodeAsked {
  id: string;
  name: string;
  title: string;
  streamAsset: string;
}

/** The node `node` names at `level` of `graph`, by its id once it is pinned and by its name until then; `null` while the graph holds none. */
function nodeAtTheLevel(graph: StreamGraph, node: { id: string } | { name: string }, level: readonly string[]): NodeAsked | null {
  const streamAsset = graph.asset ?? null;
  if (streamAsset === null) return null;
  const found = streamGraphLevelAtTheSubgraphIds(graph, level)?.graph.nodes.find((graphNode) => ("id" in node ? graphNode.id === node.id : graphNode.name === node.name));
  return found === undefined ? null : { id: found.id, name: found.name, title: nodeTitle(found.name, found.type), streamAsset };
}

/** Rename node…'s name form or Delete node…'s confirmation, for the node `question` names. */
function RenameOrDeleteTheNode({ question, sources, onClosed }: { question: NodeMenuQuestion; sources: NodeMenuSources; onClosed: () => void }) {
  const { hostServices } = sources;
  const watchTheGraph = useCallback((listener: (reading: StreamGraphReading) => void) => hostServices.watchStreamGraph(question.stream, listener), [hostServices, question.stream]);
  const graphReading = useViewReading(watchTheGraph);
  // The node is pinned as first found and followed by its id after, so a reading that shows it renamed or removed by the edit sent, before its answer, keeps the dialog as it is.
  const [node, pinTheNode] = useState<NodeAsked | null>(null);
  const [isTheEditSent, noteTheEditSent] = useState(false);
  const nodeFound = graphReading?.kind === "read" ? nodeAtTheLevel(graphReading.graph, node === null ? { name: question.node } : { id: node.id }, question.level) : null;
  useEffect(() => {
    if (node === null && nodeFound !== null) pinTheNode(nodeFound);
  }, [node, nodeFound]);
  const goneBecause =
    graphReading === null || nodeFound !== null || isTheEditSent ? null : nodeNoLongerInTheGraphWords(question.node, question.display_name, graphReading.kind === "not_read" ? graphReading.because : null);
  useEffect(() => {
    if (goneBecause === null) return;
    onClosed();
    sources.showTheRefusal(goneBecause);
  }, [goneBecause, onClosed, sources]);
  if (node === null) return null;
  const level = question.level;
  if (question.kind === "rename_node") {
    return (
      <NameFormDialog
        key={node.id}
        dialogKind="rename_node"
        words={RENAME_NODE_FORM_WORDS}
        startingName={node.name}
        nameRefusal={nodeNameRefusal}
        nameTheThing={async (name) => {
          noteTheEditSent(true);
          const sent = await gestureSent(sources, [{ operation: "rename_node", stream: node.streamAsset, node: node.id, name }], level);
          if (sent.kind === "refused") {
            noteTheEditSent(false);
            throw sent.words;
          }
          sources.select({ kind: "node", stream: question.stream, node: nameTheRenamedNodeTook(sent.operations, node.id, name), ...(level.length === 0 ? {} : { level: [...level] }) });
        }}
        onClosed={onClosed}
      />
    );
  }
  return (
    <ConfirmationDialog
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClosed();
      }}
      question={nodeDeletionQuestion(node.title)}
      isDestructive
      onConfirmed={() => {
        noteTheEditSent(true);
        onClosed();
        void gestureSent(sources, [{ operation: "remove_node", stream: node.streamAsset, node: node.id }], level).then((sent) => {
          if (sent.kind === "refused") sources.showTheRefusal(sent.words);
          // As the Stream graph's own delete does, the stream is selected once its node is gone.
          else sources.select({ kind: "stream", stream: question.stream, project_folder: sources.projectFolder });
        });
      }}
      confirmDataAttributes={{ "data-delete-node-action": "delete" }}
      data-delete-node-dialog=""
    />
  );
}

/** Project › Node's dialog for `question`: Rename node…'s new name, or Delete node…'s confirmation naming the node. */
export function NodeMenuDialogsView({ question, sources, onClosed }: { question: NodeMenuQuestion | null; sources: NodeMenuSources; onClosed: () => void }) {
  if (question === null) return null;
  return <RenameOrDeleteTheNode key={`${question.kind}:${question.stream}:${question.node}`} question={question} sources={sources} onClosed={onClosed} />;
}
