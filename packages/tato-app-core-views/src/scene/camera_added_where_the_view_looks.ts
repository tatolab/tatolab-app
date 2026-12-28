// A Scene Camera node made for where the Scene view looks from, wired into the chain of scene nodes right before the node
// drawing the view, and before every other node the scene goes on to from there, so each Scene Render may look through it.

import { studioFieldsOfTheNode, type CompGraph, type CompGraphAction, type CompGraphNode, type JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { toTheCanvasPixel } from "../shared/comp_graph_edits";
import { nodeAddedToTheChainEdits, nameOfTheModelFor } from "./model_for_a_scene_object";
import type { CameraPlacement } from "./orbit_camera";
import { PLACE_INPUT, transformOfThePlacement } from "./placement_edited";

export const SCENE_CAMERA_NODE_TYPE = "tatolab.scene.scene_camera:SceneCamera";
const DECIMALS_OF_THE_FIELD_OF_VIEW = 2;

/** The name the camera added to `graph` takes, and the edits adding it at `placement`, seeing `fieldOfViewDegrees`, before `renderer`; `null` where no scene runs into it. */
export function cameraAddedEdits(graph: CompGraph, renderer: CompGraphNode, placement: CameraPlacement, fieldOfViewDegrees: number): { readonly name: string; readonly edits: CompGraphAction[] } | null {
  const before = linkedEndsOfThePort(graph, renderer, "input", "scene")[0];
  if (before === undefined || (graph.asset ?? null) === null) return null;
  const name = nameOfTheModelFor(graph, "Camera", "camera");
  const values: Readonly<Record<string, JsonValue>> = { [PLACE_INPUT]: transformOfThePlacement(placement), field_of_view: Number(fieldOfViewDegrees.toFixed(DECIMALS_OF_THE_FIELD_OF_VIEW)) };
  const at = studioFieldsOfTheNode(renderer).position;
  const position = at === null ? null : toTheCanvasPixel({ x: at[0] - 40, y: at[1] - 220 });
  return { name, edits: nodeAddedToTheChainEdits(graph, graph.asset ?? "", before, SCENE_CAMERA_NODE_TYPE, name, position, values) };
}
