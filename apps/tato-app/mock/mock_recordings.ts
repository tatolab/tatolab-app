// What a real runtime answered with streamlib's sample projects open and running, each answer kept as
// the runtime sent it under `recordings/` and read here through the readers the app uses on a real
// answer. Pulse Stage (`examples/pulse-stage`), the mock's open project, its node types listed and each
// one described, and its stream `main`'s graph; and the sample that declares each kind of pin
// (`examples/every-pin-kind`), which `?main_graph=` shows in its place, its node types listed and each one
// described with an import of a small Stage Lights project, a graph generator and a module that does not
// parse added to it, and its stream `main`'s graph, are from a contract 6 `tatolabd` built from streamlib
// at 71c477c under a test root, in a Linux container drawing with Mesa's lavapipe, less the three test
// node types only a test-root build registers. The link candidates the canvas asks for and the refusals
// of `transact` a scenario replays are from a contract 6 `tatolabd` built from streamlib at 3e5a4cc. The
// machine's audio capture devices, a virtual microphone and the monitor of PipeWire's dummy output, are
// from a contract 5 runtime listing PipeWire's virtual devices, and the cameras from a Linux machine's
// runtime listing them over V4L2. OCIO's ACES studio setup's colour spaces, displays, views and looks are
// from a contract 6 `tatolabd` built from streamlib at a86c7c7 under a test root, listing them for a
// project naming no setup. The mock holds no node type, graph or refusal of its own for this work, but
// for one warning on a link, one node with bundle pins and a value input a link feeds, which no
// recording carries, each named as a stand-in where it is held; a recording that no longer reads fails
// the mock's load, as the app would fail to read the runtime's answer.

