// The outliner's tree, derived from what the view is handed: the streams the runtime lists from the open
// project's folder, and each one's graph as the runtime renders it, its groups holding the nodes that name
// them as their `studio.group`, and each node what it holds, such as a scene's prims, under its own row. Each row is a name and a mark of what it is, as Blender's and Unreal's outliners draw them: no state, problem, count or type beside it.

import type { TreeRowPick, TreeViewRow } from "@tatolab/tato-app-view-sdk/design_system/tree_view";
import type { NodeGraphCardKind } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { nodeGraphCardKindWords } from "@tatolab/tato-app-view-sdk/design_system/node_graph/node_card_kind_mark";
import {
  studioFieldsOfTheNode,
  type ListedStream,
  type ListedStreamsReading,
  type OpenProject,
  type StreamGraph,
  type StreamGraphAction,
  type StreamGraphNode,
  type StreamGraphReading,
  type StudioSelection,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { closedStudioTreeRowIdsAbove, shownStudioTreeRows, studioTreeNodesMatching, type StudioTreeNode } from "../shared/node_type_listing_tree";
import { nodeTitle } from "../shared/node_words";
import { EDITOR_VIEW_ROW_KIND } from "../shared/editor_view_row";
import { modelDrivingTheRow } from "../scene/scene_view_subject";
import { cardKindOf } from "../shared/node_card_kind";
import { cardCollapsedEdits, deletedEdits, editedStreamGraphOf, nameOfTheNewSubgraph, selectionCollapsedEdits, selectionFramedEdits } from "../shared/stream_graph_edits";
import { nodesTheSelectionHolds, nodesTheSelectionHoldsInTheStream, selectionOfTheNodes } from "../shared/nodes_of_the_selection";

/** What a row stands for, so choosing it selects or opens the right thing. */
export type OutlinerRowMeaning =
  | { kind: "stream"; stream: string; display_name: string; project_name: string; project_folder: string }
  | { kind: "node"; stream: string; node: string; node_type: string; display_name: string; project_name: string; kind_look: NodeGraphCardKind["look"] }
  /** A row of what a node holds, as a prim of a Scene, by its node's name and its path among the node's contents. */
  | { kind: "node_contents_row"; stream: string; node: string; path: string }
  | { kind: "nothing_to_select" };

/** A row of the outliner and what it stands for. */
export interface OutlinerRow {
  row: TreeViewRow;
  meaning: OutlinerRowMeaning;
}

/** Rows the person opened or closed, by row id; every other row opens as the outliner opens it by default. */
export type OutlinerRowExpansionChoices = Readonly<Record<string, boolean>>;

/** Each stream's graph as last read, by stream id; a stream absent from it has not been read yet. */
export type OutlinerStreamGraphReadings = Readonly<Record<string, StreamGraphReading>>;

type OutlinerTreeNode = StudioTreeNode<OutlinerRowMeaning>;

/** The id of the outliner's row for the stream `stream`. */
function streamRowId(stream: string): string {
  return `stream:${stream}`;
}

/** The id of the outliner's row for the node named `node` of the stream `stream`. */
function nodeRowId(stream: string, node: string): string {
  return `node:${stream}/${node}`;
}

/** The id of the outliner's row for what the node named `node` of the stream `stream` holds at `path`, such as a prim at `/World/Chair`. */
function nodeContentsRowId(stream: string, node: string, path: string): string {
  return `contents:${stream}/${node}${path}`;
}

/** The rows that stand for `selection`: the one picked last, and every one selected with it. */
export function outlinerRowIdsOfTheSelection(selection: StudioSelection): { picked_last: string | null; all: ReadonlySet<string> } {
  switch (selection.kind) {
    case "nothing":
    case "project":
      return { picked_last: null, all: new Set() };
    case "stream":
      return { picked_last: streamRowId(selection.stream), all: new Set([streamRowId(selection.stream)]) };
    case "node":
      return { picked_last: nodeRowId(selection.stream, selection.node), all: new Set([nodeRowId(selection.stream, selection.node)]) };
    case "nodes": {
      const pickedLastNode = selection.nodes.at(-1);
      return { picked_last: pickedLastNode === undefined ? null : nodeRowId(selection.stream, pickedLastNode), all: new Set(selection.nodes.map((node) => nodeRowId(selection.stream, node))) };
    }
    case "node_contents_row": {
      const rowId = nodeContentsRowId(selection.stream, selection.node, selection.path);
      return { picked_last: rowId, all: new Set([rowId]) };
    }
  }
}

/** The selection of `nodes` of `stream`, or nothing when there are none. */
function selectionOfTheNodesOrNothing(stream: string, nodes: readonly string[]): StudioSelection {
  return selectionOfTheNodes(stream, nodes) ?? { kind: "nothing" };
}

/**
 * What the window selects after the node row of `picked` is picked `pick` while `selection` is selected: on its own, the
 * node alone; toggled, the nodes of its stream selected with it, or without it if it was among them; extended, those nodes and
 * every node row of its stream in `rowsShown` from the one picked last to it.
 */
export function selectionAfterTheOutlinerPick(selection: StudioSelection, picked: { stream: string; node: string }, pick: TreeRowPick, rowsShown: readonly OutlinerRow[]): StudioSelection {
  const selectedBefore = nodesTheSelectionHoldsInTheStream(selection, picked.stream);
  if (pick === "toggled") {
    return selectedBefore.includes(picked.node) ? selectionOfTheNodesOrNothing(picked.stream, selectedBefore.filter((node) => node !== picked.node)) : selectionOfTheNodesOrNothing(picked.stream, [...selectedBefore, picked.node]);
  }
  const pickedBefore = selectedBefore.at(-1);
  if (pick === "extended" && pickedBefore !== undefined) {
    const nodeRowsOfTheStream = rowsShown.flatMap(({ meaning }) => (meaning.kind === "node" && meaning.stream === picked.stream ? [meaning.node] : []));
    const fromIndex = nodeRowsOfTheStream.indexOf(pickedBefore);
    const toIndex = nodeRowsOfTheStream.indexOf(picked.node);
    if (fromIndex !== -1 && toIndex !== -1) {
      const rowsBetween = nodeRowsOfTheStream.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex) + 1);
      const rowsBetweenEndingAtThePick = toIndex >= fromIndex ? rowsBetween : rowsBetween.reverse();
      return selectionOfTheNodesOrNothing(picked.stream, [...selectedBefore.filter((node) => !rowsBetweenEndingAtThePick.includes(node)), ...rowsBetweenEndingAtThePick]);
    }
  }
  return { kind: "node", stream: picked.stream, node: picked.node };
}

