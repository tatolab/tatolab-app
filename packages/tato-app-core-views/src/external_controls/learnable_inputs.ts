// Which inputs and actions a key, a MIDI or OSC control or an event moves, what its press or turn does
// to each, and a control and what it moves in words.

import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { vectorPartsOf } from "@tatolab/tato-app-view-sdk/pin_model/stored_pin_values";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_type_readings";
import { isAJsonValue, inputValueReadOfThePort, type CompGraphNode, type ExternalControl, type ExternalControlBehavior, type ExternalControlBindingAsked, type ExternalControlBindingListed, type ExternalControlTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import { GRAPH_INPUT_NODE_TYPE, GRAPH_INPUT_VALUE_INPUT } from "../controls/graph_inputs_of_the_comp";

/** One number, switch or choice of an input's value, which one control moves. */
export interface LearnablePart {
  /** The key of the value's number it is, such as `y`; `null` for the whole value. */
  readonly component: string | null;
  /** The part in words, as "Green"; `null` for the whole value. */
  readonly words: string | null;
}

const THE_WHOLE_VALUE: readonly LearnablePart[] = [{ component: null, words: null }];

function partsNamed(components: readonly string[]): readonly LearnablePart[] {
  return components.map((component) => ({ component, words: component.length === 1 ? component.toUpperCase() : `${component.charAt(0).toUpperCase()}${component.slice(1)}` }));
}

/** The parts of a value of `pinType` a control moves, each by itself; none for a type no control moves, such as a picture or a text. */
export function learnablePartsOf(pinType: PinType): readonly LearnablePart[] {
  switch (pinType.type) {
    case "boolean":
    case "integer":
    case "float":
    case "menu":
    case "trigger":
      return THE_WHOLE_VALUE;
    case "vector":
      return partsNamed(vectorPartsOf(pinType.component_count));
    case "color":
      return partsNamed(["red", "green", "blue", "alpha"]);
    case "rectangle":
      return partsNamed(["x", "y", "width", "height"]);
    default:
      return [];
  }
}

/** What a control newly learned for an input of `pinType` does: a press fires a Trigger and switches anything else between its ends, and a turn is followed. */
export function behaviorOfALearnedControl(pinType: PinType, actedAsAButton: boolean): ExternalControlBehavior {
  if (pinType.type === "trigger") return "fire";
  return actedAsAButton ? "toggle" : "follow";
}

/** What a control newly learned for an action does: a press holds it until it is let go, and a turn pushes it as far. */
export function behaviorOfAControlLearnedForAnAction(actedAsAButton: boolean): ExternalControlBehavior {
  return actedAsAButton ? "hold" : "follow";
}

/** The input of a node that holds the name of the action it carries, and the two Triggers that press the action and let it go. */
const ACTION_INPUT = "action";
const TRIGGERS_OF_AN_ACTION = ["press", "release"] as const;

/** The action `node` carries, as an Action node does, when its input `input` is the one that names it; `null` for any other input, and for no name. */
export function actionNamedByTheInput(node: CompGraphNode, input: string): string | null {
  if (input !== ACTION_INPUT) return null;
  const portNamed = (name: string) => node.ports.inputs.find((port) => port.name === name);
  if (!TRIGGERS_OF_AN_ACTION.every((trigger) => portNamed(trigger)?.pin_type?.type === "trigger")) return null;
  const port = portNamed(ACTION_INPUT);
  const named = port === undefined ? null : inputValueReadOfThePort(port)?.value;
  return typeof named === "string" && named !== "" ? named : null;
}

/** Each thing a control can do to an input that is no Trigger, in words. */
export const BEHAVIOR_WORDS: Readonly<Record<ExternalControlBehavior, { words: string; meaning: string }>> = {
  follow: { words: "Follow", meaning: "The input goes from low to high as the control does" },
  toggle: { words: "Toggle", meaning: "Each press changes the input from low to high, or back" },
  hold: { words: "Hold", meaning: "The input is high while the control is pressed" },
  fire: { words: "Fire", meaning: "Each press fires the input" },
};

/** What a binding of the part `component` of the input at `address` moves. */
export function targetOfTheInput(address: InputAddress, component: string | null): ExternalControlTarget {
  return { kind: "input", node: address.node_id, input: address.input, ...(address.member === null ? {} : { member: address.member }), ...(component === null ? {} : { component }) };
}

/** Whether `target` is the input at `address`, whichever part of it. */
export function isATargetOnTheInput(target: ExternalControlTarget, address: InputAddress): boolean {
  return target.kind === "input" && target.node === address.node_id && target.input === address.input && (target.member ?? null) === address.member;
}

/** `listed` as it is asked to be saved again, its low and high kept. */
export function bindingAskedAsItIs({ binding, control, target, behavior, low, high, control_low: controlLow, control_high: controlHigh }: ExternalControlBindingListed): ExternalControlBindingAsked {
  return {
    binding,
    control,
    target,
    behavior,
    ...(isAJsonValue(low) && low !== null ? { low } : {}),
    ...(isAJsonValue(high) && high !== null ? { high } : {}),
    ...(controlLow === undefined || controlLow === null ? {} : { control_low: controlLow }),
    ...(controlHigh === undefined || controlHigh === null ? {} : { control_high: controlHigh }),
  };
}

/** The modifiers a binding of a key names, in the order they are said. */
const MODIFIERS = [
  ["ctrl", "Ctrl"],
  ["alt", "Alt"],
  ["shift", "Shift"],
  ["meta", "Cmd"],
] as const;

function isTheSameControl(one: ExternalControl, other: ExternalControl): boolean {
  switch (one.kind) {
    case "osc":
      return other.kind === "osc" && one.address === other.address && (one.argument ?? 0) === (other.argument ?? 0);
    case "midi":
      return other.kind === "midi" && (one.device ?? null) === (other.device ?? null) && one.channel === other.channel && one.message === other.message && (one.number ?? null) === (other.number ?? null);
    case "key":
      return other.kind === "key" && one.code === other.code && MODIFIERS.every(([modifier]) => (one[modifier] ?? false) === (other[modifier] ?? false));
    case "event":
      return other.kind === "event" && one.name === other.name;
  }
}

/** Whether two bindings move the same thing: one action, or the same part of the same input. */
function isTheSameTarget(one: ExternalControlTarget, other: ExternalControlTarget): boolean {
  if (one.kind === "action") return other.kind === "action" && one.action === other.action;
  return other.kind === "input" && one.node === other.node && one.input === other.input && (one.member ?? null) === (other.member ?? null) && (one.component ?? null) === (other.component ?? null);
}

/** The binding among `bindings` of `control` to `target`; `null` for none. */
export function bindingOf(bindings: readonly ExternalControlBindingListed[], control: ExternalControl, target: ExternalControlTarget): ExternalControlBindingListed | null {
  return bindings.find((binding) => isTheSameControl(binding.control, control) && isTheSameTarget(binding.target, target)) ?? null;
}

const MIDI_MESSAGE_WORDS = { control_change: "CC", note: "Note", pitch_bend: "Pitch bend", program_change: "Program" } as const;

/** A key by where it is on a US keyboard, as "W" for `KeyW`, "Left Shift" for `ShiftLeft` and "Arrow Up" for `ArrowUp`. */
function keyWords(code: string): string {
  const letterOrDigit = /^(?:Key|Digit)(.)$/.exec(code)?.[1];
  if (letterOrDigit !== undefined) return letterOrDigit;
  const modifierOnASide = /^(Control|Shift|Alt|Meta)(Left|Right)$/.exec(code);
  if (modifierOnASide !== null) return `${modifierOnASide[2]} ${modifierOnASide[1]}`;
  return code.replaceAll(/([a-z])([A-Z0-9])/g, "$1 $2");
}

/** `control` in words, as "CC 7", "Shift + W" or "/mixer/fader/1", and where it is, as "nanoKONTROL2, channel 1". */
export function controlWords(control: ExternalControl): { control: string; where: string } {
  switch (control.kind) {
    case "osc": {
      const argument = control.argument ?? 0;
      return { control: control.address, where: argument === 0 ? "OSC" : `OSC, value ${argument + 1}` };
    }
    case "key":
      return { control: [...MODIFIERS.filter(([modifier]) => control[modifier] === true).map(([, words]) => words), keyWords(control.code)].join(" + "), where: "Keyboard" };
    case "event":
      return { control: control.name, where: "Event from another program" };
    case "midi": {
      const message = MIDI_MESSAGE_WORDS[control.message];
      const number = control.number ?? null;
      return { control: number === null ? message : `${message} ${number}`, where: `${control.device ?? "Any MIDI device"}, channel ${control.channel}` };
    }
  }
}

function nodeNamedBy(nodes: readonly CompGraphNode[], nodeId: string): CompGraphNode | null {
  for (const node of nodes) {
    const found = node.id === nodeId ? node : nodeNamedBy(node.fragment?.nodes ?? [], nodeId);
    if (found !== null) return found;
  }
  return null;
}

/** What `target` moves in words, as "scene_render › exposure", "Action jump", or a Graph Input by its name alone, the node named where it is among `nodes` or in a comp one of them places. */
export function targetWords(target: ExternalControlTarget, nodes: readonly CompGraphNode[]): string {
  if (target.kind === "action") return `Action ${target.action}`;
  const node = nodeNamedBy(nodes, target.node);
  const isTheValueOfAGraphInput = node?.type === GRAPH_INPUT_NODE_TYPE && target.input === GRAPH_INPUT_VALUE_INPUT;
  return [node?.name ?? "A node not in this comp", isTheValueOfAGraphInput ? undefined : target.input, target.member, target.component].filter((words) => words !== undefined && words !== null).join(" › ");
}
