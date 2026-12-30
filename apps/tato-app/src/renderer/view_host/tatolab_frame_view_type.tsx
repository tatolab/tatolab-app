// A view made with the view SDK, drawn in a frame of its own so its styles and the window's never
// mix, its one channel to Studio the MessagePort its bridge answers. Every view runs with full access,
// framed on the window's origin so its Image frames cross as `VideoFrame`s with no copy. A project
// view whose newer version is blocked keeps its frame on the version that last passed, over a bar
// saying why the newer one is blocked; the frame keeps its URL, so it does not reload.

import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { VIEW_PORT_HANDOVER, type TatolabViewManifest } from "@tatolab/tato-app-view-sdk";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { ListedStudioView } from "../../shared/tatolab_backend_contract";
import { StudioAreaHeaderRowOfAWaitingView, StudioAreaMenuShows, StudioAreaShowsLine } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { Plus } from "lucide-react";
import { nodeTitle } from "@tatolab/tato-app-core-views/shared/node_words";
import { compPreparingWords } from "@tatolab/tato-app-core-views/shared/comp_preparing_words";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { JsonValue, StopWatching, CompGraph, CompGraphNode, CompGraphReading, CompTabAddress, StudioViewHostServices, StudioViewNodeAddress, StudioViewTypeSource } from "./studio_view_contract";
import type { InputWiring } from "@tatolab/tato-app-view-sdk/pin_model/input_wiring";
import { inputValuesReadNow, nodeShownByTheArea, nodesOfTheStudioViewType, settingsTheViewNodeHolds, studioViewInputWiring, studioViewNodeAddressOf } from "./studio_view_node_wiring";
import { type RegisteredStudioViewType, type StudioAreaNodeShown, type StudioAreaOfTheView } from "./studio_view_type_registry";
import { hostServicesForAProjectsView } from "./host_services_for_a_projects_view";
import { TatolabViewBridge, type TatolabViewAreaServices } from "./tatolab_view_bridge";
import { WatchedStudioValue } from "./watched_studio_value";

const SYSTEM_DEVICES_A_VIEW_MAY_DECLARE = ["camera", "microphone"] as const;

/** The frame's permissions policy: the camera and microphone its manifest declares, and `'none'` for each it leaves out, since a frame on the window's origin otherwise inherits both. */
export function framePermissionsPolicyOf(manifest: TatolabViewManifest): string {
  return SYSTEM_DEVICES_A_VIEW_MAY_DECLARE.map((device) => (manifest.capabilities.includes(device) ? device : `${device} 'none'`)).join("; ");
}

interface TatolabViewOfAnArea {
  listed: ListedStudioView;
  manifest: TatolabViewManifest;
  area: StudioAreaOfTheView;
  hostServices: StudioViewHostServices;
}

/**
 * The view's frame, on its entry, served by a bridge that reads its inputs from `inputWiring`, writes its outputs onto `viewNode` and
 * reads its settings from `settingsHeld`, each followed as it changes; a reload of the frame is served by a new one. An `area` view's
 * settings are its area's; a `node` view's are what its node holds.
 */
