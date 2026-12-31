// The outliner's tree, derived from what the view is handed: the projects the runtime lists from the open
// project's folder, and each one's graph as the runtime renders it, its groups holding the nodes that name
// them as their `studio.group`, and each node what it holds, such as a scene's prims, under its own row. Each row is a name and a mark of what it is, as Blender's and Unreal's outliners draw them: no state, problem, count or type beside it.

import type { TreeRowPick, TreeViewRow } from "@tatolab/tato-app-view-sdk/design_system/tree_view";
import type { NodeGraphCardKind } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { nodeGraphCardKindWords } from "@tatolab/tato-app-view-sdk/design_system/node_graph/node_card_kind_mark";
import {
  studioFieldsOfTheNode,
  type ListedComp,
  type ListedCompsReading,
  type OpenProject,
  type CompGraph,
  type CompGraphAction,
  type CompGraphNode,
  type CompGraphReading,
  type StudioSelection,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { closedStudioTreeRowIdsAbove, shownStudioTreeRows, studioTreeNodesMatching, type StudioTreeNode } from "../shared/node_type_listing_tree";
import { nodeTitle } from "../shared/node_words";
import { EDITOR_VIEW_ROW_KIND } from "../shared/editor_view_row";
import { INSTANCES_ROW_KIND } from "../shared/instances_node";
import { modelDrivingTheRow } from "../scene/scene_view_subject";
import { cardKindOf } from "../shared/node_card_kind";
import { cardCollapsedEdits, deletedEdits, editedCompGraphOf, nameOfTheNewSubgraph, selectionCollapsedEdits, selectionFramedEdits } from "../shared/comp_graph_edits";
import { nodesTheSelectionHolds, nodesTheSelectionHoldsInTheComp, selectionOfTheNodes } from "../shared/nodes_of_the_selection";

/** The kinds of contents row that say something of their node rather than name a thing it holds. */
const ROW_KINDS_LEFT_OUT: ReadonlySet<string> = new Set([EDITOR_VIEW_ROW_KIND, INSTANCES_ROW_KIND]);

/** What a row stands for, so choosing it selects or opens the right thing. */
export type OutlinerRowMeaning =
  | { kind: "comp"; comp: string; display_name: string; project_name: string; project_folder: string }
  | { kind: "node"; comp: string; node: string; node_type: string; display_name: string; project_name: string; kind_look: NodeGraphCardKind["look"] }
  /** A row of what a node holds, as a prim of a Scene, by its node's name and its path among the node's contents. */
  | { kind: "node_contents_row"; comp: string; node: string; path: string }
  | { kind: "nothing_to_select" };

/** A row of the outliner and what it stands for. */
export interface OutlinerRow {
  row: TreeViewRow;
  meaning: OutlinerRowMeaning;
}

/** Rows the person opened or closed, by row id; every other row opens as the outliner opens it by default. */
export type OutlinerRowExpansionChoices = Readonly<Record<string, boolean>>;

/** Each project's graph as last read, by project id; a project absent from it has not been read yet. */
export type OutlinerCompGraphReadings = Readonly<Record<string, CompGraphReading>>;

type OutlinerTreeNode = StudioTreeNode<OutlinerRowMeaning>;

/** The id of the outliner's row for the project `project`. */
function compRowId(compId: string): string {
  return `comp:${compId}`;
}

/** The id of the outliner's row for the node named `node` of the project `project`. */
function nodeRowId(comp: string, node: string): string {
  return `node:${comp}/${node}`;
}

/** The id of the outliner's row for what the node named `node` of the project `project` holds at `path`, such as a prim at `/World/Chair`. */
function nodeContentsRowId(comp: string, node: string, path: string): string {
  return `contents:${comp}/${node}${path}`;
}

/** The rows that stand for `selection`: the one picked last, and every one selected with it. */
export function outlinerRowIdsOfTheSelection(selection: StudioSelection): { picked_last: string | null; all: ReadonlySet<string> } {
  switch (selection.kind) {
    case "nothing":
    case "project":
    case "wire":
      return { picked_last: null, all: new Set() };
    case "comp":
      return { picked_last: compRowId(selection.comp), all: new Set([compRowId(selection.comp)]) };
    case "node":
      return { picked_last: nodeRowId(selection.comp, selection.node), all: new Set([nodeRowId(selection.comp, selection.node)]) };
    case "nodes": {
      const pickedLastNode = selection.nodes.at(-1);
      return { picked_last: pickedLastNode === undefined ? null : nodeRowId(selection.comp, pickedLastNode), all: new Set(selection.nodes.map((node) => nodeRowId(selection.comp, node))) };
    }
    case "node_contents_row": {
      const rowId = nodeContentsRowId(selection.comp, selection.node, selection.path);
      return { picked_last: rowId, all: new Set([rowId]) };
    }
  }
}

/** The selection of `nodes` of `project`, or nothing when there are none. */
function selectionOfTheNodesOrNothing(comp: string, nodes: readonly string[]): StudioSelection {
  return selectionOfTheNodes(comp, nodes) ?? { kind: "nothing" };
}

/**
 * What the window selects after the node row of `picked` is picked `pick` while `selection` is selected: on its own, the
 * node alone; toggled, the nodes of its project selected with it, or without it if it was among them; extended, those nodes and
 * every node row of its project in `rowsShown` from the one picked last to it.
 */
export function selectionAfterTheOutlinerPick(selection: StudioSelection, picked: { comp: string; node: string }, pick: TreeRowPick, rowsShown: readonly OutlinerRow[]): StudioSelection {
  const selectedBefore = nodesTheSelectionHoldsInTheComp(selection, picked.comp);
  if (pick === "toggled") {
    return selectedBefore.includes(picked.node) ? selectionOfTheNodesOrNothing(picked.comp, selectedBefore.filter((node) => node !== picked.node)) : selectionOfTheNodesOrNothing(picked.comp, [...selectedBefore, picked.node]);
  }
  const pickedBefore = selectedBefore.at(-1);
  if (pick === "extended" && pickedBefore !== undefined) {
    const nodeRowsOfTheComp = rowsShown.flatMap(({ meaning }) => (meaning.kind === "node" && meaning.comp === picked.comp ? [meaning.node] : []));
    const fromIndex = nodeRowsOfTheComp.indexOf(pickedBefore);
    const toIndex = nodeRowsOfTheComp.indexOf(picked.node);
    if (fromIndex !== -1 && toIndex !== -1) {
      const rowsBetween = nodeRowsOfTheComp.slice(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex) + 1);
      const rowsBetweenEndingAtThePick = toIndex >= fromIndex ? rowsBetween : rowsBetween.reverse();
      return selectionOfTheNodesOrNothing(picked.comp, [...selectedBefore.filter((node) => !rowsBetweenEndingAtThePick.includes(node)), ...rowsBetweenEndingAtThePick]);
    }
  }
  return { kind: "node", comp: picked.comp, node: picked.node };
}

