import { useCallback, useMemo, useState } from "react";
import { ConfirmationDialog } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import { SearchPopover } from "@tatolab/tato-app-view-sdk/design_system/search_popover";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import type { ProjectNodeTypesDescribedReading, StreamGraph, StreamGraphAction, StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { NODE_TYPE_CATEGORIES_WORDS, NODE_TYPES_SERVED_WITH_NO_CATEGORY_WORDS } from "@tatolab/tato-app-core-views/shared/node_type_category_path";
import { nodeTypeSearchItems, nodeTypesTheSearchOffers } from "@tatolab/tato-app-core-views/shared/node_type_search";
import { nodeTitle } from "@tatolab/tato-app-core-views/shared/node_words";
import { streamGraphActionsAtTheLevel } from "@tatolab/tato-app-core-views/shared/stream_graph_edits";
import { streamGraphLevelAtTheSubgraphIds } from "@tatolab/tato-app-core-views/shared/stream_graph_levels";
import { nodeNameRefusal } from "../presentation/stream_menu_presentation";
import type { StudioViewHostServices } from "../view_host/studio_view_contract";
import { NameFormDialog } from "./name_form_dialog_view";
import type { NodeMenuQuestion } from "./studio_window_model";

/** Where the Add node search opens over the window: near its top, across from its left edge. */
const ADD_NODE_SEARCH_AT = { x: 240, y: 72 };

/** What Project › Node's dialogs read and change through: the stream's graph and the project's node types, the same runtime edit the views send, and the node a rename selects. */
export interface NodeMenuSources {
  projectFolder: string;
  hostServices: Pick<StudioViewHostServices, "watchStreamGraph" | "watchNodeTypes" | "transactInTheProject">;
  /** Select the node `node` of `stream` at `level`, as it goes by after a rename. */
  selectTheNode(stream: string, node: string, level: readonly string[]): void;
  /** Show why an edit was refused, in the runtime's words, where the window shows a refused edit. */
  showTheRefusal(refusal: string): void;
}

/** The runtime's words for why `operations` were not applied to `projectFolder`, or `null` once they were. */
async function refusalOfTheEdit(sources: NodeMenuSources, operations: readonly StreamGraphAction[], level: readonly string[]): Promise<string | null> {
  const operationsAtTheLevel = streamGraphActionsAtTheLevel(operations, level);
  if ("because" in operationsAtTheLevel) return operationsAtTheLevel.because;
  const applying = await sources.hostServices.transactInTheProject(sources.projectFolder, operationsAtTheLevel, "commit", crypto.randomUUID());
  if (applying.kind === "applied") return null;
  return applying.kind === "refused" ? applying.refusal.runtime_words : applying.because;
}

/** The node named `node` at `level` of `graph`, with the stream asset an edit names; `null` while the graph holds none. */
function nodeAtTheLevel(graph: StreamGraph | null, node: string, level: readonly string[]): { id: string; title: string; streamAsset: string } | null {
  const streamAsset = graph?.asset ?? null;
  if (graph === null || streamAsset === null) return null;
  const found = streamGraphLevelAtTheSubgraphIds(graph, level)?.graph.nodes.find((graphNode) => graphNode.name === node);
  return found === undefined ? null : { id: found.id, title: nodeTitle(found.name, found.type), streamAsset };
}

function useGraphOfTheStream(sources: NodeMenuSources, stream: string): StreamGraph | null {
  const { hostServices } = sources;
  const watchTheGraph = useCallback((listener: (reading: StreamGraphReading) => void) => hostServices.watchStreamGraph(stream, listener), [hostServices, stream]);
  const reading = useViewReading(watchTheGraph);
  return reading?.kind === "read" ? reading.graph : null;
}

/** Add node…'s search of the open project's node types, the one chosen added to the stream `stream`. */
function AddNodeSearch({ question, sources, onClosed }: { question: Extract<NodeMenuQuestion, { kind: "add_node" }>; sources: NodeMenuSources; onClosed: () => void }) {
  const { hostServices, projectFolder } = sources;
  const graph = useGraphOfTheStream(sources, question.stream);
  const watchTheNodeTypes = useCallback((listener: (reading: ProjectNodeTypesDescribedReading) => void) => hostServices.watchNodeTypes(projectFolder, listener), [hostServices, projectFolder]);
  const nodeTypesReading = useViewReading(watchTheNodeTypes);
  const items = useMemo(() => nodeTypeSearchItems(nodeTypesTheSearchOffers(nodeTypesReading?.kind === "listed" ? nodeTypesReading.node_types : null), null), [nodeTypesReading]);
  const addTheNodeType = (nodeType: string) => {
    const streamAsset = graph?.asset ?? null;
    onClosed();
    if (streamAsset === null) {
      sources.showTheRefusal(`${question.display_name}'s graph is not read yet, so no node was added.`);
      return;
    }
    void refusalOfTheEdit(sources, [{ operation: "add_node", stream: streamAsset, type: nodeType }], []).then((refusal) => {
      if (refusal !== null) sources.showTheRefusal(refusal);
    });
  };
  return (
    <div className="pointer-events-none fixed inset-0 z-50 [&>*]:pointer-events-auto">
      <SearchPopover
        label={`Add a node to ${question.display_name}`}
        placeholder="Search node types"
        items={items}
        emptyWords={nodeTypesReading?.kind === "not_listed" ? nodeTypesReading.because : "No node type matches."}
        uncategorisedWords={NODE_TYPES_SERVED_WITH_NO_CATEGORY_WORDS}
        categoriesWords={NODE_TYPE_CATEGORIES_WORDS}
        at={ADD_NODE_SEARCH_AT}
        onItemChosen={addTheNodeType}
        onClosed={onClosed}
        data-node-menu-add-node-search={question.stream}
      />
    </div>
  );
}

/** Rename node…'s name form or Delete node…'s confirmation, for the node `question` names. */
function RenameOrDeleteTheNode({ question, sources, onClosed }: { question: Extract<NodeMenuQuestion, { kind: "rename_node" | "delete_node" }>; sources: NodeMenuSources; onClosed: () => void }) {
  const graph = useGraphOfTheStream(sources, question.stream);
  const node = nodeAtTheLevel(graph, question.node, question.level);
  const [isAsked, setIsAsked] = useState(true);
  if (node === null) return null;
  if (question.kind === "rename_node") {
    return (
      <NameFormDialog
        key={node.id}
        dialogKind="rename_node"
        words={{ title: "Rename node", description: "Choose a new name for this node.", actionWords: "Rename", pendingWords: "Renaming…", refusalLead: "The node wasn't renamed:" }}
        startingName={node.title}
        nameRefusal={nodeNameRefusal}
        nameTheThing={async (name) => {
          const refusal = await refusalOfTheEdit(sources, [{ operation: "rename_node", stream: node.streamAsset, node: node.id, name }], question.level);
          if (refusal !== null) throw refusal;
          sources.selectTheNode(question.stream, name, question.level);
        }}
        onClosed={onClosed}
      />
    );
  }
  return (
    <ConfirmationDialog
      isOpen={isAsked}
      onOpenChange={(isOpen) => {
        if (isOpen) return;
        setIsAsked(false);
        onClosed();
      }}
      question={{ title: `Delete “${node.title}”?`, explanation: "This removes the node and its links from the stream. You can undo it with Edit › Undo.", confirmWords: "Delete" }}
      isDestructive
      onConfirmed={() => {
        onClosed();
        void refusalOfTheEdit(sources, [{ operation: "remove_node", stream: node.streamAsset, node: node.id }], question.level).then((refusal) => {
          if (refusal !== null) sources.showTheRefusal(refusal);
        });
      }}
      confirmDataAttributes={{ "data-delete-node-action": "delete" }}
      data-delete-node-dialog=""
    />
  );
}

/** Project › Node's dialog for `question`: Add node…'s search, Rename node…'s new name, or Delete node…'s confirmation naming the node. */
export function NodeMenuDialogsView({ question, sources, onClosed }: { question: NodeMenuQuestion | null; sources: NodeMenuSources; onClosed: () => void }) {
  if (question === null) return null;
  if (question.kind === "add_node") return <AddNodeSearch key={question.stream} question={question} sources={sources} onClosed={onClosed} />;
  return <RenameOrDeleteTheNode key={`${question.kind}:${question.stream}:${question.node}`} question={question} sources={sources} onClosed={onClosed} />;
}