/** What the Outliner does to nodes, each as the Stream graph does it to selected cards: group them in a frame, collapse them into a subgraph, hide or show their pins, delete them, or rename one. */
export type OutlinerNodeEdit = { kind: "group" } | { kind: "collapse" } | { kind: "hide_pins" } | { kind: "show_pins" } | { kind: "delete" } | { kind: "rename"; name: string };

/** The nodes of one stream an edit acts on, by name. */
export interface OutlinerNodesActedOn {
  stream: string;
  nodes: readonly string[];
}

/** The nodes an action chosen on the node row `row` acts on: every node selected with it, or the node alone when it isn't selected. */
export function nodesTheRowActsOn(selection: StudioSelection | null, row: { stream: string; node: string }): OutlinerNodesActedOn {
  const selectedNodes = nodesTheSelectionHoldsInTheStream(selection, row.stream);
  return { stream: row.stream, nodes: selectedNodes.includes(row.node) ? selectedNodes : [row.node] };
}

/** The graph actions `edit` sends for `actedOn`; or why there are none to send. */
export function outlinerNodeEdits(edit: OutlinerNodeEdit, actedOn: OutlinerNodesActedOn | null, streamGraphs: OutlinerStreamGraphReadings): { kind: "edits"; actions: StreamGraphAction[] } | { kind: "cannot_edit"; because: string } {
  if (actedOn === null || actedOn.nodes.length === 0) return { kind: "cannot_edit", because: "Select the nodes first." };
  const graphReading = streamGraphs[actedOn.stream];
  if (graphReading === undefined) return { kind: "cannot_edit", because: "The stream's graph isn't read yet." };
  if (graphReading.kind === "not_read") return { kind: "cannot_edit", because: graphReading.because };
  const editedGraph = editedStreamGraphOf(graphReading.graph);
  if ("because" in editedGraph) return { kind: "cannot_edit", because: editedGraph.because };
  const { nodes } = actedOn;
  const actions = ((): StreamGraphAction[] => {
    switch (edit.kind) {
      case "group":
        return selectionFramedEdits(editedGraph, nodes);
      case "collapse":
        return selectionCollapsedEdits(editedGraph, nodes, nameOfTheNewSubgraph(editedGraph.graph));
      case "hide_pins":
      case "show_pins":
        return nodes.flatMap((node) => cardCollapsedEdits(editedGraph, node, edit.kind === "hide_pins"));
      case "delete":
        return deletedEdits(editedGraph, { node_ids: nodes, link_ids: [], note_ids: [] });
      case "rename": {
        const nodeId = nodes.length === 1 ? editedGraph.nodeIdByName.get(nodes[0] ?? "") : undefined;
        return nodeId === undefined ? [] : [{ operation: "rename_node", stream: editedGraph.streamAsset, node: nodeId, name: edit.name }];
      }
    }
  })();
  if (actions.length > 0) return { kind: "edits", actions };
  return { kind: "cannot_edit", because: edit.kind === "hide_pins" || edit.kind === "show_pins" ? "Their pins already show that way." : "The nodes aren't in the stream's graph." };
}

