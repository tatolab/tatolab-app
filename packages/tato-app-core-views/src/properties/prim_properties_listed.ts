// What Properties lists of a prim a node holds, such as a prim of a Scene: its pose as Position,
// Rotation and Scale, and the rest of the properties the node reports of it, as its material's inputs,
// each with the value the node reports and the link that drives it, if any. The node's row names each
// property a wire drives under `wired`, with the element of its pin group that drives it, as a Scene marks
// a pose part an element drives through its transform op, or a material input through its shader's
// `inputs:` attribute; a property the row doesn't name there is not driven. A row may say what each of its
// properties is under `described`, as a material's row does of the inputs its MaterialX document declares:
// its label, the group it is listed in, the kind of its value and the range its control goes over; and it
// may name another row whose properties are listed with its own, as an object's row does the material it is
// drawn with. A property's value goes to and
// from a control in the form of the pin type that draws it, and back to the node as the edit
// `edit_node_contents` takes.

import type { ControlledInput } from "@tatolab/tato-app-view-sdk/pin_model/controlled_inputs";
import { readableName } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import type { PinAnnotations, PinType, VectorComponentCount } from "@tatolab/tato-app-view-sdk/pin_types";
import type { JsonValue, CompGraph, CompGraphAction, CompGraphNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort, type LinkedEndOfAPort } from "./properties_graph_edits";

/** The section a prim's property is listed in: its pose, what the rest of its properties are, its material's inputs, or the group its node lists it among, such as `Specular`. */
export type PrimPropertySection = { readonly of: "transform" | "material" } | { readonly of: "group"; readonly group: string };

/**
 * A property's value as the node reports it: two to four numbers drawn as a Vector, three or four as a Color, one number,
 * whole or not, a switch, the file of a texture feeding it, or a value of no form Properties edits, in words.
 */
export type PrimPropertyValue =
  | { readonly kind: "vector" | "color"; readonly numbers: readonly number[] }
  | { readonly kind: "number" | "integer"; readonly number: number }
  | { readonly kind: "toggle"; readonly is_on: boolean }
  | { readonly kind: "texture"; readonly file: string }
  | { readonly kind: "unreadable"; readonly words: string };

/** One property of the prim, as its row lists it. */
export interface PrimPropertyListed {
  /** The path of the row it is reported on and edited at: the prim's own, or that of the material the prim is drawn with. */
  readonly path: string;
  /** Its name as the node reports and edits it, such as `translate` or `diffuseColor`. */
  readonly name: string;
  readonly words: string;
  readonly section: PrimPropertySection;
  readonly value: PrimPropertyValue;
  /** What the node describes of it; `null` where it describes nothing, and the property is shown by its value alone. */
  readonly described: PropertyDescribed | null;
  /**
   * The input of the element the row's `wired` names as driving the property, its transform where one is fed, else its
   * number, with the links feeding it; none where a value typed on the input drives it; `null` where the row names none.
   */
  readonly wire: { readonly input: string; readonly driven_by: readonly LinkedEndOfAPort[] } | null;
}

/** A pose part's name, the words its row is labeled with, and its unit. */
const POSE_PARTS: readonly { readonly name: string; readonly words: string; readonly unit: string | null }[] = [
  { name: "translate", words: "Position", unit: null },
  { name: "rotate", words: "Rotation", unit: "°" },
  { name: "scale", words: "Scale", unit: null },
];

function isAFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Whether a property of three numbers named `name` is a color, as a Preview Surface names its color inputs, such as `diffuseColor`. */
function isAColorName(name: string): boolean {
  return /colou?r$/i.test(name);
}

/** How many numbers a value drawn as a Vector or a Color holds. */
const NUMBERS_OF_A_VALUE = { vector: [2, 3, 4], color: [3, 4] } as const;

/** `value`, of a property its node describes as `kind`, read as that kind; `null` where it is no value of it. */
function valueOfTheKind(kind: PropertyDescribed["kind"], value: unknown): PrimPropertyValue | null {
  switch (kind) {
    case "number":
    case "integer":
      return isAFiniteNumber(value) ? { kind, number: value } : null;
    case "toggle":
      return typeof value === "boolean" ? { kind, is_on: value } : null;
    case "color":
    case "vector": {
      const counts: readonly number[] = NUMBERS_OF_A_VALUE[kind];
      return Array.isArray(value) && value.every(isAFiniteNumber) && counts.includes(value.length) ? { kind, numbers: value } : null;
    }
    default:
      // A picture is read by its form, as is a kind a later runtime adds.
      return null;
  }
}

