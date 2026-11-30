// The inputs of a node type not yet typed that hold a value and take no wire, which the runtime describes after its ports as inputs
// that state no pin type and take no wire, and which a stream's graph lists among no node's ports:
// what each reads is the value the node's graph document holds for it, else the default its node type
// describes, else nothing.

import { isAFieldOfANodeTypeNotYetTyped } from "./node_pins.js";
import { fragmentOfTheNode, isAJsonValue, jsonObjectMembersOf, type NodeTypeDescription, type NodeTypeInputDescribed, type StreamGraph, type StreamGraphInputValueRead, type StreamGraphNode, type StreamInputValue } from "../studio_readings.js";

/** The inputs `described` lists for `node` that the graph lists among no port, each field of a node type not yet typed that the graph does not list among its input ports, in the order it lists them; none where its type has no description. */
export function inputsOfTheNodeNotAmongItsPorts(described: Pick<NodeTypeDescription, "inputs"> | undefined, node: Pick<StreamGraphNode, "ports">): NodeTypeInputDescribed[] {
  if (described === undefined) return [];
  const inputPortNames = new Set(node.ports.inputs.map((port) => port.name));
  return described.inputs.filter((input) => isAFieldOfANodeTypeNotYetTyped(input) && !inputPortNames.has(input.name));
}

/** What `input` of `node` reads: the value its graph document holds for it, else its node type's default, else nothing. */
export function valueReadOfTheInputNotAmongThePorts(node: Pick<StreamGraphNode, "input_values">, input: Pick<NodeTypeInputDescribed, "name" | "default_value">): StreamGraphInputValueRead {
  const saved = jsonObjectMembersOf(node.input_values)[input.name];
  if (saved !== undefined && saved !== null) return { value: saved, comes_from: "saved" };
  if (isAJsonValue(input.default_value) && input.default_value !== null) return { value: input.default_value, comes_from: "default" };
  return { value: null, comes_from: null };
}

/** What every input of `nodes` at `level`, and of the levels inside them, reads that the graph lists among no node's ports, each node's type described in `describedByType`. */
function valuesOfTheInputsNotAmongThePortsAtTheLevel(nodes: readonly StreamGraphNode[], level: string[], describedByType: ReadonlyMap<string, Pick<NodeTypeDescription, "inputs">>, kept: StreamInputValue[]): void {
  for (const node of nodes) {
    for (const input of inputsOfTheNodeNotAmongItsPorts(describedByType.get(node.type), node)) {
      kept.push({ level, node_id: node.id, input: input.name, member: null, value_read: valueReadOfTheInputNotAmongThePorts(node, input) });
    }
    const fragment = fragmentOfTheNode(node);
    if (fragment !== null) valuesOfTheInputsNotAmongThePortsAtTheLevel(fragment.nodes, [...level, node.id], describedByType, kept);
  }
}

/** What every input of `graph` that it lists among no node's ports reads, at every level, each node's type described in `describedByType`. */
export function valuesOfTheInputsNotAmongThePorts(graph: Pick<StreamGraph, "nodes">, describedByType: ReadonlyMap<string, Pick<NodeTypeDescription, "inputs">>): StreamInputValue[] {
  const kept: StreamInputValue[] = [];
  valuesOfTheInputsNotAmongThePortsAtTheLevel(graph.nodes, [], describedByType, kept);
  return kept;
}
