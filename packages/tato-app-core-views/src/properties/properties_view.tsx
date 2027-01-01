import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SearchField } from "@tatolab/tato-app-view-sdk/design_system/search_field";
import { StudioViewToolbarTools } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import { pinTypeKey, pinWords } from "@tatolab/tato-app-view-sdk/pin_model/pin_type_words";
import { takesAControl } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import type { GraphAddress, InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { valuesOfTheInputsNotAmongThePorts, valueReadOfTheInputNotAmongThePorts } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs_not_among_its_ports";
import type { InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import {
  InputControlBinderContext,
  InputControlMount,
  InputValueWords,
  useInputControlsOfTheFrame,
  useInputValuesOfTheComp,
  useRefusalOfTheInput,
  useWhereTheInputsValueComesFrom,
} from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { nodePinLabel, nodePinWordsBesideItsSlot, pinGroupAdditionWords, pinGroupCountWords, pinGroupElementWords, readableName, type NodePin } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { arrayElementMenuItems, type NodeGraphArrayEdit } from "@tatolab/tato-app-view-sdk/pin_model/array_edits";
import { FailureBanner } from "@tatolab/tato-app-view-sdk/design_system/failure_banner";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { RuntimeFailureWords } from "@tatolab/tato-app-view-sdk/design_system/runtime_failure_words";
import {
  PropertyArray,
  PropertyArrayElement,
  PropertyArrayElementMenu,
  PropertyHeadingNameField,
  PropertyPortRow,
  PropertyRow,
  PropertySection,
} from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { AreasForAViewTypeReading, DisplayViewOfTheProject, StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { FieldMenu, MenuItem, MenuNote, MoreActionsMenu } from "@tatolab/tato-app-view-sdk/design_system/menus";
import {
  inputValueReadOfThePort,
  nodeTypeDescriptionsByType,
  type NodeTypeDescription,
  type NodeTypeInputDescribed,
  type CompGraph,
  type CompGraphInputValueRead,
  type CompGraphNode,
  type CompGraphPort,
  type CompGraphReading,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { NodeGraphPinCardWords } from "@tatolab/tato-app-view-sdk/design_system/node_graph/node_card";
import { writeTextToClipboard } from "@tatolab/tato-app-view-sdk/design_system/support/clipboard";
import { useNodeTypesOfTheProject } from "../shared/use_node_types_of_the_project";
import { CoreViewFrame } from "../shared/core_view_page";
import { ExternalControlsContext, useExternalControlsOfTheProject } from "../external_controls/external_controls_of_the_project";
import { InputThatLearnsAControl, LearningBar } from "../external_controls/learn_a_control";
import { actionNamedByTheInput } from "../external_controls/learnable_inputs";
import { useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { useTheDisplayViewOfTheProject } from "../shared/display_view_of_the_project";
import { nodeTitle, nodeTypeClassName, wordsForTheSeveralSelectedNodes } from "../shared/node_words";
import { propertiesListedWords, propertiesMatchingTheSearch } from "./properties_matching_the_search";
import { areasToShowTheViewIn, viewShownInAreasWords } from "./view_node_areas";
import { useGraphEditsInTheOpenProject, type GraphEditsInTheOpenProject, type GraphEditsOfTheNode, type PlaceOfAnEdit } from "./graph_edits_in_the_open_project";
import { compGraphLevelAtTheSubgraphIds } from "../shared/comp_graph_levels";
import { nodeInputs, nodeOutputs, wiresReadAtTheLevel } from "../shared/node_pins_of_the_graph";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import { inputRowStateOf } from "./input_row_state";
import { ValueTheWireCarries } from "./value_the_wire_carries";
import { portsInTheirArrays, type PortOrArrayListed } from "./ports_in_their_arrays";
import { linkDrivingTheInputTakenOut, linkedEndsOfThePort } from "./properties_graph_edits";
import { PropertiesOfTheSelectedPrim } from "./prim_properties_view";
import { PerformanceSection } from "./performance_section";
import { AnimationSection } from "./animation_section";
import { InstancesSection } from "./instances_section";
import { MaterialSection } from "./material_section";
import { SpawnLastHit } from "./spawn_last_hit";
import { INSTANCES_INPUTS, instancesReportedBy } from "../shared/instances_node";
import { MissingPartChoices, type PartPickAwaited } from "./missing_part_choices";
import { holdsAModelWhosePartMayBeMissing, missingObjectOfTheModel } from "../scene/missing_object_of_a_model";
import { MODEL_INPUTS } from "../scene/scene_view_subject";
import { useAssetsOfTheProject } from "../shared/use_assets_of_the_project";

/** The comp's own level, which a node selection with no `level` is at. */
const NO_LEVEL: readonly string[] = [];

/** The id of the field holding the value an unlinked input of the node takes. */
function pinValueFieldId(nodeId: string, portName: string): string {
  return `${nodeId}:${portName}:pin`;
}

/** The place an input's own edits, such as a disconnect, show their refusal under. */
function placeOfTheInput(input: string): PlaceOfAnEdit {
  return `input:${input}`;
}

/** What every port row of the selected node reads and sends through. */
interface PortRowsOfTheNode {
  connection: TatoAppViewConnection;
  /** The display and view the project's pictures are shown through; `null` while it is not listed. */
  displayView: DisplayViewOfTheProject;
  comp: string;
  level: readonly string[];
  graph: CompGraph;
  node: CompGraphNode;
  /** The project's asset, which every edit names; `null` where the graph can't be edited. */
  compAsset: string | null;
  graphEdits: GraphEditsOfTheNode;
  searchWords: string;
  /** Whether the project's time is held, which every time counted from it stands still with. */
  isTimeHeld: boolean;
}

/** Where the runtime reads an input's value from: as its port states, or for an input the graph lists among no port, as the node's graph document holds it. */
function whereTheInputReadsFrom(node: CompGraphNode, port: CompGraphPort | null, describedInput: NodeTypeInputDescribed | undefined): CompGraphInputValueRead | null {
  if (port !== null) return inputValueReadOfThePort(port);
  return describedInput === undefined ? null : valueReadOfTheInputNotAmongThePorts(node, describedInput);
}

/**
 * One input of the node, one the graph lists among no port included, as its card draws it, wider, in the state `inputRowStateOf` decides: a
 * wired input names each node and pin that drive it, with a way there and a disconnect; an unwired one draws the control its
 * card draws, or the panel's own field where the table has none, says where the store's value comes from, and offers Reset
 * to default. `port`
 * is `null` for an input the graph lists among no port of the node.
 */
function InputRowOfTheNode({
  pin,
  port,
  describedInput,
  rows,
  asTheElement,
}: {
  pin: NodePin;
  port: CompGraphPort | null;
  describedInput: NodeTypeInputDescribed | undefined;
  rows: PortRowsOfTheNode;
  asTheElement?: ElementOfOnePort;
}) {
  const { connection, displayView, comp: compId, level, graph, node, compAsset, graphEdits, searchWords, isTimeHeld } = rows;
  const place = placeOfTheInput(pin.name);
  const state = inputRowStateOf({ input: pin, value_comes_from: whereTheInputReadsFrom(node, port, describedInput)?.comes_from ?? null, driven_by: linkedEndsOfThePort(graph, node, "input", pin.name), is_editable: compAsset !== null });
  const valueSource = useWhereTheInputsValueComesFrom(state.kind === "holds_a_value" ? state.address : null, "commit");
  const comesFrom = valueSource?.comes_from ?? null;
  const wireDriven = pin.pin?.pin_type.type === "named" ? takesAControl(pin) : null;
  // The one output a wired input reads, whose value its row shows live; an input fed by several shows only where they come from.
  const theDriver = state.kind === "wired" && state.driven_by.length === 1 ? state.driven_by[0] : undefined;
  const lastSpawnedAtSeconds = pin.name === INSTANCES_INPUTS.spawn ? (instancesReportedBy(node)?.last_spawned_at_seconds ?? null) : null;
  const lastHit = lastSpawnedAtSeconds === null ? null : <SpawnLastHit key={node.id} lastSpawnedAtSeconds={lastSpawnedAtSeconds} isTimeHeld={isTimeHeld} />;
  return (
    <InputThatLearnsAControl address={state.kind === "holds_a_value" ? state.address : null} pinType={pin.pin?.pin_type ?? null} inputWords={nodePinLabel(pin)} action={actionNamedByTheInput(node, pin.name)}>
      <div>
        <PropertyPortRow
          direction="input"
          portName={nodePinWordsBesideItsSlot(pin)}
          shownName={asTheElement?.title ?? nodePinLabel(pin)}
          besideTheReset={asTheElement?.menu}
          searchWords={searchWords}
          typeWords={pinWords(pin.pin)}
          pinTypeKey={pinTypeKey(pin.pin)}
          pinCard={<NodeGraphPinCardWords pin={pin} />}
          description={pin.description ?? undefined}
          refusal={graphEdits.refusalsByPlace.get(place) ?? null}
          valueComesFrom={comesFrom === null || comesFrom === "wire" ? undefined : comesFrom}
          reset={valueSource === null || (comesFrom !== "saved" && comesFrom !== "live") ? undefined : { label: `Reset ${pin.name} to default`, onReset: valueSource.clearTheValue }}
          linkedEnds={
            state.kind !== "wired"
              ? []
              : state.driven_by.map((linkedEnd) => {
                  const driverTitle = nodeTitle(linkedEnd.node.name, linkedEnd.node.type);
                  const selectionOfTheDriver = selectionOfTheNodes(compId, [linkedEnd.node.name], level);
                  return {
                    nodeTitle: driverTitle,
                    port: linkedEnd.port,
                    linkKey: `${linkedEnd.node.id}:${linkedEnd.port}`,
                    jump: selectionOfTheDriver === null ? undefined : { label: `Go to ${driverTitle}`, onJumped: () => void connection.select(selectionOfTheDriver) },
                    disconnection:
                      !state.can_be_disconnected || compAsset === null
                        ? undefined
                        : { label: `Disconnect ${driverTitle} › ${linkedEnd.port}`, onDisconnected: () => void graphEdits.commit(place, linkDrivingTheInputTakenOut(compAsset, linkedEnd, node, pin.name)) },
                  };
                })
          }
          wireCarries={
            lastHit ?? (theDriver === undefined ? undefined : (
              <ValueTheWireCarries connection={connection} displayView={displayView} source={{ comp: compId, node_id: theDriver.node.id, port: theDriver.port }} pinType={pin.pin?.pin_type ?? null} portName={pin.name} drivenByWords={`Driven by ${nodeTitle(theDriver.node.name, theDriver.node.type)} › ${theDriver.port}`} />
            ))
          }
          wireReading={wireDriven === null ? undefined : <InputControlMount input={wireDriven} surface="properties" readOnly={compAsset === null} fallback={null} className="w-full" />}
          unlinkedValue={
            state.kind === "holds_a_value" ? (
              <WithTheLastHit lastHit={lastHit}>
                <ValueOfTheUnwiredInput fieldId={pinValueFieldId(node.id, pin.name)} nodePin={pin} address={state.address} />
              </WithTheLastHit>
            ) : state.kind === "wired_from_outside_the_level" ? (
              <span className="text-fg-3" data-properties-input-wired-from-outside-the-level>
                Wired
              </span>
            ) : undefined
          }
        />
      </div>
    </InputThatLearnsAControl>
  );
}

/** `children`, the control of an unwired input, with `lastHit` before it where the input is a Spawn that has fired. */
function WithTheLastHit({ lastHit, children }: { lastHit: ReactNode; children: ReactNode }) {
  if (lastHit === null) return children;
  return (
    <div className="flex h-full w-full min-w-0 items-center gap-2 pl-2">
      <span className="shrink-0">{lastHit}</span>
      {children}
    </div>
  );
}

/** The slot of an unwired input's control: as wide as the pill, and as tall as it where the control fills the pill, so the whole pill is the control. */
const FILLS_THE_PILL_SLOT_CLASS_NAMES = "w-full has-[[data-fills-the-pill]]:flex has-[[data-fills-the-pill]]:flex-1";

/**
 * An unwired input's value: the control its card draws, through the frame's binder, where its type is exact, and its value
 * in words while that control loads and where the table has no control for it, which no surface sets. Under it, the store's
 * refusal of the last value sent to it.
 */
function ValueOfTheUnwiredInput({ fieldId, nodePin, address }: { fieldId: string; nodePin: Pick<NodePin, "pin" | "annotations">; address: InputAddress }) {
  const controlled = takesAControl({ name: address.input, pin: nodePin.pin, annotations: nodePin.annotations, value_address: address, wire: null });
  const valueWords = <InputValueWords id={fieldId} address={address} pinType={nodePin.pin?.pin_type ?? null} data-properties-input-value-words={address.input} />;
  return (
    <div className="flex h-full w-full min-w-0 flex-col justify-center gap-1">
      {controlled === null ? valueWords : <InputControlMount input={controlled} surface="properties" readOnly={false} fallback={valueWords} className={FILLS_THE_PILL_SLOT_CLASS_NAMES} />}
      <RefusalOfTheInputsValue address={address} />
    </div>
  );
}

/** The store's refusal of the last value sent to `address`, under its value; nothing while the last one was taken. */
function RefusalOfTheInputsValue({ address }: { address: InputAddress }) {
  const refusal = useRefusalOfTheInput(address);
  if (refusal === null) return null;
  return <RefusalLine lead="The value wasn't set:" words={refusal} layout="under_field" data-properties-input-value-refusal={address.input} />;
}

/** One output of the node: its type, its description, and each input it feeds. */
function OutputRowOfTheNode({ pin, rows, asTheElement }: { pin: NodePin; rows: PortRowsOfTheNode; asTheElement?: ElementOfOnePort }) {
  const { connection, displayView, comp: compId, level, graph, node, searchWords } = rows;
  const linkedEnds = linkedEndsOfThePort(graph, node, "output", pin.name);
  return (
    <PropertyPortRow
      direction="output"
      portName={nodePinWordsBesideItsSlot(pin)}
      shownName={asTheElement?.title ?? nodePinLabel(pin)}
      besideTheReset={asTheElement?.menu}
      searchWords={searchWords}
      typeWords={pinWords(pin.pin)}
      pinTypeKey={pinTypeKey(pin.pin)}
      pinCard={<NodeGraphPinCardWords pin={pin} />}
      description={pin.description ?? undefined}
      linkedEnds={linkedEnds.map((reader) => {
        const readerTitle = nodeTitle(reader.node.name, reader.node.type);
        const selectionOfTheReader = selectionOfTheNodes(compId, [reader.node.name], level);
        return {
          nodeTitle: readerTitle,
          port: reader.port,
          linkKey: `${reader.node.id}:${reader.port}`,
          jump: selectionOfTheReader === null ? undefined : { label: `Go to ${readerTitle}`, onJumped: () => void connection.select(selectionOfTheReader) },
        };
      })}
      wireCarries={linkedEnds.length === 0 ? undefined : <ValueTheWireCarries connection={connection} displayView={displayView} source={{ comp: compId, node_id: node.id, port: pin.name }} pinType={pin.pin?.pin_type ?? null} portName={pin.name} />}
    />
  );
}

/** An array element of one port, drawn as that port's row: the element's title in place of the port's name, and its menu beside it. */
interface ElementOfOnePort {
  readonly title: string;
  readonly menu: ReactNode;
}

/**
 * A section's rows: each port of no pin group as its row, and each pin group as an array, its count and + beside its name and,
 * under it, each of its elements titled `Item 2`, with a menu that removes, duplicates or moves it. An element of one port is
 * that port's row under the element's title; one of several ports folds its ports' rows under its title.
 */
function PortsAndArrays<Listed extends { pin: NodePin }>({
  rows,
  searchWords,
  drawThePort,
  editingOfTheArray = () => null,
}: {
  rows: readonly PortOrArrayListed<Listed>[];
  searchWords: string;
  drawThePort: (listed: Listed, asTheElement?: ElementOfOnePort) => ReactNode;
  /** What makes an edit to the group named, as one Undo step; `null` where its array takes no edits, as a group's second array, or where the graph can't be edited. */
  editingOfTheArray?: (group: string) => ((edit: NodeGraphArrayEdit) => void) | null;
}) {
  return rows.map((row) => {
    if (row.kind === "port") return drawThePort(row.listed);
    const editArray = editingOfTheArray(row.group);
    const count = row.elements.length;
    return (
      <PropertyArray
        key={`array:${row.group}`}
        name={row.group}
        words={readableName(row.group)}
        countWords={pinGroupCountWords(count)}
        holdsElements={count > 0}
        searchWords={searchWords}
        addition={editArray === null || count >= MOST_ELEMENTS_OF_A_PIN_GROUP ? undefined : { label: pinGroupAdditionWords(row.group), onAdded: () => editArray({ kind: "add" }) }}
      >
        {row.elements.map((element) => {
          const title = pinGroupElementWords(element);
          const menuItems =
            editArray === null
              ? undefined
              : arrayElementMenuItems(element.slot, count, MOST_ELEMENTS_OF_A_PIN_GROUP).map((item) => (
                  <MenuItem key={item.name} isDisabled={item.disabled} onChosen={() => editArray(item.edit)} data-properties-element-edit={item.name}>
                    {item.words}
                  </MenuItem>
                ));
          const [onlyPort, ...otherPorts] = element.ports;
          if (onlyPort !== undefined && otherPorts.length === 0) {
            return (
              <div key={element.slot} className="flex min-w-0 flex-col" data-property-array-element={title}>
                {drawThePort(onlyPort, { title, menu: <PropertyArrayElementMenu label={`More for ${title}`} title={title} menuItems={menuItems} /> })}
              </div>
            );
          }
          return (
            <PropertyArrayElement key={element.slot} title={title} menuLabel={`More for ${title}`} menuItems={menuItems}>
              {element.ports.map((port) => drawThePort(port))}
            </PropertyArrayElement>
          );
        })}
      </PropertyArray>
    );
  });
}

/** The most elements a pin group holds, as the runtime bounds its count input. */
const MOST_ELEMENTS_OF_A_PIN_GROUP = 64;

/** A view node's section, with its row naming how many areas show its view, with Show in an area to show it in another; nothing for a node that is not a view's. */
function ViewNodeShownInAreasRow({ connection, viewTypeId }: { connection: TatoAppViewConnection; viewTypeId: string }) {
  const areasReading = useViewReading(useCallback((listener: (reading: AreasForAViewTypeReading) => void): StopWatching => connection.watchAreasForTheViewType(viewTypeId, listener), [connection, viewTypeId]));
  const [showingRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  if (areasReading === null || areasReading.kind === "not_a_view_type") return null;
  if (areasReading.kind === "no_areas") {
    return (
      <PropertySection title="View" hasColumnRules>
        <PropertyRow label="Shown in" data-properties-view-shown-in={viewTypeId}>
          {() => <p className="text-xs text-fg-3">{areasReading.because}</p>}
        </PropertyRow>
      </PropertySection>
    );
  }
  const areasOffered = areasToShowTheViewIn(areasReading.areas);
  return (
    <PropertySection title="View" hasColumnRules>
      <PropertyRow label="Shown in" refusal={showingRefusal === null ? null : `${showingRefusal.lead} ${showingRefusal.because}`} data-properties-view-shown-in={viewTypeId}>
      {() => (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span role="status" aria-label={`Shown in: ${viewShownInAreasWords(areasReading.areas)}`} className="text-xs whitespace-nowrap text-fg-2" data-properties-view-shown-in-words>
            {viewShownInAreasWords(areasReading.areas)}
          </span>
          <FieldMenu label={`Show ${areasReading.view_title} in an area`} words="Show in an area" size="compact" menuWidth="wide" menuAlignment="end" data-properties-show-in-an-area={viewTypeId}>
            <MenuNote>Areas of the layout shown</MenuNote>
            {areasOffered.length === 0 ? (
              <MenuNote>Every other area shows {areasReading.view_title}.</MenuNote>
            ) : (
              areasOffered.map((area) => (
                <MenuItem key={area.area_id} onChosen={() => showTheRefusalOf(`${areasReading.view_title} wasn't shown:`, connection.showViewTypeInArea(viewTypeId, area.area_id))} data-properties-show-in-area={area.area_id}>
                  {area.words}
                </MenuItem>
              ))
            )}
          </FieldMenu>
        </div>
      )}
      </PropertyRow>
    </PropertySection>
  );
}

/** The selected node's name, and its inputs, in the graph's port order then each field of a node type not yet typed, and outputs, with what each joins and the value each unwired input holds. */
function PropertiesOfTheSelectedNode({
  connection,
  comp: compId,
  level,
  nodeName,
  graphEditsInTheProject,
  projectFolder,
  inputValues,
  searchWords,
  partPickAwaited,
  onPartPickAwaited,
}: {
  connection: TatoAppViewConnection;
  comp: string;
  level: readonly string[];
  nodeName: string;
  graphEditsInTheProject: GraphEditsInTheOpenProject;
  /** The open project's folder, where the frame's store sends each input's value; `null` while none is open. */
  projectFolder: string | null;
  inputValues: InputValues;
  searchWords: string;
  /** A pick in the Scene view awaited for a Model's missing part, `null` while none is. */
  partPickAwaited: PartPickAwaited | null;
  onPartPickAwaited: (pick: PartPickAwaited | null) => void;
}) {
  const watchTheCompsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => connection.watchCompGraph(compId, listener), [connection, compId]);
  const graphReading = useViewReading(watchTheCompsGraph);
  const nodeTypesReading = useNodeTypesOfTheProject(connection, projectFolder);
  const displayView = useTheDisplayViewOfTheProject(connection, projectFolder);
  const describedByType = useMemo(() => nodeTypeDescriptionsByType(nodeTypesReading?.kind === "listed" ? nodeTypesReading.node_types.described : []), [nodeTypesReading]);
  const listedComps = useViewReading(connection.watchListedComps);
  const nodeShownWhileItWasSelectedByName = useRef<{ nodeName: string; nodeId: string } | null>(null);
  const compGraph = graphReading?.kind === "read" ? graphReading.graph : null;
  const graph = useMemo(() => (compGraph === null ? null : (compGraphLevelAtTheSubgraphIds(compGraph, level)?.graph ?? null)), [compGraph, level]);
  const nodeSelectedByName = graph?.nodes.find((graphNode) => graphNode.name === nodeName);
  const nodeRenamedSinceItWasSelected =
    nodeSelectedByName === undefined && nodeShownWhileItWasSelectedByName.current?.nodeName === nodeName
      ? graph?.nodes.find((graphNode) => graphNode.id === nodeShownWhileItWasSelectedByName.current?.nodeId)
      : undefined;
  const node = nodeSelectedByName ?? nodeRenamedSinceItWasSelected;
  if (nodeSelectedByName !== undefined) nodeShownWhileItWasSelectedByName.current = { nodeName, nodeId: nodeSelectedByName.id };
  const graphEdits = graphEditsInTheProject.ofTheNode(node?.id ?? "", level);
  const described: NodeTypeDescription | undefined = node === undefined ? undefined : describedByType.get(node.type);
  const valuesNotAmongThePorts = useMemo(() => (compGraph === null ? [] : valuesOfTheInputsNotAmongThePorts(compGraph, describedByType)), [compGraph, describedByType]);
  useInputValuesOfTheComp(connection, inputValues, compId, projectFolder, valuesNotAmongThePorts);
  const compAssetOfTheGraph = compGraph?.asset ?? null;
  const valuesAt = useMemo(
    (): GraphAddress | null => (projectFolder === null || compAssetOfTheGraph === null ? null : { project_folder: projectFolder, comp_asset: compAssetOfTheGraph, level }),
    [projectFolder, compAssetOfTheGraph, level],
  );
  const assets = useAssetsOfTheProject(connection, projectFolder, level.length === 0 && graph !== null && holdsAModelWhosePartMayBeMissing(graph));
  const nameTheNodeGoesByNow = node?.name;
  useEffect(() => {
    if (nameTheNodeGoesByNow === undefined || nameTheNodeGoesByNow === nodeName) return;
    const selectionOfTheNodeRenamed = selectionOfTheNodes(compId, [nameTheNodeGoesByNow], level);
    if (selectionOfTheNodeRenamed !== null) void connection.select(selectionOfTheNodeRenamed);
  }, [connection, compId, level, nodeName, nameTheNodeGoesByNow]);

  if (graphReading === null) return null;
  if (graphReading.kind === "not_read") return <WaitingState title={`${nodeName} can't be read`} explanation={graphReading.because} data-properties-state="graph_not_read" />;
  if (graph === null || node === undefined)
    return <WaitingState title={`${nodeName} is gone`} explanation="Its comp's graph no longer has it." data-properties-state="node_gone" />;
  const compAsset = graph.asset ?? null;
  const missingPart = level.length === 0 ? missingObjectOfTheModel(graph, node, assets) : null;
  const partAddress = valuesAt === null ? null : { graph: valuesAt, node_id: node.id, input: MODEL_INPUTS.part, member: null };
  const listedComp = listedComps?.kind === "listed" ? listedComps.comps.find((candidate) => candidate.comp === compId) : undefined;
  const compName = listedComp?.display_name ?? compId;
  const typeClassName = nodeTypeClassName(node.type);
  const refusalOfTheName = graphEdits.refusalsByPlace.get("name");
  const inputPins = nodeInputs(graph, node, described, valuesAt, wiresReadAtTheLevel(compId, valuesAt));
  const outputPins = nodeOutputs(node, described);
  const matching = propertiesMatchingTheSearch(inputPins, outputPins, searchWords);
  const inputsListed = inputPins.flatMap((pin) =>
    matching.inputs_listed.has(pin.name) ? [{ pin, port: node.ports.inputs.find((port) => port.name === pin.name) ?? null, describedInput: described?.inputs.find((input) => input.name === pin.name) }] : [],
  );
  const outputPortsListed = outputPins.flatMap((pin) => {
    const port = node.ports.outputs.find((candidate) => candidate.name === pin.name);
    return port !== undefined && matching.outputs_listed.has(pin.name) ? [{ port, pin }] : [];
  });
  const portRows: PortRowsOfTheNode = { connection, displayView, comp: compId, level, graph, node, compAsset, graphEdits, searchWords, isTimeHeld: listedComp?.time_held === true };
  // A group's edits sit on its count input's place, the input named after it, and on its array among the inputs where it has one.
  const editingOfTheArray = (group: string) => (compAsset === null ? null : (edit: NodeGraphArrayEdit) => void graphEdits.commit(`input:${group}`, [{ operation: "edit_pin_group", comp: compAsset, node: node.id, group, edit }]));
  const groupsAmongTheInputs = new Set(inputPins.flatMap((pin) => (pin.slot === null ? [] : [pin.slot.group])));
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-properties-of-node={node.name}>
      <header className="flex min-w-0 flex-col border-b pt-2 pr-2 pb-2.5 pl-3">
        <div className="flex min-w-0 items-center gap-1">
          <div className="min-w-0 flex-1">
            <PropertyHeadingNameField
              label="Node name"
              name={nodeTitle(node.name, node.type)}
              onCommitted={
                compAsset === null
                  ? undefined
                  : (name) => {
                      void graphEdits.commit("name", [{ operation: "rename_node", comp: compAsset, node: node.id, name }]);
                    }
              }
            />
          </div>
          <MoreActionsMenu label={`More for ${nodeTitle(node.name, node.type)}`} data-properties-node-menu={node.name}>
            <MenuItem onChosen={() => void writeTextToClipboard(node.name)} data-properties-copy-node-name={node.name}>
              Copy name
            </MenuItem>
            <MenuItem onChosen={() => void writeTextToClipboard(node.id)} data-properties-copy-node-id={node.id}>
              Copy ID
            </MenuItem>
          </MoreActionsMenu>
        </div>
        {typeClassName !== nodeTitle(node.name, node.type) && (
          <span
            className="min-w-0 truncate px-1 text-xs text-fg-3"
            title={described === undefined || described.documentation === "" ? node.type : `${node.type} · ${described.documentation}`}
            data-properties-node-type={node.type}
          >
            {typeClassName}
          </span>
        )}
      </header>
      {refusalOfTheName !== undefined && (
        <div data-property-refusal>
          <RefusalLine words={refusalOfTheName} layout="bar" />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {node.components.state === "Error" && (
          <div data-properties-node-failed={node.name}>
            <FailureBanner place="panel">{node.components.failed_because === null ? "This node failed. The runtime gave no reason." : "This node failed."}</FailureBanner>
            {node.components.failed_because !== null && (
              <div className="border-b px-3 py-2.5">
                <RuntimeFailureWords words={node.components.failed_because} data-properties-failed-because={node.name} />
              </div>
            )}
          </div>
        )}
        {node.components.state !== "Error" && node.components.process_raising_because !== null && (
          <div data-properties-node-process-raising={node.name}>
            <FailureBanner place="panel">This node is running, but its process() keeps raising.</FailureBanner>
            <div className="border-b px-3 py-2.5">
              <RuntimeFailureWords words={node.components.process_raising_because} data-properties-process-raising-because={node.name} />
            </div>
          </div>
        )}
        {node.components.not_ready_because !== null && (
          <div data-properties-node-not-ready={node.name}>
            <RefusalLine lead="This node isn't ready:" words={node.components.not_ready_because} tone="warning" layout="bar" data-properties-not-ready-because={node.name} />
          </div>
        )}
        {missingPart !== null && (
          <MissingPartChoices
            missing={missingPart}
            isPicking={partPickAwaited?.comp === compId && partPickAwaited.part.node_id === node.id}
            onUsed={(path) => {
              if (partAddress !== null) inputValues.beginGesture(partAddress, "commit").release(path);
            }}
            onPickAskedFor={() => {
              if (partAddress !== null) onPartPickAwaited({ comp: compId, model: node.name, part: partAddress, holder: missingPart.holder.name });
            }}
            onPickCanceled={() => onPartPickAwaited(null)}
          />
        )}
        {compAsset === null && <p className="border-b px-3 py-1.5 text-xs text-fg-3">This runtime names no comp asset for {compName}, so its nodes can't be edited from here.</p>}
        {matching.is_searching && (
          <p role="status" className="border-b px-3 py-1.5 text-xs text-fg-3" data-properties-listed-count="">
            {propertiesListedWords(matching)}
          </p>
        )}
        {!matching.is_searching && <ViewNodeShownInAreasRow connection={connection} viewTypeId={node.type} />}
        {!matching.is_searching && valuesAt !== null && <AnimationSection key={`animation:${node.id}`} connection={connection} comp={compId} graph={graph} node={node} valuesAt={valuesAt} inputValues={inputValues} />}
        {!matching.is_searching && <InstancesSection graph={graph} node={node} />}
        {!matching.is_searching && level.length === 0 && <MaterialSection connection={connection} comp={compId} graph={graph} node={node} graphEdits={graphEdits} />}
        {(!matching.is_searching || matching.inputs_listed.size > 0) && (
          <PropertySection title="Inputs" aside={inputPins.length > 0 ? portsInTheirArrays(inputPins.map((pin) => ({ pin }))).length : undefined} hasColumnRules data-properties-section="inputs">
            {nodeTypesReading?.kind === "not_listed" && <p className="text-xs text-fg-3" data-properties-node-types-not-listed="">{nodeTypesReading.because}</p>}
            {inputPins.length === 0 ? (
              <p className="text-xs text-fg-3">None</p>
            ) : (
              <PortsAndArrays
                rows={portsInTheirArrays(inputsListed)}
                searchWords={searchWords}
                drawThePort={({ pin, port, describedInput }, asTheElement) => <InputRowOfTheNode key={pin.name} pin={pin} port={port} describedInput={describedInput} rows={portRows} asTheElement={asTheElement} />}
                editingOfTheArray={editingOfTheArray}
              />
            )}
          </PropertySection>
        )}
        {(!matching.is_searching || matching.outputs_listed.size > 0) && (
          <PropertySection title="Outputs" aside={outputPins.length > 0 ? portsInTheirArrays(outputPins.map((pin) => ({ pin }))).length : undefined} hasColumnRules data-properties-section="outputs">
            {outputPins.length === 0 ? (
              <p className="text-xs text-fg-3">None</p>
            ) : (
              <PortsAndArrays
                rows={portsInTheirArrays(outputPortsListed)}
                searchWords={searchWords}
                drawThePort={({ port, pin }, asTheElement) => <OutputRowOfTheNode key={port.name} pin={pin} rows={portRows} asTheElement={asTheElement} />}
                editingOfTheArray={(group) => (groupsAmongTheInputs.has(group) ? null : editingOfTheArray(group))}
              />
            )}
          </PropertySection>
        )}
        {!matching.is_searching && <PerformanceSection connection={connection} projectFolder={projectFolder} comp={compId} level={level} node={node} />}
      </div>
    </div>
  );
}

/** How many nodes are selected together and their titles, in place of fields that would belong to no one node. */
function SummaryOfTheSeveralSelectedNodes({ connection, comp: compId, level, nodeNames }: { connection: TatoAppViewConnection; comp: string; level: readonly string[]; nodeNames: readonly string[] }) {
  const watchTheCompsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => connection.watchCompGraph(compId, listener), [connection, compId]);
  const graphReading = useViewReading(watchTheCompsGraph);
  const nodesOfTheLevel = graphReading?.kind === "read" ? (compGraphLevelAtTheSubgraphIds(graphReading.graph, level)?.graph.nodes ?? []) : [];
  const { title, explanation } = wordsForTheSeveralSelectedNodes(nodeNames, nodesOfTheLevel);
  return <WaitingState title={title} explanation={explanation} data-properties-state="several_nodes" />;
}

function PropertiesOfTheSelection({ connection, projectFolder }: { connection: TatoAppViewConnection; projectFolder: string | null }) {
  const selection = useViewReading(connection.watchSelection);
  const activeCompTab = useViewReading(connection.watchActiveCompTab);
  const graphEditsInTheProject = useGraphEditsInTheOpenProject(connection, projectFolder);
  const [searchWords, setSearchWords] = useState("");
  const { inputValues, inputControls } = useInputControlsOfTheFrame(connection);
  const [partPickAwaited, setPartPickAwaited] = useState<PartPickAwaited | null>(null);
  // A pick awaited for a Model's part is taken by the next prim of its holder selected, as a pick in the Scene view selects
  // one, and the Model is selected again; selecting anything else lets it go.
  useEffect(() => {
    if (partPickAwaited === null || selection === null) return;
    const { comp: compId, model, part, holder } = partPickAwaited;
    if (selection.kind === "node" && selection.comp === compId && selection.node === model) return;
    setPartPickAwaited(null);
    if (selection.kind !== "node_contents_row" || selection.comp !== compId || selection.node !== holder) return;
    inputValues.beginGesture(part, "commit").release(selection.path);
    const selectionOfTheModel = selectionOfTheNodes(compId, [model]);
    if (selectionOfTheModel !== null) void connection.select(selectionOfTheModel);
  }, [selection, partPickAwaited, inputValues, connection]);
  const searchTools = (
    <StudioViewToolbarTools label="Properties search">
      <SearchField label="Search properties" placeholder="Search properties" text={searchWords} onTextChanged={setSearchWords} width="fills_the_row" data-properties-search="" />
    </StudioViewToolbarTools>
  );
  if (selection?.kind === "nodes" && activeCompTab?.comp === selection.comp) {
    return <SummaryOfTheSeveralSelectedNodes connection={connection} comp={selection.comp} level={selection.level ?? NO_LEVEL} nodeNames={selection.nodes} />;
  }
  if (selection?.kind === "node_contents_row" && activeCompTab?.comp === selection.comp) {
    return (
      <>
        {searchTools}
        <InputControlBinderContext value={inputControls}>
          <PropertiesOfTheSelectedPrim
            key={`${selection.comp}/${selection.node}${selection.path}`}
            connection={connection}
            comp={selection.comp}
            nodeName={selection.node}
            path={selection.path}
            graphEditsInTheProject={graphEditsInTheProject}
            projectFolder={projectFolder}
            searchWords={searchWords}
          />
        </InputControlBinderContext>
      </>
    );
  }
  if (selection?.kind !== "node" || activeCompTab?.comp !== selection.comp) {
    return <WaitingState title="Nothing to show" explanation="Select a node in the comp graph to set its inputs and see what it's connected to, or a prim in the Outliner to move it and set its material." data-properties-state="no_node" />;
  }
  return (
    <>
      {searchTools}
      <InputControlBinderContext value={inputControls}>
        <PropertiesOfTheSelectedNode
          key={`${selection.comp}/${(selection.level ?? []).join("/")}`}
          connection={connection}
          comp={selection.comp}
          level={selection.level ?? NO_LEVEL}
          nodeName={selection.node}
          graphEditsInTheProject={graphEditsInTheProject}
          projectFolder={projectFolder}
          inputValues={inputValues}
          searchWords={searchWords}
          partPickAwaited={partPickAwaited}
          onPartPickAwaited={setPartPickAwaited}
        />
      </InputControlBinderContext>
    </>
  );
}

/** What is selected, its inputs learning controls, under the bar a learn waits in. */
function PropertiesBody({ connection }: { connection: TatoAppViewConnection }) {
  const openProject = useViewReading(connection.watchOpenProject);
  const projectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const externalControls = useExternalControlsOfTheProject(connection, projectFolder);
  return (
    <ExternalControlsContext value={externalControls}>
      <LearningBar controls={externalControls} />
      <PropertiesOfTheSelection connection={connection} projectFolder={projectFolder} />
    </ExternalControlsContext>
  );
}

/** The Properties view's whole frame: the selection's properties, under its header row. */
export function PropertiesView({ connection }: { connection: TatoAppViewConnection }) {
  return (
    <CoreViewFrame connection={connection} toolbarLabel="Properties tools">
      <PropertiesBody connection={connection} />
    </CoreViewFrame>
  );
}
