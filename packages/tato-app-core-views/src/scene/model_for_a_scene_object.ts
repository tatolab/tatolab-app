// A Model node made for an object of a scene, as dragging the object's row onto the canvas makes one: placed where the
// drag is let go, driving the object by its path, and wired into the chain of scene nodes the object's scene runs along,
// after the last Model passing that scene on and before whatever that Model's scene ran into.

import type { CompGraph, CompGraphAction, CompGraphNode, JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { SceneObjectOnTheDrag } from "@tatolab/tato-app-view-sdk/design_system/support/scene_object_drag";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { castAsTheRuntimeNamesAnUnnamedNode } from "../shared/node_words";
import { NODE_PLACED_IN_THIS_TRANSACTION, toTheCanvasPixel, type EditedCompGraph, type CompGraphCanvasPosition } from "../shared/comp_graph_edits";
import { isAMaterialNode } from "../shared/material_node";
import { MODEL_INPUTS, MODEL_NODE_TYPE, modelDrivingTheRow } from "./scene_view_subject";

/** The output a scene node hands its scene on by, and the input a Model takes the scene in by. */
const STAGE_OUTPUT = "stage";
const SCENE_INPUT = "scene";

/** Whether `node` takes a scene in and hands it on, as a Model does. */
function passesTheSceneOn(node: CompGraphNode): boolean {
  return node.ports.inputs.some((port) => port.name === SCENE_INPUT) && node.ports.outputs.some((port) => port.name === STAGE_OUTPUT);
}

/** The last node of the chain starting at `holder`: each step the one node passing the scene on that the scene runs into, until it runs into none, or several. */
function endOfTheChainFrom(graph: Pick<CompGraph, "nodes" | "links">, holder: CompGraphNode): CompGraphNode {
  const passed = new Set<CompGraphNode>([holder]);
  let end = holder;
  for (;;) {
    const next = linkedEndsOfThePort(graph, end, "output", STAGE_OUTPUT).filter((linked) => linked.port === SCENE_INPUT && passesTheSceneOn(linked.node));
    const only = next.length === 1 ? next[0]?.node : undefined;
    if (only === undefined || passed.has(only)) return end;
    passed.add(only);
    end = only;
  }
}

/** The name a Model made for the object named `objectName` takes: the name as the runtime casts it, or `model`, with the next free `-2`, `-3` …; for another node, the same with `otherwise` in place of `model`. */
export function nameOfTheModelFor(graph: Pick<CompGraph, "nodes">, objectName: string, otherwise = "model", alsoTaken: readonly string[] = []): string {
  const takenNames = new Set([...graph.nodes.map((node) => node.name), ...alsoTaken]);
  const base = castAsTheRuntimeNamesAnUnnamedNode(objectName) || otherwise;
  let name = base;
  for (let suffix = 2; takenNames.has(name); suffix += 1) name = `${base}-${suffix}`;
  return name;
}

/**
 * A Model placed at `position` driving `object`, wired after the end of the chain its scene runs along from the node
 * holding it: whatever that end's scene ran into now runs from the Model, but for a Material node, which only takes an
 * object's material from the scene and may hand it to this very Model. Nothing where no Model is made: on a level
 * inside a subgraph (`level` not empty), for an object of another project, of a node the graph no longer holds or that
 * hands no scene on, or one a Model already drives.
 */
export function modelForTheSceneObjectEdits(edited: EditedCompGraph, compId: string, level: readonly string[], object: SceneObjectOnTheDrag, position: CompGraphCanvasPosition | null): CompGraphAction[] {
  if (level.length > 0 || object.comp !== compId) return [];
  const holder = edited.graph.nodes.find((node) => node.name === object.node);
  if (holder === undefined || !holder.ports.outputs.some((port) => port.name === STAGE_OUTPUT)) return [];
  if (modelDrivingTheRow(edited.graph, holder, object.path) !== undefined) return [];
  const end = endOfTheChainFrom(edited.graph, holder);
  const studioPosition = position === null ? null : toTheCanvasPixel(position);
  return nodeAddedToTheChainEdits(edited.graph, edited.compAsset, { node: end, port: STAGE_OUTPUT }, MODEL_NODE_TYPE, nameOfTheModelFor(edited.graph, object.name), studioPosition, { [MODEL_INPUTS.part]: object.path });
}

/**
 * The edits adding a node of `type`, taking a scene in and handing it on, right after `before`, the output the scene comes by,
 * its inputs `values` set: whatever that output's scene ran into now runs from the node, but for a Material node.
 */
export function nodeAddedToTheChainEdits(
  graph: Pick<CompGraph, "nodes" | "links">,
  compAsset: string,
  before: { readonly node: CompGraphNode; readonly port: string },
  type: string,
  name: string,
  position: [number, number] | null,
  values: Readonly<Record<string, JsonValue>>,
): CompGraphAction[] {
  const placed = NODE_PLACED_IN_THIS_TRANSACTION;
  const source = { node: before.node.id, port: before.port };
  const rewired = linkedEndsOfThePort(graph, before.node, "output", before.port).flatMap((linked): CompGraphAction[] => {
    if (isAMaterialNode(linked.node)) return [];
    const target = { node: linked.node.id, port: linked.port };
    return [
      { operation: "disconnect", comp: compAsset, source, target },
      { operation: "connect", comp: compAsset, source: { node: placed, port: STAGE_OUTPUT }, target },
    ];
  });
  return [
    { operation: "add_node", comp: compAsset, type, name, ...(position === null ? {} : { studio: { position } }), as: placed },
    ...Object.entries(values).map(([input, value]): CompGraphAction => ({ operation: "set_node_input_value", comp: compAsset, node: placed, input, value })),
    ...rewired,
    { operation: "connect", comp: compAsset, source, target: { node: placed, port: SCENE_INPUT } },
  ];
}
