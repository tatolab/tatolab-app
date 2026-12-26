// A Material node, which opens a material, or takes an object's own from a scene, and hands it to any number of Model and
// Instances nodes to be drawn with: how Studio knows one, and which nodes share it.

import type { CompGraph, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";

export const MATERIAL_NODE_TYPE = "tatolab.scene.material:Material";
/** The inputs of a Material that name an object of a scene to take its material from, and turn its lit ball on. */
export const MATERIAL_INPUTS = { scene: "scene", taken_from: "taken_from", preview: "preview" } as const;
/** The outputs of a Material: the material, and a small picture of it on a lit ball. */
export const MATERIAL_OUTPUTS = { material: "material", lit_ball: "lit_ball" } as const;
/** The input of a Model or an Instances node that reads the material it is drawn with. */
export const MATERIAL_READ_BY = "material";
/** The row a Material reports its inputs on. */
export const MATERIAL_ROW_PATH = "/Material";
/** The pin group whose elements drive a Material's inputs, and the pin of each that takes a live picture. */
const DRIVEN_INPUTS = "inputs";
const PICTURE_PIN = "picture";

type GraphRead = Pick<CompGraph, "nodes" | "links">;

/** Whether `node` is a Material, known by the ports it has. */
export function isAMaterialNode(node: CompGraphNode): boolean {
  return node.ports.inputs.some((port) => port.name === MATERIAL_INPUTS.preview) && node.ports.outputs.some((port) => port.name === MATERIAL_OUTPUTS.lit_ball);
}

/** Whether `input` is an input of the Material `node` that takes a live picture. */
export function isAPictureOfTheMaterial(node: CompGraphNode, input: string): boolean {
  const slot = node.ports.inputs.find((port) => port.name === input)?.pin_group_slot ?? null;
  return slot !== null && slot.group === DRIVEN_INPUTS && slot.pin === PICTURE_PIN;
}

/** The Material wired into `node`; `undefined` while none is. */
export function materialWiredInto(graph: GraphRead, node: CompGraphNode): CompGraphNode | undefined {
  const wired = linkedEndsOfThePort(graph, node, "input", MATERIAL_READ_BY)[0]?.node;
  return wired !== undefined && isAMaterialNode(wired) ? wired : undefined;
}

/** The nodes drawn with `material`, in the graph's order. */
export function nodesDrawnWith(graph: GraphRead, material: CompGraphNode): CompGraphNode[] {
  return graph.nodes.filter((node) => materialWiredInto(graph, node) === material);
}
