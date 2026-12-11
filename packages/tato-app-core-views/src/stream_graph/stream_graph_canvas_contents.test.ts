import { expect, test } from "vitest";
import type { NodeTypeDescription, StreamCondition, StreamGraph, StreamGraphNode, StreamGraphPortPin } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph, type GraphNodeFields } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { streamGraphCanvasContents } from "./stream_graph_canvas_contents";

function graphNode(name: string, inputs: string[], outputs: string[], fields: GraphNodeFields = {}): StreamGraphNode {
  return aGraphNode(name, {
    id: name.toUpperCase(),
    type: `nodes.${name}:Effect`,
    kind: "process",
    inputs: inputs.map((port) => aGraphPort(port)),
    outputs: outputs.map((port) => aGraphPort(port)),
    ...fields,
    components: { state: "Running", ...fields.components },
  });
}

/** No node type described. */
const NONE_DESCRIBED: ReadonlyMap<string, NodeTypeDescription> = new Map();

const GRAPH: StreamGraph = aStreamGraph(
  [
    graphNode("camera", [], [], {
      outputs: [
        aGraphPort("video", {
          stream_facts: { type: "texture", frame_rate: { numerator: 30000, denominator: 1001 }, content_light_level: null, mastering_display_colour_volume: null },
          pin_type: { type: "texture" },
          flow: "stream",
        }),
      ],
    }),
    graphNode("invert", ["video_in"], ["video_out"]),
  ],
  [aGraphLink("L1", ["camera", "video"], ["invert", "video_in"]), aGraphLink("L2", ["invert", "video_out"], ["display", "video"], "pending"), aGraphLink("L3", ["camera", "video"], ["display", "video"], "disconnected")],
);

test("each_node_is_a_card_keyed_by_its_name_with_its_ports_as_pins_of_their_types_and_an_input_shows_the_facts_its_one_link_carries", () => {
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED).nodes).toEqual([
    { node_id: "camera", title: "camera", type_name: "Effect", node_type: "nodes.camera:Effect", description: null, condition: { look: "healthy" }, inputs: [], outputs: [{ name: "video", member: null, bundle: null, pin: { pin_type: { type: "texture" }, flow: "stream" }, description: null, annotations: {}, label: null, stream_facts_words: ["29.97 fps"], value_address: null, takes_a_wire: true, wire: null, link: null, slot: null }], saved_position: null, frame_id: null, is_collapsed: false, subgraph: null, kind: { look: "process" } },
    {
      node_id: "invert",
      title: "invert",
      type_name: "Effect",
      node_type: "nodes.invert:Effect",
      description: null,
      condition: { look: "healthy" },
      inputs: [{ name: "video_in", member: null, bundle: null, pin: null, description: null, annotations: {}, label: null, stream_facts_words: ["29.97 fps"], value_address: null, takes_a_wire: true, wire: null, link: null, slot: null }],
      outputs: [{ name: "video_out", member: null, bundle: null, pin: null, description: null, annotations: {}, label: null, stream_facts_words: [], value_address: null, takes_a_wire: true, wire: null, link: null, slot: null }],
      saved_position: null,
      frame_id: null,
      is_collapsed: false,
      subgraph: null,
      kind: { look: "process" },
    },
  ]);
});

test("each_link_is_drawn_by_its_state_and_described_in_words", () => {
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED).links.map((link) => [link.link_id, link.look, link.description])).toEqual([
    ["L1", "carrying", "camera.video → invert.video_in, wired"],
    ["L2", "waiting", "invert.video_out → display.video, waiting to be wired"],
    ["L3", "ending", "camera.video → display.video, disconnected"],
  ]);
});

test("a_running_node_whose_process_keeps_raising_is_a_failed_card_carrying_what_it_raised_word_for_word", () => {
  const raisedBecause = "process() raised RuntimeError: broke on purpose (nodes/invert.py, line 29)";
  const graph: StreamGraph = {
    ...GRAPH,
    nodes: [
      graphNode("invert", ["video_in"], ["video_out"], { components: { state: "Running", process_raising_because: raisedBecause } }),
      graphNode("camera", [], ["video"], { components: { state: "Running" } }),
    ],
    links: [],
  };

  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED).nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["invert", { look: "failed", failed_because: `Its code keeps raising an error. ${raisedBecause}` }],
    ["camera", { look: "healthy" }],
  ]);
});

test("a_running_node_not_ready_is_a_not_ready_card_carrying_why_word_for_word_unless_its_process_keeps_raising", () => {
  const notReadyBecause = "ImageFile names no image asset. To fix: set its `asset` config to the UUID of a PNG or JPEG imported into the project";
  const raisedBecause = "process() raised RuntimeError: broke on purpose (nodes/invert.py, line 29)";
  const graph: StreamGraph = {
    ...GRAPH,
    nodes: [
      graphNode("poster", [], ["image"], { components: { state: "Running", not_ready_because: notReadyBecause } }),
      graphNode("invert", ["video_in"], ["video_out"], { components: { state: "Running", not_ready_because: notReadyBecause, process_raising_because: raisedBecause } }),
      graphNode("camera", [], ["video"], { components: { state: "Running" } }),
    ],
    links: [],
  };

  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED).nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["poster", { look: "not_ready", not_ready_because: notReadyBecause }],
    ["invert", { look: "failed", failed_because: `Its code keeps raising an error. ${raisedBecause}` }],
    ["camera", { look: "healthy" }],
  ]);
});