function TatolabViewFrame({
  listed,
  manifest,
  area,
  hostServices,
  inputWiring,
  viewNode,
  settingsHeld,
}: TatolabViewOfAnArea & { inputWiring: Record<string, InputWiring>; viewNode: StudioViewNodeAddress | null; settingsHeld: JsonValue | undefined }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<TatolabViewBridge | null>(null);
  const inputWiringRef = useRef(inputWiring);
  inputWiringRef.current = inputWiring;
  const inputWiringAsJson = JSON.stringify(inputWiring);
  const viewNodeRef = useRef(viewNode);
  viewNodeRef.current = viewNode;
  const viewNodeAsJson = JSON.stringify(viewNode);
  const rememberSettingsRef = useRef(area.rememberSettings);
  rememberSettingsRef.current = area.rememberSettings;
  const [savedSettings] = useState(() => new WatchedStudioValue<{ saved: JsonValue | undefined }>({ saved: settingsHeld }));
  const savedSettingsAsJson = JSON.stringify(settingsHeld) ?? "";
  const savedSettingsRef = useRef(settingsHeld);
  savedSettingsRef.current = settingsHeld;

  useEffect(() => () => bridgeRef.current?.close(), []);
  useEffect(() => {
    savedSettings.publish({ saved: savedSettingsRef.current });
  }, [savedSettings, savedSettingsAsJson]);
  useEffect(() => {
    bridgeRef.current?.rewireInputs(inputWiringRef.current);
  }, [inputWiringAsJson]);
  useEffect(() => {
    bridgeRef.current?.readdress(viewNodeRef.current);
  }, [viewNodeAsJson]);

  const entryUrl = new URL(manifest.entry, listed.folder_url);
  const handTheFrameItsPort = () => {
    const frameWindow = frameRef.current?.contentWindow;
    if (frameWindow === null || frameWindow === undefined) return;
    bridgeRef.current?.close();
    const areaServices: TatolabViewAreaServices = {
      areaId: area.area_id,
      watchSavedSettings: (listener) => savedSettings.watch(({ saved }) => listener(saved)),
      readSavedSettings: () => savedSettings.readLatest().saved,
      rememberSettings: (settings) => rememberSettingsRef.current(settings),
      watchHeaderRow: area.header_row.watch,
      expansion: area.expansion,
    };
    const channel = new MessageChannel();
    const servicesOfTheView = listed.project === null ? hostServices : hostServicesForAProjectsView(hostServices);
    const bridge = new TatolabViewBridge(channel.port1, listed.view_type_id, manifest, servicesOfTheView, areaServices, inputWiringRef.current, viewNodeRef.current);
    bridge.start();
    bridgeRef.current = bridge;
    frameWindow.postMessage({ kind: VIEW_PORT_HANDOVER }, entryUrl.origin, [channel.port2]);
  };

  return (
    <iframe
      ref={frameRef}
      title={manifest.title}
      src={entryUrl.href}
      allow={framePermissionsPolicyOf(manifest)}
      referrerPolicy="no-referrer"
      className="size-full border-0 bg-studio-area"
      onLoad={handTheFrameItsPort}
      data-tatolab-view={listed.view_type_id}
    />
  );
}

/**
 * What a `node` view's area shows when the tab's graph wasn't read: the project's preparing or closing step while the runtime lists one, as it does while an
 * open loads the project, otherwise the runtime's reason as a failure. `viewStateAttribute` names the area's state for its caller.
 */
export function TheTabsGraphNotRead({
  compTab,
  because,
  hostServices,
  viewStateAttribute,
}: {
  compTab: CompTabAddress;
  because: string;
  hostServices: StudioViewHostServices;
  viewStateAttribute: "data-tatolab-view-state" | "data-comp-preview-state";
}) {
  const listedComps = useViewReading(hostServices.watchListedComps);
  const listedComp = listedComps?.kind === "listed" ? listedComps.comps.find((listed) => listed.comp === compTab.comp) : undefined;
  const waitingWords = compPreparingWords(listedComp, compTab.display_name);
  return (
    <TatolabViewWaiting>
      {waitingWords !== null ? (
        <WaitingState title={waitingWords.title} explanation={waitingWords.explanation} {...{ [viewStateAttribute]: "preparing" }} />
      ) : (
        <WaitingState isFailure title={`${compTab.display_name}'s graph wasn't read`} explanation={because} {...{ [viewStateAttribute]: "graph_not_read" }} />
      )}
    </TatolabViewWaiting>
  );
}

/** What a `node` view's area shows while there is no node to show: a header row of its own, under the name tab, over why, on the viewer's flat color. */
export function TatolabViewWaiting({ children }: { children: ReactNode }) {
  return (
    <div className="flex size-full flex-col">
      <StudioAreaHeaderRowOfAWaitingView />
      <div className="relative flex min-h-0 flex-1 flex-col bg-studio-viewer">{children}</div>
    </div>
  );
}

