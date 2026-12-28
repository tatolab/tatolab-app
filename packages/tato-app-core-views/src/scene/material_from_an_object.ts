// A Material node made from the material an object of a scene's file is drawn with: it takes the material from the object,
// with the values it has there, and is wired back into the Model driving the object, made in the same transaction where
// none does yet. So the picture stays as it was, and the material can be shared with other nodes from there on.

import { studioFieldsOfTheNode, type CompGraph, type CompGraphAction, type CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { contentsRowOfTheNode, primNameOf } from "../properties/prim_properties_listed";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { placeClearOfTheCards } from "../shared/place_clear_of_the_cards";
import { NODE_PLACED_IN_THIS_TRANSACTION, toTheCanvasPixel, type CompGraphCanvasPosition, type EditedCompGraph } from "../shared/comp_graph_edits";
import { MATERIAL_INPUTS, MATERIAL_NODE_TYPE, MATERIAL_OUTPUTS, MATERIAL_READ_BY } from "../shared/material_node";
import { modelForTheSceneObjectEdits, nameOfTheModelFor } from "./model_for_a_scene_object";
import { modelDrivingTheRow, partTheModelDrives, sceneChainInto } from "./scene_view_subject";

const STAGE_OUTPUT = "stage";
const MATERIAL_ROW_KIND = "Material";
/** The `as` the Material goes by in the transaction, beside the Model's. */
const MATERIAL_PLACED = "placed_material";
/** Where the nodes made stand from the one they are made from, in canvas pixels, or below that where another card is. */
const MODEL_FROM_THE_SCENE: CompGraphCanvasPosition = { x: 420, y: 340 };
const MATERIAL_FROM_THE_MODEL: CompGraphCanvasPosition = { x: -400, y: 60 };
/** The pins of each of the two, which its card draws a row for. */
const PINS_OF_A_MODEL = 15;
const PINS_OF_A_MATERIAL = 9;

/** An object of a scene whose own material a Material node can be made from. */
export interface ObjectWithAMaterial {
  /** The node holding the scene. */
  readonly holder: CompGraphNode;
  readonly path: string;
  /** The material's name in the scene, such as `Glass`. */
  readonly material_name: string;
}

/** The object at `path` of the scene `holder` holds, where it is drawn with a material of its own and no node's; `null` for any other. */
export function objectWithAMaterialAt(graph: Pick<CompGraph, "nodes" | "links">, holder: CompGraphNode, path: string): ObjectWithAMaterial | null {
  if (!holder.ports.outputs.some((port) => port.name === STAGE_OUTPUT)) return null;
  const material = contentsRowOfTheNode(holder, path)?.also_shows ?? null;
  if (material === null || contentsRowOfTheNode(holder, material)?.kind !== MATERIAL_ROW_KIND) return null;
  const model = modelDrivingTheRow(graph, holder, path);
  if (model !== undefined && linkedEndsOfThePort(graph, model, "input", MATERIAL_READ_BY).length > 0) return null;
  return { holder, path, material_name: primNameOf(material) };
}

/** The object the Model `model` drives, where a Material node can be made from its material; `null` for a node driving none. */
export function objectWithAMaterialDrivenBy(graph: Pick<CompGraph, "nodes" | "links">, model: CompGraphNode): ObjectWithAMaterial | null {
  const path = partTheModelDrives(model);
  const holder = sceneChainInto(graph, model)[0];
  if (path === null || holder === undefined || modelDrivingTheRow(graph, holder, path) !== model) return null;
  return objectWithAMaterialAt(graph, holder, path);
}

function placeOf(node: CompGraphNode, from: CompGraphCanvasPosition): CompGraphCanvasPosition | null {
  const { position } = studioFieldsOfTheNode(node);
  return position === null ? null : { x: position[0] + from.x, y: position[1] + from.y };
}

/** The edits, one transaction, that make a Material node from `object`'s material and draw the object with it, and the name the node takes; `null` where they can't be made. */
export function materialFromTheObjectEdits(edited: EditedCompGraph, compId: string, object: ObjectWithAMaterial): { readonly name: string; readonly operations: CompGraphAction[] } | null {
  const { graph, compAsset } = edited;
  const { holder, path } = object;
  const drivenAlready = modelDrivingTheRow(graph, holder, path);
  const objectName = primNameOf(path);
  const wantedForTheModel = placeOf(drivenAlready ?? holder, drivenAlready === undefined ? MODEL_FROM_THE_SCENE : { x: 0, y: 0 });
  const modelPlace = wantedForTheModel === null || drivenAlready !== undefined ? wantedForTheModel : placeClearOfTheCards(graph.nodes, wantedForTheModel, PINS_OF_A_MODEL);
  const materialPlace = modelPlace === null ? null : placeClearOfTheCards(graph.nodes, { x: modelPlace.x + MATERIAL_FROM_THE_MODEL.x, y: modelPlace.y + MATERIAL_FROM_THE_MODEL.y }, PINS_OF_A_MATERIAL);
  const modelMade = drivenAlready === undefined ? modelForTheSceneObjectEdits(edited, compId, [], { comp: compId, node: holder.name, path, name: objectName }, modelPlace) : [];
  if (drivenAlready === undefined && modelMade.length === 0) return null;
  const model = drivenAlready?.id ?? NODE_PLACED_IN_THIS_TRANSACTION;
  const name = nameOfTheModelFor(graph, object.material_name, "material", drivenAlready === undefined ? [nameOfTheModelFor(graph, objectName)] : []);
  return {
    name,
    operations: [
      ...modelMade,
      {
        operation: "add_node",
        comp: compAsset,
        type: MATERIAL_NODE_TYPE,
        name,
        ...(materialPlace === null ? {} : { studio: { position: toTheCanvasPixel(materialPlace) } }),
        as: MATERIAL_PLACED,
      },
      { operation: "set_node_input_value", comp: compAsset, node: MATERIAL_PLACED, input: MATERIAL_INPUTS.taken_from, value: path },
      { operation: "connect", comp: compAsset, source: { node: holder.id, port: STAGE_OUTPUT }, target: { node: MATERIAL_PLACED, port: MATERIAL_INPUTS.scene } },
      { operation: "connect", comp: compAsset, source: { node: MATERIAL_PLACED, port: MATERIAL_OUTPUTS.material }, target: { node: model, port: MATERIAL_READ_BY } },
    ],
  };
}