test("a_node_in_error_is_a_failed_card_carrying_why_word_for_word_and_a_restarting_node_a_restarting_card", () => {
  const failedBecause = "start() raised: RuntimeError: no Rive file at ./missing.riv";
  const graph: StreamGraph = {
    ...GRAPH,
    nodes: [
      graphNode("rivesource", [], ["video"], { components: { state: "Error", failed_because: failedBecause } }),
      graphNode("browsersource", [], ["video"], { components: { state: "Error" } }),
      graphNode("camera", [], ["video"], { components: { state: "Restarting" } }),
      graphNode("invert", ["video_in"], ["video_out"], { components: { state: "Pending" } }),
    ],
    links: [],
  };

  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED).nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["rivesource", { look: "failed", failed_because: failedBecause }],
    ["browsersource", { look: "failed", failed_because: null }],
    ["camera", { look: "restarting" }],
    ["invert", { look: "healthy" }],
  ]);
});

test("a_node_left_somewhere_draws_there_in_the_frame_of_its_group_and_the_graphs_groups_and_notes_are_drawn_too", () => {
  const groupId = "2c6a1f7e-93b4-4d0a-8e15-b6f0c3a9d421";
  const graph: StreamGraph = {
    ...GRAPH,
    nodes: [
      graphNode("camera", [], ["video"], { studio: { contract: 1, position: [40, -12], group: groupId } }),
      graphNode("invert", ["video_in"], ["video_out"], { studio: { contract: 1, group: "9a9a9a9a-0000-4000-8000-000000000000" } }),
    ],
    groups: [{ id: groupId, title: "Inputs", colour: "#3b82f6" }],
    studio: { contract: 1, notes: [{ id: "n1", text: "Tune here", position: [300, 80], size: [220, 90] }] },
  };

  const contents = streamGraphCanvasContents(graph, NONE_DESCRIBED);

  expect(contents.nodes.map((node) => [node.node_id, node.saved_position, node.frame_id])).toEqual([
    ["camera", { x: 40, y: -12 }, groupId],
    ["invert", null, null],
  ]);
  expect(contents.frames).toEqual([{ frame_id: groupId, title: "Inputs", description: null, colour: "#3b82f6" }]);
  expect(contents.notes).toEqual([{ note_id: "n1", text: "Tune here", position: { x: 300, y: 80 }, size: { width: 220, height: 90 } }]);
});

test("a card and its pins carry their node type's descriptions, and a blank one is none", () => {
  const invertDescribed: NodeTypeDescription = {
    node_type: "nodes.invert:Effect",
    described_from: "interpreter",
    documentation: "Inverts each frame's colours.",
    inputs: [{ name: "video_in", documentation: "The frames to invert.", mode: "wire_only" }],
    outputs: [{ name: "video_out", documentation: "  " }],
    source: "project",
  };
  const describedByType = new Map([[invertDescribed.node_type, invertDescribed]]);
  const invert = streamGraphCanvasContents(GRAPH, describedByType).nodes.find((node) => node.node_id === "invert");
  expect(invert?.description).toBe("Inverts each frame's colours.");
  expect(invert?.inputs.map((pin) => pin.description)).toEqual(["The frames to invert."]);
  expect(invert?.outputs.map((pin) => pin.description)).toEqual([null]);
  expect(streamGraphCanvasContents(GRAPH, describedByType).nodes.find((node) => node.node_id === "camera")?.description).toBeNull();
});

test("a pin carries the label the graph serves on its port, else the one its node type describes, and none where neither labels it", () => {
  const graph = aStreamGraph([
    graphNode("lens", [], [], {
      inputs: [aGraphPort("camera_frame_from_upstream", { label: "Camera" }), aGraphPort("dot_boost"), aGraphPort("cell_size")],
      outputs: [aGraphPort("halftone_frame_to_downstream")],
    }),
  ], []);
  const lensDescribed: NodeTypeDescription = {
    node_type: "nodes.lens:Effect",
    described_from: "interpreter",
    documentation: "",
    inputs: [
      { name: "camera_frame_from_upstream", documentation: "", label: "Picture", mode: "wire_only" },
      { name: "dot_boost", documentation: "", label: "Ink lift", mode: "wire_or_value" },
      { name: "cell_size", documentation: "", mode: "wire_or_value" },
    ],
    outputs: [{ name: "halftone_frame_to_downstream", documentation: "", label: "Halftone" }],
    source: "project",
  };
  const lens = streamGraphCanvasContents(graph, new Map([[lensDescribed.node_type, lensDescribed]])).nodes.find((node) => node.node_id === "lens");
  expect(lens?.inputs.map((pin) => pin.label)).toEqual(["Camera", "Ink lift", null]);
  expect(lens?.outputs.map((pin) => pin.label)).toEqual(["Halftone"]);
});

