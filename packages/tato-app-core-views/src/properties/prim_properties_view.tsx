import { MakeAMaterialNode } from "./material_section";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { InputControlMount } from "@tatolab/tato-app-view-sdk/design_system/input_control_mount";
import { IconButtonMenu, MenuGroup, MenuItem, MenuNote } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { PropertyHeadingNameField, PropertyPortRow, PropertySection } from "@tatolab/tato-app-view-sdk/design_system/property_fields";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { ControlledInput } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import type { StopWatching, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { JsonValue, CompGraph, CompGraphNode, CompGraphReading, PortViewerDisplayView } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Link, Plug } from "lucide-react";
import { useTheDisplayViewOfTheProject } from "../shared/display_view_of_the_project";
import { nodeTitle } from "../shared/node_words";
import { modelDrivingTheRow } from "../scene/scene_view_subject";
import { selectionOfTheNodes } from "../shared/nodes_of_the_selection";
import type { GraphEditsInTheOpenProject, GraphEditsOfTheNode, PlaceOfAnEdit } from "./graph_edits_in_the_open_project";
import { materialInputTakingAPicture, nodesReadingPicturesIntoItsMaterials, pictureOutputsOf, picturesDriving, picturesTakenOutEdits, pictureWiredEdits, type PictureOutput } from "./pictures_wired_into_a_material";
import { linkDrivingTheInputTakenOut, type LinkedEndOfAPort } from "./properties_graph_edits";
import { propertiesListedWords, propertiesMatchingTheSearch } from "./properties_matching_the_search";
import {
  contentsRowOfTheNode,
  controlJsonOfThePrimProperty,
  controlledInputOfThePrimProperty,
  defaultToGoBackTo,
  editedValueOfTheControlJson,
  primKindWords,
  primNameOf,
  primPropertiesBySection,
  primPropertiesListed,
  primPropertyEdit,
  primPropertyValueWords,
  rowListedWith,
  type PrimPropertyListed,
  type WhereThePrimIsEdited,
} from "./prim_properties_listed";
import { PrimPropertyValueSource, type PrimPropertyEditSending } from "./prim_property_value_source";
import { ValueTheWireCarries } from "./value_the_wire_carries";

/** The place a property of the prim at `path` shows the refusal of its edit under. */
function placeOfThePrimProperty(path: string, name: string): PlaceOfAnEdit {
  return `contents:${path} ${name}`;
}

/** What every property row of the prim reads and edits through. */
interface PropertyRowsOfThePrim {
  /** The display and view the project's pictures are shown through; `null` while it is not listed. */
  readonly displayView: PortViewerDisplayView | null;
  readonly connection: TatoAppViewConnection;
  readonly comp: string;
  readonly graph: CompGraph;
  readonly node: CompGraphNode;
  /** Where the prim's edits go, each property's at its own row; `null` while no project is open or where the runtime names no comp asset, so nothing is edited. */
  readonly editedAt: WhereThePrimIsEdited | null;
  readonly graphEdits: GraphEditsOfTheNode;
  readonly searchWords: string;
  /** The nodes drawing the scene that read pictures into its materials, and the outputs that can be wired into them. */
  readonly pictureReaders: readonly CompGraphNode[];
  readonly pictureOutputs: readonly PictureOutput[];
}

/** The words of a picture output, `Node › port`. */
function pictureOutputWords({ node, port }: PictureOutput): string {
  return `${nodeTitle(node.name, node.type)} › ${port}`;
}

/** The menu that wires a picture of the comp into the input `words` names, each output of a picture a choice. */
function WiringAPictureMenu({ name, words, outputs, onChosen }: { name: string; words: string; outputs: readonly PictureOutput[]; onChosen: (output: PictureOutput) => void }) {
  return (
    <IconButtonMenu icon={Plug} label={`Wire a picture into ${words}`} size="compact" data-properties-wire-a-picture={name}>
      <MenuGroup label="Wire a picture from">
        {outputs.length === 0 && <MenuNote>No node of this comp sends a picture.</MenuNote>}
        {outputs.map((output) => (
          <MenuItem key={`${output.node.id}:${output.port}`} onChosen={() => onChosen(output)} data-properties-picture-output={`${output.node.name}.${output.port}`}>
            {pictureOutputWords(output)}
          </MenuItem>
        ))}
      </MenuGroup>
    </IconButtonMenu>
  );
}

/** What the picture wired into a material's input shows in its pill: the live frame, small, and under it the output driving it, whole in a narrow panel. */
function PictureDrivingTheInput({ rows, driver, name }: { rows: PropertyRowsOfThePrim; driver: LinkedEndOfAPort; name: string }) {
  const words = `Driven by ${pictureOutputWords(driver)}`;
  return (
    <span className="flex min-w-0 flex-col items-start gap-1 py-1">
      <ValueTheWireCarries connection={rows.connection} displayView={rows.displayView} source={{ comp: rows.comp, node_id: driver.node.id, port: driver.port }} pinType={{ type: "texture" }} portName={name} />
      <span className="max-w-full text-xs break-words text-fg-2" data-properties-driven-by-a-picture={name}>
        {words}
      </span>
    </span>
  );
}