import pulseStageListNodeTypesResult from "./recordings/pulse-stage-list-node-types-result.json?raw";
import pulseStageDescribeNodeTypesResult from "./recordings/pulse-stage-describe-node-types-result.json?raw";
import everyPinKindListNodeTypesResult from "./recordings/every-pin-kind-list-node-types-result.json?raw";
import everyPinKindDescribeNodeTypesResult from "./recordings/every-pin-kind-describe-node-types-result.json?raw";
import graphResultOfMain from "./recordings/every-pin-kind-graph-result-of-main.json?raw";
import transactRefusalForAWireIntoTheWarmthBasePortInput from "./recordings/every-pin-kind-transact-refusal-for-a-wire-into-the-warmth-base-port-input.json?raw";
import transactRefusalForALinkOfAnotherType from "./recordings/every-pin-kind-transact-refusal-for-a-bundle-output-into-a-float-input.json?raw";
import transactRefusalForAValueOfAnotherType from "./recordings/every-pin-kind-transact-refusal-for-words-as-a-float-value.json?raw";
import transactRefusalForASweepIntoAFloat from "./recordings/every-pin-kind-transact-refusal-for-a-sweep-output-into-a-float-input.json?raw";
import pulseStageGraphResultOfMain from "./recordings/pulse-stage-graph-result-of-main.json?raw";
import pipewireMachineListAudioCaptureDevicesResult from "./recordings/pipewire-machine-list-audio-capture-devices-result.json?raw";
import v4l2MachineListVideoCaptureDevicesResult from "./recordings/v4l2-machine-list-video-capture-devices-result.json?raw";
import studioSetupListColourSpacesResult from "./recordings/studio-setup-list-colour-spaces-result.json?raw";
import { projectActionRefusalOfTheContract } from "../src/main/project_transactions_on_the_wire";
import { controlContractRefusalOf, describeTheContractIssues, readControlContractValue } from "../src/main/tatolab_runtime_control_operation_call";
import { isAJsonValue } from "../src/main/json_on_the_wire";
import type { Result } from "../src/main/result";
import { exactPinOfTheDeclaredPort } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import {
  canvasNotesOfTheGraph,
  inputValueReadOfThePort,
  jsonObjectMembersOf,
  NODE_STUDIO_FIELDS_NONE_SET,
  pinOfThePort,
  streamFactsOfThePort,
  studioFieldsOfTheNode,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import type { ControlContractComponentName, ControlContractComponents } from "@tatolab/runtime-client/contract";
import type { DescribeNodeTypesToolResult, JsonValue, ListAudioCaptureDevicesToolResult, ListColourSpacesToolResult, ListNodeTypesToolResult, ListVideoCaptureDevicesToolResult, NodeTypeDescription, ProjectActionRefusal, StreamGraph, StreamGraphLink, StreamGraphLinkWarning, StreamGraphNode, StreamGraphPort, StreamGraphPortPin } from "../src/shared/tatolab_backend_contract";
import type { MockGraphLink, MockGraphNode, MockGraphPort, MockStreamGraph } from "./mock_stream_fixtures";
import { mockFamilyOfThePort } from "./mock_port_families";

/** A recording the readers cannot read: the recording, or the reader, has drifted from the runtime. */
class MockRecordingUnreadable extends Error {
  override readonly name = "MockRecordingUnreadable";
}

function readOrFail<Read>(recording: string, read: Result<Read, string>): Read {
  if (!read.ok) throw new MockRecordingUnreadable(`the recording ${recording} does not read: ${read.failure}`);
  return read.value;
}

/** What a recorded JSON-RPC response of `POST /control` holds: its `result`, or its `error`'s `data`. */
function partOfTheRecordedResponse(recording: string, responseText: string, part: "result" | "refusal"): unknown {
  const response: unknown = JSON.parse(responseText);
  if (typeof response !== "object" || response === null) throw new MockRecordingUnreadable(`the recording ${recording} is no JSON-RPC response`);
  if (part === "result" && "result" in response) return response.result;
  if (part === "refusal" && "error" in response && typeof response.error === "object" && response.error !== null && "data" in response.error) return response.error.data;
  throw new MockRecordingUnreadable(`the recording ${recording} answers no ${part}`);
}

/** The `result` a recorded response holds, read by the runtime client's checker as the contract type `typeName`. */
export function recordedResultOfTheContractType<TypeName extends ControlContractComponentName>(recording: string, responseText: string, typeName: TypeName): ControlContractComponents[TypeName] {
  const recorded = readControlContractValue(typeName, partOfTheRecordedResponse(recording, responseText, "result"));
  if (!recorded.read) throw new MockRecordingUnreadable(`the recording ${recording} does not read: ${describeTheContractIssues(recorded.issues, typeName)}`);
  return recorded.value;
}

/** A sample whose node types the mock holds as the runtime listed and described them. */
type MockRecordedSample = "pulse_stage" | "every_pin_kind";

/** The node types the runtime's `list_node_types` listed for a sample, and each one as its `describe_node_types` described it while the sample's stream `main` played. */
export interface MockRecordedNodeTypes {
  listed: ListNodeTypesToolResult;
  described: DescribeNodeTypesToolResult;
}

/** Each sample's node types as the runtime listed and described them, Pulse Stage's and the every-pin-kind sample's. */
export const MOCK_RECORDED_NODE_TYPES: Readonly<Record<MockRecordedSample, MockRecordedNodeTypes>> = {
  pulse_stage: {
    listed: recordedResultOfTheContractType("pulse-stage-list-node-types-result", pulseStageListNodeTypesResult, "ListNodeTypesToolResult"),
    described: recordedResultOfTheContractType("pulse-stage-describe-node-types-result", pulseStageDescribeNodeTypesResult, "DescribeNodeTypesToolResult"),
  },
  every_pin_kind: {
    listed: recordedResultOfTheContractType("every-pin-kind-list-node-types-result", everyPinKindListNodeTypesResult, "ListNodeTypesToolResult"),
    described: recordedResultOfTheContractType("every-pin-kind-describe-node-types-result", everyPinKindDescribeNodeTypesResult, "DescribeNodeTypesToolResult"),
  },
};

/** The every-pin-kind sample's stream `main` as the runtime's `graph` answered it while it played. */
const RECORDED_GRAPH_OF_MAIN: StreamGraph = recordedResultOfTheContractType("every-pin-kind-graph-result-of-main", graphResultOfMain, "StreamGraphOnTheWire");

/** Pulse Stage's stream `main` as the runtime's `graph` answered it while it played. */
const RECORDED_PULSE_STAGE_GRAPH_OF_MAIN: StreamGraph = recordedResultOfTheContractType("pulse-stage-graph-result-of-main", pulseStageGraphResultOfMain, "StreamGraphOnTheWire");

/** `port`, as the runtime's graph serves it, held as the mock holds a port. */
function mockGraphPortOfTheRecordedPort(port: StreamGraphPort, direction: "input" | "output"): MockGraphPort {
  return {
    name: port.name,
    family: mockFamilyOfThePort(port),
    stream_facts: streamFactsOfThePort(port),
    values_checked: port.values_checked ?? null,
    pin: pinOfThePort(port),
    value_read: direction === "input" ? inputValueReadOfThePort(port) : null,
    ...(port.annotations === undefined ? {} : { annotations: port.annotations }),
    ...(port.takes_a_wire === undefined || port.takes_a_wire === null ? {} : { takes_a_wire: port.takes_a_wire }),
  };
}

/** What `port`, which the runtime read from its wire, reads once unlinked: its default, nothing while a value input has none, and no stored value at all on a stream or Trigger input. */
function valueReadOfTheUnlinkedInput(port: MockGraphPort, inputDefaults: Readonly<Record<string, JsonValue>>): MockGraphPort["value_read"] {
  if (port.name in inputDefaults) return { value: inputDefaults[port.name] ?? null, comes_from: "default" };
  return port.pin?.flow === "value" ? { value: null, comes_from: null } : null;
}

/** `node`, as the runtime's graph read it, held as the mock holds a node: under the runtime's own id, each input reading what the runtime said it read, a value the input read by default kept as its default. */
function mockGraphNodeOfTheRecordedNode(node: StreamGraphNode): MockGraphNode {
  const inputPorts = node.ports.inputs.map((port) => mockGraphPortOfTheRecordedPort(port, "input"));
  const inputDefaults: Record<string, JsonValue> = {};
  node.ports.inputs.forEach((port, index) => {
    const valueRead = inputPorts[index]?.value_read;
    if (valueRead?.comes_from === "default") inputDefaults[port.name] = valueRead.value;
    else if (port.pin_default !== null && isAJsonValue(port.pin_default)) inputDefaults[port.name] = port.pin_default;
  });
  const { components } = node;
  return {
    name: node.name,
    id_kept_through_renames: node.id,
    type: node.type,
    ...(node.kind === undefined || node.kind === null ? {} : { kind: node.kind }),
    ...(node.language === undefined || node.language === null ? {} : { language: node.language }),
    state: components.state ?? null,
    ...(components.failed_because === null ? {} : { failed_because: components.failed_because }),
    ...(components.process_raising_because === null ? {} : { process_raising_because: components.process_raising_because }),
    ...(components.not_ready_because === null ? {} : { not_ready_because: components.not_ready_because }),
    config: {},
    // An input the runtime read as `saved` holds that value, and so does each value the node's graph document holds for an input.
    pins: { ...Object.fromEntries(inputPorts.flatMap((port) => (port.value_read?.comes_from === "saved" ? [[port.name, port.value_read.value] as const] : []))), ...jsonObjectMembersOf(node.input_values) },
    input_defaults: inputDefaults,
    // The mock reads `wire` on a linked input itself; unlinked, an input the runtime read from its wire reads its default, nothing while a value input has none, and takes no stored value as a stream or Trigger input.
    input_ports: inputPorts.map((port) => (port.value_read?.comes_from === "wire" ? { ...port, value_read: valueReadOfTheUnlinkedInput(port, inputDefaults) } : port)),
    output_ports: node.ports.outputs.map((port) => mockGraphPortOfTheRecordedPort(port, "output")),
    studio: { ...studioFieldsOfTheNode(node) },
    ...(node.fragment === undefined || node.fragment === null
      ? {}
      : { fragment: { nodes: node.fragment.nodes.map(mockGraphNodeOfTheRecordedNode), links: node.fragment.links.map(mockGraphLinkOfTheRecordedLink), groups: structuredClone(node.fragment.groups ?? []) } }),
  };
}

/** `link`, as the runtime's graph serves it, held as the mock holds a link with the marks the runtime gave it: a link served with no state is pending, as the runtime reads it. */
function mockGraphLinkOfTheRecordedLink(link: StreamGraphLink): MockGraphLink {
  return {
    id: link.id,
    source_node: link.source.node,
    source_port: link.source.port,
    target_node: link.target.node,
    target_port: link.target.port,
    state: link.state ?? "pending",
    ...(link.free_conversion === true ? { free_conversion: true } : {}),
    ...(link.warnings === undefined ? {} : { warnings: structuredClone(link.warnings) }),
  };
}

/** A fresh copy of `recorded` as the mock holds a graph, its nodes and links as the runtime's `graph` answered them. */
function mockGraphOfTheRecordedGraph(recorded: StreamGraph): MockStreamGraph {
  return {
    nodes: recorded.nodes.map(mockGraphNodeOfTheRecordedNode),
    links: recorded.links.map(mockGraphLinkOfTheRecordedLink),
    counterRates: { droppedPerSecondByLinkId: {}, refusedPerSecondByOutput: [] },
    groups: structuredClone(recorded.groups ?? []),
    notes: structuredClone([...canvasNotesOfTheGraph(recorded)]),
  };
}

/** A fresh copy of the every-pin-kind sample's stream `main` as the mock holds a graph. */
export function mockRecordedGraphOfTheEveryPinKindSample(): MockStreamGraph {
  return mockGraphOfTheRecordedGraph(RECORDED_GRAPH_OF_MAIN);
}

/** A fresh copy of Pulse Stage's stream `main` as the mock holds a graph. */
export function mockRecordedGraphOfThePulseStageSample(): MockStreamGraph {
  return mockGraphOfTheRecordedGraph(RECORDED_PULSE_STAGE_GRAPH_OF_MAIN);
}

function recordedRefusal(recording: string, responseText: string): ProjectActionRefusal {
  return projectActionRefusalOfTheContract(readOrFail(recording, controlContractRefusalOf(partOfTheRecordedResponse(recording, responseText, "refusal"))));
}

/** The audio inputs and output monitors a Linux machine's runtime listed over PipeWire: an input, the default output's monitor, then the output's own. */
export const MOCK_RECORDED_AUDIO_CAPTURE_DEVICES: ListAudioCaptureDevicesToolResult = recordedResultOfTheContractType(
  "pipewire-machine-list-audio-capture-devices-result",
  pipewireMachineListAudioCaptureDevicesResult,
  "ListAudioCaptureDevicesToolResult",
);

/** The cameras a Linux machine's runtime listed over V4L2. */
export const MOCK_RECORDED_VIDEO_CAPTURE_DEVICES: ListVideoCaptureDevicesToolResult = recordedResultOfTheContractType(
  "v4l2-machine-list-video-capture-devices-result",
  v4l2MachineListVideoCaptureDevicesResult,
  "ListVideoCaptureDevicesToolResult",
);

/** What the runtime's `list_colour_spaces` answered for a project naming no OpenColorIO setup, which takes OCIO's ACES studio setup. */
export const MOCK_RECORDED_STUDIO_SETUP_COLOUR_SPACES: ListColourSpacesToolResult = recordedResultOfTheContractType(
  "studio-setup-list-colour-spaces-result",
  studioSetupListColourSpacesResult,
  "ListColourSpacesToolResult",
);

/** The runtime's refusal of a `connect` from `tally.tally`, a Bundle output, into `warmth.base`, a Float input of the sample, which no node type converts between. */
export const MOCK_RECORDED_REFUSAL_OF_A_LINK_OF_ANOTHER_TYPE: ProjectActionRefusal = recordedRefusal(
  "every-pin-kind-transact-refusal-for-a-bundle-output-into-a-float-input",
  transactRefusalForALinkOfAnotherType,
);

/** The runtime's refusal, as `input_takes_no_wire`, of a `connect` from `caption.result` into `warmth_base.port`, a Graph Input's input. */
export const MOCK_RECORDED_REFUSAL_OF_A_WIRE_INTO_AN_INPUT_THAT_TAKES_NONE: ProjectActionRefusal = recordedRefusal(
  "every-pin-kind-transact-refusal-for-a-wire-into-the-warmth-base-port-input",
  transactRefusalForAWireIntoTheWarmthBasePortInput,
);

/** The runtime's refusal of a `set_node_input_value` giving words to a typed Float input of the sample. */
export const MOCK_RECORDED_REFUSAL_OF_A_VALUE_OF_ANOTHER_TYPE: ProjectActionRefusal = recordedRefusal(
  "every-pin-kind-transact-refusal-for-words-as-a-float-value",
  transactRefusalForAValueOfAnotherType,
);

/**
 * A stand-in, since no recording of the every-pin-kind sample holds a warned link: the warning streamlib's engine test
 * `a_connected_link_carries_the_warnings_its_verdict_gives` pins for a link between two stated meanings, with its words, given to the
 * sample's link from `beat.count` into `warmth.count`, so the canvas shows a warned link as the runtime serves one.
 */
const STAND_IN_WARNING_OF_A_LINK: StreamGraphLinkWarning = { warning: "meanings_differ", output_meaning: "seconds", input_meaning: "frames", words: "the output carries `seconds` and the input takes `frames`" };

/** The every-pin-kind sample's graph with `STAND_IN_WARNING_OF_A_LINK` on its link from `beat.count` into `warmth.count`. */
export function mockEveryPinKindGraphWithAStandInWarnedLink(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    links: graph.links.map((link) => (link.source_node === "beat" && link.source_port === "count" && link.target_node === "warmth" && link.target_port === "count" ? { ...link, warnings: [STAND_IN_WARNING_OF_A_LINK] } : link)),
  };
}

