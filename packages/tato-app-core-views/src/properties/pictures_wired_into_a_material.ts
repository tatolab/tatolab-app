// How a picture is wired into an input of a material from the row Properties lists it on. The wire ends at the node
// drawing the scene, not at the Scene node holding the material: each node drawing the scene that has a `material_pictures`
// pin group reads one element of it as a picture, the material's path and the input's name. So a wire into the row is an
// element naming the row's material and input on each such node, and taking the wire out takes those elements out, which
// gives the input its file's image or its value back.

import { pinOfThePort, type CompGraph, type CompGraphAction, type CompGraphActionLinkEnd, type CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { sceneChainInto } from "../scene/scene_view_subject";
import { contentsRowOfTheNode, type PrimPropertyListed } from "./prim_properties_listed";
import { linkedEndsOfThePort, type LinkedEndOfAPort } from "./properties_graph_edits";

/** The pin group of a node drawing a scene whose elements are the pictures its materials read, and the pins of each. */
const MATERIAL_PICTURES = "material_pictures";
const PICTURE_PINS = { picture: "picture", material: "material", input: "input" } as const;

/** An input of a material, as an element of `material_pictures` names it. */
export interface MaterialInputNamed {
  readonly material: string;
  readonly input: string;
}

/**
 * The material input `listed` is, where a picture can feed it: an image a material's row describes, or a color or a texture
 * of the Preview Surface material the prim is drawn with; `null` for any other, a pose part among them.
 */
export function materialInputTakingAPicture(node: CompGraphNode, listed: PrimPropertyListed): MaterialInputNamed | null {
  if (listed.described !== null) return listed.described.kind === "image" ? { material: listed.path, input: listed.name } : null;
  if (listed.section.of !== "material" || (listed.value.kind !== "color" && listed.value.kind !== "texture")) return null;
  const material = contentsRowOfTheNode(node, listed.path)?.also_shows ?? null;
  // An object drawn from a document reads that document's inputs, not those of its Preview Surface.
  if (material === null || contentsRowOfTheNode(node, material)?.described !== undefined) return null;
  return { material, input: listed.name };
}

/** The nodes of `graph` that draw the scene `node` starts and read pictures into its materials. */
export function nodesReadingPicturesIntoItsMaterials(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode): CompGraphNode[] {
  return graph.nodes.filter((each) => each.ports.inputs.some((port) => port.counts_the_pin_group === MATERIAL_PICTURES || port.pin_group_slot?.group === MATERIAL_PICTURES) && sceneChainInto(graph, each)[0] === node);
}

/** An element of a node's `material_pictures`, and the outputs linked into its picture, none for one left unwired. */
interface PictureElement extends MaterialInputNamed {
  readonly slot: number;
  readonly driven_by: readonly LinkedEndOfAPort[];
}

/** The elements of `reader`'s `material_pictures`, in order. */
function pictureElementsOf(graph: Pick<CompGraph, "nodes" | "links">, reader: CompGraphNode): PictureElement[] {
  const portsBySlot = new Map<number, Map<string, CompGraphNode["ports"]["inputs"][number]>>();
  for (const port of reader.ports.inputs) {
    const slot = port.pin_group_slot;
    if (slot === undefined || slot === null || slot.group !== MATERIAL_PICTURES) continue;
    portsBySlot.set(slot.slot, (portsBySlot.get(slot.slot) ?? new Map()).set(slot.pin, port));
  }
  return [...portsBySlot]
    .sort(([one], [other]) => one - other)
    .map(([slot, ports]) => {
      const named = (pin: string): string => {
        const value = ports.get(pin)?.value;
        return typeof value === "string" ? value : "";
      };
      const picture = ports.get(PICTURE_PINS.picture);
      return { slot, material: named(PICTURE_PINS.material), input: named(PICTURE_PINS.input), driven_by: picture === undefined ? [] : linkedEndsOfThePort(graph, reader, "input", picture.name) };
    });
}

function names(element: PictureElement, wanted: MaterialInputNamed): boolean {
  return element.material === wanted.material && element.input === wanted.input;
}

/** The outputs whose pictures `wanted` reads on any of `readers`, each once; none while no picture is wired into it. */
export function picturesDriving(graph: Pick<CompGraph, "nodes" | "links">, readers: readonly CompGraphNode[], wanted: MaterialInputNamed): LinkedEndOfAPort[] {
  const byOutput = new Map<string, LinkedEndOfAPort>();
  for (const reader of readers) {
    for (const element of pictureElementsOf(graph, reader)) {
      if (!names(element, wanted)) continue;
      for (const linkedEnd of element.driven_by) byOutput.set(`${linkedEnd.node.id}:${linkedEnd.port}`, linkedEnd);
    }
  }
  return [...byOutput.values()];
}

/** An output of a node that sends pictures. */
export interface PictureOutput {
  readonly node: CompGraphNode;
  readonly port: string;
}

/** The picture outputs of `graph` that can be wired into a material `readers` draw, in the graph's order: all but the readers' own, which draw it. */
export function pictureOutputsOf(graph: Pick<CompGraph, "nodes">, readers: readonly CompGraphNode[]): PictureOutput[] {
  return graph.nodes.filter((node) => !readers.includes(node)).flatMap((node) => node.ports.outputs.filter((port) => pinOfThePort(port)?.pin_type.type === "texture").map((port) => ({ node, port: port.name })));
}

/** The name of the pin `pin` of the element at `slot`, as the runtime names it. */
function pinOfTheElement(slot: number, pin: string): string {
  return `${MATERIAL_PICTURES}.${slot}.${pin}`;
}

/** The edits, one transaction, that wire `output` into `wanted` on each of `readers`: into the element naming it where there is one, else into one added after the last. */
export function pictureWiredEdits(graph: Pick<CompGraph, "nodes" | "links">, compAsset: string, readers: readonly CompGraphNode[], wanted: MaterialInputNamed, output: PictureOutput): CompGraphAction[] {
  const source: CompGraphActionLinkEnd = { node: output.node.id, port: output.port };
  return readers.flatMap((reader): CompGraphAction[] => {
    const elements = pictureElementsOf(graph, reader);
    const naming = elements.find((element) => names(element, wanted));
    const slot = naming?.slot ?? elements.length;
    const wired: CompGraphAction = { operation: "connect", comp: compAsset, source, target: { node: reader.id, port: pinOfTheElement(slot, PICTURE_PINS.picture) } };
    if (naming !== undefined) return [wired];
    return [
      { operation: "edit_pin_group", comp: compAsset, node: reader.id, group: MATERIAL_PICTURES, edit: { kind: "add" } },
      { operation: "set_node_input_value", comp: compAsset, node: reader.id, input: pinOfTheElement(slot, PICTURE_PINS.material), value: wanted.material },
      { operation: "set_node_input_value", comp: compAsset, node: reader.id, input: pinOfTheElement(slot, PICTURE_PINS.input), value: wanted.input },
      wired,
    ];
  });
}

/** The edits, one transaction, that take every element naming `wanted` out of each of `readers`, the last first, so the ones before keep their places. */
export function picturesTakenOutEdits(graph: Pick<CompGraph, "nodes" | "links">, compAsset: string, readers: readonly CompGraphNode[], wanted: MaterialInputNamed): CompGraphAction[] {
  return readers.flatMap((reader) =>
    pictureElementsOf(graph, reader)
      .filter((element) => names(element, wanted))
      .reverse()
      .map((element): CompGraphAction => ({ operation: "edit_pin_group", comp: compAsset, node: reader.id, group: MATERIAL_PICTURES, edit: { kind: "remove", element: element.slot } })),
  );
}