/** Whether every node of `actedOn` hides its pins, so the Outliner offers Show pins rather than Hide pins; `false` while its graph isn't read. */
export function doTheNodesHideTheirPins(actedOn: OutlinerNodesActedOn, streamGraphs: OutlinerStreamGraphReadings): boolean {
  const graphReading = streamGraphs[actedOn.stream];
  if (graphReading?.kind !== "read") return false;
  return actedOn.nodes.every((nodeName) => {
    const node = graphReading.graph.nodes.find((graphNode) => graphNode.name === nodeName);
    return node !== undefined && studioFieldsOfTheNode(node).collapsed === true;
  });
}

/** The edit Group selected nodes sends for `selection`: a labelled group of its nodes, as the Stream graph's F frames them; or why there is none to send. */
export function groupOfTheSelectedNodes(selection: StudioSelection | null, streamGraphs: OutlinerStreamGraphReadings): { kind: "groups"; actions: StreamGraphAction[] } | { kind: "cannot_group"; because: string } {
  const selectedNodes = nodesTheSelectionHolds(selection);
  if (selectedNodes === null) return { kind: "cannot_group", because: "Select the nodes to group first." };
  const grouping = outlinerNodeEdits({ kind: "group" }, selectedNodes, streamGraphs);
  return grouping.kind === "edits" ? { kind: "groups", actions: grouping.actions } : { kind: "cannot_group", because: grouping.because };
}

/** Which nodes the outliner lists: those of the kinds chosen, every kind while none is. */
export interface OutlinerFilter {
  kinds: ReadonlySet<NodeGraphCardKind["look"]>;
}

/** The filter that lists every node. */
export const OUTLINER_FILTER_OF_EVERY_NODE: OutlinerFilter = { kinds: new Set() };

/** Whether `filter` lists every node. */
export function doesTheFilterListEveryNode(filter: OutlinerFilter): boolean {
  return filter.kinds.size === 0;
}

/** The rows of `roots` that `filter` keeps: each node row it lists, with the rows above it, open; a row of no node goes with its stream's rows. */
function outlinerTreeNodesFiltered(roots: readonly OutlinerTreeNode[], filter: OutlinerFilter): OutlinerTreeNode[] {
  if (doesTheFilterListEveryNode(filter)) return [...roots];
  const listsTheNode = (meaning: Extract<OutlinerRowMeaning, { kind: "node" }>) => filter.kinds.has(meaning.kind_look);
  const kept = (node: OutlinerTreeNode): OutlinerTreeNode[] => {
    if (node.meaning.kind === "node") return listsTheNode(node.meaning) ? [node] : [];
    const childrenKept = node.children.flatMap(kept);
    return childrenKept.length === 0 ? [] : [{ ...node, isOpenByDefault: true, children: childrenKept }];
  };
  return roots.flatMap(kept);
}

function leafNode(row: OutlinerTreeNode["row"]): OutlinerTreeNode {
  return { row, meaning: { kind: "nothing_to_select" }, isOpenByDefault: false, children: [] };
}