test("a_subgraph_card_carries_its_kind_and_a_generated_one_names_its_generator_beside_its_title", () => {
  const holding = (name: string, type: string): StreamGraphNode => graphNode(name, [], [], { type, kind: "fragment", fragment: { nodes: [], links: [], groups: [] } });
  const cards = streamGraphCanvasContents(
    { ...GRAPH, links: [], nodes: [holding("look", "tatolab.project:StreamFragment"), holding("levels", "generators.looks:mic_levels")] },
    NONE_DESCRIBED,
  ).nodes;
  expect(cards.map((card) => [card.node_id, card.subgraph, card.kind, card.type_name])).toEqual([
    ["look", "placed_stream", { look: "placed_stream" }, null],
    ["levels", "generated", { look: "subgraph" }, "mic_levels"],
  ]);
});

test("a_card_carries_how_its_nodes_code_runs_with_a_functions_language_and_an_unknown_kind_where_the_runtime_names_none", () => {
  const cards = streamGraphCanvasContents(
    {
      ...GRAPH,
      links: [],
      nodes: [
        graphNode("camera", [], [], { kind: "process" }),
        graphNode("blur", [], [], { kind: "shader" }),
        graphNode("spin", [], [], { kind: "function", language: "python" }),
        graphNode("beats", [], [], { kind: "function", language: "rust" }),
        graphNode("halftone", [], [], { kind: null }),
      ],
    },
    NONE_DESCRIBED,
  ).nodes;
  expect(cards.map((card) => [card.node_id, card.kind])).toEqual([
    ["camera", { look: "process" }],
    ["blur", { look: "shader" }],
    ["spin", { look: "function", language: "python" }],
    ["beats", { look: "function", language: "rust" }],
    ["halftone", { look: "unknown" }],
  ]);
});

test("a_node_a_new_reading_leaves_as_it_was_is_drawn_by_the_object_the_reading_before_drew_it_with_and_a_changed_node_by_a_new_one", () => {
  const before = streamGraphCanvasContents(GRAPH, NONE_DESCRIBED);
  const reread = streamGraphCanvasContents(structuredClone(GRAPH), NONE_DESCRIBED, before);
  expect(reread.nodes).toHaveLength(2);
  reread.nodes.forEach((node, index) => expect(node).toBe(before.nodes[index]));

  const invertFailed = streamGraphCanvasContents({ ...GRAPH, nodes: GRAPH.nodes.map((node) => (node.name === "invert" ? { ...node, components: { ...node.components, state: "Error", failed_because: "it fell over" } } : node)) }, NONE_DESCRIBED, reread);
  expect(invertFailed.nodes[0]).toBe(before.nodes[0]);
  expect(invertFailed.nodes[1]).not.toBe(before.nodes[1]);
  expect(invertFailed.nodes[1]?.condition).toEqual({ look: "failed", failed_because: "it fell over" });
});

test("an_input_that_holds_a_value_is_addressed_by_its_nodes_id_at_the_level_drawn_and_a_new_value_draws_its_card_by_the_same_object", () => {
  const withGain = (gain: number): StreamGraph => ({
    ...GRAPH,
    nodes: GRAPH.nodes.map((node) =>
      node.name === "invert"
        ? { ...node, ports: { ...node.ports, inputs: [...node.ports.inputs, aGraphPort("gain", { pin_type: { type: "float" }, flow: "value", value: gain, value_comes_from: "saved" })] } }
        : node,
    ),
  });
  const level = { project_folder: "/projects/demo", stream_asset: "stream-asset", level: ["SUB"] };
  const before = streamGraphCanvasContents(withGain(0.5), NONE_DESCRIBED, null, level);
  const invert = before.nodes.find((node) => node.node_id === "invert");
  expect(invert?.inputs.map((input) => [input.name, input.value_address])).toEqual([
    ["video_in", null],
    ["gain", { graph: level, node_id: "INVERT", input: "gain", member: null }],
  ]);
  expect(streamGraphCanvasContents(withGain(0.75), NONE_DESCRIBED, before, { ...level }).nodes.find((node) => node.node_id === "invert")).toBe(invert);
  expect(streamGraphCanvasContents(withGain(0.5), NONE_DESCRIBED).nodes.find((node) => node.node_id === "invert")?.inputs.map((input) => input.value_address)).toEqual([null, null]);
  const linked: StreamGraph = {
    ...GRAPH,
    nodes: GRAPH.nodes.map((node) => (node.name === "invert" ? { ...node, ports: { ...node.ports, inputs: node.ports.inputs.map((port) => ({ ...port, value_comes_from: "wire" as const })) } } : node)),
  };
  expect(streamGraphCanvasContents(linked, NONE_DESCRIBED, null, level).nodes.find((node) => node.node_id === "invert")?.inputs.map((input) => input.value_address)).toEqual([null]);
});

test("a_cards_inputs_are_its_ports_and_then_each_input_of_a_node_type_not_yet_typed_addressed_where_its_value_is_kept", () => {
  const described: NodeTypeDescription = {
    node_type: "nodes.invert:Effect",
    described_from: "interpreter",
    documentation: "",
    source: "project",
    inputs: [
      { name: "video_in", documentation: "", mode: "wire_only" },
      { name: "gain", documentation: "", pin_type: { kind: "is", pin_type: { type: "float" } }, flow: "value", mode: "wire_or_value" },
      { name: "width", documentation: "Canvas width.", mode: "wire_or_value", takes_a_wire: false, default_value: 1280 },
    ],
    outputs: [],
  };
  const withGain: StreamGraph = {
    ...GRAPH,
    nodes: GRAPH.nodes.map((node) =>
      node.name === "invert" ? { ...node, ports: { ...node.ports, inputs: [...node.ports.inputs, aGraphPort("gain", { pin_type: { type: "float" }, flow: "value", value: 1, value_comes_from: "default" })] } } : node,
    ),
  };
  const level = { project_folder: "/projects/demo", stream_asset: "stream-asset", level: [] };
  const invert = streamGraphCanvasContents(withGain, new Map([[described.node_type, described]]), null, level).nodes.find((node) => node.node_id === "invert");
  expect(invert?.inputs.map((input) => [input.name, input.pin, input.description, input.value_address?.input ?? null])).toEqual([
    ["video_in", null, null, null],
    ["gain", { pin_type: { type: "float" }, flow: "value" }, null, "gain"],
    ["width", null, "Canvas width.", "width"],
  ]);
});

