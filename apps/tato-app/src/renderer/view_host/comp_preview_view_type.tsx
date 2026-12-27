// Preview: the active comp shown through whichever view node its graph holds — the Audio Video Preview the Core Nodes
// project brings, or a view the project's own project brings to show and steer its picture, as Gulf Project Neon's stage
// does — so the area a layout keeps for the picture shows each project the way it was made to be seen, not one view type
// that most projects hold no node of.

import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { StudioAreaMenuShows } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { nodeTitle } from "@tatolab/tato-app-core-views/shared/node_words";
import { Fragment, useCallback } from "react";
import type { StopWatching, CompGraph, CompGraphNode, CompGraphReading, CompTabAddress, StudioViewHostServices } from "./studio_view_contract";
import { nodeShownByTheArea } from "./studio_view_node_wiring";
import { projectViewIdOf, type ProjectStudioViewsReading, type RegisteredStudioViewType, type StudioAreaOfTheView, type StudioViewNotOpened, type StudioViewTypeRegistry } from "./studio_view_type_registry";
import { useWatchedStudioValue } from "./watched_studio_value";
import { AddTheViewNode, TatolabViewWaiting, TheTabsGraphNotRead } from "./tatolab_frame_view_type";

/** The id the Preview is registered under. */
export const COMP_PREVIEW_VIEW_TYPE_ID = "comp_preview";

/** The UUID of the Core Nodes project, which every project imports. */
const CORE_NODES_PROJECT = "ba5fc2b1-df25-4e86-bec3-aba1564d6233";

/** The Audio Video Preview the Core Nodes project brings, found by that project's UUID and the view's folder. */
export const AUDIO_VIDEO_PREVIEW_VIEW_TYPE = projectViewIdOf(CORE_NODES_PROJECT, "audio_video_preview");

/** The view types the Preview finds each view node's type among, followed as the open project's views are listed again. */
export type StudioViewTypesForThePreview = Pick<StudioViewTypeRegistry, "viewTypeWithId" | "viewTypeIdOf" | "projectStudioViews" | "projectViewTypesNotOpened">;

/** A node of a comp's graph that a `node` view shows, with that view's type. */
export interface CompViewNode {
  node: CompGraphNode;
  view_type: RegisteredStudioViewType;
}

/** The nodes of `graph` a `node` view of `viewTypes` shows, the Audio Video Preview's first, then the others in the graph's order. */
export function compViewNodesOf(graph: CompGraph, viewTypes: Pick<StudioViewTypesForThePreview, "viewTypeWithId" | "viewTypeIdOf">): CompViewNode[] {
  const audioVideoPreviewId = viewTypes.viewTypeIdOf(AUDIO_VIDEO_PREVIEW_VIEW_TYPE);
  const viewNodes = graph.nodes.flatMap((node): CompViewNode[] => {
    const viewType = viewTypes.viewTypeWithId(node.type);
    return viewType !== null && viewType.view_type_id === node.type && viewType.declared.placement === "node" ? [{ node, view_type: viewType }] : [];
  });
  return [...viewNodes.filter(({ view_type }) => view_type.view_type_id === audioVideoPreviewId), ...viewNodes.filter(({ view_type }) => view_type.view_type_id !== audioVideoPreviewId)];
}

/** The view a node of `graph` is that does not open, the Audio Video Preview first, then the first in the graph's order; `null` when each opens or the graph holds none. */
export function viewNotOpenedInTheGraph(graph: CompGraph, viewTypes: Pick<StudioViewTypesForThePreview, "viewTypeIdOf" | "projectViewTypesNotOpened">): StudioViewNotOpened | null {
  const audioVideoPreviewId = viewTypes.viewTypeIdOf(AUDIO_VIDEO_PREVIEW_VIEW_TYPE);
  const viewTypesNotOpened = viewTypes.projectViewTypesNotOpened();
  const notOpenedInTheGraph = graph.nodes.flatMap((node) => viewTypesNotOpened.filter((notOpened) => notOpened.view_type_id === node.type));
  return notOpenedInTheGraph.find((notOpened) => notOpened.view_type_id === audioVideoPreviewId) ?? notOpenedInTheGraph[0] ?? null;
}

