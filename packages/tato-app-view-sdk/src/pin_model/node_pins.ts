// A node's pins as every surface lays them out: one row per pin, outputs first, then its inputs,
// each carrying the pin's exact type and flow where the runtime serves them.

import type { PinAnnotations } from "../pin_type_readings.js";
import { jsonObjectMembersOf, type JsonValue, type NodeTypeInputDescribed, type NodeTypePortDescribed, type StreamGraphPort, type StreamGraphPortPin } from "../studio_readings.js";
import type { InputWiring } from "./input_wiring.js";
import type { NodeInputLink } from "./node_input_link.js";
import type { InputAddress } from "./node_inputs.js";

/** One pin of a node, or one member of a bundle pin: its port's name and the member's (`null` for the whole port), its exact type and flow (`null` for a pin with none), what its node type says and annotates of it, and what it states about its stream. */
export interface NodePin {
  readonly name: string;
  /** The member of the bundle `name` carries that this row is; `null` on a whole port. */
  readonly member: string | null;
  readonly pin: StreamGraphPortPin | null;
  /** The port's description as its node type declares it; `null` for none. */
  readonly description: string | null;
  /** What a person calls the pin, as its node's author labels it; `null` on a pin its author labels none and on a member, which go by their name in words. */
  readonly label: string | null;
  /** What its node type's annotations state of its value, such as its range and the control that edits it; empty where it states none. */
  readonly annotations: PinAnnotations;
  readonly stream_facts_words: readonly string[];
  /** Where a person sets an unwired input, the key its row reads the value by: where the value it holds is kept, or where an unlinked Trigger is fired; `null` on an output, on an input that takes no stored value and is no Trigger, on one a link feeds, and outside a stream's graph. */
  readonly value_address: InputAddress | null;
  /** Whether a link may end at it, as the runtime marks the input, so its card draws it a socket; `true` on an output, which a link starts at. */
  readonly takes_a_wire: boolean;
  /** On an input that takes a wire, what it reads through it; `null` on every other pin, and where Studio reads no wire: outside a stream's graph and inside a subgraph. */
  readonly wire: NodePinWire | null;
  /** On an input a link feeds in a stream's graph, what the runtime marks on that link; `null` on every other pin, and on a link it marks neither way. */
  readonly link: NodeInputLink | null;
  /** On a pin carrying a bundle, a row for each of its members, in the order the bundle declares them, and whether its card shows them; `null` on every other pin and on a member. */
  readonly bundle: NodePinBundle | null;
  /** Where the pin stands in its node type's pin group, as the runtime serves it; `null` on a pin of no group and on a member. */
  readonly slot: NodePinSlot | null;
}

/**
 * Where a pin stands in its node type's pin group: a pin of one of the group's elements, by the group's name, the element's index
 * from 0 and the pin's name in it, or the group's count input, the input named after the group that holds how many elements it
 * has. Every element may be unwired, and none is kept empty past the last.
 */
export type NodePinSlot =
  | { readonly kind: "element"; readonly group: string; readonly slot: number; readonly pin: string }
  | { readonly kind: "count"; readonly group: string };

/** The slot of a pin of a pin group's element. */
export type NodePinElementSlot = Extract<NodePinSlot, { kind: "element" }>;

/** The element of a pin group `pin` is a pin of; `null` on a group's count input and on a pin of no group. */
export function elementSlotOfThePin(pin: { readonly slot?: NodePinSlot | null }): NodePinElementSlot | null {
  return pin.slot?.kind === "element" ? pin.slot : null;
}

/** A bundle pin's members, each a row of its own, and whether its card shows them, as its node keeps that under `studio.metadata.open_bundles`. */
export interface NodePinBundle {
  readonly members: readonly NodePin[];
  readonly is_open: boolean;
}

/** The name a row's pin goes by in its node's code: its member's name on a member, its name in its slot on a pin of a pin group, its port's on any other pin. */
export function nodePinCodeName(pin: Pick<NodePin, "name" | "member"> & { readonly slot?: NodePinSlot | null }): string {
  return pin.member ?? elementSlotOfThePin(pin)?.pin ?? pin.name;
}

/** The words a row is labelled with: the label its node's author gives the pin, else the name it goes by in its node's code, as a person reads it. */
export function nodePinLabel(pin: Pick<NodePin, "name" | "member"> & { readonly slot?: NodePinSlot | null; readonly label?: string | null }): string {
  return pin.label ?? readableName(nodePinCodeName(pin));
}