test("each_input_takes_a_wire_as_the_graph_marks_it_else_as_its_node_type_does_and_a_config_input_a_link_feeds_holds_no_value_and_reads_its_wire", () => {
  const described: NodeTypeDescription = {
    node_type: "nodes.gateway:Gateway",
    described_from: "interpreter",
    documentation: "",
    source: "project",
    inputs: [
      { name: "relay", documentation: "", pin_type: { kind: "is", pin_type: { type: "string" } }, flow: "value", mode: "wire_or_value", takes_a_wire: true },
      { name: "token", documentation: "", pin_type: { kind: "is", pin_type: { type: "string" } }, flow: "value", mode: "wire_or_value", takes_a_wire: true },
      { name: "gain", documentation: "", pin_type: { kind: "is", pin_type: { type: "float" } }, flow: "value", mode: "wire_or_value", takes_a_wire: false },
      { name: "level", documentation: "", pin_type: { kind: "is", pin_type: { type: "float" } }, flow: "value", mode: "wire_or_value", takes_a_wire: false },
      { name: "width", documentation: "", mode: "wire_or_value", takes_a_wire: false },
    ],
    outputs: [],
  };
  const stringValue = { pin_type: { type: "string" }, flow: "value" } as const;
  const graph = aStreamGraph(
    [
      graphNode("variable", [], [], { outputs: [aGraphPort("value", stringValue)] }),
      graphNode("gateway", [], [], {
        type: described.node_type,
        inputs: [
          aGraphPort("relay", { ...stringValue, value_comes_from: "wire", takes_a_wire: true }),
          aGraphPort("token", { ...stringValue, value: "", value_comes_from: "default", takes_a_wire: false }),
          aGraphPort("gain", { pin_type: { type: "float" }, flow: "value", value: 1, value_comes_from: "default", takes_a_wire: false }),
          aGraphPort("level", { pin_type: { type: "float" }, flow: "value", value: 0, value_comes_from: "default" }),
          aGraphPort("video_in", { pin_type: { type: "texture" }, flow: "stream" }),
        ],
      }),
    ],
    [aGraphLink("Lrelay", ["variable", "value"], ["gateway", "relay"])],
  );
  const level = { project_folder: "/projects/demo", stream_asset: "stream-asset", level: [] };
  const contents = streamGraphCanvasContents(graph, new Map([[described.node_type, described]]), null, level, null, { stream: "main", graph: level });
  expect(contents.nodes.find((node) => node.node_id === "gateway")?.inputs.map((input) => [input.name, input.takes_a_wire, input.value_address?.input ?? null, input.wire?.wiring.kind ?? null])).toEqual([
    ["relay", true, null, "wired"],
    ["token", false, "token", null],
    ["gain", false, "gain", null],
    ["level", false, "level", null],
    ["video_in", true, null, "unwired"],
    ["width", false, "width", null],
  ]);
  expect(contents.nodes.find((node) => node.node_id === "variable")?.outputs.map((output) => [output.name, output.takes_a_wire])).toEqual([["value", true]]);
});

test("a_view_nodes_settings_which_the_graph_serves_first_among_its_inputs_take_no_wire_and_hold_a_value_though_no_description_describes_its_type", () => {
  const graph = aStreamGraph(
    [
      graphNode("pictureandfader", [], [], {
        type: "Pulse Stage:picture_and_fader",
        inputs: [
          aGraphPort("picture_fit", { pin_type: { type: "menu", option_names: ["contain", "cover"] }, flow: "value", value: "contain", value_comes_from: "default", takes_a_wire: false }),
          aGraphPort("picture", { pin_type: { type: "texture" }, flow: "stream" }),
        ],
      }),
    ],
    [],
  );
  const level = { project_folder: "/projects/demo", stream_asset: "stream-asset", level: [] };
  const contents = streamGraphCanvasContents(graph, NONE_DESCRIBED, null, level, null, { stream: "main", graph: level });
  expect(contents.nodes[0]?.inputs.map((input) => [input.name, input.takes_a_wire, input.value_address?.input ?? null, input.wire?.wiring.kind ?? null])).toEqual([
    ["picture_fit", false, "picture_fit", null],
    ["picture", true, null, "unwired"],
  ]);
});