/** `value` as the node reports it for the property `name`, read as the kind the node describes it as, else as the form Properties draws it in. */
function primPropertyValueOf(name: string, value: unknown, described: PropertyDescribed | null): PrimPropertyValue {
  const ofItsKind = described === null ? null : valueOfTheKind(described.kind, value);
  if (ofItsKind !== null) return ofItsKind;
  if (isAFiniteNumber(value)) return { kind: "number", number: value };
  const [first, second, third] = Array.isArray(value) && value.length === 3 ? value : [];
  if (isAFiniteNumber(first) && isAFiniteNumber(second) && isAFiniteNumber(third)) {
    const isAPosePart = POSE_PARTS.some((part) => part.name === name);
    return { kind: !isAPosePart && isAColorName(name) ? "color" : "vector", numbers: [first, second, third] };
  }
  if (typeof value === "object" && value !== null && "texture" in value && typeof value.texture === "string") return { kind: "texture", file: value.texture };
  return { kind: "unreadable", words: JSON.stringify(value) ?? String(value) };
}

/** One row of a node's contents, as the node reports it. */
type ContentsRow = NonNullable<CompGraphNode["components"]["contents"]>[number];

/** What a node's contents row says a property of it is. */
export type PropertyDescribed = NonNullable<ContentsRow["described"]>[string];

/** Where a wire into the node drives a property of its contents row: an element of one of its pin groups. */
type WiredProperty = NonNullable<ContentsRow["wired"]>[string];

/**
 * The input of `node` that drives the property `wired` names, with the links feeding it: of that element of the pin group, its
 * transform where one is linked or holds a value, as the Scene drives a matrix attribute with it over the number, else its
 * number; `null` where the node holds no such element, or one of a Material with a value typed on it alone.
 */
function inputDrivingTheProperty(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode, wired: WiredProperty): PrimPropertyListed["wire"] {
  const pinOfTheElement = (pin: string) => node.ports.inputs.find(({ pin_group_slot: slot }) => slot?.group === wired.input && slot.slot === wired.element && slot.pin === pin);
  const transform = pinOfTheElement("transform");
  const number = pinOfTheElement("value");
  const transformDrivenBy = transform === undefined ? [] : linkedEndsOfThePort(graph, node, "input", transform.name);
  if (transform !== undefined && (transformDrivenBy.length > 0 || transform.value_comes_from === "wire" || transform.value != null)) return { input: transform.name, driven_by: transformDrivenBy };
  if (number === undefined) {
    // An element with a pin for each kind of value, as a Material's, is driven through whichever is linked.
    const linked = node.ports.inputs.filter(({ pin_group_slot: slot }) => slot?.group === wired.input && slot.slot === wired.element).map((pin) => ({ input: pin.name, driven_by: linkedEndsOfThePort(graph, node, "input", pin.name) }));
    return linked.find((pin) => pin.driven_by.length > 0) ?? null;
  }
  return { input: number.name, driven_by: linkedEndsOfThePort(graph, node, "input", number.name) };
}

/** The row `node` reports at `path` among its contents; `undefined` once it reports none there. */
export function contentsRowOfTheNode(node: CompGraphNode, path: string): ContentsRow | undefined {
  return node.components.contents?.find((row) => row.path === path);
}

/** The row whose properties are listed with those of `row`, such as the material an object is drawn with; `undefined` where it names none `node` reports. */
export function rowListedWith(node: CompGraphNode, row: ContentsRow): ContentsRow | undefined {
  return row.also_shows == null || row.also_shows === row.path ? undefined : contentsRowOfTheNode(node, row.also_shows);
}

/**
 * The properties of the prim at `path` that `node` reports: its pose parts first, as Position, Rotation and Scale, then the
 * rest in the order the node reports them, then those of the row it is listed with, its material; a prim with no transform of
 * its own lists no pose. Each names the link that drives it where one does.
 */
export function primPropertiesListed(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode, path: string): PrimPropertyListed[] {
  const row = contentsRowOfTheNode(node, path);
  if (row === undefined) return [];
  const listedWith = rowListedWith(node, row);
  return [row, ...(listedWith === undefined ? [] : [listedWith])].flatMap((each) => propertiesOfTheRow(graph, node, each));
}