/** The abbreviations a readable name keeps in capitals, each as it is written in a name in code. */
const ABBREVIATIONS_KEPT_IN_CAPITALS: ReadonlySet<string> = new Set(["id", "url", "uri", "fps", "rgb", "rgba", "hdr", "sdr", "uv", "ui", "ip", "gpu", "cpu", "json", "http", "https", "osc", "midi", "ndi", "srt", "rtmp", "rtsp", "whip", "whep", "moq", "lut", "hsl", "hsv", "api", "dmx", "2d", "3d"]);

/**
 * A name from a node's code as a person reads it, as Unreal and Blender label a pin: its words split at underscores, hyphens and
 * a capital following a small letter, the first word's first letter capital, the rest small, and an abbreviation all capitals
 * with a plural's `s` kept small, as `Device IDs` for `device_ids`, `Device ID` for `device_id` and `Halftone frame to downstream` for `halftone_frame_to_downstream`.
 */
export function readableName(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase());
  if (words.length === 0) return name;
  return words
    .map((word, index) => {
      if (ABBREVIATIONS_KEPT_IN_CAPITALS.has(word)) return word.toUpperCase();
      if (word.endsWith("s") && ABBREVIATIONS_KEPT_IN_CAPITALS.has(word.slice(0, -1))) return `${word.slice(0, -1).toUpperCase()}s`;
      return index === 0 ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word;
    })
    .join(" ");
}

/** The words a pin goes by where no card groups its slot's rows, as Properties lists it: `layers 2 › picture` for the pin `picture` of slot 2 of `layers`, its port's name on a pin of no group. */
export function nodePinWordsBesideItsSlot(pin: Pick<NodePin, "name" | "slot">): string {
  const slot = elementSlotOfThePin(pin);
  return slot === null ? pin.name : `${pinGroupSlotWords(slot)} › ${slot.pin}`;
}

/**
 * The title an element of a pin group goes by where it is drawn inside its group, as Unreal titles an array's elements: the
 * group's name made one, its first letter capital and its underscores spaces, with its number counted from 1, as `Layer 2`
 * for the slot at index 1 of `layers` and `Video in 1` for the slot at index 0 of `video_in`.
 */
export function pinGroupElementWords(slot: Pick<NodePinElementSlot, "group" | "slot">): string {
  const one = oneOfThePinGroup(slot.group);
  return `${one.charAt(0).toUpperCase()}${one.slice(1)} ${slot.slot + 1}`;
}

/** A pin group's name made one, its underscores spaces: `layer` for `layers`, `video in` for `video_in`. */
function oneOfThePinGroup(group: string): string {
  const words = group.replaceAll("_", " ");
  return words.length > 1 && words.endsWith("s") && !words.endsWith("ss") ? words.slice(0, -1) : words;
}

/** How many elements a pin group holds, in words: `4 layers`, `1 layer`, `2 video ins`, `1 video in`. */
export function pinGroupCountWords(group: string, count: number): string {
  const one = oneOfThePinGroup(group);
  return `${count} ${count === 1 ? one : manyOfThePinGroup(group, one)}`;
}

/** A pin group's name made many, its underscores spaces: `layers` for `layers`, `video ins` for `video_in`. */
function manyOfThePinGroup(group: string, one: string): string {
  const words = group.replaceAll("_", " ");
  return words === one ? `${words}s` : words;
}

/** The words a pin group's slot goes by, counted from 1 as a person counts: `layers 2` for the slot at index 1 of `layers`. */
export function pinGroupSlotWords(slot: Pick<NodePinElementSlot, "group" | "slot">): string {
  return `${slot.group} ${slot.slot + 1}`;
}

/** What an input reads through its wire: the input, where it is in its stream's graph, and the output wired into it, or why it reads none. */
export interface NodePinWire {
  readonly into: InputAddress;
  readonly wiring: InputWiring;
}

/** Whether a link may end at `input`, as its node type's description marks it, which the runtime does on every input it describes. */
export function doesTheDescribedInputTakeAWire(input: Pick<NodeTypeInputDescribed, "takes_a_wire">): boolean {
  return input.takes_a_wire ?? true;
}

/** Whether `input` is a field of a node type not yet typed, as the runtime describes one after its ports: an input that states no pin type and takes no wire, which a stream's graph lists among no node's ports. */
export function isAFieldOfANodeTypeNotYetTyped(input: Pick<NodeTypeInputDescribed, "pin_type" | "takes_a_wire">): boolean {
  return input.pin_type === undefined && !doesTheDescribedInputTakeAWire(input);
}

/**
 * Whether a link may end at the input `port`, as the runtime marks it: on the port in `graph`, else on `describedInput`, its input
 * in its node type's description; a port neither marks takes one, which only a port of a subgraph's own node, which no node type
 * describes, can be.
 */