/** The every-pin-kind sample's graph with its link from `beat.count` into `warmth.count` failed, as the runtime lists a link it could not wire. */
export function mockEveryPinKindGraphWithAStandInFailedLink(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    links: graph.links.map((link) => (link.source_node === "beat" && link.source_port === "count" && link.target_node === "warmth" && link.target_port === "count" ? { ...link, state: "error" } : link)),
  };
}

/** The members of `STAND_IN_BUNDLE_NODE`'s bundles: a level for each side, read as a Float each. */
const STAND_IN_BUNDLE_PIN: StreamGraphPortPin = {
  pin_type: { type: "bundle", members: [{ name: "left", member_type: { type: "float" } }, { name: "right", member_type: { type: "float" } }] },
  flow: "value",
};

/**
 * A stand-in, since no product node type, sample or Python authoring surface declares a bundle pin yet: a node of a type no
 * project lists, `nodes.mixer:LevelMixer`, with a bundle input `levels` and a bundle output `meters`, each of a Float `left` and
 * `right`. Its `levels.left` holds a saved value and `levels.right` reads its default, and its card keeps `levels` open.
 */
function standInBundleNode(): MockGraphNode {
  return {
    name: "mixer",
    type: "nodes.mixer:LevelMixer",
    kind: "process",
    state: "Running",
    config: {},
    pins: { levels: { left: 0.25 } },
    input_defaults: {},
    input_ports: [
      {
        name: "levels",
        family: "channels",
        stream_facts: null,
        values_checked: null,
        pin: STAND_IN_BUNDLE_PIN,
        value_read: null,
        member_reads: [
          { member: "left", value_read: { value: 0.25, comes_from: "saved" }, default_value: 0.5 },
          { member: "right", value_read: { value: 0.5, comes_from: "default" }, default_value: 0.5 },
        ],
      },
    ],
    output_ports: [{ name: "meters", family: "channels", stream_facts: null, values_checked: null, pin: STAND_IN_BUNDLE_PIN, value_read: null }],
    studio: { ...NODE_STUDIO_FIELDS_NONE_SET, metadata: { open_bundles: { inputs: ["levels"], outputs: [] } } },
  };
}