/** `path` without the separators it starts or ends with, so `/World/Chair/` and `/World/Chair` are one place. */
function pathWithoutOuterSeparators(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

/**
 * The rows of what `node` holds, as it last reported it, in its own hierarchy: each row named by the last part of its path, under
 * the row whose path is its own less that part, every one closed until the person opens it. A row whose parent the node did not
 * report sits at the top, so nothing it holds is lost; a row of no name, or a second row of one path, is left out, as is the row
 * of the editor view a node draws for a Scene view, which it holds only while the view is open. A row a Model node of
 * `graph` drives says so.
 */
function nodeContentsRows(stream: string, graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode): OutlinerTreeNode[] {
  const roots: OutlinerTreeNode[] = [];
  const rowsByPath = new Map<string, OutlinerTreeNode>();
  for (const contentsRow of node.components.contents ?? []) {
    const path = pathWithoutOuterSeparators(contentsRow.path);
    if (path === "" || rowsByPath.has(path) || contentsRow.kind === EDITOR_VIEW_ROW_KIND) continue;
    const lastSeparator = path.lastIndexOf("/");
    const drivingModel = modelDrivingTheRow(graph, node, `/${path}`);
    const treeNode: OutlinerTreeNode = {
      row: {
        row_id: nodeContentsRowId(stream, node.name, `/${path}`),
        label: path.slice(lastSeparator + 1),
        icon: "node_contents_row",
        ...(drivingModel === undefined ? {} : { drivenBy: `Driven by the Model node ${drivingModel.name}` }),
      },
      meaning: { kind: "node_contents_row", stream, node: node.name, path: `/${path}` },
      isOpenByDefault: false,
      children: [],
    };
    rowsByPath.set(path, treeNode);
    const parent = lastSeparator === -1 ? undefined : rowsByPath.get(path.slice(0, lastSeparator));
    (parent?.children ?? roots).push(treeNode);
  }
  return roots;
}

function graphNodeRow(stream: ListedStream, projectName: string, graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode): OutlinerTreeNode {
  const kindMark = cardKindOf(node);
  return {
    row: {
      row_id: nodeRowId(stream.stream, node.name),
      label: nodeTitle(node.name, node.type),
      icon: "graph_node",
      kindMark,
    },
    meaning: {
      kind: "node",
      stream: stream.stream,
      node: node.name,
      node_type: node.type,
      display_name: stream.display_name,
      project_name: projectName,
      kind_look: kindMark.look,
    },
    isOpenByDefault: false,
    children: nodeContentsRows(stream.stream, graph, node),
    alsoFoundBy: [nodeGraphCardKindWords(kindMark), node.type],
  };
}

/** The nodes of `nodes` in the group `group`. */
function nodesOfTheGroup(group: string, nodes: readonly StreamGraphNode[]): StreamGraphNode[] {
  return nodes.filter((node) => studioFieldsOfTheNode(node).group === group);
}

/** The rows of the nodes in the group `group`, or a row saying it holds none. */
function groupChildren(stream: ListedStream, projectName: string, group: string, graph: StreamGraph): OutlinerTreeNode[] {
  const nodeRows = nodesOfTheGroup(group, graph.nodes).map((node) => graphNodeRow(stream, projectName, graph, node));
  return nodeRows.length > 0 ? nodeRows : [leafNode({ row_id: `group:${stream.stream}/${group}/empty`, label: "No nodes", icon: "waiting", tone: "waiting" })];
}

/** The rows of a graph the runtime served: its groups, each holding its nodes, then the nodes in no group; or a row saying it holds none. */
function streamGraphRows(stream: ListedStream, projectName: string, graph: StreamGraph): OutlinerTreeNode[] {
  const { groups = [], nodes } = graph;
  if (nodes.length === 0 && groups.length === 0) return [leafNode({ row_id: `${streamRowId(stream.stream)}/empty`, label: "No nodes yet", icon: "waiting", tone: "waiting" })];
  const groupIds = new Set(groups.map((group) => group.id));
  const groupRows = groups.map(
    (group): OutlinerTreeNode => ({
      row: { row_id: `group:${stream.stream}/${group.id}`, label: group.title, icon: "graph_group" },
      meaning: { kind: "nothing_to_select" },
      isOpenByDefault: true,
      children: groupChildren(stream, projectName, group.id, graph),
    }),
  );
  const ungroupedNodeRows = nodes.filter((node) => {
    const { group } = studioFieldsOfTheNode(node);
    return group === null || !groupIds.has(group);
  }).map((node) => graphNodeRow(stream, projectName, graph, node));
  return [...groupRows, ...ungroupedNodeRows];
}

/** The rows under a stream: the groups and nodes of the graph the runtime served, whatever the stream is doing; or, with no graph read, a quiet row saying its nodes aren't read yet. */
function streamChildren(stream: ListedStream, projectName: string, graphReading: StreamGraphReading | undefined): OutlinerTreeNode[] {
  if (graphReading?.kind === "read") return streamGraphRows(stream, projectName, graphReading.graph);
  return [leafNode({ row_id: `${streamRowId(stream.stream)}/waiting`, label: "Nodes not read yet", icon: "waiting", tone: "waiting" })];
}

/** The streams of `streams` the runtime loaded from `project`'s folder. */
function streamsOfTheOpenProject(project: OpenProject, streams: readonly ListedStream[]): ListedStream[] {
  return streams.filter((stream) => stream.location?.project_directory === project.project.folder);
}

/** The open project's streams, each holding its groups and nodes; a row saying none are listed yet, or why listing them failed. */
function projectStreamNodes(project: OpenProject, listedStreams: ListedStreamsReading, streamGraphs: OutlinerStreamGraphReadings, openStream: string | null): OutlinerTreeNode[] {
  const openProject = project.project;
  switch (listedStreams.kind) {
    case "listing_failed":
    case "not_listed":
      return [leafNode({ row_id: "streams-waiting", label: "Streams not read yet", icon: "waiting", tone: "waiting" })];
    case "listed": {
      const streamsOfTheProject = streamsOfTheOpenProject(project, listedStreams.streams);
      if (streamsOfTheProject.length === 0) return [leafNode({ row_id: "streams-none", label: "No streams yet", icon: "waiting", tone: "waiting" })];
      return streamsOfTheProject.map(
        (stream): OutlinerTreeNode => ({
          row: {
            row_id: streamRowId(stream.stream),
            label: stream.display_name,
            icon: "stream",
            isSection: true,
            isCurrent: stream.stream === openStream,
          },
          meaning: { kind: "stream", stream: stream.stream, display_name: stream.display_name, project_name: openProject.name, project_folder: openProject.folder },
          isOpenByDefault: stream.stream === openStream,
          children: streamChildren(stream, openProject.name, streamGraphs[stream.stream]),
        }),
      );
    }
  }
}

/** The ids of the streams the outliner shows for `project`, whose graphs it reads. */
export function streamsTheOutlinerShows(project: OpenProject, listedStreams: ListedStreamsReading): string[] {
  return listedStreams.kind === "listed" ? streamsOfTheOpenProject(project, listedStreams.streams).map((stream) => stream.stream) : [];
}

/**
 * The outliner's rows that show for `project`, with what each stands for: a row shows when every row above it is open, and
 * the stream of the active tab, `openStream`, opens by default and reads as the current row. A search for `searchWords`
 * keeps only the rows whose name, or a node's kind or type, matches, with the rows above them, all open; `filter` keeps only the nodes it
 * lists, the same way.
 */
export function outlinerTreeOfTheProject(
  project: OpenProject,
  listedStreams: ListedStreamsReading,
  streamGraphs: OutlinerStreamGraphReadings,
  openStream: string | null,
  expansionChoices: OutlinerRowExpansionChoices,
  searchWords = "",
  filter: OutlinerFilter = OUTLINER_FILTER_OF_EVERY_NODE,
): OutlinerRow[] {
  return shownStudioTreeRows(studioTreeNodesMatching(outlinerTreeNodesFiltered(projectStreamNodes(project, listedStreams, streamGraphs, openStream), filter), searchWords), expansionChoices);
}

/**
 * The closed rows above the outliner's row `rowId` for `project`, top first, which open to show it, as a prim picked in a Scene view
 * shows under its node; `null` while the outliner has no such row, as before the node reports the prim.
 */
export function closedOutlinerRowIdsAbove(
  project: OpenProject,
  listedStreams: ListedStreamsReading,
  streamGraphs: OutlinerStreamGraphReadings,
  openStream: string | null,
  expansionChoices: OutlinerRowExpansionChoices,
  rowId: string,
): string[] | null {
  return closedStudioTreeRowIdsAbove(projectStreamNodes(project, listedStreams, streamGraphs, openStream), expansionChoices, rowId);
}