/** The view node of `viewNodes` the area keeps showing, by `shownNodeId`, or the first; `null` when there are none. */
function compViewNodeShown(viewNodes: readonly CompViewNode[], shownNodeId: string | null): CompViewNode | null {
  const shownNode = nodeShownByTheArea(
    viewNodes.map(({ node }) => node),
    shownNodeId,
  );
  return viewNodes.find(({ node }) => node === shownNode) ?? null;
}

/** The graph of the comp `compTab` names, as the host reads it and each time it changes. */
function useGraphOfTheTab(compTab: CompTabAddress, hostServices: StudioViewHostServices): CompGraphReading | null {
  const { comp: compId } = compTab;
  const watchTheTabsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => hostServices.watchCompGraph(compId, listener), [hostServices, compId]);
  return useViewReading(watchTheTabsGraph);
}

interface PreviewOfAnArea {
  area: StudioAreaOfTheView;
  hostServices: StudioViewHostServices;
  viewTypes: StudioViewTypesForThePreview;
}

/** What the Preview shows while no view of `compTab`'s graph opens: the view that does not and why, why the project's views are not listed, or that the graph holds no view node, with an Audio Video Preview node to add where Core Nodes brings one. */
function NothingToPreview({ compTab, graph, projectStudioViews, hostServices, viewTypes }: Omit<PreviewOfAnArea, "area"> & { compTab: CompTabAddress; graph: CompGraph; projectStudioViews: ProjectStudioViewsReading }) {
  const openProject = useViewReading(hostServices.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const viewNotOpened = viewNotOpenedInTheGraph(graph, viewTypes);
  const audioVideoPreview = viewTypes.viewTypeWithId(AUDIO_VIDEO_PREVIEW_VIEW_TYPE);
  const addAnAudioVideoPreview = projectFolder !== null && audioVideoPreview !== null && (
    <AddTheViewNode projectFolder={projectFolder} graph={graph} viewTypeId={audioVideoPreview.view_type_id} viewTitle={audioVideoPreview.title} hostServices={hostServices} />
  );
  if (viewNotOpened !== null) {
    return (
      <TatolabViewWaiting>
        <WaitingState isFailure title={`${viewNotOpened.title} doesn't open`} explanation={viewNotOpened.because} data-comp-preview-state="view_not_opened">
          {addAnAudioVideoPreview}
        </WaitingState>
      </TatolabViewWaiting>
    );
  }
  if (projectStudioViews.kind === "not_listed") {
    return (
      <TatolabViewWaiting>
        <WaitingState isFailure title="The project's views couldn't be listed" explanation={projectStudioViews.because} data-comp-preview-state="views_not_listed" />
      </TatolabViewWaiting>
    );
  }
  if (projectStudioViews.kind === "none_open") {
    return (
      <TatolabViewWaiting>
        <WaitingState title="Waiting for the project's views" data-comp-preview-state="waiting_for_project_views" />
      </TatolabViewWaiting>
    );
  }
  return (
    <TatolabViewWaiting>
      <WaitingState
        title={`${compTab.display_name} has no view node to preview`}
        explanation="Preview shows the comp through a view node in its graph: an Audio Video Preview, or a view its project brings. Add one, then wire the comp's picture into it."
        data-comp-preview-state="no_view_node"
      >
        {addAnAudioVideoPreview}
      </WaitingState>
    </TatolabViewWaiting>
  );
}

/** The view of the view node of `compTab`'s graph the area shows, or why it shows none. */
function PreviewOfTheTab({ compTab, area, hostServices, viewTypes }: PreviewOfAnArea & { compTab: CompTabAddress }) {
  const projectStudioViews = useWatchedStudioValue(viewTypes.projectStudioViews);
  const graphReading = useGraphOfTheTab(compTab, hostServices);
  if (graphReading === null) {
    return (
      <TatolabViewWaiting>
        <WaitingState title={`Reading ${compTab.display_name}'s graph`} data-comp-preview-state="reading_the_graph" />
      </TatolabViewWaiting>
    );
  }
  if (graphReading.kind === "not_read") return <TheTabsGraphNotRead compTab={compTab} because={graphReading.because} hostServices={hostServices} viewStateAttribute="data-comp-preview-state" />;
  const shown = compViewNodeShown(compViewNodesOf(graphReading.graph, viewTypes), area.node_shown.node_id);
  if (shown === null) return <NothingToPreview compTab={compTab} graph={graphReading.graph} projectStudioViews={projectStudioViews} hostServices={hostServices} viewTypes={viewTypes} />;
  return (
    <Fragment key={`${shown.view_type.view_type_id}:${shown.node.id}`}>
      {shown.view_type.renderInAnArea({ ...area, node_shown: { ...area.node_shown, node_id: shown.node.id } }, hostServices)}
    </Fragment>
  );
}

function CompPreview(preview: PreviewOfAnArea) {
  const activeCompTab = useViewReading(preview.hostServices.watchActiveCompTab);
  if (activeCompTab === null) {
    return (
      <TatolabViewWaiting>
        <WaitingState title="No project is open" explanation="Open a project to preview it here." data-comp-preview-state="no_tab" />
      </TatolabViewWaiting>
    );
  }
  return <PreviewOfTheTab key={activeCompTab.comp} {...preview} compTab={activeCompTab} />;
}

/** Which view node the Preview shows, at the top of its area's menu: "<view> on the <node> node in <comp>", and a choice of the others when the graph holds several; nothing while it shows none. */
function WhichViewNodeThePreviewShowsInTheTab({ compTab, area, hostServices, viewTypes }: PreviewOfAnArea & { compTab: CompTabAddress }) {
  useWatchedStudioValue(viewTypes.projectStudioViews);
  const graphReading = useGraphOfTheTab(compTab, hostServices);
  const viewNodes = graphReading?.kind === "read" ? compViewNodesOf(graphReading.graph, viewTypes) : [];
  const shown = compViewNodeShown(viewNodes, area.node_shown.node_id);
  if (shown === null) return null;
  const titleOf = ({ node }: CompViewNode) => nodeTitle(node.name, node.type);
  return (
    <StudioAreaMenuShows
      words={`${shown.view_type.title} on the ${titleOf(shown)} node in ${compTab.display_name}`}
      data-comp-preview-shows={shown.node.id}
      choices={viewNodes.map((viewNode) => ({ choice: viewNode.node.id, label: `${titleOf(viewNode)} · ${viewNode.view_type.title}` }))}
      chosen={shown.node.id}
      onChosen={area.node_shown.show}
      dataAttributeOfEachChoice="data-project-preview-node-choice"
    />
  );
}

function WhichViewNodeThePreviewShows(preview: PreviewOfAnArea) {
  const activeCompTab = useViewReading(preview.hostServices.watchActiveCompTab);
  if (activeCompTab === null) return null;
  return <WhichViewNodeThePreviewShowsInTheTab key={activeCompTab.comp} {...preview} compTab={activeCompTab} />;
}

/**
 * The Preview as a view type of Studio's own, finding each view node's type among `viewTypesOf()`'s, which is read when an area draws
 * it, so the registry that holds the Preview can be the one it reads.
 */
export function compPreviewViewType(viewTypesOf: () => StudioViewTypesForThePreview): RegisteredStudioViewType {
  return {
    view_type_id: COMP_PREVIEW_VIEW_TYPE_ID,
    title: "Preview",
    icon: "preview",
    brought_by: { kind: "tato_studio" },
    declared: {
      description: "The active comp through the view node its graph holds: an Audio Video Preview, or a view its project brings.",
      placement: "area",
      inputs: [],
      outputs: [],
    },
    renderInAnArea: (area, hostServices) => <CompPreview area={area} hostServices={hostServices} viewTypes={viewTypesOf()} />,
    renderItemsInTheAreaMenu: (area, hostServices) => <WhichViewNodeThePreviewShows area={area} hostServices={hostServices} viewTypes={viewTypesOf()} />,
  };
}