test("each_diagnostic_shows_on_what_it_names", () => {
  const graphWithADisplay: StreamGraph = { ...GRAPH, nodes: [...GRAPH.nodes, graphNode("display", ["video"], [])] };
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "link_refused", place: { on: "link", from_node: "camera", from_port: "video", to_node: "invert", to_port: "video_in" }, words: "the ports take different frames", recovery: "fix_the_link" },
      { kind: "node_type_not_described", place: { on: "node", node_id: "INVERT", node_name: "invert" }, words: "invert's code describes no node type", recovery: "fix_the_code" },
      { kind: "computed_value_not_yet_built", place: { on: "node", node_id: "DISPLAY", node_name: "display" }, words: "its first value is still building", recovery: "wait_for_the_node" },
    ],
  };
  const contents = streamGraphCanvasContents(graphWithADisplay, NONE_DESCRIBED, null, null, condition);
  expect(contents.nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["camera", { look: "healthy" }],
    ["invert", { look: "failed", failed_because: "Its node type is not in the project's code. invert's code describes no node type" }],
    ["display", { look: "not_ready", not_ready_because: "A value it computes is still building. its first value is still building" }],
  ]);
  expect(contents.links.map((link) => [link.link_id, link.look, link.description])).toEqual([
    ["L1", "failed", "camera.video → invert.video_in: Refused when the graph was checked. It is never wired.\nDetails: the ports take different frames"],
    ["L2", "waiting", "invert.video_out → display.video, waiting to be wired"],
    ["L3", "ending", "camera.video → display.video, disconnected"],
  ]);
});

test("an_input_that_takes_a_wire_reads_it_where_wires_are_read_through_the_port_viewer_of_the_output_wired_in_and_one_with_none_says_so", () => {
  const level = { project_folder: "/projects/demo", stream_asset: "STREAM-ASSET", level: [] };
  const wiresAt = { stream: "main-a1b2c3", graph: level };
  const graph = aStreamGraph([...GRAPH.nodes, graphNode("mixer", ["video_a", "video_b"], [])], GRAPH.links);
  const inputsOf = (contents: ReturnType<typeof streamGraphCanvasContents>, nodeName: string) => contents.nodes.find((node) => node.node_id === nodeName)?.inputs.map((input) => [input.name, input.wire]);
  const read = streamGraphCanvasContents(graph, NONE_DESCRIBED, null, level, null, wiresAt);
  expect(inputsOf(read, "invert")).toEqual([
    ["video_in", { into: { graph: level, node_id: "INVERT", input: "video_in", member: null }, wiring: { kind: "wired", target: { stream: "main-a1b2c3", node_id: "CAMERA", port: "video" }, wired_from_words: "camera › video" } }],
  ]);
  expect(inputsOf(read, "mixer")?.[0]).toEqual(["video_a", { into: { graph: level, node_id: "MIXER", input: "video_a", member: null }, wiring: { kind: "unwired", because: "Nothing is wired into video_a." } }]);
  expect(inputsOf(streamGraphCanvasContents(graph, NONE_DESCRIBED, null, level), "invert")).toEqual([["video_in", null]]);
});

test("a_link_the_runtime_marks_free_or_warns_of_carries_its_marks_on_the_input_it_feeds_and_a_warned_link_says_why_in_the_words_the_runtime_gave", () => {
  const meaningsDiffer = { warning: "meanings_differ", output_meaning: "seconds", input_meaning: "frames", words: "the output carries `seconds` and the input takes `frames`" } as const;
  const graph = aStreamGraph(
    [
      graphNode("clock", [], [], { outputs: [aGraphPort("elapsed", { pin_type: { type: "float" }, flow: "value" }), aGraphPort("beat", { pin_type: { type: "integer" }, flow: "value" })] }),
      graphNode("counter", [], [], { inputs: [aGraphPort("count", { pin_type: { type: "integer" }, flow: "value" }), aGraphPort("level", { pin_type: { type: "float" }, flow: "value" }), aGraphPort("rate", { pin_type: { type: "float" }, flow: "value" })] }),
    ],
    [
      { ...aGraphLink("Lwarned", ["clock", "elapsed"], ["counter", "count"]), free_conversion: true, warnings: [meaningsDiffer] },
      { ...aGraphLink("Lfree", ["clock", "beat"], ["counter", "level"]), free_conversion: true },
    ],
  );
  const contents = streamGraphCanvasContents(graph, NONE_DESCRIBED);
  expect(contents.nodes.find((node) => node.node_id === "counter")?.inputs.map((input) => [input.name, input.link])).toEqual([
    ["count", { converts_for_free_from: { pin_type: { type: "float" }, flow: "value" }, warnings: [meaningsDiffer] }],
    ["level", { converts_for_free_from: { pin_type: { type: "integer" }, flow: "value" }, warnings: [] }],
    ["rate", null],
  ]);
  expect(contents.links.map((link) => [link.link_id, link.warning_words, link.description])).toEqual([
    ["Lwarned", ["the output carries `seconds` and the input takes `frames`"], "clock.elapsed → counter.count, wired\nthe output carries `seconds` and the input takes `frames`"],
    ["Lfree", [], "clock.beat → counter.level, wired"],
  ]);
});