/**
 * The ▲▼ fields, color swatch or other control the table draws for one property, reading and sending through the property's
 * own value source, which lasts as long as the control and is told each value the node reports; each value a gesture moves
 * through is applied live, and its release commits one edit of the node's contents.
 */
function PrimPropertyControl({ listed, input, sending, fallback }: { listed: PrimPropertyListed; input: ControlledInput; sending: PrimPropertyEditSending; fallback: ReactNode }) {
  const reported = controlJsonOfThePrimProperty(listed.value);
  const latest = useRef({ reported, sending });
  useLayoutEffect(() => {
    latest.current = { reported, sending };
  });
  const [valueSource] = useState(() => new PrimPropertyValueSource(reported, { commit: (json) => latest.current.sending.commit(json), applyLive: (json) => latest.current.sending.applyLive(json) }));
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
 * would sit under the value driven; or, for a value no control edits, as a texture's file, its words. An input of a material
 * that can read a picture has a menu that wires one in, and while one is wired shows its live frame and what drives it;
 * taking that wire out gives the input its file's image or its value back.
 */
function PrimPropertyRow({ listed, rows }: { listed: PrimPropertyListed; rows: PropertyRowsOfThePrim }) {
  const { connection, comp: compId, node, graphEdits, searchWords } = rows;
  const { path } = listed;
  const editedAt = rows.editedAt === null ? null : { ...rows.editedAt, path };
  const place = placeOfThePrimProperty(path, listed.name);
  const input = editedAt === null ? null : controlledInputOfThePrimProperty(listed, editedAt);
  const valueWords = primPropertyValueWords(listed.value);
  const words = (
    <span className="min-w-0 truncate text-xs" title={valueWords} data-properties-prim-value-words={listed.name}>
      {valueWords}
    </span>
  );
  const editSetting = (json: JsonValue) => {
    const edited = editedValueOfTheControlJson(listed.value, json);
    return editedAt === null || edited === null ? null : primPropertyEdit(editedAt, listed.name, edited);
  };
  const sending: PrimPropertyEditSending = {
    commit: (json) => {
      const edit = editSetting(json);
      return edit === null ? Promise.resolve(false) : graphEdits.commit(place, [edit]);
    },
    applyLive: (json) => {
      const edit = editSetting(json);
      return edit === null ? Promise.resolve(false) : graphEdits.applyLive([edit]);
    },
  };
  const wire = listed.wire;
  const { pictureReaders } = rows;
  const materialInput = pictureReaders.length === 0 ? null : materialInputTakingAPicture(node, listed);
  const pictures = materialInput === null ? [] : picturesDriving(rows.graph, pictureReaders, materialInput);
  const [picture] = pictures;
  const byDefault = editedAt === null || wire !== null || picture !== undefined ? null : defaultToGoBackTo(listed);
  const drivenBy = picture === undefined ? (wire?.driven_by ?? []) : pictures;
  const linkTakenOutEdits = (linkedEnd: LinkedEndOfAPort, compAsset: string) => {
    if (picture !== undefined) return materialInput === null ? [] : picturesTakenOutEdits(rows.graph, compAsset, pictureReaders, materialInput);
    return wire === null ? [] : linkDrivingTheInputTakenOut(compAsset, linkedEnd, node, wire.input);
  };
  return (
    <PropertyPortRow
      direction="input"
      portName={listed.name}
      shownName={listed.words}
      searchWords={searchWords}
      typeWords={input === null ? listed.value.kind : `${input.declaration.pin_type.type} property of ${path}`}
      refusal={graphEdits.refusalsByPlace.get(place) ?? null}
      linkedEnds={drivenBy.map((linkedEnd) => {
        const driverTitle = nodeTitle(linkedEnd.node.name, linkedEnd.node.type);
        const selectionOfTheDriver = selectionOfTheNodes(compId, [linkedEnd.node.name]);
        return {
          nodeTitle: driverTitle,
          port: linkedEnd.port,
          linkKey: `${linkedEnd.node.id}:${linkedEnd.port}`,
          jump: selectionOfTheDriver === null ? undefined : { label: `Go to ${driverTitle}`, onJumped: () => void connection.select(selectionOfTheDriver) },
          disconnection:
            editedAt === null
              ? undefined
              : { label: `Disconnect ${driverTitle} › ${linkedEnd.port}`, onDisconnected: () => void graphEdits.commit(place, linkTakenOutEdits(linkedEnd, editedAt.comp_asset)) },
        };
      })}
      linking={
        editedAt === null || materialInput === null || wire !== null ? undefined : (
          <WiringAPictureMenu
            name={listed.name}
            words={listed.words}
            outputs={rows.pictureOutputs}
            onChosen={(output) => void graphEdits.commit(place, pictureWiredEdits(rows.graph, editedAt.comp_asset, pictureReaders, materialInput, output))}
          />
        )
      }
      reset={
        editedAt === null || byDefault === null
          ? undefined
          : { label: `Reset ${listed.words} to default`, onReset: () => void graphEdits.commit(place, [primPropertyEdit(editedAt, listed.name, byDefault)]) }
      }
      wireCarries={picture === undefined ? words : <PictureDrivingTheInput rows={rows} driver={picture} name={listed.name} />}
      unlinkedValue={
        wire !== null ? (
          <span className="min-w-0 truncate text-xs text-fg-3" title={`Driven by the number set on ${nodeTitle(node.name, node.type)} › ${wire.input}`} data-properties-prim-driven-by-a-number={listed.name}>
            {valueWords} · set on {wire.input}
          </span>
        ) : input === null ? (
          words
        ) : (
          <PrimPropertyControl listed={listed} input={input} sending={sending} fallback={words} />
        )
      }
    />
  );
}

/**
 * The selected prim of a node of a project's own level, such as a prim of a Scene: its name, what kind of prim it is and the node
 * holding it, then its pose as Position, Rotation and Scale under Transform and the rest of what the node reports of it, its
 * material's inputs, under Material or the groups the node lists them among, those of the material it is drawn with after its
 * own, each edited by an edit of the node's contents. A search keeps the properties whose name
 * matches, as it does a node's.
 */
export function PropertiesOfTheSelectedPrim({
  connection,
  comp: compId,
  nodeName,
  path,
  graphEditsInTheProject,
  projectFolder,
  searchWords,
}: {
  connection: TatoAppViewConnection;
  comp: string;
  nodeName: string;
  path: string;
  graphEditsInTheProject: GraphEditsInTheOpenProject;
  projectFolder: string | null;
  searchWords: string;
}) {
  const watchTheCompsGraph = useCallback((listener: (reading: CompGraphReading) => void): StopWatching => connection.watchCompGraph(compId, listener), [connection, compId]);
  const graphReading = useViewReading(watchTheCompsGraph);
  const displayView = useTheDisplayViewOfTheProject(connection, projectFolder);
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
        explanation={node === undefined ? "Its comp's graph no longer has the node holding it." : `${nodeTitle(node.name, node.type)} no longer holds it.`}
        data-properties-state="prim_gone"
      />
    );
  }
  const graph = graphReading.graph;
  const compAsset = graph.asset ?? null;
  const editedAt = projectFolder === null || compAsset === null ? null : { project_folder: projectFolder, comp_asset: compAsset, node_id: node.id, path };
  const pictureReaders = nodesReadingPicturesIntoItsMaterials(graph, node);
  const pictureOutputs = pictureReaders.length === 0 ? [] : pictureOutputsOf(graph, pictureReaders);
  const rows: PropertyRowsOfThePrim = { connection, displayView, comp: compId, graph, node, editedAt, graphEdits, searchWords, pictureReaders, pictureOutputs };
  const listed = primPropertiesListed(graph, node, path);
  const matching = propertiesMatchingTheSearch(
    listed.map((property) => ({ name: property.name, label: property.words })),
    [],
    searchWords,
  );
  const holder = nodeTitle(node.name, node.type);
  const material = rowListedWith(node, contentsRow);
  const drivingModel = modelDrivingTheRow(graph, node, path);
  const selectionOfTheDrivingModel = drivingModel === undefined ? null : selectionOfTheNodes(compId, [drivingModel.name]);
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
        {material !== undefined && (
          <p className="border-b px-3 py-1.5 text-xs text-fg-2" data-properties-prim-listed-with={material.path}>
            Drawn with{" "}
            <button
              type="button"
              className="rounded-[3px] font-medium text-fg underline decoration-fg-3 underline-offset-2 outline-none hover:decoration-fg focus-visible:ring-2 focus-visible:ring-ring"
              title={material.path}
              onClick={() => void connection.select({ kind: "node_contents_row", comp: compId, node: node.name, path: material.path })}
              data-properties-prim-listed-with-jump=""
            >
              {primNameOf(material.path)}
            </button>
            . An edit of it shows on every object drawn with it.
          </p>
        )}
        <MakeAMaterialNode connection={connection} comp={compId} graph={graph} holder={node} path={path} graphEdits={graphEdits} />
        {node.components.not_ready_because !== null && <RefusalLine lead={`${holder} isn't ready:`} words={node.components.not_ready_because} tone="warning" layout="bar" />}
        {compAsset === null && <p className="border-b px-3 py-1.5 text-xs text-fg-3">This runtime names no comp asset for this project, so its prims can't be edited from here.</p>}
        {matching.is_searching && (
          <p role="status" className="border-b px-3 py-1.5 text-xs text-fg-3" data-properties-listed-count="">
            {propertiesListedWords(matching)}
          </p>
        )}
        {listed.length === 0 && <p className="border-b px-3 py-2.5 text-xs text-fg-3">{holder} reports no pose or material of {primName}.</p>}
        {primPropertiesBySection(listed.filter(({ name }) => matching.inputs_listed.has(name))).map(({ key, title, properties }) => (
          <PropertySection key={key} title={title} aside={properties.length} hasColumnRules data-properties-section={key}>
            {properties.map((property) => (
              <PrimPropertyRow key={`${node.id}:${property.path}:${property.name}`} listed={property} rows={rows} />
            ))}
          </PropertySection>
        ))}
      </div>
    </div>
  );
}