/** The every-pin-kind sample's graph with the stand-in `mixer` beside it, `warmth.result` linked into the member `right` of its `levels`. */
export function mockEveryPinKindGraphWithAStandInBundleNode(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, standInBundleNode()],
    links: [...graph.links, { id: "Lmockstandinmemberlink0001", source_node: "warmth", source_port: "result", target_node: "mixer", target_port: "levels", target_member: "right", state: "wired" }],
  };
}

/**
 * The runtime's refusal of a `connect` from `sweep.result` into `beat.beats_per_minute`, a link only the sample's `SweepPosition`
 * bridges, its `suggested_call` the `transact` that places it, the stream named by its id.
 */
const MOCK_RECORDED_REFUSAL_OF_A_SWEEP_INTO_A_FLOAT: ProjectActionRefusal = recordedRefusal(
  "every-pin-kind-transact-refusal-for-a-sweep-output-into-a-float-input",
  transactRefusalForASweepIntoAFloat,
);

/** `refusal` with each operation of its suggested `transact` on the stream the mock lists as `streamId`, wherever the runtime that gave it listed its own. */
function withTheSuggestedTransactOnTheStream(refusal: ProjectActionRefusal, streamId: string): ProjectActionRefusal {
  const operations = refusal.suggested_call?.operation === "transact" ? refusal.suggested_call.params.operations : undefined;
  if (refusal.suggested_call === null || !Array.isArray(operations)) return refusal;
  return {
    ...refusal,
    suggested_call: {
      ...refusal.suggested_call,
      params: {
        ...refusal.suggested_call.params,
        operations: operations.map((operation) => (typeof operation === "object" && operation !== null && !Array.isArray(operation) && "stream" in operation ? { ...operation, stream: streamId } : operation)),
      },
    },
  };
}

