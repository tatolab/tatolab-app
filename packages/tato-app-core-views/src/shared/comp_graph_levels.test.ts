import { expect, test } from "vitest";
import type { CompGraphFragment, CompGraphNode, CompGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphLink, aGraphNode, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { levelOfTheSubgraphsSteppedThrough, selectionOfTheSubgraphSteppedOutOf, compGraphLevelAtTheSubgraphIds, compGraphLevelReached, theSubgraphKeepingTheLevelReadOnly, whyTheInsideOfTheSubgraphIsReadOnly } from "./comp_graph_levels";

function graphNode(name: string, type: string, fragment: CompGraphFragment | null = null, inputValues: CompGraphNode["input_values"] = {}): CompGraphNode {
  return aGraphNode(name, { id: `uuid-${name}`, type, kind: fragment === null ? "process" : "fragment", input_values: inputValues, ...(fragment === null ? {} : { fragment }) });
}

const BLUR = graphNode("blur", "nodes.blur:Blur");
const PLACED_COMP = "tatolab.project:Comp";
const INNER = graphNode("inner", PLACED_COMP, { nodes: [BLUR], links: [], groups: [] }, { comp: { asset: "asset-inner" } });
const LOOK = graphNode(
  "look",
  PLACED_COMP,
  {
    nodes: [graphNode("in", "tatolab.sdk:GraphInput"), INNER],
    links: [aGraphLink("L9", ["in", "value"], ["inner", "in-video"])],
    groups: [{ id: "g", title: "Inside" }],
  },
  { comp: { asset: "asset-look" } },
);
const GRAPH: CompGraph = aCompGraph([graphNode("camera", "nodes.camera:Camera"), LOOK], [], {
  asset: "asset",
  studio: { contract: 1, notes: [{ id: "n", text: "top", position: [0, 0], size: [10, 10] }] },
});

test("no_subgraph_stepped_into_is_the_comps_own_level", () => {
  expect(compGraphLevelReached(GRAPH, [])).toEqual({ graph: GRAPH, subgraphs_stepped_through: [] });
});

test("stepping_through_subgraphs_shows_the_innermost_ones_nodes_links_and_groups_without_the_streams_notes", () => {
  const level = compGraphLevelReached(GRAPH, ["look", "inner"]);
  expect(level.subgraphs_stepped_through.map((subgraph) => subgraph.name)).toEqual(["look", "inner"]);
  expect(level.graph.nodes).toEqual([BLUR]);
  expect(level.graph.studio).toBeUndefined();
  expect(compGraphLevelReached(GRAPH, ["look"]).graph.groups?.map((group) => group.title)).toEqual(["Inside"]);
});

test("a_name_the_graph_no_longer_holds_or_that_holds_no_subgraph_stops_the_steps_there", () => {
  expect(compGraphLevelReached(GRAPH, ["look", "gone", "blur"]).subgraphs_stepped_through.map((subgraph) => subgraph.name)).toEqual(["look"]);
  expect(compGraphLevelReached(GRAPH, ["camera"]).subgraphs_stepped_through).toEqual([]);
});

test("an_edit_inside_names_the_level_by_the_uuids_of_the_subgraphs_stepped_through_outermost_first", () => {
  const steppedThrough = compGraphLevelReached(GRAPH, ["look", "inner"]).subgraphs_stepped_through;
  expect(levelOfTheSubgraphsSteppedThrough(steppedThrough)).toEqual(["uuid-look", "uuid-inner"]);
  expect(levelOfTheSubgraphsSteppedThrough(steppedThrough, 1)).toEqual(["uuid-look"]);
  expect(levelOfTheSubgraphsSteppedThrough([])).toEqual([]);
});

test("stepping_out_selects_the_subgraph_stepped_out_of_at_the_level_it_is_drawn_and_nothing_when_none_is_left", () => {
  const steppedThrough = compGraphLevelReached(GRAPH, ["look", "inner"]).subgraphs_stepped_through;
  expect(selectionOfTheSubgraphSteppedOutOf("main", steppedThrough, 1)).toEqual({ kind: "node", stream: "main", node: "inner", level: ["uuid-look"] });
  expect(selectionOfTheSubgraphSteppedOutOf("main", steppedThrough, 0)).toEqual({ kind: "node", stream: "main", node: "look" });
  expect(selectionOfTheSubgraphSteppedOutOf("main", steppedThrough, 2)).toBeNull();
});

test("only_comps_of_the_project_placed_all_the_way_in_leave_the_level_editable_and_the_first_other_keeps_it_read_only", () => {
  expect(theSubgraphKeepingTheLevelReadOnly(compGraphLevelReached(GRAPH, ["look", "inner"]).subgraphs_stepped_through)).toBeNull();
  const generated = graphNode("levels", "generators.mics:mic_levels", { nodes: [INNER], links: [], groups: [] });
  const imported = graphNode("lobby", PLACED_COMP, { nodes: [INNER], links: [], groups: [] }, { comp: { asset: "asset-lobby", from: "project-lobby-wall" } });
  const graphHoldingBoth: CompGraph = { ...GRAPH, nodes: [...GRAPH.nodes, generated, imported] };
  expect(theSubgraphKeepingTheLevelReadOnly(compGraphLevelReached(graphHoldingBoth, ["levels", "inner"]).subgraphs_stepped_through)).toEqual({ subgraph: generated, depth: 0 });
  expect(theSubgraphKeepingTheLevelReadOnly(compGraphLevelReached(graphHoldingBoth, ["lobby", "inner"]).subgraphs_stepped_through)).toEqual({ subgraph: imported, depth: 0 });
});

test("the_read_only_words_say_what_a_generators_subgraph_and_an_imports_comp_need", () => {
  expect(whyTheInsideOfTheSubgraphIsReadOnly(graphNode("levels", "generators.mics:mic_levels", { nodes: [], links: [], groups: [] }))).toBe(
    "Made by generators.mics:mic_levels. Refresh it from its code, or unlock it to edit its nodes.",
  );
  expect(whyTheInsideOfTheSubgraphIsReadOnly(graphNode("lobby", PLACED_COMP, { nodes: [], links: [], groups: [] }, { comp: { asset: "a", from: "p" } }))).toBe(
    "A stream of an imported project. Open the import as its own project to edit it, or unlock it to edit a copy here.",
  );
});

test("a level named by its subgraph UUIDs is reached as the subgraph names stepped through reach it, and one naming no subgraph reaches none", () => {
  expect(compGraphLevelAtTheSubgraphIds(GRAPH, [])).toEqual({ graph: GRAPH, subgraphs_stepped_through: [] });
  expect(compGraphLevelAtTheSubgraphIds(GRAPH, ["uuid-look", "uuid-inner"])).toEqual(compGraphLevelReached(GRAPH, ["look", "inner"]));
  expect(compGraphLevelAtTheSubgraphIds(GRAPH, ["uuid-look", "uuid-blur"])).toBeNull();
  expect(compGraphLevelAtTheSubgraphIds(GRAPH, ["uuid-camera"])).toBeNull();
});
