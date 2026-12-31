import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph, aGraphLink, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { NodeGraphLinkMarksContext } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_flow_elements";
import { livePerformanceHeldWith, NO_LIVE_PERFORMANCE_HELD } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { LivePerformanceMeasured, LivePerformanceOfOneSecond, LivePerformanceReading, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, render } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, expect, test } from "vitest";
import { linksAndTheirWires } from "../performance/live/places_on_the_graphs";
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
  expect(dropsOfEachLink(linksAndTheirWires(COMP, []), before)).toEqual([]);
  const after = playedUntil(secondAt(1, [5, 0, 0]), secondAt(2, [5, 0, 0]), secondAt(3, [17, 2, 0]));
  expect(dropsOfEachLink(linksAndTheirWires(COMP, []), after)).toEqual([["Camera-look", 14]]);
  expect(dropsOfEachLink(linksAndTheirWires(COMP, ["id of look"]), after)).toEqual([["in.value->Blur.in", 12], ["in.value->Bloom.in", 2]]);
});

test("of a comp placed twice, only the link into the placing whose wire dropped is marked", () => {
  const placed = (name: string) => ({ ...LOOK, id: `id of ${name}`, name });
  const twice = aCompGraph([node("Camera"), placed("first"), placed("second")], [aGraphLink("Camera-Blur", ["Camera", "video"], ["first", "video"]), aGraphLink("Camera-Screen", ["Camera", "video"], ["second", "video"])]);
  expect(dropsOfEachLink(linksAndTheirWires(twice, []), playedUntil(secondAt(1, [0, 0, 0]), secondAt(2, [14, 0, 0])))).toEqual([["Camera-Blur", 14]]);
});

test("the canvas is given a mark for each link that dropped, and none once the project is measured no more or another is open", async () => {
  let tell: (reading: LivePerformanceReading) => void = () => undefined;
  const answers = { watchLivePerformance: (_projectFolder: string, listener: (reading: LivePerformanceReading) => void) => ((tell = listener), () => undefined) };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) });
  const drawn: ReadonlyMap<string, unknown>[] = [];
  function LinksOfTheCanvas() {
    drawn.push(useContext(NodeGraphLinkMarksContext));
    return null;
  }
  const graph = { comp: COMP, level: [] };
  const drawnFor = (projectFolder: string) => <WithTheLiveFigures connection={connection} projectFolder={projectFolder} graph={graph} areTimesShown={false}><LinksOfTheCanvas /></WithTheLiveFigures>;
  const { rerender } = render(drawnFor("/projects/set"));
  const marksNow = () => [...(drawn.at(-1) ?? [])];
  const play = (...seconds: LivePerformanceOfOneSecond[]) => act(async () => tell({ kind: "measured", measured: measuredIn(...seconds) }));
  await play(secondAt(1, [0, 0, 0]), secondAt(2, [1, 0, 0]));
  expect(marksNow()).toEqual([["Camera-look", { words: "1 dropped", description: "1 message dropped in the last minute" }]]);
  await play(secondAt(1, [0, 0, 0]), secondAt(2, [1_201, 0, 0]));
  expect(marksNow()).toEqual([["Camera-look", { words: "1,201 dropped", description: "1,201 messages dropped in the last minute" }]]);
  await act(async () => tell({ kind: "not_measured", because: "It does not play." }));
  expect(marksNow()).toEqual([]);
  await play(secondAt(1, [0, 0, 0]), secondAt(2, [1, 0, 0]));
  expect(marksNow()).toHaveLength(1);
  rerender(drawnFor("/projects/another"));
  expect(marksNow()).toEqual([]);
});
