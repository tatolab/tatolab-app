import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph, aGraphLink, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { NodeGraphLinkMarksContext } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_flow_elements";
import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceMeasured, LivePerformanceOfOneSecond, LivePerformanceReading, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, render } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, expect, test } from "vitest";
import { dropsOfEachLink, WithTheLiveFigures } from "./live_figures_on_the_graph";

afterEach(cleanup);

const node = (name: string) => aGraphNode(name, { id: `id of ${name}` });
const portNode = (name: string, port: string) => aGraphNode(name, { id: `id of ${name}`, components: { graph_interface: { direction: "input", port } } });
const LOOK = aGraphNode("look", {
  id: "id of look",
  kind: "fragment",
  fragment: { nodes: [portNode("in", "video"), node("Blur"), node("Bloom")], links: [aGraphLink("", ["in", "value"], ["Blur", "in"]), aGraphLink("", ["in", "value"], ["Bloom", "in"])], groups: [] },
});
const COMP = aCompGraph([node("Camera"), LOOK, node("Screen")], [aGraphLink("Camera-look", ["Camera", "video"], ["look", "video"]), aGraphLink("Camera-Screen", ["Camera", "video"], ["Screen", "in"])]);

const wire = (to: string): MeasuredWire => ({ link: `Camera-${to}`, made: 1, source: { node_id: "id of Camera", node: "Camera", port: "video" }, target: { node_id: `id of ${to}`, node: to, port: "in" } });

const secondAt = (second: number, dropped: number[]): LivePerformanceOfOneSecond => ({
  measured_at_us: second * 1e6,
  wires: { wire_list: 1, sent: dropped.map(() => second * 60), read: dropped.map(() => 0), passed_over: dropped.map(() => 0), dropped },
  nodes: { node_list: 1, runs: [], median_ms: [], ninety_ninth_percentile_ms: [], longest_ms: [], processor_ms: [], ticks_skipped: [], graphics_ms: [] },
  steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
  ticks_skipped_for_the_graphics_card: 0,
});

const measuredIn = (...seconds: LivePerformanceOfOneSecond[]): LivePerformanceMeasured => ({ project_id: "p", starts_over: true, wire_lists: [{ wire_list: 1, counted: [wire("Blur"), wire("Bloom"), wire("Screen")], worked_out_at_each_read: [] }], node_lists: [], step_and_value_lists: [], seconds });
const playedUntil = (...seconds: LivePerformanceOfOneSecond[]) => livePerformanceHeldWith(NO_LIVE_PERFORMANCE_HELD, measuredIn(...seconds));

test("a link has the drops of every wire it draws as soon as the second they came in is measured, at the level shown", () => {
  const before = playedUntil(secondAt(1, [5, 0, 0]), secondAt(2, [5, 0, 0]));
  expect(dropsOfEachLink({ comp: COMP, level: [] }, before)).toEqual([]);
  const after = playedUntil(secondAt(1, [5, 0, 0]), secondAt(2, [5, 0, 0]), secondAt(3, [17, 2, 0]));
  expect(dropsOfEachLink({ comp: COMP, level: [] }, after)).toEqual([["Camera-look", 14]]);
  expect(dropsOfEachLink({ comp: COMP, level: ["id of look"] }, after)).toEqual([["in.value->Blur.in", 12], ["in.value->Bloom.in", 2]]);
});

test("the canvas is given a mark for each link that dropped, and the same marks until a figure on one changes", async () => {
  let tell: (reading: LivePerformanceReading) => void = () => undefined;
  const answers = { watchLivePerformance: (_projectFolder: string, listener: (reading: LivePerformanceReading) => void) => ((tell = listener), () => undefined) };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) });
  const drawn: ReadonlyMap<string, unknown>[] = [];
  function LinksOfTheCanvas() {
    drawn.push(useContext(NodeGraphLinkMarksContext));
    return null;
  }
  const graph = { comp: COMP, level: [] };
  render(<WithTheLiveFigures connection={connection} projectFolder="/projects/set" graph={graph} areTimesShown={false}><LinksOfTheCanvas /></WithTheLiveFigures>);
  await act(async () => tell({ kind: "measured", measured: measuredIn(secondAt(1, [0, 0, 0]), secondAt(2, [1, 0, 0])) }));
  await act(async () => tell({ kind: "measured", measured: { ...measuredIn(secondAt(3, [1, 0, 0])), starts_over: false } }));
  await act(async () => tell({ kind: "measured", measured: { ...measuredIn(secondAt(4, [1_201, 0, 0])), starts_over: false } }));
  expect(drawn.map((marks) => [...marks])).toEqual([[], [["Camera-look", { words: "1 dropped", description: "1 message dropped in the last minute" }]], [["Camera-look", { words: "1,201 dropped", description: "1,201 messages dropped in the last minute" }]]]);
});
