import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { InputControlMount } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { PropertyPortRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { ControlledInput } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { isAJsonValue, type JsonValue, type StreamGraph, type StreamGraphNode, type StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import type { GraphEditsInTheOpenProject, GraphEditsOfTheNode, PlaceOfAnEdit } from "./graph_edits_in_the_open_project";
import { linkDrivingTheInputTakenOut } from "./properties_graph_edits";
import {
  contentsRowOfTheNode,
  controlJsonOfThePrimProperty,
  controlOfThePrimProperty,
  editedValueOfTheControlJson,
  primPropertiesListed,
  primPropertyValueWords,
  type PrimPropertyListed,
  type PrimPropertySection,
} from "./prim_properties_listed";
import { PrimPropertyValueSource } from "./prim_property_value_source";

/** The place a property of the prim at `path` shows the refusal of its edit under. */
function placeOfThePrimProperty(path: string, name: string): PlaceOfAnEdit {
  return `contents:${path} ${name}`;
}

/** Each section's title, in the order the panel lists them. */
const SECTION_TITLES: readonly { readonly section: PrimPropertySection; readonly title: string }[] = [
  { section: "transform", title: "Transform" },
  { section: "material", title: "Material" },
];

/** What every property row of the prim reads and edits through. */
interface PropertyRowsOfThePrim {
  readonly connection: TatoAppViewConnection;
  readonly stream: string;
  readonly graph: StreamGraph;
  readonly node: StreamGraphNode;
  readonly path: string;
  /** The open project's folder; `null` while none is open, where no property can be edited. */
  readonly projectFolder: string | null;
  /** The stream's asset, which every edit names; `null` where the graph can't be edited. */
  readonly streamAsset: string | null;
  readonly graphEdits: GraphEditsOfTheNode;
  readonly searchWords: string;
}

/**
 * One property of the prim as a row of the panel's columns, as a node's input is: its control in a pill, a ▲▼ field for each
 * number, edited through an edit of the node's contents; or, where a link drives it, the striped pill with its live value and
 * the link mark naming what drives it; or, for a value no control edits, as a texture's file, its words.
 */
function PrimPropertyRow({ listed, rows }: { listed: PrimPropertyListed; rows: PropertyRowsOfThePrim }) {
  const { connection, stream, node, path, projectFolder, streamAsset, graphEdits, searchWords } = rows;
  const place = placeOfThePrimProperty(path, listed.name);
  const control = controlOfThePrimProperty(listed.name, listed.value);
  const reportedJson = controlJsonOfThePrimProperty(listed.value);
  const commitTheValue = (json: JsonValue): Promise<boolean> => {
    const edited = editedValueOfTheControlJson(listed.value, json);
    if (streamAsset === null || edited === null) return Promise.resolve(false);
    return graphEdits.commit(place, [{ operation: "edit_node_contents", stream: streamAsset, node: node.id, edit: { path, properties: { [listed.name]: edited } } }]);
  };
  const latestCommit = useRef(commitTheValue);
  useLayoutEffect(() => {
    latestCommit.current = commitTheValue;
  });
  // One source lasts as long as the row, told each value the node reports.
  const [valueSource] = useState(() => new PrimPropertyValueSource(reportedJson, (json) => latestCommit.current(json)));
  const reportedText = JSON.stringify(reportedJson);
  useEffect(() => {
    const reported: unknown = JSON.parse(reportedText);
    valueSource.takeTheReportedValue(isAJsonValue(reported) ? reported : null);
  }, [valueSource, reportedText]);
  const controlledInput: ControlledInput | null =
    control === null || projectFolder === null || streamAsset === null
      ? null
      : {
          address: { graph: { project_folder: projectFolder, stream_asset: streamAsset, level: [] }, node_id: node.id, input: `${path} ${listed.name}`, member: null },
          declaration: { input_name: listed.name, label: listed.words, pin_type: control.pin_type, annotations: control.annotations, may_be_unset: false },
          driven_by: null,
        };
  const words = (
    <span className="min-w-0 truncate text-xs" title={primPropertyValueWords(listed.value)} data-properties-prim-value-words={listed.name}>
      {primPropertyValueWords(listed.value)}
    </span>
  );
  const wire = listed.wire;
  return (
    <PropertyPortRow
      direction="input"
      portName={listed.name}
      shownName={listed.words}
      searchWords={searchWords}
      typeWords={control === null ? listed.value.kind : `${control.pin_type.type} property of ${path}`}
      refusal={graphEdits.refusalsByPlace.get(place) ?? null}
      linkedEnds={
        wire === null
          ? []
          : wire.driven_by.map((linkedEnd) => {
              const driverTitle = nodeTitle(linkedEnd.node.name, linkedEnd.node.type);
              const selectionOfTheDriver = selectionOfTheNodes(stream, [linkedEnd.node.name]);
              return {
                nodeTitle: driverTitle,
                port: linkedEnd.port,
                linkKey: `${linkedEnd.node.id}:${linkedEnd.port}`,
                jump: selectionOfTheDriver === null ? undefined : { label: `Go to ${driverTitle}`, onJumped: () => void connection.select(selectionOfTheDriver) },
                disconnection:
                  streamAsset === null
                    ? undefined
                    : { label: `Disconnect ${driverTitle} › ${linkedEnd.port}`, onDisconnected: () => void graphEdits.commit(place, linkDrivingTheInputTakenOut(streamAsset, linkedEnd, node, wire.input)) },
              };
            })
      }
      wireCarries={words}
      unlinkedValue={
        controlledInput === null ? (
          words
        ) : (
          <InputControlMount input={controlledInput} surface="properties" readOnly={false} fallback={words} valueSource={valueSource} className="w-full has-[[data-fills-the-pill]]:flex has-[[data-fills-the-pill]]:flex-1" />
        )
      }
    />
  );
}

/** Whether the property's name or its words hold every word of `searchWords`. */
function matchesTheSearch(listed: PrimPropertyListed, searchWords: string): boolean {
  const haystack = `${listed.words} ${listed.name}`.toLowerCase();
  return searchWords
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "")
    .every((word) => haystack.includes(word));
}

/**
 * The selected prim of a node of a stream's own level, such as a prim of a Scene: its name, what kind of prim it is and the node
 * holding it, then its pose as Position, Rotation and Scale under Transform and the rest of what the node reports of it, its
 * material's inputs, under Material, each edited by an edit of the node's contents.
 */
export function PropertiesOfTheSelectedPrim({
  connection,
  stream,
  nodeName,
  path,
  graphEditsInTheProject,
  projectFolder,
  searchWords,
}: {
  connection: TatoAppViewConnection;
  stream: string;
  nodeName: string;
  path: string;
  graphEditsInTheProject: GraphEditsInTheOpenProject;
  projectFolder: string | null;
  searchWords: string;
}) {
  const watchTheStreamsGraph = useCallback((listener: (reading: StreamGraphReading) => void): StopWatching => connection.watchStreamGraph(stream, listener), [connection, stream]);
  const graphReading = useViewReading(watchTheStreamsGraph);
  const primName = path.slice(path.lastIndexOf("/") + 1) || path;
  const node = graphReading?.kind === "read" ? graphReading.graph.nodes.find((graphNode) => graphNode.name === nodeName) : undefined;
  const graphEdits = graphEditsInTheProject.ofTheNode(node?.id ?? "");
  if (graphReading === null) return null;
  if (graphReading.kind === "not_read") return <WaitingState title={`${primName} can't be read`} explanation={graphReading.because} data-properties-state="graph_not_read" />;
  const contentsRow = node === undefined ? undefined : contentsRowOfTheNode(node, path);
  if (node === undefined || contentsRow === undefined) {
    return (
      <WaitingState
        title={`${primName} is gone`}
        explanation={node === undefined ? "Its stream's graph no longer has the node holding it." : `${nodeTitle(node.name, node.type)} no longer holds it.`}
        data-properties-state="prim_gone"
      />
    );
  }
  const graph = graphReading.graph;
  const streamAsset = graph.asset ?? null;
  const rows: PropertyRowsOfThePrim = { connection, stream, graph, node, path, projectFolder, streamAsset, graphEdits, searchWords };
  const listed = primPropertiesListed(graph, node, path);
  const listedNow = listed.filter((property) => matchesTheSearch(property, searchWords));
  const holder = nodeTitle(node.name, node.type);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-properties-of-prim={path}>
      <header className="flex min-w-0 flex-col border-b pt-2 pr-2 pb-2.5 pl-3">
        <h2 className="min-w-0 truncate px-1 text-[13.5px] leading-7 font-semibold text-fg" title={path}>
          {primName}
        </h2>
        <span className="min-w-0 truncate px-1 text-xs text-fg-3" data-properties-prim-kind={contentsRow.kind}>
          {contentsRow.kind === "" ? `In ${holder}` : `${contentsRow.kind} in ${holder}`}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {node.components.not_ready_because !== null && <RefusalLine lead={`${holder} isn't ready:`} words={node.components.not_ready_because} tone="warning" layout="bar" />}
        {streamAsset === null && <p className="border-b px-3 py-1.5 text-xs text-fg-3">This runtime names no stream asset for this stream, so its prims can't be edited from here.</p>}
        {listed.length === 0 && <p className="border-b px-3 py-2.5 text-xs text-fg-3">{holder} reports no pose or material of {primName}.</p>}
        {SECTION_TITLES.map(({ section, title }) => {
          const ofTheSection = listedNow.filter((property) => property.section === section);
          if (ofTheSection.length === 0) return null;
          return (
            <PropertySection key={section} title={title} aside={ofTheSection.length} hasColumnRules data-properties-section={section}>
              {ofTheSection.map((property) => (
                <PrimPropertyRow key={`${node.id}:${path}:${property.name}`} listed={property} rows={rows} />
              ))}
            </PropertySection>
          );
        })}
      </div>
    </div>
  );
}