/** The runtime's refusal of a `connect` from `sweep.result` into `beat.beats_per_minute`, its suggested `transact` on the stream the mock lists as `streamId`. */
export function mockRecordedRefusalOfASweepIntoAFloat(streamId: string): ProjectActionRefusal {
  return withTheSuggestedTransactOnTheStream(MOCK_RECORDED_REFUSAL_OF_A_SWEEP_INTO_A_FLOAT, streamId);
}

/** The node type of the built-in `TensorToAudio`, whose value inputs each take a wire. */
const TENSOR_TO_AUDIO_NODE_TYPE = "tatolab.stream:TensorToAudio";

/** `TensorToAudio` as the runtime described it. */
function recordedTensorToAudioDescribed(): NodeTypeDescription {
  const described = MOCK_RECORDED_NODE_TYPES.every_pin_kind.described.node_types.find((nodeType) => nodeType.node_type === TENSOR_TO_AUDIO_NODE_TYPE);
  if (described === undefined || "not_described_because" in described) throw new MockRecordingUnreadable(`the recording every-pin-kind-describe-node-types-result describes no ${TENSOR_TO_AUDIO_NODE_TYPE}`);
  return described;
}

/**
 * A stand-in, since no recording holds a value input a link feeds on a built-in: a `TensorToAudio` placed as `tensortoaudio`, its
 * ports and each one's mark as the runtime described its node type, each value input reading its default.
 */
