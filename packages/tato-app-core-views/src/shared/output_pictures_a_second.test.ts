import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { MeasuredNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import type { LivePerformanceShown } from "../performance/live/live_performance_shown";
import { picturesASecondOf } from "./output_pictures_a_second";

const pictureNode = (name: string) => aGraphNode(name, { id: `id of ${name}`, inputs: [aGraphPort("in")], outputs: [aGraphPort("out", { pin_type: { type: "texture" } })] });

/** A second in which each node named finished the runs beside its name. */
function playing(runs: Readonly<Record<string, number | null>>, howItRuns: MeasuredNode["runs"] = "on_each_tick_or_message"): LivePerformanceShown {
  const none = Object.values(runs).map(() => null);
  const held = livePerformanceHeldWith(NO_LIVE_PERFORMANCE_HELD, {
    project_id: "p",
    starts_over: true,
    wire_lists: [{ wire_list: 1, counted: [], worked_out_at_each_read: [] }],
    node_lists: [{ node_list: 1, nodes: Object.keys(runs).map((name) => ({ node_id: `id of ${name}`, node: name, comp: "main", runs: howItRuns })) }],
    step_and_value_lists: [{ step_and_value_list: 1, steps: [], values: [], graphics_passes: [] }],
    seconds: [
      {
        measured_at_us: 1e6,
        wires: { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] },
        nodes: { node_list: 1, runs: Object.values(runs), median_ms: none, ninety_ninth_percentile_ms: none, longest_ms: none, processor_ms: none, ticks_skipped: none, graphics_ms: none },
        steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
        ticks_skipped_for_the_graphics_card: 0,
      },
    ],
  });
  return { projectFolder: "/projects/set", kind: "measured", held };
}

const renderIntoTitle = aCompGraph([pictureNode("Render"), pictureNode("Title")], [aGraphLink("l", ["Render", "out"], ["Title", "in"])]);

test("the only output is the node whose picture no other reads, and goes unnamed", () => {
  expect(picturesASecondOf(new Map([["main", renderIntoTitle]]), playing({ Render: 60, Title: 30 }))).toEqual({ picturesASecond: 30, output: null });
});

test("one of several outputs is named, and one that finished none says so", () => {
  const graphs = new Map([["main", renderIntoTitle], ["other", aCompGraph([pictureNode("Titles only")], [])]]);
  expect(picturesASecondOf(graphs, playing({ Render: 60, Title: 0, "Titles only": 60 }))).toEqual({ picturesASecond: 0, output: "Title" });
});

test("an output that has not run is passed over for one that has", () => {
  const graphs = new Map([["main", renderIntoTitle], ["other", aCompGraph([pictureNode("Titles only")], [])]]);
  expect(picturesASecondOf(graphs, playing({ Render: 60, Title: null, "Titles only": 50 }))).toEqual({ picturesASecond: 50, output: "Titles only" });
});

test("nothing is said of a project not measured, or whose pictures nothing can time", () => {
  const graphs = new Map([["main", renderIntoTitle]]);
  expect(picturesASecondOf(graphs, null)).toBeNull();
  expect(picturesASecondOf(graphs, { projectFolder: "/projects/set", kind: "not_measured", because: "It does not play." })).toBeNull();
  expect(picturesASecondOf(graphs, playing({ Title: 60 }, "on_its_own"))).toBeNull();
});
