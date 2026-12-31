import { aCompGraph, aGraphLink, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraphNode, MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { idOfTheSelectedNode, measuredWiresOfTheSelection, selectionOfAMeasuredNode, selectionOfAMeasuredWire } from "./places_on_the_graphs";

const node = (name: string) => aGraphNode(name, { id: `id of ${name}` });
const portNode = (name: string, direction: "input" | "output", port: string) => aGraphNode(name, { id: `id of ${name}`, components: { graph_interface: { direction, port } } });
const subgraph = (name: string, nodes: CompGraphNode[], links: ReturnType<typeof aGraphLink>[]) => aGraphNode(name, { id: `id of ${name}`, kind: "fragment", fragment: { nodes, links, groups: [] } });

/** `main`: Camera into the look, whose grade, inside it, blurs, and which gives out to Screen and Recorder; Clock is on its own. */
const GRADE = subgraph(
  "grade",
  [portNode("grade in", "input", "frames"), node("Blur"), node("Tint"), portNode("grade out", "output", "graded")],
  [aGraphLink("", ["grade in", "value"], ["Blur", "in"]), aGraphLink("", ["grade in", "value"], ["Tint", "in"]), aGraphLink("inside", ["Blur", "out"], ["Tint", "mask"]), aGraphLink("", ["Tint", "out"], ["grade out", "value"])],
);
const LOOK = subgraph("look", [portNode("look in", "input", "video"), GRADE, portNode("look out", "output", "picture")], [aGraphLink("", ["look in", "value"], ["grade", "frames"]), aGraphLink("", ["grade", "graded"], ["look out", "value"])]);
const GRAPHS = new Map([
  ["other", null],
  ["main", aCompGraph([node("Camera"), LOOK, node("Screen"), node("Recorder"), node("Clock")], [aGraphLink("", ["Camera", "video"], ["look", "video"]), aGraphLink("", ["look", "picture"], ["Screen", "in"]), aGraphLink("", ["look", "picture"], ["Recorder", "in"])])],
]);

const wire = (from: string, output: string, to: string, input: string): MeasuredWire => ({ link: `${from}-${to}`, made: 1, source: { node_id: `id of ${from}`, node: from, port: output }, target: { node_id: `id of ${to}`, node: to, port: input } });
const LEVEL_OF_THE_GRADE = ["id of look", "id of grade"];

test("a node two subgraphs deep is selected at its level, and that selection gives its id back", () => {
  const selection = selectionOfAMeasuredNode(GRAPHS, "id of Blur");
  expect(selection).toEqual({ kind: "node", comp: "main", node: "Blur", level: LEVEL_OF_THE_GRADE });
  expect(idOfTheSelectedNode(GRAPHS, selection)).toBe("id of Blur");
  expect(selectionOfAMeasuredNode(GRAPHS, "id of nothing")).toBeNull();
  expect(idOfTheSelectedNode(GRAPHS, { kind: "node", comp: "main", node: "Blur" })).toBeNull();
});

test("a wire is selected where both its ends are drawn, whatever subgraphs it runs on into", () => {
  expect(selectionOfAMeasuredWire(GRAPHS, wire("Camera", "video", "Blur", "in"))).toEqual({ kind: "wire", comp: "main", source: { node: "Camera", port: "video" }, target: { node: "look", port: "video" } });
  expect(selectionOfAMeasuredWire(GRAPHS, wire("Tint", "out", "Recorder", "in"))).toEqual({ kind: "wire", comp: "main", source: { node: "look", port: "picture" }, target: { node: "Recorder", port: "in" } });
  expect(selectionOfAMeasuredWire(GRAPHS, wire("Blur", "out", "Tint", "mask"))).toEqual({ kind: "wire", comp: "main", source: { node: "Blur", port: "out" }, target: { node: "Tint", port: "mask" }, level: LEVEL_OF_THE_GRADE });
  expect(selectionOfAMeasuredWire(GRAPHS, wire("Camera", "video", "Clock", "in"))).toBeNull();
});

test("a link drawn at any level stands for every wire that runs through it", () => {
  const wires = [wire("Camera", "video", "Blur", "in"), wire("Camera", "video", "Tint", "in"), wire("Blur", "out", "Tint", "mask"), wire("Tint", "out", "Screen", "in"), wire("Tint", "out", "Recorder", "in")].map((measured) => ({ wire: measured }));
  const through = (from: readonly [string, string], to: readonly [string, string], level: string[]) =>
    measuredWiresOfTheSelection(GRAPHS, { kind: "wire", comp: "main", source: { node: from[0], port: from[1] }, target: { node: to[0], port: to[1] }, level }, wires).map(({ wire: { link } }) => link);
  expect(through(["Camera", "video"], ["look", "video"], [])).toEqual(["Camera-Blur", "Camera-Tint"]);
  expect(through(["look in", "value"], ["grade", "frames"], ["id of look"])).toEqual(["Camera-Blur", "Camera-Tint"]);
  expect(through(["grade in", "value"], ["Blur", "in"], LEVEL_OF_THE_GRADE)).toEqual(["Camera-Blur"]);
  expect(through(["Tint", "out"], ["grade out", "value"], LEVEL_OF_THE_GRADE)).toEqual(["Tint-Screen", "Tint-Recorder"]);
  expect(through(["look", "picture"], ["Screen", "in"], [])).toEqual(["Tint-Screen"]);
  expect(through(["look", "picture"], ["Clock", "in"], [])).toEqual([]);
});

test("a subgraph that passes what it is sent straight back to itself leads nowhere", () => {
  const loop = subgraph("loop", [portNode("in", "input", "a"), portNode("out", "output", "b")], [aGraphLink("", ["in", "value"], ["out", "value"])]);
  const graphs = new Map([["main", aCompGraph([loop, node("Clock")], [aGraphLink("", ["loop", "b"], ["loop", "a"])])]]);
  expect(selectionOfAMeasuredWire(graphs, wire("Clock", "out", "Clock", "in"))).toBeNull();
});

test("a wire whose value a variable carries is the link its reader draws from the variable", () => {
  const graphs = new Map([["main", aCompGraph([node("Clock"), node("get_clock"), node("Orbits")], [aGraphLink("Clock-Orbits", ["get_clock", "value"], ["Orbits", "seconds"])])]]);
  expect(selectionOfAMeasuredWire(graphs, wire("Clock", "result", "Orbits", "seconds"))).toEqual({ kind: "wire", comp: "main", source: { node: "get_clock", port: "value" }, target: { node: "Orbits", port: "seconds" } });
});

test("two wires to different members of one port are each the link of their own id", () => {
  const toTheMember = (id: string, member: string) => ({ ...aGraphLink(id, ["Camera", "out"], ["Mix", "layers"]), target: { node: "Mix", port: "layers", member } });
  const graphs = new Map([["main", aCompGraph([node("Camera"), node("Mix")], [toTheMember("L1", "a"), toTheMember("L2", "b")])]]);
  const wires = ["L1", "L2"].map((link) => ({ wire: { ...wire("Camera", "out", "Mix", "layers"), link } }));
  const [, second] = wires;
  const selection = second === undefined ? null : selectionOfAMeasuredWire(graphs, second.wire);
  expect(selection?.target).toEqual({ node: "Mix", port: "layers", member: "b" });
  expect(measuredWiresOfTheSelection(graphs, selection, wires)).toEqual([second]);
});
