// The graphs `?main_graph=` names `main` to hold in place of Pulse Stage's own graph: the one recorded
// from streamlib's every-pin-kind sample, that graph with a stand-in warned link, a stand-in failed link, a stand-in node with bundle
// pins, a stand-in value input a link feeds, a stand-in Make Bundle choosing among its stream's bundles, a
// stand-in Alpha Over Compositor whose layers pin group holds two wired slots, a stand-in Halftone Compute
// whose pins have long names, a stand-in Scene node holding a room's prims, a stand-in Scene Render feeding a stand-in Output transform,
// and the large graph of the canvas measurements.

import { largeMockStreamGraph } from "./mock_large_stream_graph";
import { browserSourceDescribed, browserSourceDescribedFromSource, mockEveryPinKindGraphWithAStandInBrowserSource } from "./mock_browser_source_stand_in";
import { MOCK_RECORDED_NODE_TYPES, mockEveryPinKindGraphWithAStandInBundleNode, mockEveryPinKindGraphWithAStandInCompositor, mockEveryPinKindGraphWithAStandInHalftone, mockEveryPinKindGraphWithAStandInFailedLink, mockEveryPinKindGraphWithAStandInWarnedLink, mockEveryPinKindGraphWithAStandInWiredConfigInput, mockRecordedGraphOfTheEveryPinKindSample, standInHalftoneComputeDescribed } from "./mock_recordings";
import type { MockRecordedNodeTypes } from "./mock_recordings";
import { mockEveryPinKindGraphWithAStandInMakeBundle } from "./mock_make_bundle_stand_in";
import { mockEveryPinKindGraphWithAStandInScene } from "./mock_scene_stand_in";
import { mockEveryPinKindGraphWithAStandInSceneRender } from "./mock_scene_render_stand_in";
import type { MockStreamGraph } from "./mock_stream_fixtures";
import type { NodeTypeDescription } from "../src/shared/tatolab_backend_contract";

/** What `?main_graph=` names `main` to hold in place of Pulse Stage's own graph. */
export type MockMainGraph = "every_pin_kind" | "every_pin_kind_with_a_warned_link" | "every_pin_kind_with_a_failed_link" | "every_pin_kind_with_a_bundle" | "every_pin_kind_with_a_wired_config_input" | "every_pin_kind_with_a_make_bundle" | "every_pin_kind_with_a_compositor" | "every_pin_kind_with_long_pin_names" | "every_pin_kind_with_a_scene" | "every_pin_kind_with_a_scene_render" | "every_pin_kind_with_a_browser_source_of_no_items" | "every_pin_kind_with_a_browser_source_of_one_item" | "every_pin_kind_with_a_browser_source_of_several_items" | "large";

/** A fresh copy of each graph `?main_graph=` names. */
const MOCK_MAIN_GRAPH_MADE: Record<MockMainGraph, () => MockStreamGraph> = {
  every_pin_kind: mockRecordedGraphOfTheEveryPinKindSample,
  every_pin_kind_with_a_warned_link: mockEveryPinKindGraphWithAStandInWarnedLink,
  every_pin_kind_with_a_failed_link: mockEveryPinKindGraphWithAStandInFailedLink,
  every_pin_kind_with_a_bundle: mockEveryPinKindGraphWithAStandInBundleNode,
  every_pin_kind_with_a_wired_config_input: mockEveryPinKindGraphWithAStandInWiredConfigInput,
  every_pin_kind_with_a_make_bundle: mockEveryPinKindGraphWithAStandInMakeBundle,
  every_pin_kind_with_a_compositor: mockEveryPinKindGraphWithAStandInCompositor,
  every_pin_kind_with_long_pin_names: mockEveryPinKindGraphWithAStandInHalftone,
  every_pin_kind_with_a_scene: mockEveryPinKindGraphWithAStandInScene,
  every_pin_kind_with_a_scene_render: mockEveryPinKindGraphWithAStandInSceneRender,
  every_pin_kind_with_a_browser_source_of_no_items: () => mockEveryPinKindGraphWithAStandInBrowserSource({ videoIn: 0, audioIn: 0 }),
  every_pin_kind_with_a_browser_source_of_one_item: () => mockEveryPinKindGraphWithAStandInBrowserSource({ videoIn: 1, audioIn: 0 }),
  every_pin_kind_with_a_browser_source_of_several_items: () => mockEveryPinKindGraphWithAStandInBrowserSource({ videoIn: 3, audioIn: 1 }),
  large: largeMockStreamGraph,
};