/** The section the property `described` is listed in, one of no pose. */
function sectionOfTheProperty(described: PropertyDescribed | null): PrimPropertySection {
  const group = described?.group ?? "";
  return group === "" ? { of: "material" } : { of: "group", group };
}

function propertiesOfTheRow(graph: Pick<CompGraph, "nodes" | "links">, node: CompGraphNode, row: ContentsRow): PrimPropertyListed[] {
  const properties = row.properties ?? {};
  const listed = (name: string, words: string, section: PrimPropertySection): PrimPropertyListed => {
    const wired = row.wired?.[name];
    const described = row.described?.[name] ?? null;
    return { path: row.path, name, words, section, value: primPropertyValueOf(name, properties[name], described), described, wire: wired === undefined ? null : inputDrivingTheProperty(graph, node, wired) };
  };
  const pose = POSE_PARTS.filter((part) => part.name in properties).map((part) => listed(part.name, part.words, { of: "transform" }));
  const rest = Object.keys(properties)
    .filter((name) => !POSE_PARTS.some((part) => part.name === name))
    .map((name) => {
      const described = row.described?.[name] ?? null;
      return listed(name, described?.label ?? readableName(name), sectionOfTheProperty(described));
    });
  return [...pose, ...rest];
}

/** A section as the panel lists it: its title, a key of its own, and its properties. */
export interface PrimPropertySectionListed {
  readonly key: string;
  readonly title: string;
  readonly properties: readonly PrimPropertyListed[];
}

/** The words of a group's name: as a document writes it, such as `Specular`, or a name of its code in words, each part of a nested one after the other. */
function groupWords(group: string): string {
  return group
    .split("/")
    .map((part) => (/^[A-Z]/.test(part) ? part : readableName(part)))
    .join(" · ");
}

/** `listed` by the section each is in: Transform and Material first, then each group in the order the node lists its first property. */
export function primPropertiesBySection(listed: readonly PrimPropertyListed[]): PrimPropertySectionListed[] {
  const inTheSection = (of: "transform" | "material") => listed.filter(({ section }) => section.of === of);
  const byGroup = new Map<string, PrimPropertyListed[]>();
  for (const property of listed) {
    if (property.section.of !== "group") continue;
    const ofTheGroup = byGroup.get(property.section.group);
    if (ofTheGroup === undefined) byGroup.set(property.section.group, [property]);
    else ofTheGroup.push(property);
  }
  return [
    { key: "transform", title: "Transform", properties: inTheSection("transform") },
    { key: "material", title: "Material", properties: inTheSection("material") },
    ...[...byGroup].map(([group, properties]) => ({ key: `group:${group}`, title: groupWords(group), properties })),
  ].filter(({ properties }) => properties.length > 0);
}

const COMPONENT_COUNT_WORDS = new Map<number, VectorComponentCount>([
  [2, "two"],
  [3, "three"],
  [4, "four"],
]);

/** The pin type, and what it annotates, of the control that edits a value of `value`'s form, named `name` and described as `described`; `null` for one no control edits. */
export function controlOfThePrimProperty(name: string, value: PrimPropertyValue, described: PropertyDescribed | null): { pin_type: PinType; annotations: PinAnnotations } | null {
  const least = described?.minimum ?? null;
  const most = described?.maximum ?? null;
  const inItsRange: PinAnnotations = least === null && most === null ? {} : { range: { minimum: least, maximum: most } };
  switch (value.kind) {
    case "vector": {
      const componentCount = COMPONENT_COUNT_WORDS.get(value.numbers.length);
      if (componentCount === undefined) return null;
      return { pin_type: { type: "vector", component_count: componentCount }, annotations: { unit: POSE_PARTS.find((part) => part.name === name)?.unit ?? null, step: null, ...inItsRange } };
    }
    case "color":
      return { pin_type: { type: "color" }, annotations: {} };
    case "number":
      return { pin_type: { type: "float" }, annotations: inItsRange };
    case "integer":
      return { pin_type: { type: "integer" }, annotations: inItsRange };
    case "toggle":
      return { pin_type: { type: "boolean" }, annotations: {} };
    case "texture":
    case "unreadable":
      return null;
  }
}

const VECTOR_PARTS = ["x", "y", "z", "w"] as const;
const COLOR_PARTS = ["red", "green", "blue", "alpha"] as const;