test("a_convert_node_the_runtime_inserted_on_a_link_is_an_ordinary_card_collapsed_where_the_runtime_placed_it_between_the_two_nodes_it_joins", () => {
  const graph = aStreamGraph(
    [
      graphNode("camera", [], [], { outputs: [aGraphPort("video", { pin_type: { type: "texture" }, flow: "stream" })] }),
      graphNode("texturetotensor", [], [], {
        type: "tatolab.stream:TextureToTensor",
        studio: { position: [100, 50], collapsed: true },
        inputs: [aGraphPort("image", { pin_type: { type: "texture" }, flow: "stream" })],
        outputs: [aGraphPort("array", { pin_type: { type: "tensor" }, flow: "stream" })],
      }),
      graphNode("model", [], [], { inputs: [aGraphPort("tensor", { pin_type: { type: "tensor" }, flow: "stream" })] }),
    ],
    [aGraphLink("Limage", ["camera", "video"], ["texturetotensor", "image"]), aGraphLink("Larray", ["texturetotensor", "array"], ["model", "tensor"])],
  );
  const contents = streamGraphCanvasContents(graph, NONE_DESCRIBED);
  const convertCard = contents.nodes.find((node) => node.node_id === "texturetotensor");
  expect([convertCard?.title, convertCard?.type_name, convertCard?.is_collapsed, convertCard?.saved_position, convertCard?.kind]).toEqual(["Texture To Tensor", null, true, { x: 100, y: 50 }, { look: "process" }]);
  expect(contents.links.map((link) => [link.source_node_id, link.source_pin, link.target_node_id, link.target_pin])).toEqual([
    ["camera", "video", "texturetotensor", "image"],
    ["texturetotensor", "array", "model", "tensor"],
  ]);
});

test("a_bundle_pin_carries_a_row_for_each_member_each_input_member_set_at_its_own_address_unless_a_link_feeds_it_and_a_link_to_a_member_names_it", () => {
  const levelsType: StreamGraphPortPin["pin_type"] = { type: "bundle", members: [{ name: "left", member_type: { type: "float" } }, { name: "right", member_type: { type: "float" } }] };
  const graph = aStreamGraph(
    [
      graphNode("beat", [], [], { outputs: [aGraphPort("count", { pin_type: { type: "float" }, flow: "value" })] }),
      graphNode("mix", [], [], {
        inputs: [aGraphPort("levels", { pin_type: levelsType, flow: "value", member_values: [{ member: "left", value: 0.25, value_comes_from: "saved" }, { member: "right", value_comes_from: "wire" }] })],
        outputs: [aGraphPort("meters", { pin_type: levelsType, flow: "value" })],
        studio: { contract: 1, metadata: { open_bundles: { inputs: ["levels"], outputs: [] } } },
      }),
    ],
    [{ ...aGraphLink("L1", ["beat", "count"], ["mix", "levels"]), target: { node: "mix", port: "levels", member: "right" } }],
  );
  const level = { project_folder: "/projects/demo", stream_asset: "stream-asset", level: [] };
  const contents = streamGraphCanvasContents(graph, NONE_DESCRIBED, null, level);
  const mix = contents.nodes.find((node) => node.node_id === "mix");
  const levels = mix?.inputs[0];
  expect(levels?.bundle?.is_open).toBe(true);
  expect(levels?.value_address).toBeNull();
  expect(levels?.bundle?.members.map((member) => [member.name, member.member, member.pin, member.value_address])).toEqual([
    ["levels", "left", { pin_type: { type: "float" }, flow: "value" }, { graph: level, node_id: "MIX", input: "levels", member: "left" }],
    ["levels", "right", { pin_type: { type: "float" }, flow: "value" }, null],
  ]);
  expect(mix?.outputs[0]?.bundle).toEqual({ is_open: false, members: [expect.objectContaining({ name: "meters", member: "left" }), expect.objectContaining({ name: "meters", member: "right" })] });
  expect(contents.links.map((link) => [link.target_pin, link.target_member, link.source_member, link.description])).toEqual([["levels", "right", null, "beat.count → mix.levels.right, wired"]]);
});

test("a_pin_group_elements_pins_carry_their_element_and_an_input_named_after_a_group_is_its_count_input", () => {
  const slotPort = (group: string, slot: number, pin: string) => aGraphPort(`${group}.${slot}.${pin}`, { pin_group_slot: { group, slot, pin } });
  const compositor = graphNode("compositor", [], [], {
    inputs: [aGraphPort("bands"), aGraphPort("layers"), slotPort("layers", 0, "picture"), slotPort("layers", 0, "opacity"), slotPort("layers", 1, "picture"), aGraphPort("width")],
    outputs: [aGraphPort("composited"), aGraphPort("layers"), slotPort("bands", 0, "banded")],
  });
  const described: NodeTypeDescription = {
    node_type: "nodes.compositor:Effect",
    described_from: "interpreter",
    documentation: "",
    source: "project",
    inputs: [],
    outputs: [],
    pin_groups: [
      { name: "layers", documentation: "", inputs: [], outputs: [] },
      { name: "bands", documentation: "", inputs: [], outputs: [] },
    ],
  };
  const card = streamGraphCanvasContents(aStreamGraph([compositor], []), new Map([[described.node_type, described]])).nodes[0];

  expect(card?.inputs.map((pin) => [pin.name, pin.slot])).toEqual([
    ["bands", { kind: "count", group: "bands" }],
    ["layers", { kind: "count", group: "layers" }],
    ["layers.0.picture", { kind: "element", group: "layers", slot: 0, pin: "picture" }],
    ["layers.0.opacity", { kind: "element", group: "layers", slot: 0, pin: "opacity" }],
    ["layers.1.picture", { kind: "element", group: "layers", slot: 1, pin: "picture" }],
    ["width", null],
  ]);
  expect(card?.outputs.map((pin) => [pin.name, pin.slot])).toEqual([
    ["composited", null],
    ["layers", null],
    ["bands.0.banded", { kind: "element", group: "bands", slot: 0, pin: "banded" }],
  ]);
});