export function doesTheInputPortTakeAWire(port: Pick<StreamGraphPort, "takes_a_wire">, describedInput: Pick<NodeTypeInputDescribed, "takes_a_wire"> | undefined): boolean {
  return port.takes_a_wire ?? (describedInput === undefined || doesTheDescribedInputTakeAWire(describedInput));
}

/** One row of a node's card: the side of the card its socket sits on, and its pin, or what stands for it, as its name in the layout. */
export interface NodePinRow<Pin = NodePin> {
  readonly side: "input" | "output";
  readonly node_pin: Pin;
}

/** A node's rows in the order a card draws them: its outputs first, then its inputs. */
export function nodePinRows<Pin>(inputs: readonly Pin[], outputs: readonly Pin[]): readonly NodePinRow<Pin>[] {
  return [...outputs.map((node_pin): NodePinRow<Pin> => ({ side: "output", node_pin })), ...inputs.map((node_pin): NodePinRow<Pin> => ({ side: "input", node_pin }))];
}

/** The rows a card draws of `pins`, one side's: each pin, an open bundle followed by a row for each of its members. */
export function nodePinsShown(pins: readonly NodePin[]): readonly NodePin[] {
  return pins.flatMap((pin) => [pin, ...(pin.bundle?.is_open === true ? pin.bundle.members : [])]);
}

/** The key a card's row of `pin` goes by among its side's rows: its port's name, followed by `/` and its member's on a member, which no port's name holds. */
export function nodePinRowKey(pin: Pick<NodePin, "name" | "member">): string {
  return pin.member === null ? pin.name : `${pin.name}/${pin.member}`;
}

/** The port and member a row's key `rowKey` names, as `nodePinRowKey` wrote it. */
export function pinEndOfTheRowKey(rowKey: string): Pick<NodePin, "name" | "member"> {
  const memberAt = rowKey.indexOf("/");
  return memberAt === -1 ? { name: rowKey, member: null } : { name: rowKey.slice(0, memberAt), member: rowKey.slice(memberAt + 1) };
}

/** The key of the row of `pins`, one side's of a card, that a link ending at member `member` of the port `name` is drawn to: the member's while its bundle is open, the port's otherwise, and the port's for a link to the whole port. */
export function rowKeyOfTheLinkEnd(pins: readonly Pick<NodePin, "name" | "bundle">[], name: string, member: string | null): string {
  const isTheMemberShown = member !== null && pins.find((pin) => pin.name === name)?.bundle?.is_open === true;
  return nodePinRowKey({ name, member: isTheMemberShown ? member : null });
}

/** The pins a node's metadata keeps open, by side, as `studio.metadata.open_bundles` holds them: each side's bundle pins by name. */
export interface OpenBundles {
  readonly inputs: readonly string[];
  readonly outputs: readonly string[];
}

/** The key a node's `studio.metadata` keeps its open bundle pins under. */
export const OPEN_BUNDLES_METADATA_KEY = "open_bundles";

/** The bundle pins `metadata`, a node's `studio.metadata`, keeps open; none where it keeps no such list, or one of another shape. */
export function openBundlesOfTheMetadata(metadata: { readonly [key: string]: JsonValue }): OpenBundles {
  const kept = jsonObjectMembersOf(metadata[OPEN_BUNDLES_METADATA_KEY]);
  const namesUnder = (key: string): readonly string[] => {
    const names = kept[key];
    return Array.isArray(names) ? names.filter((name): name is string => typeof name === "string") : [];
  };
  return { inputs: namesUnder("inputs"), outputs: namesUnder("outputs") };
}

/** `open` with the bundle pin `name` on `side` opened or closed, each side's names sorted, so one state is written one way. */
export function openBundlesWith(open: OpenBundles, side: "input" | "output", name: string, isOpen: boolean): OpenBundles {
  const key = side === "input" ? "inputs" : "outputs";
  const names = new Set(open[key]);
  if (isOpen) names.add(name);
  else names.delete(name);
  return { ...open, [key]: [...names].sort() };
}

/** The exact type and flow a node type declares for a port, as a card placed now would show them: a type it states exactly, or none while another pin or input decides it. */
export function exactPinOfTheDeclaredPort(declared: Pick<NodeTypePortDescribed, "pin_type" | "flow">): StreamGraphPortPin | null {
  return declared.pin_type?.kind === "is" && declared.flow !== undefined ? { pin_type: declared.pin_type.pin_type, flow: declared.flow } : null;
}