/** What the Outliner does to nodes, each as the Comp graph does it to selected cards: group them in a frame, collapse them into a subgraph, hide or show their pins, delete them, or rename one. */
export type OutlinerNodeEdit = { kind: "group" } | { kind: "collapse" } | { kind: "hide_pins" } | { kind: "show_pins" } | { kind: "delete" } | { kind: "rename"; name: string };

/** The nodes of one project an edit acts on, by name. */
export interface OutlinerNodesActedOn {
  comp: string;
  nodes: readonly string[];
}

/** The nodes an action chosen on the node row `row` acts on: every node selected with it, or the node alone when it isn't selected. */
export function nodesTheRowActsOn(selection: StudioSelection | null, row: { comp: string; node: string }): OutlinerNodesActedOn {
  const selectedNodes = nodesTheSelectionHoldsInTheComp(selection, row.comp);
  return { comp: row.comp, nodes: selectedNodes.includes(row.node) ? selectedNodes : [row.node] };
}

/** The graph actions `edit` sends for `actedOn`; or why there are none to send. */
export function outlinerNodeEdits(edit: OutlinerNodeEdit, actedOn: OutlinerNodesActedOn | null, compGraphs: OutlinerCompGraphReadings): { kind: "edits"; actions: CompGraphAction[] } | { kind: "cannot_edit"; because: string } {
  if (actedOn === null || actedOn.nodes.length === 0) return { kind: "cannot_edit", because: "Select the nodes first." };
  const graphReading = compGraphs[actedOn.comp];
  if (graphReading === undefined) return { kind: "cannot_edit", because: "The comp's graph isn't read yet." };
  if (graphReading.kind === "not_read") return { kind: "cannot_edit", because: graphReading.because };
  const editedGraph = editedCompGraphOf(graphReading.graph);
  if ("because" in editedGraph) return { kind: "cannot_edit", because: editedGraph.because };
  const { nodes } = actedOn;
  const actions = ((): CompGraphAction[] => {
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
        return nodeId === undefined ? [] : [{ operation: "rename_node", comp: editedGraph.compAsset, node: nodeId, name: edit.name }];
      }
    }
  })();
  if (actions.length > 0) return { kind: "edits", actions };
  return { kind: "cannot_edit", because: edit.kind === "hide_pins" || edit.kind === "show_pins" ? "Their pins already show that way." : "The nodes aren't in the comp's graph." };
}

