// What Properties lists of a prim a node holds, such as a prim of a Scene: its pose as Position,
// Rotation and Scale, and the rest of the properties the node reports of it, as its material's inputs,
// each with the value the node reports and the link that drives it, if any. The node's row names each
// property a wire drives under `wired`, with the element of its pin group that drives it, as a Scene marks
// a pose part an element drives through its transform op, or a material input through its shader's
// `inputs:` attribute; a property the row doesn't name there is not driven. A property's value goes to and
// from a control in the form of the pin type that draws it, and back to the node as the edit
// `edit_node_contents` takes.

import type { ControlledInput } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import { readableName } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import type { PinAnnotations, PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import type { JsonValue, StreamGraph, StreamGraphAction, StreamGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort, type LinkedEndOfAPort } from "./properties_graph_edits";

/** The section a prim's property is listed in: its pose, or what the rest of its properties are, its material's inputs. */
export type PrimPropertySection = "transform" | "material";

/** A property's value as the node reports it: three numbers drawn as a Vector or a Color, one number, the file of a texture feeding it, or a value of no form Properties edits, in words. */
export type PrimPropertyValue =
  | { readonly kind: "vector" | "colour"; readonly numbers: readonly [number, number, number] }
  | { readonly kind: "number"; readonly number: number }
  | { readonly kind: "texture"; readonly file: string }
  | { readonly kind: "unreadable"; readonly words: string };

/** One property of the prim, as its row lists it. */
export interface PrimPropertyListed {
  /** Its name as the node reports and edits it, such as `translate` or `diffuseColor`. */
  readonly name: string;
  readonly words: string;
  readonly section: PrimPropertySection;
  readonly value: PrimPropertyValue;
  /**
   * The input of the node's `prim_inputs` element that drives the property, with the links feeding it; none where the number
   * typed on the input drives it; `null` where no element drives it.
   */
  readonly wire: { readonly input: string; readonly driven_by: readonly LinkedEndOfAPort[] } | null;
}

/** A pose part's name, the words its row is labelled with, and its unit. */
const POSE_PARTS: readonly { readonly name: string; readonly words: string; readonly unit: string | null }[] = [
  { name: "translate", words: "Position", unit: null },
  { name: "rotate", words: "Rotation", unit: "°" },
  { name: "scale", words: "Scale", unit: null },
];

function isAFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Whether a property of three numbers named `name` is a colour, as a Preview Surface names its colour inputs, such as `diffuseColor`. */
function isAColourName(name: string): boolean {
  return /colou?r$/i.test(name);
}

/** `value` as the node reports it for the property `name`, read as the form Properties draws it in. */
function primPropertyValueOf(name: string, value: unknown): PrimPropertyValue {
  if (isAFiniteNumber(value)) return { kind: "number", number: value };
  const [first, second, third] = Array.isArray(value) && value.length === 3 ? value : [];
  if (isAFiniteNumber(first) && isAFiniteNumber(second) && isAFiniteNumber(third)) {
    const isAPosePart = POSE_PARTS.some((part) => part.name === name);
    return { kind: !isAPosePart && isAColourName(name) ? "colour" : "vector", numbers: [first, second, third] };
  }
  if (typeof value === "object" && value !== null && "texture" in value && typeof value.texture === "string") return { kind: "texture", file: value.texture };
  return { kind: "unreadable", words: JSON.stringify(value) ?? String(value) };
}

/** Where a wire into a node drives a property of its contents row: an element of one of its pin groups, as the row's `wired` names it. */
interface WiredProperty {
  readonly input: string;
  readonly element: number;
}

/**
 * The input of `node` that drives the property `wired` names, with the links feeding it: of that element of the pin group, its
 * transform where one is linked or holds a value, as the Scene drives a matrix attribute with it over the number, else its
 * number; `null` where the node holds no such element.
 */
function inputDrivingTheProperty(graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode, wired: WiredProperty): PrimPropertyListed["wire"] {
  const pinOfTheElement = (pin: string) => node.ports.inputs.find(({ pin_group_slot: slot }) => slot?.group === wired.input && slot.slot === wired.element && slot.pin === pin);
  const transform = pinOfTheElement("transform");
  const number = pinOfTheElement("value");
  const transformDrivenBy = transform === undefined ? [] : linkedEndsOfThePort(graph, node, "input", transform.name);
  if (transform !== undefined && (transformDrivenBy.length > 0 || (transform.value_comes_from !== "wire" && transform.value != null))) return { input: transform.name, driven_by: transformDrivenBy };
  if (number === undefined) return null;
  return { input: number.name, driven_by: linkedEndsOfThePort(graph, node, "input", number.name) };
}

/** The row `node` reports at `path` among its contents; `undefined` once it reports none there. */
export function contentsRowOfTheNode(
  node: StreamGraphNode,
  path: string,
): { readonly path: string; readonly kind: string; readonly properties?: { readonly [key: string]: unknown }; readonly wired?: { readonly [key: string]: WiredProperty } } | undefined {
  return node.components.contents?.find((row) => row.path === path);
}

/**
 * The properties of the prim at `path` that `node` reports: its pose parts first, as Position, Rotation and Scale, then the
 * rest in the order the node reports them; a prim with no transform of its own lists no pose. Each names the link that drives
 * it where one does.
 */
export function primPropertiesListed(graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode, path: string): PrimPropertyListed[] {
  const row = contentsRowOfTheNode(node, path);
  const properties = row?.properties ?? {};
  const listed = (name: string, words: string, section: PrimPropertySection): PrimPropertyListed => {
    const wired = row?.wired?.[name];
    return { name, words, section, value: primPropertyValueOf(name, properties[name]), wire: wired === undefined ? null : inputDrivingTheProperty(graph, node, wired) };
  };
  const pose = POSE_PARTS.filter((part) => part.name in properties).map((part) => listed(part.name, part.words, "transform"));
  const rest = Object.keys(properties)
    .filter((name) => !POSE_PARTS.some((part) => part.name === name))
    .map((name) => listed(name, readableName(name), "material"));
  return [...pose, ...rest];
}

/** The pin type, and what it annotates, of the control that edits a value of `value`'s form, named `name`; `null` for one no control edits. */
export function controlOfThePrimProperty(name: string, value: PrimPropertyValue): { pin_type: PinType; annotations: PinAnnotations } | null {
  switch (value.kind) {
    case "vector":
      return { pin_type: { type: "vector", component_count: "three" }, annotations: { unit: POSE_PARTS.find((part) => part.name === name)?.unit ?? null, step: null } };
    case "colour":
      return { pin_type: { type: "color" }, annotations: {} };
    case "number":
      return { pin_type: { type: "float" }, annotations: {} };
    case "texture":
    case "unreadable":
      return null;
  }
}

/** `value` as the JSON the control of its form holds; `null` for one no control edits. */
export function controlJsonOfThePrimProperty(value: PrimPropertyValue): JsonValue | null {
  switch (value.kind) {
    case "vector": {
      const [x, y, z] = value.numbers;
      return { x, y, z };
    }
    case "colour": {
      const [red, green, blue] = value.numbers;
      return { red, green, blue, alpha: 1 };
    }
    case "number":
      return value.number;
    case "texture":
    case "unreadable":
      return null;
  }
}

/** The value the control of `value`'s form sends, `json`, as `edit_node_contents` takes it for the property: `[x, y, z]`, `[r, g, b]` or a number; `null` for JSON of no such form. */
export function editedValueOfTheControlJson(value: PrimPropertyValue, json: JsonValue | null): JsonValue | null {
  if (typeof json === "number") return value.kind === "number" && Number.isFinite(json) ? json : null;
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const numbers = value.kind === "vector" ? [json["x"], json["y"], json["z"]] : value.kind === "colour" ? [json["red"], json["green"], json["blue"]] : [];
  return numbers.length === 3 && numbers.every(isAFiniteNumber) ? numbers : null;
}

/** The words a property's value is read in where it shows no control: on a wired row, and for a value no control edits. */
export function primPropertyValueWords(value: PrimPropertyValue): string {
  const number = (each: number) => String(Number(each.toFixed(3)));
  switch (value.kind) {
    case "vector":
    case "colour":
      return value.numbers.map(number).join(", ");
    case "number":
      return number(value.number);
    case "texture":
      return value.file.slice(value.file.lastIndexOf("/") + 1);
    case "unreadable":
      return value.words;
  }
}

/** A prim's name, the last part of its path, such as `Chair` for `/World/Chair`; the path itself where it has no parts. */
export function primNameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

/** What a prim is and the node holding it, as its panel's heading says under its name, such as `Mesh in Room`. */
export function primKindWords(kind: string, holderTitle: string): string {
  return kind === "" ? `In ${holderTitle}` : `${kind} in ${holderTitle}`;
}

/** Where the edits of a prim's properties go: the open project, the stream's asset, and the node holding the prim. */
export interface WhereThePrimIsEdited {
  readonly project_folder: string;
  readonly stream_asset: string;
  readonly node_id: string;
  readonly path: string;
}

/** The edit setting the property `name` of the prim to `value`, as the value its control sends reads for the edit. */
export function primPropertyEdit(where: WhereThePrimIsEdited, name: string, value: JsonValue): StreamGraphAction {
  return { operation: "edit_node_contents", stream: where.stream_asset, node: where.node_id, edit: { path: where.path, properties: { [name]: value } } };
}

/**
 * The input a control of `listed` is bound as: its declaration, read from the value's form, and, since no input of the node
 * holds the property, an address naming the node and the property, `<path> <name>`, which keys the control and reaches the
 * project but is never sent, the control reading and sending through the property's own value source; `null` for a property
 * no control edits.
 */
export function controlledInputOfThePrimProperty(listed: PrimPropertyListed, where: WhereThePrimIsEdited): ControlledInput | null {
  const control = controlOfThePrimProperty(listed.name, listed.value);
  if (control === null) return null;
  return {
    address: { graph: { project_folder: where.project_folder, stream_asset: where.stream_asset, level: [] }, node_id: where.node_id, input: `${where.path} ${listed.name}`, member: null },
    declaration: { input_name: listed.name, label: listed.words, pin_type: control.pin_type, annotations: control.annotations, may_be_unset: false },
    driven_by: null,
  };
}
