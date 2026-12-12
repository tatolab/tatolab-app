import { mayCarryAPicture, type StreamGraph, type StreamGraphNode, type StreamGraphPort, type StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeTitle } from "../shared/node_words";

/** One output port of a stream's graph: its node's id as `graph` lists it, that node's name, and the port's own name. */
export type NodeVisualizerPortAddress = { node_id: string; node_name: string; port: string };

/** One input of the played node that a picture reaches: the input's name, and the output port wired into it. */
export type NodeVisualizerComparedInput = { input: string; source: NodeVisualizerPortAddress };

/**
 * What the Node visualizer shows for the selection: nothing selected in this stream, a selected node with no output, or the
 * selected node's port it plays, with each of the node's inputs a picture reaches, which it compares the played picture with.
 */
export type NodeVisualizerSubject =
  | { kind: "nothing_selected" }
  | { kind: "node_without_output"; node: StreamGraphNode }
  | { kind: "port"; port: NodeVisualizerPortAddress; compared_inputs: readonly NodeVisualizerComparedInput[] };

/** Whether `graph` is what Studio lists as `listed`: the comp it renders, by its asset, or the project it renders whole, listed as itself by its project id. */
function isTheGraphOf(graph: StreamGraph, listed: string): boolean {
  return listed === graph.asset || listed === graph.project_id;
}

/** The selected node of `graph`'s stream and what the Node visualizer plays of it: its first port that may carry a picture, a Texture port or one of no exact type, or else its first port of any type. */
export function nodeVisualizerSubjectOf(graph: StreamGraph, selection: StudioSelection | null): NodeVisualizerSubject {
  if (selection?.kind !== "node" || !isTheGraphOf(graph, selection.stream) || (selection.level ?? []).length > 0) return { kind: "nothing_selected" };
  const selectedNode = graph.nodes.find((node) => node.name === selection.node);
  if (selectedNode === undefined) return { kind: "nothing_selected" };
  const played = outputPortCarryingAPictureOf(selectedNode) ?? selectedNode.ports.outputs[0];
  if (played === undefined) return { kind: "node_without_output", node: selectedNode };
  const comparedInputs = mayCarryAPicture(played.pin_type) ? inputsAPictureReachesOf(graph, selectedNode) : [];
  return { kind: "port", port: { node_id: selectedNode.id, node_name: selectedNode.name, port: played.name }, compared_inputs: comparedInputs };
}

/**
 * The inputs of `node` a picture reaches, in the order it declares them: each input linked whole from an output port of another
 * node where both ends may carry a picture and at least one is a Texture, so two ports of no exact type compare nothing.
 */
function inputsAPictureReachesOf(graph: StreamGraph, node: StreamGraphNode): NodeVisualizerComparedInput[] {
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
export function outputPortCarryingAPictureOf(node: StreamGraphNode): StreamGraphPort | undefined {
  return node.ports.outputs.find((outputPort) => outputPort.pin_type?.type === "texture") ?? node.ports.outputs.find((outputPort) => mayCarryAPicture(outputPort.pin_type));
}

/** The key a played port's live read is kept by, so choosing another port opens a read of its own. */
export function nodeVisualizerPortKey(portAddress: { node_id: string; port: string }): string {
  return JSON.stringify([portAddress.node_id, portAddress.port]);
}

/** A port in words: its node's title, then the port's name. */
export function portWordsOf(graph: StreamGraph, portAddress: NodeVisualizerPortAddress): string {
  const node = graph.nodes.find((graphNode) => graphNode.id === portAddress.node_id);
  return `${node === undefined ? portAddress.node_name : nodeTitle(node.name, node.type)} › ${portAddress.port}`;
}

/** The node state the runtime names a processor by while it processes, the one state whose ports the Node visualizer opens. */
const NODE_STATE_RUNNING = "Running";

/** The state of the node of `playedPort` while it is one other than `Running`, so its port writes nothing to read; `null` while it runs, or while the graph names no state. */
export function stateKeepingThePlayedNodeFromWriting(graph: StreamGraph, playedPort: NodeVisualizerPortAddress): string | null {
  const playedNodeState = graph.nodes.find((node) => node.id === playedPort.node_id)?.components.state ?? null;
  return playedNodeState === NODE_STATE_RUNNING ? null : playedNodeState;
}
