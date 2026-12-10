import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { InputControlMount } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { PropertyHeadingNameField, PropertyPortRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { ControlledInput } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { JsonValue, StreamGraph, StreamGraphNode, StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Link } from "lucide-react";
import { nodeTitle } from "../shared/node_words";
import { modelDrivingTheRow } from "../scene/scene_view_subject";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import type { GraphEditsInTheOpenProject, GraphEditsOfTheNode, PlaceOfAnEdit } from "./graph_edits_in_the_open_project";
import { linkDrivingTheInputTakenOut } from "./properties_graph_edits";
import { propertiesListedWords, propertiesMatchingTheSearch } from "./properties_matching_the_search";
import {
  contentsRowOfTheNode,
  controlJsonOfThePrimProperty,
  controlledInputOfThePrimProperty,
  editedValueOfTheControlJson,
  primKindWords,
  primNameOf,
  primPropertiesListed,
  primPropertyEdit,
  primPropertyValueWords,
  type PrimPropertyListed,
  type PrimPropertySection,
  type WhereThePrimIsEdited,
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
  /** Where its edits go; `null` while no project is open or where the runtime names no stream asset, so nothing is edited. */
  readonly editedAt: WhereThePrimIsEdited | null;
  readonly graphEdits: GraphEditsOfTheNode;
  readonly searchWords: string;
}

/**
 * The ▲▼ fields, colour swatch or other control the table draws for one property, reading and sending through the property's
 * own value source, which lasts as long as the control and is told each value the node reports; each release commits one edit
 * of the node's contents.
 */
function PrimPropertyControl({ listed, input, commit, fallback }: { listed: PrimPropertyListed; input: ControlledInput; commit: (value: JsonValue) => Promise<boolean>; fallback: ReactNode }) {
  const reported = controlJsonOfThePrimProperty(listed.value);
  const latest = useRef({ reported, commit });
  useLayoutEffect(() => {
    latest.current = { reported, commit };
  });
  const [valueSource] = useState(() => new PrimPropertyValueSource(reported, (json) => latest.current.commit(json)));
  const reportedText = JSON.stringify(reported);
  useEffect(() => {
    valueSource.takeTheReportedValue(latest.current.reported);
  }, [valueSource, reportedText]);
  return <InputControlMount input={input} surface="properties" readOnly={false} fallback={fallback} valueSource={valueSource} className="w-full has-[[data-fills-the-pill]]:flex has-[[data-fills-the-pill]]:flex-1" />;
}

/**
 * One property of the prim as a row of the panel's columns, as a node's input is: its control in a pill, a ▲▼ field for each
 * number; or, where a link drives it, the striped pill with its live value and the link mark naming what drives it; where a
 * value set on the element of the node's pin group its row names as driving it drives it, its value and the input, with no control, since an edit
 * would sit under the value driven; or, for a value no control edits, as a texture's file, its words.
 */
function PrimPropertyRow({ listed, rows }: { listed: PrimPropertyListed; rows: PropertyRowsOfThePrim }) {
  const { connection, stream, node, path, editedAt, graphEdits, searchWords } = rows;
  const place = placeOfThePrimProperty(path, listed.name);
  const input = editedAt === null ? null : controlledInputOfThePrimProperty(listed, editedAt);
  const valueWords = primPropertyValueWords(listed.value);
  const words = (
    <span className="min-w-0 truncate text-xs" title={valueWords} data-properties-prim-value-words={listed.name}>
      {valueWords}
    </span>
  );
  const commit = (json: JsonValue): Promise<boolean> => {
    const edited = editedValueOfTheControlJson(listed.value, json);
    return editedAt === null || edited === null ? Promise.resolve(false) : graphEdits.commit(place, [primPropertyEdit(editedAt, listed.name, edited)]);
  };
  const wire = listed.wire;
  return (
    <PropertyPortRow
      direction="input"
      portName={listed.name}
      shownName={listed.words}
      searchWords={searchWords}
      typeWords={input === null ? listed.value.kind : `${input.declaration.pin_type.type} property of ${path}`}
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
                  editedAt === null
                    ? undefined
                    : { label: `Disconnect ${driverTitle} › ${linkedEnd.port}`, onDisconnected: () => void graphEdits.commit(place, linkDrivingTheInputTakenOut(editedAt.stream_asset, linkedEnd, node, wire.input)) },
              };
            })
      }
      wireCarries={words}
      unlinkedValue={
        wire !== null ? (
          <span className="min-w-0 truncate text-xs text-fg-3" title={`Driven by the number set on ${nodeTitle(node.name, node.type)} › ${wire.input}`} data-properties-prim-driven-by-a-number={listed.name}>
            {valueWords} · set on {wire.input}
          </span>
        ) : input === null ? (
          words
        ) : (
          <PrimPropertyControl listed={listed} input={input} commit={commit} fallback={words} />
        )
      }
    />
  );
}

