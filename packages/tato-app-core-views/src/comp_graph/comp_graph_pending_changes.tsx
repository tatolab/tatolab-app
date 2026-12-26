import { ChangeAuthorAvatar } from "@tatolab/tato-app-view-sdk/design_system/authored_change_rows";
import type { NodeGraphCardChangedValue, NodeGraphChangeMarks } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import type { CompGraph, JsonValue, PendingChange, PendingChangeLink, PendingChangeSettling } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkIdAsTheCanvasKeysIt } from "../shared/comp_graph_edits";
import { changedValueInputWords, changedValueWords, pendingChangeSummaryWords, valuesStillChangedBy } from "../shared/pending_change_words";
import { PendingChangeButtons } from "../shared/settling_a_pending_change";

function doesTheOperationNameTheComp(operation: JsonValue, compAsset: string): boolean {
  return typeof operation === "object" && operation !== null && !Array.isArray(operation) && operation["comp"] === compAsset;
}

/** The pending changes that did something in the comp whose asset `compAsset` names, oldest first. */
export function pendingChangesInTheComp(pendingChanges: readonly PendingChange[], compAsset: string | null): PendingChange[] {
  if (compAsset === null) return [];
  return pendingChanges.filter(
    (change) =>
      [change.nodes_added, change.nodes_removed, change.links_added, change.links_removed, change.values_changed].some((changed) => changed.some(({ comp }) => comp === compAsset)) ||
      change.other_operations.some((operation) => doesTheOperationNameTheComp(operation, compAsset)),
  );
}

/** The ends of a link as one key: a node by its UUID, a port, and the member of a bundle. */
function linkEndsKey({ source, target }: PendingChangeLink | { source: { node: string; port: string; member: string | null }; target: { node: string; port: string; member: string | null } }): string {
  return JSON.stringify([source.node, source.port, source.member, target.node, target.port, target.member]);
}

/** What `pendingChanges` mark in `graph`, one level of a comp's graph: the nodes and links they added that it holds, and the values they changed on its nodes; `null` for nothing. */
export function changeMarksOf(
  graph: CompGraph,
  pendingChanges: readonly PendingChange[],
  { canPutBack, settle }: { canPutBack: boolean; settle: (change: PendingChange, settling: PendingChangeSettling) => void },
): NodeGraphChangeMarks | null {
  if (pendingChanges.length === 0) return null;
  const nameByNodeId = new Map(graph.nodes.map((node) => [node.id, node.name]));
  const nodeIdByName = new Map(graph.nodes.map((node) => [node.name, node.id]));
  const addedNodeIds = new Set(pendingChanges.flatMap((change) => change.nodes_added.flatMap(({ node }) => nameByNodeId.get(node) ?? [])));
  const linksAdded = new Set(pendingChanges.flatMap((change) => change.links_added.map(linkEndsKey)));
  const endOf = (end: CompGraph["links"][number]["source"]) => ({ node: nodeIdByName.get(end.node) ?? end.node, port: end.port, member: end.member ?? null });
  const addedLinkIds = new Set(graph.links.filter((link) => linksAdded.has(linkEndsKey({ source: endOf(link.source), target: endOf(link.target) }))).map(linkIdAsTheCanvasKeysIt));
  const changedValuesByNodeId = new Map<string, NodeGraphCardChangedValue[]>();
  for (const change of pendingChanges) {
    for (const value of valuesStillChangedBy(change)) {
      const nodeName = nameByNodeId.get(value.node);
      if (nodeName === undefined || addedNodeIds.has(nodeName)) continue;
      const { comp, node, input, member } = value;
      changedValuesByNodeId.set(nodeName, [
        ...(changedValuesByNodeId.get(nodeName) ?? []),
        {
          value_key: [change.change, input, ...(member === null ? [] : [member])].join(":"),
          input_words: changedValueInputWords(value),
          change_words: changedValueWords(value),
          onPutBack: () => settle(change, { kind: "put_values_back", values: [{ comp, node, input, member }] }),
        },
      ]);
    }
  }
  return { added_node_ids: addedNodeIds, added_link_ids: addedLinkIds, changed_values_by_node_id: changedValuesByNodeId, can_put_back: canPutBack };
}

/** The bar over the graph for each change an agent made for one request that nobody has settled yet, newest first: who, the request, what it did, and Accept and Undo. */
export function CompGraphPendingChangeBars({ pendingChanges, isSettling, settle }: { pendingChanges: readonly PendingChange[]; isSettling: boolean; settle: (change: PendingChange, settling: PendingChangeSettling) => void }) {
  if (pendingChanges.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex flex-col items-center gap-1.5 px-16">
      {[...pendingChanges].reverse().map((change) => (
        <section
          key={change.change}
          aria-label={`${change.author_name}'s change`}
          className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-lg border border-studio-agent-outline/60 bg-raised py-1.5 pr-2 pl-2 text-xs text-fg shadow-(--shadow-pop)"
          data-comp-graph-pending-change={change.change}
        >
          <ChangeAuthorAvatar authorKind={change.author_kind === "person" ? "person" : "agent"} authorName={change.author_name} />
          <div className="min-w-0">
            <p className="truncate font-medium" title={change.request_text}>
              {change.request_text}
            </p>
            <p className="truncate text-2xs text-fg-2">{`${change.author_name} · ${pendingChangeSummaryWords(change)}`}</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <PendingChangeButtons change={change} isDisabled={isSettling} settle={settle} />
          </div>
        </section>
      ))}
    </div>
  );
}
