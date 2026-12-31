import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { modelForTheSceneObjectEdits } from "../scene/model_for_a_scene_object";
import { holdsAModelWhosePartMayBeMissing } from "../scene/missing_object_of_a_model";
import { useTheDisplayViewOfTheProject } from "../shared/display_view_of_the_project";
import { projectFolderOfTheComp } from "../shared/project_folder_of_the_comp";
import { useAssetsOfTheProject } from "../shared/use_assets_of_the_project";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { NODE_GRAPH_CARD_PREVIEW_NARROWEST_WIDTH_PX, NodeGraphCardPreview } from "@tatolab/tato-app-view-sdk/design_system/node_graph/node_card";
import { NodeGraphCanvas } from "@tatolab/tato-app-view-sdk/design_system/node_graph_canvas";
import type { NodeGraphCardStandingPictures } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_flow_elements";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { ValueTheWireCarries } from "../properties/value_the_wire_carries";
import { isAMaterialNode, isAPictureOfTheMaterial } from "../shared/material_node";
import { CompGraphRefusedWireCard } from "./comp_graph_refused_wire_card";
import { changeMarksOf, CompGraphPendingChangeBars, pendingChangesInTheComp } from "./comp_graph_pending_changes";
import { useSettlingAPendingChange } from "../shared/settling_a_pending_change";
import { CompGraphCardLiveOutputShown } from "./comp_graph_card_live_output";
import { liveWordsOfTheLinksOf } from "./comp_graph_wire_picture";
import type { NodeGraphCanvasEditing, NodeGraphCanvasNodeAskedFromOutside, NodeGraphCanvasPoint, NodeGraphCanvasViewport, NodeGraphCardCode } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { FormDialog } from "@tatolab/tato-app-view-sdk/design_system/form_dialog";
import { SearchPopover, type SearchPopoverAction } from "@tatolab/tato-app-view-sdk/design_system/search_popover";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import { Plus, Store, Timer } from "lucide-react";
import { ReadOnlyBanner } from "@tatolab/tato-app-view-sdk/design_system/read_only_banner";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { ImportedProject, NodeTypeSearchAsk, StopWatching, StudioSelection, TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { graphAddressOfTheCompsOwnLevel, type GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import { valuesOfTheInputsNotAmongThePorts } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs_not_among_its_ports";
import { InputControlBinderContext, useInputControlsOfTheFrame, useInputValuesOfTheComp } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import {
  nodeTypeDescriptionsByType,
  type ListedCompsReading,
  type OpenProjectReading,
  type ProjectTransactionsReading,
  type CompGraphAction,
  type CompGraphNode,
  type CompGraphNodeStudioFields,
  type CompGraphReading,
  type CompTabAddress,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { wiresReadAtTheLevel } from "../shared/node_pins_of_the_graph";
import { useNodeTypesOfTheProject } from "../shared/use_node_types_of_the_project";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { CompGraphEditRefusalBar } from "../shared/comp_graph_edit_refusal_bar";
import { codeOfTheNodeType, openTheCodeOfTheNodeType } from "../shared/code_of_the_node_type";
import { CODE_VIEW_TYPE_ID } from "../shared/files_the_code_view_opens";
import { NewNodeFileForm } from "../shared/new_node_file_form";
import { compPreparingWords } from "../shared/comp_preparing_words";
import { ProjectConditionBarsHolder, CompDiagnosticBars } from "../shared/project_condition_bar";
import type { CompDiagnosticLine, CompDiagnosticLink } from "../shared/project_condition_words";
import { compGraphCanvasContents, type CompGraphCanvasContents } from "./comp_graph_canvas_contents";
import { useCompGraphEditsSentToTheRuntime } from "../shared/comp_graph_edit_sending";
import {
  arrayEditedEdits,
  bundleOpenedEdits,
  cardCollapsedEdits,
  cardLetGoOverALinkEdits,
  cardsMovedEdits,
  generatorSubgraphPlacedEdits,
  importedCompPlacedEdits,
  deletedEdits,
  doesTheGraphShowTheStudioSentAhead,
  editedCompGraphOf,
  frameChangedEdits,
  frameRemovedEdits,
  linkIdAsTheCanvasKeysIt,
  linkDisconnectedEdits,
  nodePlacedEdits,
  noteChangedEdits,
  notePlacedEdits,
  pinsWiredEdits,
  selectionCollapsedEdits,
  selectionFramedEdits,
  studioFieldsSetBy,
  subgraphRefreshedEdits,
  subgraphUnlockedEdits,
  nameOfTheNewSubgraph,
  type EditedCompGraph,
  type LooseWire,
} from "../shared/comp_graph_edits";
import { isTheSameLevel, levelOfTheSelection, nodesTheSelectionHoldsInTheComp, selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import { levelOfTheSubgraphsSteppedThrough, selectionOfTheSubgraphSteppedOutOf, compGraphLevelReached, theSubgraphKeepingTheLevelReadOnly, whyTheInsideOfTheSubgraphIsReadOnly } from "../shared/comp_graph_levels";
import { linkCandidatesRequestOf, portsALooseWireFits, wireFitsOfTheAnswer } from "./comp_graph_wire_fits";
import { graphGeneratorOfTheSearchItem, graphGeneratorSearchItems, importedCompOfTheSearchItem, importedCompSearchItems, nodeTypeSearchItems, nodeTypeSearchNarrowing, nodeTypeSearchPreviewCard, nodeTypesTheSearchOffers } from "./comp_graph_node_type_search";
import { doesChoosingThePackageAddIt, marketplaceChoiceOfTheSearchItem, marketplaceSearchItems } from "./comp_graph_marketplace_search";
import { useMarketplaceOfTheNodeSearch } from "./use_marketplace_of_the_node_search";
import { NODE_TYPE_CATEGORIES_WORDS, NODE_TYPES_SERVED_WITH_NO_CATEGORY_WORDS } from "../shared/node_type_category_path";
import { CompGraphSubgraphReadOnlyBanner, CompGraphSubgraphTrail } from "./comp_graph_subgraph_strip";
import { areNodeTimesShown, isTheSamePlaceLeft, settingsWithNodeTimesShown, settingsWithTheCompLeft, whereTheCompWasLeft, type WhereACompWasLeft } from "./comp_graph_where_left";
import { TimeOfTheNodeOnItsCard, WithTheLiveFigures } from "./live_figures_on_the_graph";
import { useSelectionShownOnTheGraph } from "./selection_shown_on_the_graph";
import { openingTaken, settingsWithTheOpeningTaken } from "../shared/opening_taken";
import { linkOfTheSelection, selectionOfTheLink } from "../shared/wire_of_the_selection";

const NOTHING_TO_WATCH: StopWatching = () => undefined;

/** How far each node placed with ⇧↵ lands from the one before, so a run of them can be told apart. */
const NEXT_PLACED_NODE_OFFSET = 36;

/** The search over a loose wire offers no way on beside its field. */


/** Where the Add node search was asked for, the wire it was dragged off when it was, and the port of each node type the runtime answered that wire fits; `null` until it answers, or when it did not, so the search judges nothing. */
interface NodeTypeSearchAsked {
  at: NodeGraphCanvasPoint;
  looseWire: LooseWire | null;
  portsTheWireFits: ReadonlyMap<string, string> | null;
}

/** The loose wire a node of `nodeType` placed from `asked` is linked to and the port of the placed node that links it, as the runtime answered; `null` for none. */
function wiredToTheLooseWire(asked: NodeTypeSearchAsked, nodeType: string): { looseWire: LooseWire; port: string } | null {
  const port = asked.portsTheWireFits?.get(nodeType);
  return asked.looseWire === null || port === undefined ? null : { looseWire: asked.looseWire, port };
}

/** The issue that opens an import as a project of its own, where it can be edited. */
const OPENING_AN_IMPORT_TO_EDIT_ARRIVES_WITH = "tatolab/tatolab-app#133";

const NO_SUBGRAPHS_STEPPED_THROUGH: readonly CompGraphNode[] = [];

/** Why no edit can be sent to `editedGraph`, the graph of a project of the import `importedProjectName` (`null` for the project's own); `null` when one can. */
function whyNoEditCanBeSentTo(editedGraph: EditedCompGraph | { because: string } | null, importedProjectName: string | null): string | null {
  if (importedProjectName !== null) return `${importedProjectName} is an import`;
  if (editedGraph === null) return "The graph isn't read yet";
  return "because" in editedGraph ? editedGraph.because : null;
}

/** The import a project is, by its name, when the open project imports the project the runtime lists it from; `null` for the project's own. */
function importedProjectNameOfTheComp(comp: string, openProject: OpenProjectReading | null, listedComps: ListedCompsReading | null): string | null {
  if (openProject?.kind !== "read" || listedComps?.kind !== "listed") return null;
  const projectDirectory = projectFolderOfTheComp(listedComps, comp);
  if (projectDirectory === null || projectDirectory === openProject.open_project.project.folder) return null;
  const importedProject = openProject.open_project.imports.find((imported) => imported.source.kind === "folder" && imported.source.project.folder === projectDirectory);
  return importedProject === undefined ? null : importedProject.name;
}

const NO_IMPORTS: readonly ImportedProject[] = [];

/** The graph of the comp tab shown, read while the view is drawn. */
function CompGraphOfTheTab({
  connection,
  inputValues,
  compTab,
  select,
  nodeTypeSearchAsk,
  answerTheNodeTypeSearchAsk,
}: {
  connection: TatoAppViewConnection;
  inputValues: InputValues;
  compTab: CompTabAddress;
  select: (selection: StudioSelection) => void;
  /** Studio's ask, from Project › Node › Add node…, that the tab's node type search open, by its id; `null` while none waits. */
  nodeTypeSearchAsk: string | null;
  /** Told the ask `ask` was taken: its search opened, or its refusal shown. */
  answerTheNodeTypeSearchAsk: (ask: string) => void;
}) {
  const watchTheTabsGraph = useCallback(
    (listener: (reading: CompGraphReading) => void): StopWatching => connection.watchCompGraph(compTab.comp, listener),
    [connection, compTab.comp],
  );
  const graphReading = useViewReading(watchTheTabsGraph);
  const selection = useViewReading(connection.watchSelection);
  const openProject = useViewReading(connection.watchOpenProject);
  const listedComps = useViewReading(connection.watchListedComps);
  const [subgraphNamesSteppedThrough, setSubgraphNamesSteppedThrough] = useState<readonly string[]>([]);
  const levelShown = useMemo(() => (graphReading?.kind === "read" ? compGraphLevelReached(graphReading.graph, subgraphNamesSteppedThrough) : null), [graphReading, subgraphNamesSteppedThrough]);
  const subgraphsSteppedThrough = levelShown?.subgraphs_stepped_through ?? NO_SUBGRAPHS_STEPPED_THROUGH;
  const innermostSubgraph = subgraphsSteppedThrough.at(-1) ?? null;
  const subgraphKeepingTheLevelReadOnly = theSubgraphKeepingTheLevelReadOnly(subgraphsSteppedThrough);
  const levelOfTheEdits = useMemo(() => levelOfTheSubgraphsSteppedThrough(subgraphsSteppedThrough), [subgraphsSteppedThrough]);
  const nodesSelectedAtTheLevelShown = useMemo(() => nodesTheSelectionHoldsInTheComp(selection, compTab.comp, levelOfTheEdits), [selection, compTab.comp, levelOfTheEdits]);
  const linkSelectedAtTheLevelShown = useMemo(() => {
    if (selection?.kind !== "wire" || selection.comp !== compTab.comp || levelShown === null || !isTheSameLevel(levelOfTheSelection(selection), levelOfTheEdits)) return null;
    const link = linkOfTheSelection(levelShown.graph.links, selection);
    return link === undefined ? null : linkIdAsTheCanvasKeysIt(link);
  }, [selection, compTab.comp, levelShown, levelOfTheEdits]);
  const listedComp = listedComps?.kind === "listed" ? listedComps.comps.find((listing) => listing.comp === compTab.comp) : undefined;
  const projectFolder = listedComp?.location?.project_directory ?? null;
  const projectCondition = listedComp?.condition ?? null;
  const nodeTypesReading = useNodeTypesOfTheProject(connection, projectFolder);
  const displayView = useTheDisplayViewOfTheProject(connection, projectFolder);
  const nodeTypesOfTheProject = nodeTypesReading?.kind === "listed" ? nodeTypesReading.node_types : null;
  const describedByType = useMemo(() => nodeTypeDescriptionsByType(nodeTypesOfTheProject?.described ?? []), [nodeTypesOfTheProject]);
  const valuesNotAmongThePorts = useMemo(() => (graphReading?.kind === "read" ? valuesOfTheInputsNotAmongThePorts(graphReading.graph, describedByType) : []), [graphReading, describedByType]);
  useInputValuesOfTheComp(connection, inputValues, compTab.comp, projectFolder, valuesNotAmongThePorts);
  const compAsset = graphReading?.kind === "read" ? (graphReading.graph.asset ?? null) : null;
  const valuesOfTheLevelShown = useMemo(
    (): GraphAddress | null => {
      const compsOwnLevel = graphAddressOfTheCompsOwnLevel(projectFolder, compAsset);
      return compsOwnLevel === null ? null : { ...compsOwnLevel, level: levelOfTheEdits };
    },
    [projectFolder, compAsset, levelOfTheEdits],
  );
  const assetsOfTheProject = useAssetsOfTheProject(connection, projectFolder, levelShown !== null && holdsAModelWhosePartMayBeMissing(levelShown.graph));
  // Each reading is drawn from the one before, so the cards of the nodes it left as they were are not drawn again.
  const canvasContentsBefore = useRef<CompGraphCanvasContents | null>(null);
  const canvasContents = useMemo(
    () =>
      levelShown === null
        ? null
        : compGraphCanvasContents(
            levelShown.graph,
            describedByType,
            canvasContentsBefore.current,
            valuesOfTheLevelShown,
            levelShown.subgraphs_stepped_through.length === 0 ? projectCondition : null,
            wiresReadAtTheLevel(compTab.comp, valuesOfTheLevelShown),
            assetsOfTheProject,
          ),
    [levelShown, describedByType, valuesOfTheLevelShown, projectCondition, compTab.comp, assetsOfTheProject],
  );
  useLayoutEffect(() => {
    canvasContentsBefore.current = canvasContents;
  }, [canvasContents]);
  const subgraphNamesReached = subgraphsSteppedThrough.map((subgraph) => subgraph.name).join("/");
  useEffect(() => {
    if (levelShown !== null && levelShown.subgraphs_stepped_through.length < subgraphNamesSteppedThrough.length) {
      setSubgraphNamesSteppedThrough(levelShown.subgraphs_stepped_through.map((subgraph) => subgraph.name));
    }
  }, [levelShown, subgraphNamesSteppedThrough.length]);
  const stepToTheLevel = useCallback(
    (depth: number) => {
      const depthReached = Math.max(depth, 0);
      const selectionOfTheSubgraph = selectionOfTheSubgraphSteppedOutOf(compTab.comp, subgraphsSteppedThrough, depthReached);
      if (selectionOfTheSubgraph !== null && nodesSelectedAtTheLevelShown.length > 0) select(selectionOfTheSubgraph);
      setSubgraphNamesSteppedThrough((namesBefore) => namesBefore.slice(0, depthReached));
    },
    [subgraphsSteppedThrough, nodesSelectedAtTheLevelShown, compTab.comp, select],
  );
  const stepInsideTheSubgraph = useCallback(
    (subgraphName: string) => {
      setSubgraphNamesSteppedThrough(subgraphNamesReached === "" ? [subgraphName] : [...subgraphNamesReached.split("/"), subgraphName]);
    },
    [subgraphNamesReached],
  );
  const subgraphDepth = subgraphsSteppedThrough.length;
  useEffect(() => {
    if (subgraphDepth === 0) return;
    const stepUpOnU = (event: KeyboardEvent) => {
      const isTyping = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || (event.target instanceof HTMLElement && event.target.isContentEditable);
      if (isTyping || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || (event.key !== "u" && event.key !== "U")) return;
      event.preventDefault();
      stepToTheLevel(subgraphDepth - 1);
    };
    window.addEventListener("keydown", stepUpOnU);
    return () => window.removeEventListener("keydown", stepUpOnU);
  }, [subgraphDepth, stepToTheLevel]);
  const importedProjectName = importedProjectNameOfTheComp(compTab.comp, openProject, listedComps);
  const areaSettings = useViewReadingSoFar(connection.watchSettings);
  const areaSettingsRead = areaSettings.kind === "read" ? areaSettings.reading : null;
  const viewportWhereTheCompWasLeft = useMemo(() => whereTheCompWasLeft(areaSettingsRead, compTab.comp)?.viewport ?? null, [areaSettingsRead, compTab.comp]);
  const areaSettingsLastSent = useRef<{ settings: ViewSettings } | null>(null);
  const settingsToBuildOn = useRef<ViewSettings>(null);
  if (areaSettingsLastSent.current !== null && JSON.stringify(areaSettingsLastSent.current.settings) === JSON.stringify(areaSettingsRead)) areaSettingsLastSent.current = null;
  settingsToBuildOn.current = areaSettingsLastSent.current?.settings ?? areaSettingsRead;
  const rememberTheSettings = useCallback(
    (settings: NonNullable<ViewSettings>) => {
      const sent = { settings };
      areaSettingsLastSent.current = sent;
      settingsToBuildOn.current = settings;
      void connection.rememberSettings(settings).then((answer) => {
        if (answer.kind === "refused" && areaSettingsLastSent.current === sent) areaSettingsLastSent.current = null;
      });
    },
    [connection],
  );
  const keepWhereTheCompWasLeft = useCallback(
    (left: Partial<WhereACompWasLeft>) => {
      const before = whereTheCompWasLeft(settingsToBuildOn.current, compTab.comp);
      const whereNow: WhereACompWasLeft = {
        viewport: left.viewport !== undefined ? left.viewport : (before?.viewport ?? null),
        selected_node: left.selected_node !== undefined ? left.selected_node : (before?.selected_node ?? null),
      };
      if (before !== null && isTheSamePlaceLeft(before, whereNow)) return;
      rememberTheSettings(settingsWithTheCompLeft(settingsToBuildOn.current, compTab.comp, whereNow));
    },
    [rememberTheSettings, compTab.comp],
  );
  const openingBefore = areaSettings.kind === "read" ? { taken: openingTaken(areaSettings.reading) } : null;
  const takeTheOpening = useCallback((openingId: string) => rememberTheSettings(settingsWithTheOpeningTaken(settingsToBuildOn.current, openingId)), [rememberTheSettings]);
  const cardsToBringIntoView = useSelectionShownOnTheGraph({
    openedOn: useViewReading(connection.watchOpenedOn),
    openingBefore,
    comp: compTab.comp,
    selection,
    graph: graphReading?.kind === "read" ? graphReading.graph : null,
    takeTheOpening,
    stepInside: setSubgraphNamesSteppedThrough,
  });
  const hasTheSelectionBeenRestored = useRef(false);
  useEffect(() => {
    if (hasTheSelectionBeenRestored.current || areaSettingsRead === null || selection === null || canvasContents === null) return;
    hasTheSelectionBeenRestored.current = true;
    const selectedNodeLeft = whereTheCompWasLeft(areaSettingsRead, compTab.comp)?.selected_node ?? null;
    const isNothingElseSelected = selection.kind === "nothing" || (selection.kind === "comp" && selection.comp === compTab.comp);
    if (selectedNodeLeft === null || !isNothingElseSelected || !canvasContents.nodes.some((node) => node.node_id === selectedNodeLeft)) return;
    select({ kind: "node", comp: compTab.comp, node: selectedNodeLeft });
  }, [areaSettingsRead, selection, select, compTab.comp, canvasContents]);
  const { sendTheGesture, sendTheSuggestedEdit, putAwayTheRefusal, refusalOfTheLatestEdit } = useCompGraphEditsSentToTheRuntime(connection, projectFolder);
  const [studioSentAheadByNodeId, setStudioSentAheadByNodeId] = useState<ReadonlyMap<string, CompGraphNodeStudioFields>>(new Map());
  useEffect(() => {
    if (graphReading?.kind !== "read") return;
    setStudioSentAheadByNodeId((sentAhead) => {
      const stillAhead = [...sentAhead].filter(([nodeId, studio]) => !doesTheGraphShowTheStudioSentAhead(graphReading.graph, nodeId, studio));
      return stillAhead.length === sentAhead.size ? sentAhead : new Map(stillAhead);
    });
  }, [graphReading]);
  const editedGraph = useMemo(() => (levelShown === null ? null : editedCompGraphOf(levelShown.graph, studioSentAheadByNodeId)), [levelShown, studioSentAheadByNodeId]);
  const sendTheGestureAtTheLevelShown = useCallback((actions: readonly CompGraphAction[]) => sendTheGesture(actions, levelOfTheEdits), [sendTheGesture, levelOfTheEdits]);
  const sendTheStudioGesture = useCallback(
    (actions: CompGraphAction[]) => {
      const studioSet = studioFieldsSetBy(actions);
      if (studioSet.size > 0) setStudioSentAheadByNodeId((sentAhead) => new Map([...sentAhead, ...studioSet]));
      return sendTheGestureAtTheLevelShown(actions).then((answer) => {
        if (answer === "refused" && studioSet.size > 0)
          setStudioSentAheadByNodeId((sentAhead) => new Map([...sentAhead].filter(([nodeId, studio]) => studioSet.get(nodeId) !== studio)));
        return answer;
      });
    },
    [sendTheGestureAtTheLevelShown],
  );
  const [nodeTypeSearchAsked, setNodeTypeSearchAsked] = useState<NodeTypeSearchAsked | null>(null);
  const [newNodeAskedAt, setNewNodeAskedAt] = useState<NodeGraphCanvasPoint | null>(null);
  const [modulesAndMarketplaceRefusal, showTheRefusalOfOpeningTheMarketplace] = useRefusalOfTheLatestAsk();
  const [codeOpeningRefusal, showTheRefusalOfOpeningTheCode] = useRefusalOfTheLatestAsk();
  const [marketplaceAddRefusal, showTheRefusalOfTheMarketplaceAdd] = useRefusalOfTheLatestAsk();
  const openProjectOfTheComp = openProject?.kind === "read" && openProject.open_project.project.folder === projectFolder ? openProject.open_project : null;
  const nodeTypeSourcesOfTheProject = nodeTypesOfTheProject?.listing.sources ?? null;
  const { marketplace, addsByEntryName, addThePackage } = useMarketplaceOfTheNodeSearch(connection, nodeTypeSearchAsked !== null, openProjectOfTheComp, nodeTypeSourcesOfTheProject);
  const importsOfTheCompsProject = openProjectOfTheComp?.imports ?? NO_IMPORTS;
  const codeOfTheCard = useCallback(
    (nodeId: string): NodeGraphCardCode => {
      const nodeType = levelShown?.graph.nodes.find((node) => node.name === nodeId)?.type ?? null;
      if (nodeType === null) return { kind: "does_not_open", because: "The graph no longer holds this node." };
      const code = codeOfTheNodeType(nodeTypesReading, importsOfTheCompsProject, nodeType);
      if (code.kind === "does_not_open") return code;
      return { kind: "opens", onOpened: () => showTheRefusalOfOpeningTheCode("Didn't open the code:", openTheCodeOfTheNodeType(connection, code)) };
    },
    [levelShown, nodeTypesReading, importsOfTheCompsProject, connection, showTheRefusalOfOpeningTheCode],
  );
  const addressOfTheCompsOwnLevel = useMemo((): GraphAddress | null => (projectFolder === null || compAsset === null ? null : { project_folder: projectFolder, comp_asset: compAsset, level: [] }), [projectFolder, compAsset]);
  const liveOutputOfTheCard = useMemo(() => {
    // The runtime reads the outputs of a comp's own level only, so a card inside a subgraph draws none.
    if (levelShown === null || subgraphNamesReached.length > 0) return null;
    const graph = levelShown.graph;
    const compId = compTab.comp;
    return (nodeId: string) => {
      const node = graph.nodes.find((graphNode) => graphNode.name === nodeId);
      return node === undefined ? null : <CompGraphCardLiveOutputShown connection={connection} comp={compId} graphAddress={addressOfTheCompsOwnLevel} displayView={displayView} node={node} />;
    };
  }, [levelShown, subgraphNamesReached, compTab.comp, connection, addressOfTheCompsOwnLevel, displayView]);
  const standingPictures = useMemo((): NodeGraphCardStandingPictures | null => {
    if (levelShown === null || subgraphNamesReached.length > 0) return null;
    const graph = levelShown.graph;
    const compId = compTab.comp;
    const materialNamed = (nodeId: string) => graph.nodes.find((node) => node.name === nodeId && isAMaterialNode(node));
    return {
      drawsItsLiveOutputAtRest: (nodeId) => materialNamed(nodeId) !== undefined,
      wiredInto: (nodeId, inputName) => {
        const material = materialNamed(nodeId);
        const driver = material === undefined || !isAPictureOfTheMaterial(material, inputName) ? undefined : linkedEndsOfThePort(graph, material, "input", inputName)[0];
        return driver === undefined ? null : <ValueTheWireCarries connection={connection} displayView={displayView} source={{ comp: compId, node_id: driver.node.id, port: driver.port }} pinType={{ type: "texture" }} portName={inputName} />;
      },
    };
  }, [levelShown, subgraphNamesReached, compTab.comp, connection, displayView]);
  const areTimesShown = areNodeTimesShown(areaSettingsRead);
  const figureOfTheCard = useMemo(() => {
    if (levelShown === null || !areTimesShown) return null;
    const idsByName = new Map(levelShown.graph.nodes.map(({ name, id }) => [name, id]));
    return (nodeName: string) => {
      const nodeId = idsByName.get(nodeName);
      return nodeId === undefined ? null : <TimeOfTheNodeOnItsCard nodeId={nodeId} />;
    };
  }, [levelShown, areTimesShown]);
  const graphOnTheCanvas = useMemo(() => (graphReading?.kind === "read" ? { comp: graphReading.graph, level: levelOfTheEdits } : null), [graphReading, levelOfTheEdits]);
  const liveWordsOfTheLink = useMemo(
    () => liveWordsOfTheLinksOf(levelShown?.graph ?? null, subgraphNamesReached.length > 0, compTab.comp, connection),
    [levelShown, subgraphNamesReached, compTab.comp, connection],
  );
  const projectTransactions = useViewReading(
    useCallback((listener: (reading: ProjectTransactionsReading) => void): StopWatching => (projectFolder === null ? NOTHING_TO_WATCH : connection.watchProjectTransactions(projectFolder, listener)), [connection, projectFolder]),
  );
  const pendingChanges = useMemo(() => (projectTransactions?.kind === "read" ? pendingChangesInTheComp(projectTransactions.project_transactions.pending_changes, compAsset) : []), [projectTransactions, compAsset]);
  const { isSettling, settle, settlingRefusal } = useSettlingAPendingChange(connection, projectFolder);
  const changeMarks = useMemo(() => (levelShown === null ? null : changeMarksOf(levelShown.graph, pendingChanges, { canPutBack: !isSettling, settle })), [levelShown, pendingChanges, isSettling, settle]);
  const closeTheNodeTypeSearch = useCallback(() => setNodeTypeSearchAsked(null), []);
  useEffect(() => {
    setNodeTypeSearchAsked(null);
    setNewNodeAskedAt(null);
  }, [subgraphNamesReached]);
  const editing = useMemo((): NodeGraphCanvasEditing | null => {
    if (importedProjectName !== null || editedGraph === null || "because" in editedGraph) return null;
    return {
      onCardsMoved: (moves, cardLetGoOverALink) =>
        sendTheStudioGesture([
          ...(cardLetGoOverALink === null ? [] : cardLetGoOverALinkEdits(editedGraph, describedByType, cardLetGoOverALink.node_id, cardLetGoOverALink.link_id)),
          ...cardsMovedEdits(editedGraph, moves),
        ]),
      fitsOfAWireFrom: async (draggedOff) => {
        const request = linkCandidatesRequestOf(editedGraph, draggedOff, levelOfTheEdits, "placed_ports");
        if (request === null || projectFolder === null) return new Map();
        return wireFitsOfTheAnswer(editedGraph, draggedOff, await connection.checkLinkCandidates(projectFolder, request));
      },
      onPinsWired: (source, target, letGo) => void sendTheGesture(pinsWiredEdits(editedGraph, source, target), levelOfTheEdits, undefined, letGo),
      onWireLetGoOverTheCanvas: (looseWire, at) => {
        const asked: NodeTypeSearchAsked = { at, looseWire, portsTheWireFits: null };
        setNodeTypeSearchAsked(asked);
        const request = linkCandidatesRequestOf(editedGraph, looseWire, levelOfTheEdits, "node_type_ports");
        if (request === null || projectFolder === null) return;
        void connection.checkLinkCandidates(projectFolder, request).then((checking) =>
          setNodeTypeSearchAsked((current) => (current === asked ? { ...asked, portsTheWireFits: portsALooseWireFits(checking) } : current)),
        );
      },
      onNodeAskedFor: (at) => setNodeTypeSearchAsked({ at, looseWire: null, portsTheWireFits: null }),
      onNodeTypeDropped: (nodeType, at) => void sendTheGestureAtTheLevelShown(nodePlacedEdits(editedGraph, nodeType, at.on_the_canvas, null)),
      doesItTakeTheSceneObject: (object) => modelForTheSceneObjectEdits(editedGraph, compTab.comp, levelOfTheEdits, object, { x: 0, y: 0 }).length > 0,
      onSceneObjectDropped: (object, at) => void sendTheGestureAtTheLevelShown(modelForTheSceneObjectEdits(editedGraph, compTab.comp, levelOfTheEdits, object, at.on_the_canvas)),
      onNoteAskedFor: (at) => void sendTheGestureAtTheLevelShown(notePlacedEdits(editedGraph, at.on_the_canvas)),
      onDeleted: (deleted) => void sendTheGestureAtTheLevelShown(deletedEdits(editedGraph, deleted)),
      onFrameAskedFor: (nodeIds) => sendTheGestureAtTheLevelShown(selectionFramedEdits(editedGraph, nodeIds)),
      onSubgraphAskedFor: (nodeIds) => {
        const subgraphName = nameOfTheNewSubgraph(editedGraph.graph);
        void sendTheGestureAtTheLevelShown(selectionCollapsedEdits(editedGraph, nodeIds, subgraphName)).then((answer) => {
          if (answer !== "applied") return;
          if (levelOfTheEdits.length === 0) keepWhereTheCompWasLeft({ selected_node: subgraphName });
          const selectionOfTheSubgraph = selectionOfTheNodes(compTab.comp, [subgraphName], levelOfTheEdits);
          if (selectionOfTheSubgraph !== null) select(selectionOfTheSubgraph);
        });
      },
      onTidiedUp: (places) => sendTheStudioGesture([...cardsMovedEdits(editedGraph, places.cards), ...places.notes.flatMap((note) => noteChangedEdits(editedGraph, note.note_id, { position: note.position }))]),
      onNoteChanged: (noteId, change) => sendTheGestureAtTheLevelShown(noteChangedEdits(editedGraph, noteId, change)),
      onFrameChanged: (frameId, change) => void sendTheGestureAtTheLevelShown(frameChangedEdits(editedGraph, frameId, change)),
      onFrameRemoved: (frameId) => void sendTheGestureAtTheLevelShown(frameRemovedEdits(editedGraph, frameId)),
      onCardCollapsed: (nodeId, collapsed) => void sendTheStudioGesture(cardCollapsedEdits(editedGraph, nodeId, collapsed)),
      onBundleOpened: (nodeId, side, pin, open) => void sendTheStudioGesture(bundleOpenedEdits(editedGraph, nodeId, side, pin, open)),
      onArrayEdited: (nodeId, group, edit) => void sendTheGestureAtTheLevelShown(arrayEditedEdits(editedGraph, nodeId, group, edit)),
    };
  }, [importedProjectName, editedGraph, describedByType, sendTheGesture, sendTheGestureAtTheLevelShown, sendTheStudioGesture, select, compTab.comp, keepWhereTheCompWasLeft, levelOfTheEdits, connection, projectFolder]);
  const editingOfTheLevelShown = subgraphKeepingTheLevelReadOnly === null ? editing : null;
  const nodeAskedFromOutside = useMemo((): NodeGraphCanvasNodeAskedFromOutside | null => (nodeTypeSearchAsk === null ? null : { ask: nodeTypeSearchAsk, onAsked: answerTheNodeTypeSearchAsk }), [nodeTypeSearchAsk, answerTheNodeTypeSearchAsk]);
  const [nodeTypeSearchAskRefusal, showTheRefusalOfTheNodeTypeSearchAsk] = useRefusalOfTheLatestAsk();
  const whyTheNodeTypeSearchAskIsRefused =
    graphReading?.kind === "not_read"
      ? graphReading.because
      : editedGraph === null || editingOfTheLevelShown !== null
        ? null
        : (whyNoEditCanBeSentTo(editedGraph, importedProjectName) ?? (subgraphKeepingTheLevelReadOnly === null ? null : whyTheInsideOfTheSubgraphIsReadOnly(subgraphKeepingTheLevelReadOnly.subgraph)));
  useEffect(() => {
    if (nodeTypeSearchAsk === null || whyTheNodeTypeSearchAskIsRefused === null) return;
    answerTheNodeTypeSearchAsk(nodeTypeSearchAsk);
    showTheRefusalOfTheNodeTypeSearchAsk("Didn't add a node:", Promise.resolve({ kind: "refused", because: whyTheNodeTypeSearchAskIsRefused }));
  }, [nodeTypeSearchAsk, whyTheNodeTypeSearchAskIsRefused, answerTheNodeTypeSearchAsk, showTheRefusalOfTheNodeTypeSearchAsk]);
  const sendTheSubgraphGesture = useCallback(
    (depth: number, actionsOf: (edited: EditedCompGraph, subgraphName: string) => CompGraphAction[], returnsToItsLevel: boolean) => {
      const subgraph = subgraphsSteppedThrough[depth];
      if (graphReading?.kind !== "read" || subgraph === undefined) return;
      const levelHoldingTheSubgraph = compGraphLevelReached(
        graphReading.graph,
        subgraphsSteppedThrough.slice(0, depth).map((steppedThrough) => steppedThrough.name),
      );
      const editedLevel = editedCompGraphOf(levelHoldingTheSubgraph.graph);
      if ("because" in editedLevel) return;
      void sendTheGesture(actionsOf(editedLevel, subgraph.name), levelOfTheSubgraphsSteppedThrough(subgraphsSteppedThrough, depth)).then((answer) => {
        if (answer !== "applied" || !returnsToItsLevel) return;
        stepToTheLevel(depth);
        if (depth === 0) select({ kind: "nothing" });
      });
    },
    [graphReading, subgraphsSteppedThrough, sendTheGesture, stepToTheLevel, select],
  );
  const whyNoEditCanBeSent = whyNoEditCanBeSentTo(editedGraph, importedProjectName);
  const editedGraphOfTheCompsOwnLevel = useMemo(() => (graphReading?.kind === "read" ? editedCompGraphOf(graphReading.graph) : null), [graphReading]);
  const disconnectedEditsOf = useCallback(
    (link: CompDiagnosticLink): CompGraphAction[] =>
      editedGraphOfTheCompsOwnLevel === null || "because" in editedGraphOfTheCompsOwnLevel ? [] : linkDisconnectedEdits(editedGraphOfTheCompsOwnLevel, link),
    [editedGraphOfTheCompsOwnLevel],
  );
  const [recoveryRefusal, showTheRefusalOfTheRecovery] = useRefusalOfTheLatestAsk();
  const whyTheDiagnosticActionCannotRun = useCallback(
    (line: CompDiagnosticLine): string | null => {
      if (projectFolder === null) return "The runtime lists this comp in no project, so Studio has no project to recover it in.";
      if (importedProjectName !== null) return `${importedProjectName} is an import`;
      if (line.action.kind !== "disconnect_the_link") return null;
      const whyNoEdit = whyNoEditCanBeSentTo(editedGraphOfTheCompsOwnLevel, null);
      if (whyNoEdit !== null) return whyNoEdit;
      const { from_node: fromNode, to_node: toNode } = line.action.link;
      return disconnectedEditsOf(line.action.link).length === 0 ? `The graph holds no node named ${fromNode} or ${toNode}, so no link of theirs can be disconnected` : null;
    },
    [projectFolder, importedProjectName, editedGraphOfTheCompsOwnLevel, disconnectedEditsOf],
  );
  const runTheDiagnosticAction = useCallback(
    (line: CompDiagnosticLine) => {
      if (projectFolder === null) return;
      if (line.action.kind === "ask_studio") showTheRefusalOfTheRecovery(`${line.action.label} was refused:`, connection.recoverTheProjectsComps(projectFolder, line.action.recovery));
      if (line.action.kind === "disconnect_the_link") void sendTheGesture(disconnectedEditsOf(line.action.link));
    },
    [connection, projectFolder, disconnectedEditsOf, sendTheGesture, showTheRefusalOfTheRecovery],
  );
  const nodeTypesOffered = useMemo(() => nodeTypesTheSearchOffers(nodeTypesOfTheProject), [nodeTypesOfTheProject]);
  const looseWireOfTheSearch = nodeTypeSearchAsked?.looseWire ?? null;
  const portsTheWireOfTheSearchFits = nodeTypeSearchAsked?.portsTheWireFits ?? null;
  const nodeTypeSearchItemsOffered = useMemo(
    () => [
      ...nodeTypeSearchItems(nodeTypesOffered, portsTheWireOfTheSearchFits, openProjectOfTheComp),
      ...(subgraphDepth === 0 ? graphGeneratorSearchItems(nodeTypesOfTheProject?.listing ?? null, looseWireOfTheSearch, openProjectOfTheComp) : []),
      ...(subgraphDepth === 0 ? importedCompSearchItems(looseWireOfTheSearch, openProjectOfTheComp) : []),
      // A node of a module not yet added declares no port the runtime could judge a wire against, so the search over a loose wire offers none.
      ...(looseWireOfTheSearch === null && openProjectOfTheComp !== null ? marketplaceSearchItems(marketplace, openProjectOfTheComp, nodeTypeSourcesOfTheProject, addsByEntryName) : []),
    ],
    [nodeTypesOffered, nodeTypesOfTheProject, looseWireOfTheSearch, portsTheWireOfTheSearchFits, subgraphDepth, openProjectOfTheComp, marketplace, nodeTypeSourcesOfTheProject, addsByEntryName],
  );
  const previewOfTheNodeTypeSearched = useCallback(
    (searchItemId: string) => {
      const previewCard = nodeTypeSearchPreviewCard(nodeTypesOffered, searchItemId);
      return previewCard === null ? null : <NodeGraphCardPreview {...previewCard} />;
    },
    [nodeTypesOffered],
  );
  const canANewNodeBeCreated = editing !== null && openProjectOfTheComp !== null;
  const atOfTheNodeTypeSearch = nodeTypeSearchAsked?.at ?? null;
  const nodeTypeSearchActions = useMemo((): readonly SearchPopoverAction[] => {
    const toTheMarketplace: SearchPopoverAction = {
      label: "Install modules from marketplace",
      icon: Store,
      onPressed: () => showTheRefusalOfOpeningTheMarketplace("Didn't open the Marketplace:", connection.openModulesAndMarketplace("marketplace")),
    };
    // A node made new declares no port the wire could be linked to, so the search over a loose wire offers no Create new node.
    if (looseWireOfTheSearch !== null || !canANewNodeBeCreated || atOfTheNodeTypeSearch === null) return [toTheMarketplace];
    return [toTheMarketplace, { label: "Create new node", icon: Plus, onPressed: () => setNewNodeAskedAt(atOfTheNodeTypeSearch) }];
  }, [connection, showTheRefusalOfOpeningTheMarketplace, looseWireOfTheSearch, canANewNodeBeCreated, atOfTheNodeTypeSearch]);
  const placeTheNewNode = useCallback(
    ({ file, node_type: nodeType }: { file: string; node_type: string }) => {
      const at = newNodeAskedAt;
      setNewNodeAskedAt(null);
      if (at === null) return;
      if (editedGraph === null || "because" in editedGraph) {
        showTheRefusalOfOpeningTheCode("Didn't place the new node:", Promise.resolve({ kind: "refused", because: editedGraph === null ? `${file} was created, but the comp's graph isn't read.` : `${file} was created, but ${editedGraph.because}` }));
        return;
      }
      // The file stays when placing its node is refused: the runtime made it, and the refusal says why the node was not placed.
      void sendTheGestureAtTheLevelShown(nodePlacedEdits(editedGraph, nodeType, at.on_the_canvas, null)).then((answer) => {
        if (answer === "applied") showTheRefusalOfOpeningTheCode("Didn't open the new node's code:", connection.openView(CODE_VIEW_TYPE_ID, { kind: "file", file }));
      });
    },
    [newNodeAskedAt, editedGraph, sendTheGestureAtTheLevelShown, showTheRefusalOfOpeningTheCode, connection],
  );
  const takeTheMarketplaceChoice = useCallback(
    (searchItemId: string): boolean => {
      const choice = marketplaceChoiceOfTheSearchItem(searchItemId);
      if (choice === null) return false;
      const entry = marketplace?.kind === "read" ? marketplace.entries.find((listed) => listed.name === choice.entry_name) : undefined;
      if (choice.kind === "open_the_sample") {
        setNodeTypeSearchAsked(null);
        showTheRefusalOfOpeningTheMarketplace("Didn't open the Marketplace:", connection.openModulesAndMarketplace("marketplace", choice.entry_name));
      } else if (doesChoosingThePackageAddIt(addsByEntryName[choice.entry_name]) && openProjectOfTheComp !== null) {
        // The search stays open: once the module is added, its nodes are listed with the project's own, to place as any other.
        showTheRefusalOfTheMarketplaceAdd(`Didn't add ${entry?.title ?? choice.entry_name} to ${openProjectOfTheComp.project.name}:`, addThePackage(choice.entry_name));
      }
      return true;
    },
    [marketplace, addsByEntryName, openProjectOfTheComp, connection, addThePackage, showTheRefusalOfOpeningTheMarketplace, showTheRefusalOfTheMarketplaceAdd],
  );
  const placeTheChosenNodeType = useCallback(
    (searchItemId: string, staysOpen: boolean) => {
      if (takeTheMarketplaceChoice(searchItemId)) return;
      if (nodeTypeSearchAsked === null || editedGraph === null || "because" in editedGraph) return;
      const chosenGenerator = graphGeneratorOfTheSearchItem(searchItemId);
      const chosenImportedComp = importedCompOfTheSearchItem(searchItemId, openProjectOfTheComp);
      const chosenNodeType = nodeTypesOffered.find((offered) => offered.listed.node_type === searchItemId);
      const placedEdits =
        chosenGenerator !== null
          ? generatorSubgraphPlacedEdits(editedGraph, chosenGenerator, nodeTypeSearchAsked.at.on_the_canvas)
          : chosenImportedComp !== null
            ? importedCompPlacedEdits(editedGraph, chosenImportedComp, nodeTypeSearchAsked.at.on_the_canvas)
            : chosenNodeType === undefined
              ? null
              : nodePlacedEdits(editedGraph, chosenNodeType.listed.node_type, nodeTypeSearchAsked.at.on_the_canvas, wiredToTheLooseWire(nodeTypeSearchAsked, chosenNodeType.listed.node_type));
      if (placedEdits === null) return;
      void sendTheGestureAtTheLevelShown(placedEdits);
      // A second one placed before the graph shows the first would take the first's name, which refreshes a generator's subgraph and refuses a comp's.
      if (!staysOpen || chosenGenerator !== null || chosenImportedComp !== null) {
        setNodeTypeSearchAsked(null);
        return;
      }
      const { on_the_canvas: onTheCanvas, in_the_element: inTheElement } = nodeTypeSearchAsked.at;
      setNodeTypeSearchAsked({
        at: {
          on_the_canvas: {
            x: onTheCanvas.x + NEXT_PLACED_NODE_OFFSET,
            y: onTheCanvas.y + NEXT_PLACED_NODE_OFFSET,
          },
          in_the_element: inTheElement,
        },
        looseWire: null,
        portsTheWireFits: null,
      });
    },
    [takeTheMarketplaceChoice, nodeTypesOffered, openProjectOfTheComp, nodeTypeSearchAsked, editedGraph, sendTheGestureAtTheLevelShown],
  );
  const onNodesSelected = useCallback(
    (nodeNames: readonly string[]) => {
      if (levelOfTheEdits.length === 0) keepWhereTheCompWasLeft({ selected_node: nodeNames.at(-1) ?? null });
      const selectionOfTheNodesPicked = selectionOfTheNodes(compTab.comp, nodeNames, levelOfTheEdits);
      if (selectionOfTheNodesPicked !== null) select(selectionOfTheNodesPicked);
      else if (projectFolder !== null)
        select({
          kind: "comp",
          comp: compTab.comp,
          project_folder: projectFolder,
        });
      else select({ kind: "nothing" });
    },
    [select, projectFolder, compTab.comp, keepWhereTheCompWasLeft, levelOfTheEdits],
  );
  const onLinkSelected = useCallback(
    (linkId: string) => {
      const link = levelShown?.graph.links.find((drawn) => linkIdAsTheCanvasKeysIt(drawn) === linkId);
      if (link !== undefined) select(selectionOfTheLink(compTab.comp, link, levelOfTheEdits));
    },
    [levelShown, select, compTab.comp, levelOfTheEdits],
  );
  const onViewportLeft = useCallback((viewport: NodeGraphCanvasViewport) => keepWhereTheCompWasLeft({ viewport }), [keepWhereTheCompWasLeft]);

  const conditionOfTheProject = (
    <ProjectConditionBarsHolder compWords={compTab.display_name}>
      {projectCondition === null && listedComp?.state === "failed" && (
        <RefusalLine
          layout="bar"
          lead={`${compTab.display_name} failed:`}
          words={listedComp.failed_because ?? "The runtime lists it failed and gives no reason."}
          data-comp-graph-failure={compTab.comp}
        />
      )}
      <CompDiagnosticBars condition={projectCondition} compWords={compTab.display_name} onActionChosen={runTheDiagnosticAction} whyTheActionCannotRun={whyTheDiagnosticActionCannotRun} />
      <RefusalOfTheLatestAskBar refusal={recoveryRefusal} />
      <RefusalOfTheLatestAskBar refusal={nodeTypeSearchAskRefusal} />
    </ProjectConditionBarsHolder>
  );
  const wireRefusedWhereItWasLetGo = refusalOfTheLatestEdit?.wireLetGo ?? null;
  const graphOfTheLevelShown = (): ReactNode => {
    if (graphReading === null) return null;
    if (graphReading.kind === "not_read") {
      const preparingWords = compPreparingWords(listedComp, compTab.display_name);
      return (
        preparingWords !== null ? (
          <WaitingState title={preparingWords.title} explanation={preparingWords.explanation} data-comp-graph-state="preparing" />
        ) : (
          <WaitingState isFailure title={`${compTab.display_name}'s graph can't be read`} explanation={graphReading.because} data-comp-graph-state="not_read" />
        )
      );
    }
    if (areaSettings.kind !== "read") return null;
    if (canvasContents === null || (canvasContents.nodes.length === 0 && editing === null && innermostSubgraph === null)) {
      return <WaitingState title={`${compTab.display_name} has no nodes`} explanation="Its graph document holds none." data-comp-graph-state="empty" />;
    }
    return (
      <>
        {editedGraph !== null && "because" in editedGraph && importedProjectName === null && (
          <RefusalLine layout="bar" tone="warning" lead="Read only:" words={editedGraph.because} />
        )}
        <CompGraphEditRefusalBar refusal={wireRefusedWhereItWasLetGo === null ? refusalOfTheLatestEdit : null} sendTheSuggestedEdit={sendTheSuggestedEdit} />
        <RefusalOfTheLatestAskBar refusal={modulesAndMarketplaceRefusal} />
        <RefusalOfTheLatestAskBar refusal={marketplaceAddRefusal} />
        <RefusalOfTheLatestAskBar refusal={codeOpeningRefusal} />
        <RefusalOfTheLatestAskBar refusal={settlingRefusal} />
        {innermostSubgraph !== null && (
          <CompGraphSubgraphTrail
            compDisplayName={compTab.display_name}
            subgraphsSteppedThrough={subgraphsSteppedThrough}
            onLevelChosen={stepToTheLevel}
            unlockOfTheSubgraphShown={
              subgraphKeepingTheLevelReadOnly === null
                ? { onUnlocked: () => sendTheSubgraphGesture(subgraphDepth - 1, subgraphUnlockedEdits, true), disabledReason: whyNoEditCanBeSent }
                : null
            }
          />
        )}
        <WithTheLiveFigures connection={connection} projectFolder={openProject?.kind === "read" ? openProject.open_project.project.folder : null} graph={graphOnTheCanvas} areTimesShown={areTimesShown}>
        <NodeGraphCanvas
          key={subgraphsSteppedThrough.map((subgraph) => subgraph.name).join("/")}
          label={innermostSubgraph === null ? `Graph of ${compTab.display_name}` : `Graph inside ${innermostSubgraph.name}`}
          nodes={canvasContents.nodes}
          links={canvasContents.links}
          frames={canvasContents.frames}
          notes={canvasContents.notes}
          selectedNodeIds={nodesSelectedAtTheLevelShown}
          onNodesSelected={onNodesSelected}
          selectedLinkId={linkSelectedAtTheLevelShown}
          onLinkSelected={onLinkSelected}
          editing={editingOfTheLevelShown}
          viewportWhereItWasLeft={innermostSubgraph === null ? viewportWhereTheCompWasLeft : null}
          onViewportLeft={innermostSubgraph === null ? onViewportLeft : null}
          onSubgraphOpened={stepInsideTheSubgraph}
          codeOfTheCard={codeOfTheCard}
          inputValues={inputValues}
          liveOutputOfTheCard={liveOutputOfTheCard}
          standingPictures={standingPictures}
          liveWordsOfTheLink={liveWordsOfTheLink}
          figureOfTheCard={figureOfTheCard}
          toolbarTools={
            <ToggleIconButton
              icon={Timer}
              label="Show the time each node takes"
              tooltipWhileOn="Hide the time each node takes"
              isOn={areTimesShown}
              onToggled={(isOn) => rememberTheSettings(settingsWithNodeTimesShown(settingsToBuildOn.current, isOn))}
              data-comp-graph-node-times-toggle=""
            />
          }
          changeMarks={changeMarks}
          nodeAskedFromOutside={nodeAskedFromOutside}
          cardsToBringIntoView={cardsToBringIntoView}
          overlay={
            <>
              <CompGraphPendingChangeBars pendingChanges={pendingChanges} isSettling={isSettling} settle={settle} />
              {canvasContents.nodes.length === 0 && nodeTypeSearchAsked === null && innermostSubgraph === null && (
                <p className="pointer-events-none absolute inset-x-0 top-1/3 z-10 text-center text-xs text-fg-3" data-comp-graph-state="empty">
                  {compTab.display_name} has no nodes yet. Click the graph and press Tab to add one.
                </p>
              )}
              {nodeTypeSearchAsked !== null && (
                <SearchPopover
                  label="Add a node"
                  placeholder={nodeTypeSearchAsked.looseWire === null ? "Search node types and generators" : "Search node types"}
                  items={nodeTypeSearchItemsOffered}
                  narrowedTo={nodeTypeSearchAsked.looseWire === null ? null : nodeTypeSearchNarrowing(nodeTypeSearchAsked.looseWire)}
                  emptyWords={nodeTypesReading?.kind === "not_listed" ? nodeTypesReading.because : "No node type matches."}
                  uncategorizedWords={NODE_TYPES_SERVED_WITH_NO_CATEGORY_WORDS}
                  categoriesWords={NODE_TYPE_CATEGORIES_WORDS}
                  at={nodeTypeSearchAsked.at.in_the_element}
                  onItemChosen={placeTheChosenNodeType}
                  onClosed={closeTheNodeTypeSearch}
                  actionsBesideTheField={nodeTypeSearchActions}
                  previewOfTheItem={previewOfTheNodeTypeSearched}
                  previewNarrowestWidthPx={NODE_GRAPH_CARD_PREVIEW_NARROWEST_WIDTH_PX}
                  data-comp-graph-node-type-search={compTab.comp}
                />
              )}
              {refusalOfTheLatestEdit !== null && wireRefusedWhereItWasLetGo !== null && (
                <CompGraphRefusedWireCard
                  refusal={refusalOfTheLatestEdit}
                  wireLetGo={wireRefusedWhereItWasLetGo}
                  sendTheSuggestedEdit={(suggested) => sendTheSuggestedEdit(suggested, wireRefusedWhereItWasLetGo)}
                  onPutAway={putAwayTheRefusal}
                />
              )}
              {openProjectOfTheComp !== null && (
                <FormDialog
                  isOpen={newNodeAskedAt !== null}
                  onOpenChange={(isOpen) => {
                    if (!isOpen) setNewNodeAskedAt(null);
                  }}
                  title="Create new node"
                  description="A node file made from the runtime's node template, its node placed where the search opened, and its code opened in the Code layout."
                  focusOnOpen="first_field_at_its_end"
                  data-comp-graph-new-node={compTab.comp}
                >
                  <NewNodeFileForm connection={connection} projectFolder={openProjectOfTheComp.project.folder} layout="in_a_dialog" onCreated={placeTheNewNode} onClosed={() => setNewNodeAskedAt(null)} />
                </FormDialog>
              )}
              {subgraphKeepingTheLevelReadOnly !== null && (
                <div className="absolute top-2 right-2 z-10 max-w-[calc(100%-4rem)]">
                  <CompGraphSubgraphReadOnlyBanner
                    subgraph={subgraphKeepingTheLevelReadOnly.subgraph}
                    isOnTheCompsOwnLevel={subgraphKeepingTheLevelReadOnly.depth === 0}
                    editsRefusedBecause={whyNoEditCanBeSent}
                    onRefreshed={() => sendTheSubgraphGesture(subgraphKeepingTheLevelReadOnly.depth, subgraphRefreshedEdits, false)}
                    onUnlocked={() => sendTheSubgraphGesture(subgraphKeepingTheLevelReadOnly.depth, subgraphUnlockedEdits, true)}
                  />
                </div>
              )}
              {importedProjectName !== null && innermostSubgraph === null && (
                <div className="absolute top-2 right-2 z-10">
                  <ReadOnlyBanner
                    words={
                      <>
                        Read only · <span className="font-mono">{importedProjectName}</span> is an import
                      </>
                    }
                    action={
                      <ActionButton
                        size="small"
                        disabledReason={`Opening an import as its own project arrives with ${OPENING_AN_IMPORT_TO_EDIT_ARRIVES_WITH}`}
                        onPressed={() => undefined}
                        data-comp-graph-action="open_to_edit"
                      >
                        Open to edit
                      </ActionButton>
                    }
                    data-comp-graph-read-only={importedProjectName}
                  />
                </div>
              )}
            </>
          }
          data-comp-graph={compTab.comp}
        />
        </WithTheLiveFigures>
      </>
    );
  };
  // The comp's condition stays where it is whatever the graph shows under it, so its bars, and the focus on one of their actions, are not drawn again as the graph is read.
  return (
    <>
      {conditionOfTheProject}
      {graphOfTheLevelShown()}
    </>
  );
}

/** The comp graph of the active comp tab, or what to do while no tab is open. */
function CompGraphBody({ connection }: { connection: TatoAppViewConnection }) {
  const activeCompTab = useViewReadingSoFar(connection.watchActiveCompTab);
  const [selectionRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const select = useCallback((selection: StudioSelection) => showTheRefusalOf("Didn't select:", connection.select(selection)), [connection, showTheRefusalOf]);
  const { inputValues, inputControls } = useInputControlsOfTheFrame(connection);
  const [nodeTypeSearchAsk, setNodeTypeSearchAsk] = useState<NodeTypeSearchAsk | null>(null);
  useEffect(() => {
    let isTheFirstReading = true;
    return connection.watchNodeTypeSearchAsk((ask) => {
      // An ask Studio made before this view watched was for the views shown then, so only one made since is taken.
      if (!isTheFirstReading) setNodeTypeSearchAsk(ask);
      isTheFirstReading = false;
    });
  }, [connection]);
  const activeComp = activeCompTab.kind === "read" ? (activeCompTab.reading?.comp ?? null) : null;
  useEffect(() => setNodeTypeSearchAsk(null), [activeComp]);
  const answerTheNodeTypeSearchAsk = useCallback((ask: string) => setNodeTypeSearchAsk((waiting) => (waiting?.ask === ask ? null : waiting)), []);
  const nodeTypeSearchAskOfTheTab = nodeTypeSearchAsk !== null && nodeTypeSearchAsk.comp === activeComp ? nodeTypeSearchAsk.ask : null;
  if (activeCompTab.kind === "not_read_yet") return null;
  if (activeCompTab.reading === null) return <WaitingState title="No comp is open" explanation="Double-click a comp in the outliner to open its tab." data-comp-graph-state="no_tab" />;
  return (
    <InputControlBinderContext value={inputControls}>
      <RefusalOfTheLatestAskBar refusal={selectionRefusal} />
      <CompGraphOfTheTab
        key={activeCompTab.reading.comp}
        connection={connection}
        inputValues={inputValues}
        compTab={activeCompTab.reading}
        select={select}
        nodeTypeSearchAsk={nodeTypeSearchAskOfTheTab}
        answerTheNodeTypeSearchAsk={answerTheNodeTypeSearchAsk}
      />
    </InputControlBinderContext>
  );
}

/** The Comp graph view's whole frame: the active project tab's nodes and links, drawn the Blueprint way, under its header row. */
export function CompGraphView({ connection }: { connection: TatoAppViewConnection }) {
  return (
    <CoreViewFrame connection={connection} toolbarLabel="Comp graph tools">
      <CompGraphBody connection={connection} />
    </CoreViewFrame>
  );
}
