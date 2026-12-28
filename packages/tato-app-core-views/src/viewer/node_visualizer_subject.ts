import { mayCarryAPicture, type CompGraph, type CompGraphNode, type CompGraphPort, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { linkedEndsOfThePort } from "../properties/properties_graph_edits";
import { INSTANCES_PER_COPY_INPUTS, instancesReportedBy } from "../shared/instances_node";
import { nodeTitle } from "../shared/node_words";

/** One output port of a project's graph: its node's id as `graph` lists it, that node's name, and the port's own name. */
export type NodeVisualizerPortAddress = { node_id: string; node_name: string; port: string };

/** One input of the played node that a picture reaches: the input's name, and the output port wired into it. */
export type NodeVisualizerComparedInput = { input: string; source: NodeVisualizerPortAddress };

/** One wire carrying something of every instance: the input of the Instances node it feeds, and the output it starts at. */
export type NodeVisualizerInstancesWire = { input: string; source: NodeVisualizerPortAddress };

/**
 * What the Node visualizer shows for the selection: nothing selected in this comp, a selected node with no output, the wires carrying
 * something of every instance `instances_node` draws, where the selected node is that node or sends them, or the
 * selected node's port it plays, with each of the node's inputs a picture reaches, which it compares the played picture with.
 */
export type NodeVisualizerSubject =
  | { kind: "nothing_selected" }
  | { kind: "node_without_output"; node: CompGraphNode }
  | { kind: "instances"; instances_node: CompGraphNode; wires: readonly NodeVisualizerInstancesWire[] }
  | { kind: "port"; port: NodeVisualizerPortAddress; compared_inputs: readonly NodeVisualizerComparedInput[] };

/** Whether `graph` is what Studio lists as `listed`: the comp it renders, by its asset, or the project it renders whole, listed as itself by its project id. */
function isTheGraphOf(graph: CompGraph, listed: string): boolean {
  return listed === graph.asset || listed === graph.project_id;
}

/** The selected node of `graph`'s project and what the Node visualizer plays of it: its first port that may carry a picture, a Texture port or one of no exact type, or else its first port of any type. */
export function nodeVisualizerSubjectOf(graph: CompGraph, selection: StudioSelection | null): NodeVisualizerSubject {
  if (selection?.kind !== "node" || !isTheGraphOf(graph, selection.comp) || (selection.level ?? []).length > 0) return { kind: "nothing_selected" };
  const selectedNode = graph.nodes.find((node) => node.name === selection.node);
  if (selectedNode === undefined) return { kind: "nothing_selected" };
  const instances = instancesWiresOf(graph, selectedNode);
  if (instances !== null) return instances;
  const played = outputPortCarryingAPictureOf(selectedNode) ?? selectedNode.ports.outputs[0];
  if (played === undefined) return { kind: "node_without_output", node: selectedNode };
  const comparedInputs = mayCarryAPicture(played.pin_type) ? inputsAPictureReachesOf(graph, selectedNode) : [];
  return { kind: "port", port: { node_id: selectedNode.id, node_name: selectedNode.name, port: played.name }, compared_inputs: comparedInputs };
}

/**
 * The wires carrying something of every instance, which the Node visualizer lists side by side: those into `node`, an Instances node,
 * or those `node` sends to the first one it feeds; `null` where there are none, and for a node with a picture to play.
 */
function instancesWiresOf(graph: CompGraph, node: CompGraphNode): Extract<NodeVisualizerSubject, { kind: "instances" }> | null {
  const isAnInstancesNode = instancesReportedBy(node) !== null;
  if (!isAnInstancesNode && node.ports.outputs.some((port) => port.pin_type?.type === "texture")) return null;
  const instancesNode = isAnInstancesNode ? node : graph.nodes.find((candidate) => instancesReportedBy(candidate) !== null && wiresPerInstanceInto(graph, candidate, node).length > 0);
  if (instancesNode === undefined) return null;
  const wires = wiresPerInstanceInto(graph, instancesNode, isAnInstancesNode ? null : node);
  return wires.length === 0 ? null : { kind: "instances", instances_node: instancesNode, wires };
}

/** The wires into `instancesNode` carrying something of every instance, in the order a person reads them; only those from `source`, unless `null`. */
function wiresPerInstanceInto(graph: CompGraph, instancesNode: CompGraphNode, source: CompGraphNode | null): NodeVisualizerInstancesWire[] {
  return INSTANCES_PER_COPY_INPUTS.flatMap((input) => {
    const wiredFrom = linkedEndsOfThePort(graph, instancesNode, "input", input)[0];
    if (wiredFrom === undefined || (source !== null && wiredFrom.node.id !== source.id)) return [];
    return [{ input, source: { node_id: wiredFrom.node.id, node_name: wiredFrom.node.name, port: wiredFrom.port } }];
  });
}

/**
 * The inputs of `node` a picture reaches, in the order it declares them: each input linked whole from an output port of another
 * node where both ends may carry a picture and at least one is a Texture, so two ports of no exact type compare nothing.
 */
function inputsAPictureReachesOf(graph: CompGraph, node: CompGraphNode): NodeVisualizerComparedInput[] {
  return node.ports.inputs.flatMap((inputPort) => {
    const link = graph.links.find((graphLink) => graphLink.target.node === node.name && graphLink.target.port === inputPort.name && (graphLink.target.member ?? null) === null);
    if (link === undefined || (link.source.member ?? null) !== null) return [];
    const sourceNode = graph.nodes.find((graphNode) => graphNode.name === link.source.node);
    const sourcePort = sourceNode?.ports.outputs.find((outputPort) => outputPort.name === link.source.port);
    if (sourceNode === undefined || sourcePort === undefined) return [];
    const isAPictureOnBothEnds = mayCarryAPicture(inputPort.pin_type) && mayCarryAPicture(sourcePort.pin_type) && (inputPort.pin_type?.type === "texture" || sourcePort.pin_type?.type === "texture");
    return isAPictureOnBothEnds ? [{ input: inputPort.name, source: { node_id: sourceNode.id, node_name: sourceNode.name, port: sourcePort.name } }] : [];
  });
}

/** The first output port of `node` that may carry a picture: a Texture port, or else one of no exact type; `undefined` for a node with neither. */
export function outputPortCarryingAPictureOf(node: CompGraphNode): CompGraphPort | undefined {
  return node.ports.outputs.find((outputPort) => outputPort.pin_type?.type === "texture") ?? node.ports.outputs.find((outputPort) => mayCarryAPicture(outputPort.pin_type));
}

/** The key a played port's live read is kept by, so choosing another port opens a read of its own. */
export function nodeVisualizerPortKey(portAddress: { node_id: string; port: string }): string {
  return JSON.stringify([portAddress.node_id, portAddress.port]);
}

/** A port in words: its node's title, then the port's name. */
export function portWordsOf(graph: CompGraph, portAddress: NodeVisualizerPortAddress): string {
  const node = graph.nodes.find((graphNode) => graphNode.id === portAddress.node_id);
  return `${node === undefined ? portAddress.node_name : nodeTitle(node.name, node.type)} › ${portAddress.port}`;
}

/** The node state the runtime names a processor by while it processes, the one state whose ports the Node visualizer opens. */
const NODE_STATE_RUNNING = "Running";

/** The state of the node of `playedPort` while it is one other than `Running`, so its port writes nothing to read; `null` while it runs, or while the graph names no state. */
export function stateKeepingThePlayedNodeFromWriting(graph: CompGraph, playedPort: NodeVisualizerPortAddress): string | null {
  const playedNodeState = graph.nodes.find((node) => node.id === playedPort.node_id)?.components.state ?? null;
  return playedNodeState === NODE_STATE_RUNNING ? null : playedNodeState;
}