function standInNodeWithAWiredConfigInput(): MockGraphNode {
  const described = recordedTensorToAudioDescribed();
  const portOf = (port: NodeTypeDescription["outputs"][number]): MockGraphPort => {
    const family = mockFamilyOfThePort(port);
    return { name: port.name, family, stream_facts: null, values_checked: family === "records" ? false : null, pin: exactPinOfTheDeclaredPort(port), value_read: null };
  };
  const inputDefaults = Object.fromEntries(described.inputs.flatMap((input) => (input.default_value === undefined || input.default_value === null || !isAJsonValue(input.default_value) ? [] : [[input.name, input.default_value] as const])));
  return {
    name: "tensortoaudio",
    type: TENSOR_TO_AUDIO_NODE_TYPE,
    kind: "process",
    state: "Running",
    config: {},
    pins: {},
    input_defaults: inputDefaults,
    input_ports: described.inputs.map((input) => ({
      ...portOf(input),
      value_read: input.name in inputDefaults ? { value: inputDefaults[input.name] ?? null, comes_from: "default" } : null,
      ...(input.takes_a_wire === undefined ? {} : { takes_a_wire: input.takes_a_wire }),
    })),
    output_ports: described.outputs.map(portOf),
    studio: { ...NODE_STUDIO_FIELDS_NONE_SET },
  };
}

/** The every-pin-kind sample's graph with the stand-in `tensortoaudio` beside it, `beat.count`, an Integer, linked into its `sample_rate`. */
export function mockEveryPinKindGraphWithAStandInWiredConfigInput(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, standInNodeWithAWiredConfigInput()],
    links: [...graph.links, { id: "Lmockstandinwiredconfiginput01", source_node: "beat", source_port: "count", target_node: "tensortoaudio", target_port: "sample_rate", state: "wired" }],
  };
}

/** The node type of `AlphaOverCompositor`, whose `layers` pin group follows its wires. */
const ALPHA_OVER_COMPOSITOR_NODE_TYPE = "tatolab.compositor.alpha_over_compositor:AlphaOverCompositor";

/**
 * A stand-in, since no recording holds a node of a pin group: an `AlphaOverCompositor` placed as `compositor`, its ports as the
 * runtime described its node type, its `layers` holding two elements, with the count input named after the group, which the
 * runtime declares beside every group and the recording predates, holding 2 and taking no wire. `testpattern.video` and `glow.result` are wired
 * into the two elements' pictures by `mockEveryPinKindGraphWithAStandInCompositor`, and the second element's `x` and `y` hold
 * saved values.
 */
