// A node's pins as every surface reads them from a stream's graph: the card on the canvas and its
// row in Properties draw the same pins, each described by its node type and addressed where its
// value is kept. A node's inputs are its input ports, then each input of a node type not yet typed
// that the graph lists among no port. Whether a link may end at an input is the runtime's mark on it,
// which Studio reads and never works out.

import { wiringOfTheInput } from "@tatolab/tato-app-view-sdk/pin_model/input_wiring";
import { membersOfTheBundle, nodeInputLinkOfTheGraph, pinOfTheEnd } from "@tatolab/tato-app-view-sdk/pin_model/node_input_link";
import { valueAddressOfTheInput, valueAddressOfTheMember, type GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { doesTheInputPortTakeAWire, exactPinOfTheDeclaredPort, openBundlesOfTheMetadata, type NodePin, type NodePinBundle, type NodePinSlot, type NodePinWire } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { inputsOfTheNodeNotAmongItsPorts } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs_not_among_its_ports";
import {
  memberValueReadsOfThePort,
  pinOfThePort,
  studioFieldsOfTheNode,
  type NodeTypeDescription,
  type NodeTypeInputDescribed,
  type NodeTypePortDescribed,
  type StreamGraph,
  type StreamGraphNode,
  type StreamGraphPort,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { portStreamFactsWords, streamFactsAnInputReceives } from "./port_stream_facts_words";

/** `description` trimmed, or `null` for none. */
export function descriptionWords(description: string | undefined): string | null {
  return description === undefined || description.trim() === "" ? null : description.trim();
}

/**
 * What `port` says and annotates: its documentation as its node type's description, among `ports`, says it, `null` for none, its
 * label as `graph` serves it on the port, else as that description labels it, `null` for none, and its annotations as `graph`
 * serves them on the port, which on a Graph Input's `value` are those its inputs state, else as that description annotates it,
 * empty for none.
 */
function describedWordsOfThePort(ports: readonly NodeTypePortDescribed[] | undefined, port: Pick<StreamGraphPort, "name" | "annotations" | "label">): Pick<NodePin, "description" | "label" | "annotations"> {
  const described = ports?.find((describedPort) => describedPort.name === port.name);
  return { description: descriptionWords(described?.documentation), label: port.label ?? described?.label ?? null, annotations: port.annotations ?? described?.annotations ?? {} };
}

/** An input of a node type not yet typed, which the graph lists among no port of `node`: typed exactly where its node type, `described`, says so, addressed at `valuesAt`, which `null` addresses none at, and taking no wire, since no link ends where no port is. */
function nodePinOfTheInputNotAmongThePorts(node: Pick<StreamGraphNode, "id">, described: Pick<NodeTypeDescription, "pin_groups"> | undefined, input: NodeTypeInputDescribed, valuesAt: GraphAddress | null): NodePin {
  return {
    name: input.name,
    member: null,
    pin: exactPinOfTheDeclaredPort(input),
    description: descriptionWords(input.documentation),
    label: input.label ?? null,
    annotations: input.annotations ?? {},
    stream_facts_words: [],
    value_address: valuesAt === null ? null : { graph: valuesAt, node_id: node.id, input: input.name, member: null },
    takes_a_wire: false,
    wire: null,
    link: null,
    bundle: null,
    slot: slotOfThePort(described, { name: input.name }, true),
  };
}

/** The rows of the bundle `whole`, a pin carrying one, each member built by `memberRow`, open where `openNames` names its pin; `null` for a pin that carries no bundle. */
function bundleOfThePin(whole: Pick<NodePin, "name" | "pin">, openNames: readonly string[], memberRow: (member: string) => NodePin): NodePinBundle | null {
  const members = membersOfTheBundle(whole.pin);
  return whole.pin?.pin_type.type === "bundle" ? { members: members.map(memberRow), is_open: openNames.includes(whole.name) } : null;
}

/**
 * Where `port` stands in its node type's pin group, as the runtime serves it: a pin of one of the group's elements, or the
 * count input of the group it marks as counted. A runtime that marks no count leaves it to the input's name: one named after
 * one of the groups `described`, its node type's description, names, or after one of `groupsOfTheNode`, the groups the node's
 * served elements belong to, is that group's count input; `null` on a port of no group.
 */
function slotOfThePort(
  described: Pick<NodeTypeDescription, "pin_groups"> | undefined,
  port: Pick<StreamGraphPort, "name" | "pin_group_slot" | "counts_the_pin_group">,
  isAnInput: boolean,
  groupsOfTheNode: ReadonlySet<string> = new Set(),
): NodePinSlot | null {
  const served = port.pin_group_slot;
  if (served !== undefined && served !== null) return { kind: "element", group: served.group, slot: served.slot, pin: served.pin };
  const counted = port.counts_the_pin_group;
  if (isAnInput && counted !== undefined && counted !== null) return { kind: "count", group: counted };
  const isAGroupsName = groupsOfTheNode.has(port.name) || described?.pin_groups?.some((group) => group.name === port.name) === true;
  return isAnInput && isAGroupsName ? { kind: "count", group: port.name } : null;
}

/** The pin groups `node`'s ports serve an element of. */
function pinGroupsOfTheNode(node: Pick<StreamGraphNode, "ports">): ReadonlySet<string> {
  return new Set([...node.ports.inputs, ...node.ports.outputs].flatMap((port) => (port.pin_group_slot === undefined || port.pin_group_slot === null ? [] : [port.pin_group_slot.group])));
}

/** Where Studio reads the wires into a node's inputs: the stream whose port viewers it reads, and the level of its graph, its own; `null` where it reads none. */
export interface WiresReadAt {
  readonly stream: string;
  readonly graph: GraphAddress;
}

/** Where Studio reads the wires into the inputs of the stream `stream` at `valuesAt`: on the stream's own level, whose outputs its port viewers read, and nowhere inside a subgraph or while no level is known. */
export function wiresReadAtTheLevel(stream: string, valuesAt: GraphAddress | null): WiresReadAt | null {
  return valuesAt === null || valuesAt.level.length > 0 ? null : { stream, graph: valuesAt };
}

/** What the input `port` of `node` reads through its wire in `graph`, at `wiresAt`; `null` for one that takes no wire, and where no wire is read. */
function wireIntoTheInput(graph: Pick<StreamGraph, "nodes" | "links">, node: StreamGraphNode, port: StreamGraphPort, takesAWire: boolean, wiresAt: WiresReadAt | null): NodePinWire | null {
  if (wiresAt === null || !takesAWire) return null;
  return { into: { graph: wiresAt.graph, node_id: node.id, input: port.name, member: null }, wiring: wiringOfTheInput(wiresAt.stream, graph, node.name, port.name) };
}

/**
 * The inputs of `node` in `graph`: each described as `described`, its node type's description, describes it,
 * annotated as `graph` serves it, else as that description does, with the stream facts it receives, and addressed at `valuesAt`, the level of the graph it is at, where it holds a
 * value of its own; a link renders on every input it feeds, so an input the runtime reads from a wire is addressed by none, and
 * `null` addresses none. Each input that takes a wire reads it at `wiresAt`, `null` reading none, and carries what the runtime
 * marks on the link that feeds it. An input the graph lists among no port of the node follows those it does.
 */
export function nodeInputs(
  graph: Pick<StreamGraph, "nodes" | "links">,
  node: StreamGraphNode,
  described: NodeTypeDescription | undefined,
  valuesAt: GraphAddress | null,
  wiresAt: WiresReadAt | null,
): NodePin[] {
  const openInputs = openBundlesOfTheMetadata(studioFieldsOfTheNode(node).metadata).inputs;
  const groupsOfTheNode = pinGroupsOfTheNode(node);
  const ofThePorts = node.ports.inputs.map((port): NodePin => {
    const takesAWire = doesTheInputPortTakeAWire(port, described?.inputs.find((input) => input.name === port.name));
    const pin = pinOfThePort(port);
    const memberValueReads = memberValueReadsOfThePort(port);
    const memberRow = (member: string): NodePin => ({
      name: port.name,
      member,
      pin: pinOfTheEnd(pin, member),
      description: null,
      label: null,
      annotations: {},
      stream_facts_words: [],
      value_address: valueAddressOfTheMember(valuesAt, node.id, port.name, member, memberValueReads.find((row) => row.member === member)?.value_read ?? null),
      takes_a_wire: takesAWire,
      wire: null,
      link: nodeInputLinkOfTheGraph(graph, node.name, port.name, member),
      bundle: null,
      slot: null,
    });
    return {
      name: port.name,
      member: null,
      pin,
      ...describedWordsOfThePort(described?.inputs, port),
      stream_facts_words: portStreamFactsWords(streamFactsAnInputReceives(graph, node.name, port)),
      value_address: valueAddressOfTheInput(valuesAt, node.id, port),
      takes_a_wire: takesAWire,
      wire: wireIntoTheInput(graph, node, port, takesAWire, wiresAt),
      link: nodeInputLinkOfTheGraph(graph, node.name, port.name, null),
      bundle: bundleOfThePin({ name: port.name, pin }, openInputs, memberRow),
      slot: slotOfThePort(described, port, true, groupsOfTheNode),
    };
  });
  const inputsNotAmongThePorts = inputsOfTheNodeNotAmongItsPorts(described, node).map((input) => nodePinOfTheInputNotAmongThePorts(node, described, input, valuesAt));
  return [...ofThePorts, ...inputsNotAmongThePorts];
}

/** The outputs of `node`, each described as `described`, its node type's description, describes its port, and annotated as `graph` serves it, else as that description does, with the stream facts it states, and a row for each member of a bundle it carries, shown where the node keeps it open. */
export function nodeOutputs(node: StreamGraphNode, described: NodeTypeDescription | undefined): NodePin[] {
  const openOutputs = openBundlesOfTheMetadata(studioFieldsOfTheNode(node).metadata).outputs;
  return node.ports.outputs.map((port): NodePin => {
    const pin = pinOfThePort(port);
    const memberRow = (member: string): NodePin => ({
      name: port.name,
      member,
      pin: pinOfTheEnd(pin, member),
      description: null,
      label: null,
      annotations: {},
      stream_facts_words: [],
      value_address: null,
      takes_a_wire: true,
      wire: null,
      link: null,
      bundle: null,
      slot: null,
    });
    return {
      name: port.name,
      member: null,
      pin,
      ...describedWordsOfThePort(described?.outputs, port),
      stream_facts_words: portStreamFactsWords(port),
      value_address: null,
      takes_a_wire: true,
      wire: null,
      link: null,
      bundle: bundleOfThePin({ name: port.name, pin }, openOutputs, memberRow),
      slot: slotOfThePort(described, port, false),
    };
  });
}