/** The `node` view of the active tab's node of its type the area shows, or what to do while the tab's graph has none. */
function TatolabNodeViewOfTheTab({ compTab, ...view }: TatolabViewOfAnArea & { compTab: CompTabAddress }) {
  const { comp: compId } = compTab;
  const { hostServices, listed, manifest } = view;
  const watchTheTabsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => hostServices.watchCompGraph(compId, listener), [hostServices, compId]);
  const graphReading = useViewReading(watchTheTabsGraph);
  const openProject = useViewReading(hostServices.watchOpenProject);
  // A setting set on the node reaches the graph reading only when the graph is read again, so the values the runtime announces since are read beside it.
  const [valuesReadNow, setValuesReadNow] = useState<ReadonlyMap<string, ReadonlyMap<string, JsonValue>>>(new Map());
  useEffect(() => hostServices.watchCompInputValues(compId, (reading) => setValuesReadNow((held) => inputValuesReadNow(held, reading))), [hostServices, compId]);
  if (graphReading === null) {
    return (
      <TatolabViewWaiting>
        <WaitingState title={`Reading ${compTab.display_name}'s graph`} data-tatolab-view-state="reading_the_graph" />
      </TatolabViewWaiting>
    );
  }
  if (graphReading.kind === "not_read") return <TheTabsGraphNotRead compTab={compTab} because={graphReading.because} hostServices={hostServices} viewStateAttribute="data-tatolab-view-state" />;
  const viewNode = nodeShownByTheArea(nodesOfTheStudioViewType(graphReading.graph, listed.view_type_id), view.area.node_shown.node_id);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  if (viewNode === null) {
    return (
      <TatolabViewWaiting>
        <WaitingState
          title={`${compTab.display_name} has no ${manifest.title} node`}
          explanation={`${manifest.title} shows its node in the comp's graph, each of its inputs reading what is wired into it. Add one, then wire into it while the comp runs.`}
          data-tatolab-view-state="no_view_node"
        >
          {projectFolder !== null && <AddTheViewNode projectFolder={projectFolder} graph={graphReading.graph} viewTypeId={listed.view_type_id} viewTitle={manifest.title} hostServices={hostServices} />}
        </WaitingState>
      </TatolabViewWaiting>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1">
        <TatolabViewFrame
          key={viewNode.id}
          {...view}
          inputWiring={studioViewInputWiring(compTab.comp, graphReading.graph, viewNode, manifest.inputs)}
          viewNode={studioViewNodeAddressOf(projectFolder, graphReading.graph, viewNode, compTab.display_name)}
          settingsHeld={settingsTheViewNodeHolds(manifest, viewNode, valuesReadNow.get(viewNode.id))}
        />
      </div>
      <StudioAreaShowsLine data-node-view-shows={viewNode.id}>
        {manifest.title} on the {nodeTitle(viewNode.name, viewNode.type)} node in {compTab.display_name}
      </StudioAreaShowsLine>
    </div>
  );
}

function TatolabNodeView(view: TatolabViewOfAnArea) {
  const activeCompTab = useViewReading(view.hostServices.watchActiveCompTab);
  if (activeCompTab === null) {
    return (
      <TatolabViewWaiting>
        <WaitingState title="No project is open" explanation={`Open a project with a ${view.manifest.title} node to show it here.`} data-tatolab-view-state="no_tab" />
      </TatolabViewWaiting>
    );
  }
  return <TatolabNodeViewOfTheTab key={activeCompTab.comp} {...view} compTab={activeCompTab} />;
}

/** A button that adds a node of the view type `viewTypeId` to `graph`'s project, live, with the runtime's words beside it when it refuses. */
export function AddTheViewNode({ projectFolder, graph, viewTypeId, viewTitle, hostServices }: { projectFolder: string; graph: CompGraph; viewTypeId: string; viewTitle: string; hostServices: StudioViewHostServices }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const compAsset = graph.asset ?? null;
  if (compAsset === null) return null;
  const addTheNode = () => {
    setIsAdding(true);
    setRefusal(null);
    void hostServices.transactInTheProject(projectFolder, [{ operation: "add_node", comp: compAsset, type: viewTypeId }], "commit", crypto.randomUUID()).then((applying) => {
      setIsAdding(false);
      if (applying.kind === "refused") setRefusal(applying.refusal.runtime_words);
      else if (applying.kind === "not_sent") setRefusal(applying.because);
    });
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <ActionButton icon={Plus} isDisabled={isAdding} onPressed={addTheNode} data-tatolab-view-add-node={viewTypeId}>
        Add a {viewTitle} node
      </ActionButton>
      {refusal !== null && <RefusalLine lead={`${viewTitle} wasn't added:`} words={refusal} />}
    </div>
  );
}