function standInCompositor(): MockGraphNode {
  const described = MOCK_RECORDED_NODE_TYPES.every_pin_kind.described.node_types.find((nodeType) => nodeType.node_type === ALPHA_OVER_COMPOSITOR_NODE_TYPE);
  if (described === undefined || "not_described_because" in described) throw new MockRecordingUnreadable(`the recording every-pin-kind-describe-node-types-result describes no ${ALPHA_OVER_COMPOSITOR_NODE_TYPE}`);
  const layers = described.pin_groups?.find((group) => group.name === "layers");
  if (layers === undefined) throw new MockRecordingUnreadable(`the recorded ${ALPHA_OVER_COMPOSITOR_NODE_TYPE} declares no layers`);
  const saved: Record<string, JsonValue> = { layers: 2, "layers.1.x": 64, "layers.1.y": 796 };
  const anIntegerOfTheGroup = layers.inputs.find((port) => port.name === "x");
  if (anIntegerOfTheGroup === undefined) throw new MockRecordingUnreadable(`the recorded ${ALPHA_OVER_COMPOSITOR_NODE_TYPE} declares no x in its layers`);
  const countInput: NodeTypeDescription["inputs"][number] = { ...anIntegerOfTheGroup, name: "layers", documentation: "How many layers it composites.", default_value: null, takes_a_wire: false };
  const inputOf = (port: NodeTypeDescription["inputs"][number], name: string, slot: NonNullable<MockGraphPort["pin_group_slot"]> | null): MockGraphPort => {
    const family = mockFamilyOfThePort(port);
    const defaultValue = port.default_value !== undefined && port.default_value !== null && isAJsonValue(port.default_value) ? port.default_value : null;
    const savedValue = saved[name];
    return {
      name,
      family,
      stream_facts: null,
      values_checked: family === "records" ? false : null,
      pin: exactPinOfTheDeclaredPort(port),
      value_read: savedValue !== undefined ? { value: savedValue, comes_from: "saved" } : defaultValue === null ? null : { value: defaultValue, comes_from: "default" },
      ...(port.annotations === undefined ? {} : { annotations: port.annotations }),
      ...(port.takes_a_wire === undefined ? {} : { takes_a_wire: port.takes_a_wire }),
      ...(slot === null ? {} : { pin_group_slot: slot }),
    };
  };
  const slotInputs = [0, 1].flatMap((slot) => layers.inputs.map((port) => inputOf(port, `layers.${slot}.${port.name}`, { group: "layers", slot, pin: port.name })));
  return {
    name: "compositor",
    type: ALPHA_OVER_COMPOSITOR_NODE_TYPE,
    kind: "process",
    state: "Running",
    config: {},
    pins: saved,
    input_defaults: {},
    input_ports: [...described.inputs.map((port) => inputOf(port, port.name, null)), { ...inputOf(countInput, "layers", null), counts_the_pin_group: "layers" }, ...slotInputs],
    output_ports: described.outputs.map((port) => ({ name: port.name, family: mockFamilyOfThePort(port), stream_facts: null, values_checked: null, pin: exactPinOfTheDeclaredPort(port), value_read: null })),
    studio: { ...NODE_STUDIO_FIELDS_NONE_SET },
  };
}

/** The every-pin-kind sample's graph with the stand-in `compositor` beside it, `testpattern.video` and `glow.result` wired into its first two layers. */
export function mockEveryPinKindGraphWithAStandInCompositor(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, standInCompositor()],
    links: [
      ...graph.links,
      { id: "Lmockstandincompositorlayer0", source_node: "testpattern", source_port: "video", target_node: "compositor", target_port: "layers.0.picture", state: "wired" },
      { id: "Lmockstandincompositorlayer1", source_node: "glow", source_port: "result", target_node: "compositor", target_port: "layers.1.picture", state: "wired" },
    ],
  };
}

/** The camera-halftone example's `HalftoneCompute`, as its code names it. */
const HALFTONE_COMPUTE_NODE_TYPE = "nodes.halftone_compute:HalftoneCompute";

/** The defaults the camera-halftone example's `HalftoneCompute` gives its value inputs. */
const HALFTONE_COMPUTE_DEFAULTS = { cell_size: 8, dot_boost: 1.3, background_level: 0.0627 } as const;