/**
 * The selected prim of a node of a stream's own level, such as a prim of a Scene: its name, what kind of prim it is and the node
 * holding it, then its pose as Position, Rotation and Scale under Transform and the rest of what the node reports of it, its
 * material's inputs, under Material, each edited by an edit of the node's contents. A search keeps the properties whose name
 * matches, as it does a node's.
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
  const primName = primNameOf(path);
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
  const editedAt = projectFolder === null || streamAsset === null ? null : { project_folder: projectFolder, stream_asset: streamAsset, node_id: node.id, path };
  const rows: PropertyRowsOfThePrim = { connection, stream, graph, node, path, editedAt, graphEdits, searchWords };
  const listed = primPropertiesListed(graph, node, path);
  const matching = propertiesMatchingTheSearch(
    listed.map((property) => ({ name: property.name, label: property.words })),
    [],
    searchWords,
  );
  const holder = nodeTitle(node.name, node.type);
  const drivingModel = modelDrivingTheRow(graph, node, path);
  const selectionOfTheDrivingModel = drivingModel === undefined ? null : selectionOfTheNodes(stream, [drivingModel.name]);
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-properties-of-prim={path}>
      <header className="flex min-w-0 flex-col border-b pt-2 pr-2 pb-2.5 pl-3">
        <PropertyHeadingNameField label="Prim name" name={primName} />
        <span className="min-w-0 truncate px-1 text-xs text-fg-3" title={path} data-properties-prim-kind={contentsRow.kind}>
          {primKindWords(contentsRow.kind, holder)}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {drivingModel !== undefined && (
          <p className="flex items-center gap-1.5 border-b px-3 py-1.5 text-xs text-fg-2" data-properties-prim-driven-by-a-model={drivingModel.name}>
            <Link className="size-3.5 shrink-0 text-fg-3" strokeWidth={1.75} aria-hidden />
            <span className="min-w-0">
              This object is driven by the node{" "}
              {selectionOfTheDrivingModel === null ? (
                <span className="font-medium text-fg">{drivingModel.name}</span>
              ) : (
                <button
                  type="button"
                  className="rounded-[3px] font-medium text-fg underline decoration-fg-3 underline-offset-2 outline-none hover:decoration-fg focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => void connection.select(selectionOfTheDrivingModel)}
                  data-properties-prim-driving-model-jump=""
                >
                  {drivingModel.name}
                </button>
              )}{" "}
              (Model, a part of {holder}).
            </span>
          </p>
        )}
        {node.components.not_ready_because !== null && <RefusalLine lead={`${holder} isn't ready:`} words={node.components.not_ready_because} tone="warning" layout="bar" />}
        {streamAsset === null && <p className="border-b px-3 py-1.5 text-xs text-fg-3">This runtime names no stream asset for this stream, so its prims can't be edited from here.</p>}
        {matching.is_searching && (
          <p role="status" className="border-b px-3 py-1.5 text-xs text-fg-3" data-properties-listed-count="">
            {propertiesListedWords(matching)}
          </p>
        )}
        {listed.length === 0 && <p className="border-b px-3 py-2.5 text-xs text-fg-3">{holder} reports no pose or material of {primName}.</p>}
        {SECTION_TITLES.map(({ section, title }) => {
          const ofTheSection = listed.filter((property) => property.section === section && matching.inputs_listed.has(property.name));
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