/** The graph `?main_graph=` names, `null` when it names none. */
export function mockMainGraphNamed(mainGraphInTheQuery: string | null): MockMainGraph | null {
  return Object.keys(MOCK_MAIN_GRAPH_MADE).find((mainGraph): mainGraph is MockMainGraph => mainGraph === mainGraphInTheQuery) ?? null;
}

/** What `made` makes of a fresh copy of each graph `?main_graph=` names. */
export function mapEachMockMainGraph<Made>(made: (graph: MockStreamGraph) => Made): Record<MockMainGraph, Made> {
  return {
    every_pin_kind: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind()),
    every_pin_kind_with_a_warned_link: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_warned_link()),
    every_pin_kind_with_a_failed_link: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_failed_link()),
    every_pin_kind_with_a_bundle: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_bundle()),
    every_pin_kind_with_a_wired_config_input: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_wired_config_input()),
    every_pin_kind_with_a_make_bundle: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_make_bundle()),
    every_pin_kind_with_a_compositor: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_compositor()),
    every_pin_kind_with_long_pin_names: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_long_pin_names()),
    every_pin_kind_with_a_scene: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_scene()),
    every_pin_kind_with_a_scene_render: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_scene_render()),
    every_pin_kind_with_a_browser_source_of_no_items: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_browser_source_of_no_items()),
    every_pin_kind_with_a_browser_source_of_one_item: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_browser_source_of_one_item()),
    every_pin_kind_with_a_browser_source_of_several_items: made(MOCK_MAIN_GRAPH_MADE.every_pin_kind_with_a_browser_source_of_several_items()),
    large: made(MOCK_MAIN_GRAPH_MADE.large()),
  };
}

/**
 * The node types the open project lists while `main` holds `mainGraph`, as the runtime recorded them: the every-pin-kind sample's
 * under its graphs, else Pulse Stage's, with the stand-in Halftone Compute listed and described beside them under the graph that places it.
 */
export function recordedNodeTypesOfTheMainGraph(mainGraph: MockMainGraph | null): MockRecordedNodeTypes {
  const recorded = MOCK_RECORDED_NODE_TYPES[mainGraph !== null && mainGraph.startsWith("every_pin_kind") ? "every_pin_kind" : "pulse_stage"];
  // With no item, Browser Source is described as from source, which lists no pin group, so only `graph`'s mark tells its count inputs apart.
  if (mainGraph === "every_pin_kind_with_a_browser_source_of_no_items") return withTheStandInListedAndDescribed(recorded, browserSourceDescribedFromSource());
  if (mainGraph !== null && mainGraph.startsWith("every_pin_kind_with_a_browser_source")) return withTheStandInListedAndDescribed(recorded, browserSourceDescribed());
  if (mainGraph !== "every_pin_kind_with_long_pin_names") return recorded;
  return withTheStandInListedAndDescribed(recorded, standInHalftoneComputeDescribed());
}

/** `recorded` with `standIn` listed among the project's own node types and described beside the others. */
function withTheStandInListedAndDescribed(recorded: MockRecordedNodeTypes, standIn: NodeTypeDescription): MockRecordedNodeTypes {
  const listedStandIn = { node_type: standIn.node_type, documentation: standIn.documentation, category: standIn.category, category_from: standIn.category_from, kind: standIn.kind, described_from: standIn.described_from };
  return {
    listed: { ...recorded.listed, sources: recorded.listed.sources.map((source) => (source.source === "project" ? { ...source, node_types: [...source.node_types, listedStandIn] } : source)) },
    described: { ...recorded.described, node_types: [...recorded.described.node_types, standIn] },
  };
}

/** Each node type described while `main` holds `mainGraph`, as the runtime recorded them. */
export function nodeTypesDescribedWhileMainHolds(mainGraph: MockMainGraph | null): NodeTypeDescription[] {
  return recordedNodeTypesOfTheMainGraph(mainGraph).described.node_types.flatMap((nodeType) => ("not_described_because" in nodeType ? [] : [nodeType]));
}