/** Which node of the view type `viewTypeId` the area shows in the active tab, at the top of its area's menu: "On the <node> node in <project>", and a choice of the others when the tab's graph has several; nothing before it has one. */
function WhereTheNodeViewsNodeIsInTheTab({ compTab, viewTypeId, nodeShown, hostServices }: { compTab: CompTabAddress; viewTypeId: string; nodeShown: StudioAreaNodeShown; hostServices: StudioViewHostServices }) {
  const { comp: compId } = compTab;
  const watchTheTabsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => hostServices.watchCompGraph(compId, listener), [hostServices, compId]);
  const graphReading = useViewReading(watchTheTabsGraph);
  const viewNodes: readonly CompGraphNode[] = graphReading?.kind === "read" ? nodesOfTheStudioViewType(graphReading.graph, viewTypeId) : [];
  const viewNode = nodeShownByTheArea(viewNodes, nodeShown.node_id);
  if (viewNode === null) return null;
  const titleOf = (node: CompGraphNode) => nodeTitle(node.name, node.type);
  return (
    <StudioAreaMenuShows
      words={`On the ${titleOf(viewNode)} node in ${compTab.display_name}`}
      data-node-view-whereabouts={viewNode.id}
      choices={viewNodes.map((node) => ({ choice: node.id, label: titleOf(node) }))}
      chosen={viewNode.id}
      onChosen={nodeShown.show}
      dataAttributeOfEachChoice="data-node-view-node-choice"
    />
  );
}

function WhereTheNodeViewsNodeIs({ viewTypeId, nodeShown, hostServices }: { viewTypeId: string; nodeShown: StudioAreaNodeShown; hostServices: StudioViewHostServices }) {
  const activeCompTab = useViewReading(hostServices.watchActiveCompTab);
  if (activeCompTab === null) return null;
  return <WhereTheNodeViewsNodeIsInTheTab key={activeCompTab.comp} compTab={activeCompTab} viewTypeId={viewTypeId} nodeShown={nodeShown} hostServices={hostServices} />;
}

/**
 * The area of the view `listed` around `children`: the bar saying its newer version is blocked under them, while the Studio keeps
 * serving the version that last passed, clear of the area's header row over the frame. The frame's place in the tree is the same
 * with the bar or without, so it never reloads.
 */
function TatolabViewOverItsNotice({ listed, children }: { listed: ListedStudioView; children: ReactNode }) {
  const [keptLine = "", ...blockedLines] = listed.newer_version_blocked_because?.split("\n") ?? [];
  return (
    <div className="flex size-full flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col bg-studio-viewer">{children}</div>
      {listed.newer_version_blocked_because !== null && (
        <div className="border-t">
          <RefusalLine tone="warning" layout="bar" lead={keptLine} words={blockedLines.join("\n")} data-newer-version-blocked={listed.view_type_id} />
        </div>
      )}
    </div>
  );
}

/** The view type `listed`, declared by `manifest` and brought by `broughtBy`: an `area` view's frame fills its area, and a `node` view's shows the active tab's node of its type. */
export function tatolabFrameViewType(listed: ListedStudioView, manifest: TatolabViewManifest, broughtBy: StudioViewTypeSource): RegisteredStudioViewType {
  return {
    view_type_id: listed.view_type_id,
    title: manifest.title,
    icon: manifest.icon === undefined ? "project_view" : { image_url: new URL(manifest.icon, listed.folder_url).href },
    brought_by: broughtBy,
    declared: manifest,
    renderInAnArea: (area, hostServices) => (
      <TatolabViewOverItsNotice listed={listed}>
        {manifest.placement === "area" ? (
          <TatolabViewFrame listed={listed} manifest={manifest} area={area} hostServices={hostServices} inputWiring={{}} viewNode={null} settingsHeld={area.saved_settings} />
        ) : (
          <TatolabNodeView listed={listed} manifest={manifest} area={area} hostServices={hostServices} />
        )}
      </TatolabViewOverItsNotice>
    ),
    renderItemsInTheAreaMenu:
      manifest.placement === "node" ? (area, hostServices) => <WhereTheNodeViewsNodeIs viewTypeId={listed.view_type_id} nodeShown={area.node_shown} hostServices={hostServices} /> : undefined,
  };
}