test("an_input_named_after_a_group_the_nodes_elements_belong_to_is_its_count_input_while_no_description_lists_the_groups", () => {
  const slotPort = (group: string, slot: number, pin: string) => aGraphPort(`${group}.${slot}.${pin}`, { pin_group_slot: { group, slot, pin } });
  const browser = graphNode("browser", [], [], {
    inputs: [aGraphPort("url"), aGraphPort("video_in"), aGraphPort("audio_in"), slotPort("video_in", 0, "video"), slotPort("audio_in", 0, "audio")],
    outputs: [aGraphPort("video")],
  });
  const card = streamGraphCanvasContents(aStreamGraph([browser], []), NONE_DESCRIBED).nodes[0];

  expect(card?.inputs.map((pin) => [pin.name, pin.slot])).toEqual([
    ["url", null],
    ["video_in", { kind: "count", group: "video_in" }],
    ["audio_in", { kind: "count", group: "audio_in" }],
    ["video_in.0.video", { kind: "element", group: "video_in", slot: 0, pin: "video" }],
    ["audio_in.0.audio", { kind: "element", group: "audio_in", slot: 0, pin: "audio" }],
  ]);
});

test("a_node_whose_computed_value_failed_to_build_is_a_failed_card_carrying_the_error_even_while_it_says_it_is_not_ready_and_one_still_building_its_first_value_a_not_ready_card", () => {
  const buildFailed = "the build of its computed value kernel failed: shader.wgsl:12: unknown identifier `colr`; the node runs on its previous value";
  const firstBuild = "its computed value kernel is building its first value; the node runs no frame until every computed value has one";
  const graph: StreamGraph = {
    ...GRAPH,
    nodes: [
      graphNode("tint", ["video_in"], ["video_out"], { components: { state: "Running", not_ready_because: "waiting for its first frame" } }),
      graphNode("blur", ["video_in"], ["video_out"]),
      graphNode("grade", ["video_in"], ["video_out"]),
    ],
    links: [],
  };
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "computed_value_build_failed", place: { on: "node", node_id: "TINT", node_name: "tint" }, words: buildFailed, recovery: "change_an_input_the_build_read" },
      { kind: "computed_value_not_yet_built", place: { on: "node", node_id: "BLUR", node_name: "blur" }, words: firstBuild, recovery: "wait_for_the_node" },
      { kind: "computed_value_not_yet_built", place: { on: "node", node_id: "GRADE", node_name: "grade" }, words: firstBuild, recovery: "wait_for_the_node" },
      { kind: "computed_value_build_panicked", place: { on: "node", node_id: "GRADE", node_name: "grade" }, words: "the build of its computed value lut panicked: index out of bounds", recovery: "fix_the_code" },
    ],
  };

  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED, null, null, condition).nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["tint", { look: "failed", failed_because: `A value it computes failed to build. ${buildFailed}` }],
    ["blur", { look: "not_ready", not_ready_because: `A value it computes is still building. ${firstBuild}` }],
    ["grade", { look: "failed", failed_because: "A value it computes crashed while building. the build of its computed value lut panicked: index out of bounds" }],
  ]);
  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED, null, null, { ...condition, health: "healthy", diagnostics: [] }).nodes.map((node) => node.condition)).toEqual([
    { look: "not_ready", not_ready_because: "waiting for its first frame" },
    { look: "healthy" },
    { look: "healthy" },
  ]);
});

test("a_link_whose_pin_types_no_longer_match_is_drawn_failed_saying_why_even_while_its_state_still_reads_wired_and_drawn_by_its_state_again_once_they_match", () => {
  const typesDiffer =
    "its input `video_in` reads nothing: the link into it is not wired: its output carries audio and its input reads texture, which do not connect: an audio frame is not a texture. To fix: change the input that chose the type back, or remove the link";
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [{ kind: "link_pin_types_differ", place: { on: "link", from_node: "camera", from_port: "video", to_node: "invert", to_port: "video_in" }, words: typesDiffer, recovery: "fix_the_link" }],
  };
  const graphWithTheLinkInError: StreamGraph = { ...GRAPH, links: GRAPH.links.map((link) => (link.id === "L1" ? { ...link, state: "error" } : link)) };

  expect(streamGraphCanvasContents(graphWithTheLinkInError, NONE_DESCRIBED, null, null, condition).links[0]).toMatchObject({ link_id: "L1", look: "failed", description: `camera.video → invert.video_in: Its ends' types no longer connect. It carries nothing.\nDetails: ${typesDiffer}` });
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED, null, null, condition).links[0]).toMatchObject({ link_id: "L1", look: "failed", description: `camera.video → invert.video_in: Its ends' types no longer connect. It carries nothing.\nDetails: ${typesDiffer}` });
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED, null, null, { ...condition, health: "healthy", diagnostics: [] }).links[0]).toMatchObject({ link_id: "L1", look: "carrying", description: "camera.video → invert.video_in, wired" });
});