/** `value` as the JSON the control of its form holds; `null` for one no control edits. */
export function controlJsonOfThePrimProperty(value: PrimPropertyValue): JsonValue | null {
  switch (value.kind) {
    case "vector": {
      return Object.fromEntries(value.numbers.map((number, index) => [VECTOR_PARTS[index] ?? "", number]));
    }
    case "color": {
      const [red = 0, green = 0, blue = 0, alpha = 1] = value.numbers;
      return { red, green, blue, alpha };
    }
    case "number":
    case "integer":
      return value.number;
    case "toggle":
      return value.is_on;
    case "texture":
    case "unreadable":
      return null;
  }
}

/** The value the control of `value`'s form sends, `json`, as `edit_node_contents` takes it for the property: as many numbers as it holds, such as `[x, y, z]` or `[r, g, b]`, one number, or whether it is on; `null` for JSON of no such form. */
export function editedValueOfTheControlJson(value: PrimPropertyValue, json: JsonValue | null): JsonValue | null {
  if (typeof json === "number") return (value.kind === "number" || value.kind === "integer") && Number.isFinite(json) ? json : null;
  if (typeof json === "boolean") return value.kind === "toggle" ? json : null;
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  if (value.kind !== "vector" && value.kind !== "color") return null;
  const parts: readonly string[] = value.kind === "vector" ? VECTOR_PARTS : COLOR_PARTS;
  const numbers = parts.slice(0, value.numbers.length).map((part) => json[part]);
  return numbers.every(isAFiniteNumber) ? numbers : null;
}

/** The words a property's value is read in where it shows no control: on a wired row, and for a value no control edits. */
export function primPropertyValueWords(value: PrimPropertyValue): string {
  const number = (each: number) => String(Number(each.toFixed(3)));
  switch (value.kind) {
    case "vector":
    case "color":
      return value.numbers.map(number).join(", ");
    case "number":
    case "integer":
      return number(value.number);
    case "toggle":
      return value.is_on ? "On" : "Off";
    case "texture":
      return value.file.slice(value.file.lastIndexOf("/") + 1);
    case "unreadable":
      return value.words;
  }
}

/** The value `listed` has until one is set, where its node describes one and the property holds another; `null` where there is none to go back to. */
export function defaultToGoBackTo(listed: PrimPropertyListed): JsonValue | null {
  if (listed.described?.default == null) return null;
  const byDefault = primPropertyValueOf(listed.name, listed.described.default, listed.described);
  const json = controlJsonOfThePrimProperty(byDefault);
  if (json === null || JSON.stringify(json) === JSON.stringify(controlJsonOfThePrimProperty(listed.value))) return null;
  return editedValueOfTheControlJson(byDefault, json);
}

/** A prim's name, the last part of its path, such as `Chair` for `/World/Chair`; the path itself where it has no parts. */
export function primNameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

/** What a prim is and the node holding it, as its panel's heading says under its name, such as `Mesh in Room`. */
export function primKindWords(kind: string, holderTitle: string): string {
  return kind === "" ? `In ${holderTitle}` : `${kind} in ${holderTitle}`;
}

/** Where the edits of a row's properties go: the open project, the project's asset, the node holding the row, and its path. */
export interface WhereThePrimIsEdited {
  readonly project_folder: string;
  readonly comp_asset: string;
  readonly node_id: string;
  readonly path: string;
}

/** The edit setting the property `name` of the prim to `value`, as the value its control sends reads for the edit. */
export function primPropertyEdit(where: WhereThePrimIsEdited, name: string, value: JsonValue): CompGraphAction {
  return { operation: "edit_node_contents", comp: where.comp_asset, node: where.node_id, edit: { path: where.path, properties: { [name]: value } } };
}

/**
 * The input a control of `listed` is bound as: its declaration, read from the value's form, and, since no input of the node
 * holds the property, an address naming the node and the property, `<path> <name>`, which keys the control and reaches the
 * project but is never sent, the control reading and sending through the property's own value source; `null` for a property
 * no control edits.
 */
export function controlledInputOfThePrimProperty(listed: PrimPropertyListed, where: WhereThePrimIsEdited): ControlledInput | null {
  const control = controlOfThePrimProperty(listed.name, listed.value, listed.described);
  if (control === null) return null;
  return {
    address: { graph: { project_folder: where.project_folder, comp_asset: where.comp_asset, level: [] }, node_id: where.node_id, input: `${where.path} ${listed.name}`, member: null },
    declaration: { input_name: listed.name, label: listed.words, pin_type: control.pin_type, annotations: control.annotations, may_be_unset: false },
    driven_by: null,
  };
}