/** Whether every node of `actedOn` hides its pins, so the Outliner offers Show pins rather than Hide pins; `false` while its graph isn't read. */
export function doTheNodesHideTheirPins(actedOn: OutlinerNodesActedOn, compGraphs: OutlinerCompGraphReadings): boolean {
  const graphReading = compGraphs[actedOn.comp];
  if (graphReading?.kind !== "read") return false;
  return actedOn.nodes.every((nodeName) => {
    const node = graphReading.graph.nodes.find((graphNode) => graphNode.name === nodeName);
    return node !== undefined && studioFieldsOfTheNode(node).collapsed === true;
  });
}

/** The edit Group selected nodes sends for `selection`: a labeled group of its nodes, as the Comp graph's F frames them; or why there is none to send. */
export function groupOfTheSelectedNodes(selection: StudioSelection | null, compGraphs: OutlinerCompGraphReadings): { kind: "groups"; actions: CompGraphAction[] } | { kind: "cannot_group"; because: string } {
  const selectedNodes = nodesTheSelectionHolds(selection);
  if (selectedNodes === null) return { kind: "cannot_group", because: "Select the nodes to group first." };
  const grouping = outlinerNodeEdits({ kind: "group" }, selectedNodes, compGraphs);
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

/** The rows of `roots` that `filter` keeps: each node row it lists, with the rows above it, open; a row of no node goes with its project's rows. */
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
 * of the editor view a node draws for a Scene view, which it holds only while the view is open, and the row an Instances node
 * counts its copies in, so the node is one row however many it draws. A row a Model node of `graph` drives says so.
 */
function nodeContentsRows(compId: string, graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode): OutlinerTreeNode[] {
  const roots: OutlinerTreeNode[] = [];
  const rowsByPath = new Map<string, OutlinerTreeNode>();
  for (const contentsRow of node.components.contents ?? []) {
    const path = pathWithoutOuterSeparators(contentsRow.path);
    if (path === "" || rowsByPath.has(path) || ROW_KINDS_LEFT_OUT.has(contentsRow.kind)) continue;
    const lastSeparator = path.lastIndexOf("/");
    const drivingModel = modelDrivingTheRow(graph, node, `/${path}`);
    const treeNode: OutlinerTreeNode = {
      row: {
        row_id: nodeContentsRowId(compId, node.name, `/${path}`),
        label: path.slice(lastSeparator + 1),
        icon: "node_contents_row",
        ...(drivingModel === undefined ? {} : { drivenBy: `Driven by the Model node ${drivingModel.name}` }),
      },
      meaning: { kind: "node_contents_row", comp: compId, node: node.name, path: `/${path}` },
      isOpenByDefault: false,
      children: [],
    };
    rowsByPath.set(path, treeNode);
    const parent = lastSeparator === -1 ? undefined : rowsByPath.get(path.slice(0, lastSeparator));
    (parent?.children ?? roots).push(treeNode);
  }
  return roots;
}

function graphNodeRow(listed: ListedComp, projectName: string, graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode): OutlinerTreeNode {
  const kindMark = cardKindOf(node);
  return {
    row: {
      row_id: nodeRowId(listed.comp, node.name),
      label: nodeTitle(node.name, node.type),
      icon: "graph_node",
      kindMark,
    },
    meaning: {
      kind: "node",
      comp: listed.comp,
      node: node.name,
      node_type: node.type,
      display_name: listed.display_name,
      project_name: projectName,
      kind_look: kindMark.look,
    },
    isOpenByDefault: false,
    children: nodeContentsRows(listed.comp, graph, node),
    alsoFoundBy: [nodeGraphCardKindWords(kindMark), node.type],
  };
}

/** The nodes of `nodes` in the group `group`. */
function nodesOfTheGroup(group: string, nodes: readonly CompGraphNode[]): CompGraphNode[] {
  return nodes.filter((node) => studioFieldsOfTheNode(node).group === group);
}

/** The rows of the nodes in the group `group`, or a row saying it holds none. */
function groupChildren(listed: ListedComp, projectName: string, group: string, graph: CompGraph): OutlinerTreeNode[] {
  const nodeRows = nodesOfTheGroup(group, graph.nodes).map((node) => graphNodeRow(listed, projectName, graph, node));
  return nodeRows.length > 0 ? nodeRows : [leafNode({ row_id: `group:${listed.comp}/${group}/empty`, label: "No nodes", icon: "waiting", tone: "waiting" })];
}

/** The rows of a graph the runtime served: its groups, each holding its nodes, then the nodes in no group; or a row saying it holds none. */
function compGraphRows(listed: ListedComp, projectName: string, graph: CompGraph): OutlinerTreeNode[] {
  const { groups = [], nodes } = graph;
  if (nodes.length === 0 && groups.length === 0) return [leafNode({ row_id: `${compRowId(listed.comp)}/empty`, label: "No nodes yet", icon: "waiting", tone: "waiting" })];
  const groupIds = new Set(groups.map((group) => group.id));
  const groupRows = groups.map(
    (group): OutlinerTreeNode => ({
      row: { row_id: `group:${listed.comp}/${group.id}`, label: group.title, icon: "graph_group" },
      meaning: { kind: "nothing_to_select" },
      isOpenByDefault: true,
      children: groupChildren(listed, projectName, group.id, graph),
    }),
  );
  const ungroupedNodeRows = nodes.filter((node) => {
    const { group } = studioFieldsOfTheNode(node);
    return group === null || !groupIds.has(group);
  }).map((node) => graphNodeRow(listed, projectName, graph, node));
  return [...groupRows, ...ungroupedNodeRows];
}

/** The rows under a project: the groups and nodes of the graph the runtime served, whatever the project is doing; or, with no graph read, a quiet row saying its nodes aren't read yet. */
function compChildren(listed: ListedComp, projectName: string, graphReading: CompGraphReading | undefined): OutlinerTreeNode[] {
  if (graphReading?.kind === "read") return compGraphRows(listed, projectName, graphReading.graph);
  return [leafNode({ row_id: `${compRowId(listed.comp)}/waiting`, label: "Nodes not read yet", icon: "waiting", tone: "waiting" })];
}

/** The projects of `projects` the runtime loaded from `project`'s folder. */
function compsOfTheOpenProject(project: OpenProject, comps: readonly ListedComp[]): ListedComp[] {
  return comps.filter((comp) => comp.location?.project_directory === project.project.folder);
}

/** The open project's comps, each holding its groups and nodes; a row saying none are listed yet, or why listing them failed. */
function projectCompNodes(project: OpenProject, listedComps: ListedCompsReading, compGraphs: OutlinerCompGraphReadings, openComp: string | null): OutlinerTreeNode[] {
  const openProject = project.project;
  switch (listedComps.kind) {
    case "listing_failed":
    case "not_listed":
      return [leafNode({ row_id: "comps-waiting", label: "Comps not read yet", icon: "waiting", tone: "waiting" })];
    case "listed": {
      const compsOfTheProject = compsOfTheOpenProject(project, listedComps.comps);
      if (compsOfTheProject.length === 0) return [leafNode({ row_id: "comps-none", label: "No comps yet", icon: "waiting", tone: "waiting" })];
      return compsOfTheProject.map(
        (listed): OutlinerTreeNode => ({
          row: {
            row_id: compRowId(listed.comp),
            label: listed.display_name,
            icon: "comp",
            isSection: true,
            isCurrent: listed.comp === openComp,
          },
          meaning: { kind: "comp", comp: listed.comp, display_name: listed.display_name, project_name: openProject.name, project_folder: openProject.folder },
          isOpenByDefault: listed.comp === openComp,
          children: compChildren(listed, openProject.name, compGraphs[listed.comp]),
        }),
      );
    }
  }
}

/** The ids of the projects the outliner shows for `project`, whose graphs it reads. */
export function compsTheOutlinerShows(project: OpenProject, listedComps: ListedCompsReading): string[] {
  return listedComps.kind === "listed" ? compsOfTheOpenProject(project, listedComps.comps).map((listed) => listed.comp) : [];
}

/**
 * The outliner's rows that show for `project`, with what each stands for: a row shows when every row above it is open, and
 * the project of the active tab, `openComp`, opens by default and reads as the current row. A search for `searchWords`
 * keeps only the rows whose name, or a node's kind or type, matches, with the rows above them, all open; `filter` keeps only the nodes it
 * lists, the same way.
 */
export function outlinerTreeOfTheProject(
  project: OpenProject,
  listedComps: ListedCompsReading,
  compGraphs: OutlinerCompGraphReadings,
  openComp: string | null,
  expansionChoices: OutlinerRowExpansionChoices,
  searchWords = "",
  filter: OutlinerFilter = OUTLINER_FILTER_OF_EVERY_NODE,
): OutlinerRow[] {
  return shownStudioTreeRows(studioTreeNodesMatching(outlinerTreeNodesFiltered(projectCompNodes(project, listedComps, compGraphs, openComp), filter), searchWords), expansionChoices);
}

/**
 * The closed rows above the outliner's row `rowId` for `project`, top first, which open to show it, as a prim picked in a Scene view
 * shows under its node; `null` while the outliner has no such row, as before the node reports the prim.
 */
export function closedOutlinerRowIdsAbove(
  project: OpenProject,
  listedComps: ListedCompsReading,
  compGraphs: OutlinerCompGraphReadings,
  openComp: string | null,
  expansionChoices: OutlinerRowExpansionChoices,
  rowId: string,
): string[] | null {
  return closedStudioTreeRowIdsAbove(projectCompNodes(project, listedComps, compGraphs, openComp), expansionChoices, rowId);
}