test("a_link_named_by_a_diagnostic_that_warns_and_one_that_fails_is_drawn_by_the_failure", () => {
  const link = { on: "link", from_node: "camera", from_port: "video", to_node: "invert", to_port: "video_in" } as const;
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [
      { kind: "recorded_by_an_earlier_runtime", place: link, words: "an earlier runtime recorded it", recovery: "retry_the_load" },
      { kind: "link_pin_types_differ", place: link, words: "its output carries audio and its input reads texture", recovery: "fix_the_link" },
    ],
  };
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED, null, null, condition).links[0]).toMatchObject({ look: "failed", description: "camera.video → invert.video_in: Its ends' types no longer connect. It carries nothing.\nDetails: its output carries audio and its input reads texture" });
});

test("a_failed_node_the_runtime_retries_shows_what_failed_and_that_it_is_being_retried_on_its_card_and_is_drawn_healthy_once_it_runs", () => {
  const deviceRefused = "start() failed: no output device answered on 'default'";
  const failing: StreamGraph = { ...GRAPH, nodes: GRAPH.nodes.map((node) => (node.name === "invert" ? { ...node, components: { ...node.components, state: "Error", failed_because: deviceRefused } } : node)) };
  const condition: StreamCondition = {
    load: "loaded",
    health: "degraded",
    diagnostics: [{ kind: "device_missing", place: { on: "node", node_id: "INVERT", node_name: "invert" }, words: deviceRefused, recovery: "wait_while_the_runtime_retries" }],
  };

  expect(streamGraphCanvasContents(failing, NONE_DESCRIBED, null, null, condition).nodes.map((node) => [node.node_id, node.condition])).toEqual([
    ["camera", { look: "healthy" }],
    ["invert", { look: "failed", failed_because: `Its device is not attached. Being retried. ${deviceRefused}` }],
  ]);
  expect(streamGraphCanvasContents(GRAPH, NONE_DESCRIBED, null, null, { ...condition, health: "healthy", diagnostics: [] }).nodes.map((node) => node.condition)).toEqual([{ look: "healthy" }, { look: "healthy" }]);
});

test("a_failed_node_shows_its_own_error_ahead_of_a_diagnostic_that_does_not_say_why_it_failed", () => {
  const failing: StreamGraph = { ...GRAPH, nodes: GRAPH.nodes.map((node) => (node.name === "invert" ? { ...node, components: { ...node.components, state: "Error", failed_because: "it fell over" } } : node)) };
  const conditionWith = (diagnostic: StreamCondition["diagnostics"][number]): StreamCondition => ({ load: "loaded", health: "degraded", diagnostics: [diagnostic] });
  const place = { on: "node", node_id: "INVERT", node_name: "invert" } as const;
  expect(streamGraphCanvasContents(failing, NONE_DESCRIBED, null, null, conditionWith({ kind: "computed_value_build_failed", place, words: "the build of its computed value kernel failed", recovery: "change_an_input_the_build_read" })).nodes[1]?.condition).toEqual({ look: "failed", failed_because: "it fell over" });
  expect(streamGraphCanvasContents(failing, NONE_DESCRIBED, null, null, conditionWith({ kind: "other", place, words: "a problem newer than this app", recovery: "change_an_input" })).nodes[1]?.condition).toEqual({ look: "failed", failed_because: "it fell over" });
});

test("a_card_names_no_type_beside_its_title_that_is_an_id", () => {
  const cards = streamGraphCanvasContents(
    { ...GRAPH, links: [], nodes: [graphNode("audio-video-preview", [], [], { type: "studio.views:3c8e1f47-9a2d-4b6e-8f10-2c3d4e5f6a7b" }), graphNode("glow", [], [])] },
    NONE_DESCRIBED,
  ).nodes;
  expect(cards.map((card) => [card.node_id, card.type_name])).toEqual([
    ["audio-video-preview", null],
    ["glow", "Effect"],
  ]);
});

test("a_model_whose_part_its_scene_no_longer_holds_says_so_on_its_card_naming_the_scene_file", () => {
  const notReadyBecause = "Model passes the scene on unchanged: /World/Lens is not in glasses.usdz.";
  const glasses = graphNode("glasses", ["scene"], ["stage"], { components: { state: "Running", contents: [{ path: "/World", kind: "Xform", properties: {} }, { path: "/World/Lens_L", kind: "Mesh", properties: {} }] } });
  const graph: StreamGraph = aStreamGraph(
    [
      { ...glasses, ports: { ...glasses.ports, inputs: [aGraphPort("scene", { value: { asset: "A1" } })] } },
      graphNode("lens", ["scene", "shape"], ["stage"], { inputs: [aGraphPort("scene"), aGraphPort("part", { value: "/World/Lens" })], components: { state: "Running", not_ready_because: notReadyBecause } }),
    ],
    [aGraphLink("L1", ["glasses", "stage"], ["lens", "scene"])],
  );
  const assets = [{ asset: "A1", kind: "scene", path: "assets/glasses.usdz", content_sha256: "", content_byte_len: 1, import_settings: {}, preview: null, media_its_bytes_hold: null }];

  expect(streamGraphCanvasContents(graph, NONE_DESCRIBED, null, null, null, null, assets).nodes.find((node) => node.node_id === "lens")?.condition).toEqual({
    look: "not_ready",
    not_ready_because: notReadyBecause,
    card_words: "Lens not found in glasses.usdz",
  });
});