/**
 * A stand-in for how the runtime describes the camera-halftone example's `HalftoneCompute`, since no recording holds it: its
 * ports, ranges, defaults, descriptions and labels as `nodes/halftone_compute.py` declares them.
 */
export function standInHalftoneComputeDescribed(): NodeTypeDescription {
  const valueInput = (name: keyof typeof HALFTONE_COMPUTE_DEFAULTS, type: "integer" | "float", minimum: number, maximum: number, documentation: string, label?: string) => ({
    name,
    documentation,
    ...(label === undefined ? {} : { label }),
    pin_type: { kind: "is" as const, pin_type: { type } },
    flow: "value" as const,
    mode: "wire_or_value" as const,
    takes_a_wire: true,
    default_value: HALFTONE_COMPUTE_DEFAULTS[name],
    lifetime: "kept" as const,
    value_json_schema: { type: type === "integer" ? "integer" : "number", minimum, maximum },
  });
  return {
    node_type: HALFTONE_COMPUTE_NODE_TYPE,
    source: "project",
    described_from: "interpreter",
    documentation: "Screens each camera frame into halftone dots with a compute kernel",
    category: "Every pin kind",
    category_from: "declaration",
    kind: "process",
    declared_at: { path: "nodes/halftone_compute.py", line: 127 },
    inputs: [
      valueInput("cell_size", "integer", 2, 64, "Pixels across one dot cell; bigger is a coarser screen."),
      valueInput("dot_boost", "float", 0.01, 4.0, "How far a dot's ink is lifted above the colour it sampled.", "Ink lift"),
      valueInput("background_level", "float", 0.0, 1.0, "The grey the paper is, from 0.0 (black) to 1.0 (white)."),
      { name: "camera_frame_from_upstream", documentation: "Frames from the camera", label: "Camera", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream", mode: "wire_only", takes_a_wire: true, lifetime: "kept" },
    ],
    outputs: [{ name: "halftone_frame_to_downstream", documentation: "The same frames screened into halftone dots by the kernel", label: "Halftone", pin_type: { kind: "is", pin_type: { type: "texture" } }, flow: "stream" }],
  };
}

/**
 * A stand-in, since no recording holds a node whose pins have long names: the camera-halftone example's `HalftoneCompute`, placed
 * as `halftone`, its ports named as that example's code names them, each value input reading its default.
 */
function standInHalftoneCompute(): MockGraphNode {
  const valueInput = (name: string, type: "integer" | "float", value: number): MockGraphPort => ({
    name,
    family: null,
    stream_facts: null,
    values_checked: null,
    pin: { pin_type: { type }, flow: "value" },
    value_read: { value, comes_from: "default" },
    takes_a_wire: true,
  });
  const texture: StreamGraphPortPin = { pin_type: { type: "texture" }, flow: "stream" };
  return {
    name: "halftone",
    type: HALFTONE_COMPUTE_NODE_TYPE,
    kind: "process",
    state: "Running",
    config: {},
    pins: {},
    input_defaults: { ...HALFTONE_COMPUTE_DEFAULTS },
    input_ports: [
      valueInput("cell_size", "integer", HALFTONE_COMPUTE_DEFAULTS.cell_size),
      valueInput("dot_boost", "float", HALFTONE_COMPUTE_DEFAULTS.dot_boost),
      valueInput("background_level", "float", HALFTONE_COMPUTE_DEFAULTS.background_level),
      { name: "camera_frame_from_upstream", family: "image", stream_facts: null, values_checked: null, pin: texture, value_read: null, takes_a_wire: true },
    ],
    output_ports: [{ name: "halftone_frame_to_downstream", family: "image", stream_facts: null, values_checked: null, pin: texture, value_read: null }],
    studio: { ...NODE_STUDIO_FIELDS_NONE_SET },
  };
}

/** The every-pin-kind sample's graph with the stand-in `halftone` beside it, `testpattern.video` linked into its `camera_frame_from_upstream`. */
export function mockEveryPinKindGraphWithAStandInHalftone(): MockStreamGraph {
  const graph = mockRecordedGraphOfTheEveryPinKindSample();
  return {
    ...graph,
    nodes: [...graph.nodes, standInHalftoneCompute()],
    links: [...graph.links, { id: "Lmockstandinhalftonecamera01", source_node: "testpattern", source_port: "video", target_node: "halftone", target_port: "camera_frame_from_upstream", state: "wired" }],
  };
}
