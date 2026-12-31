// @vitest-environment happy-dom
import { aCompGraph, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useSelectionShownOnTheGraph } from "./selection_shown_on_the_graph";

afterEach(cleanup);

const inside = (name: string, nodes: ReturnType<typeof aGraphNode>[]) => aGraphNode(name, { kind: "fragment", fragment: { nodes, links: [], groups: [] } });
const GRAPH = aCompGraph([inside("look", [inside("grade", [aGraphNode("Blur"), aGraphNode("Tint")])])], []);
const BLUR: StudioSelection = { kind: "node", comp: "main", node: "Blur", level: ["look", "grade"] };

function shownOn(given: Partial<Parameters<typeof useSelectionShownOnTheGraph>[0]> = {}) {
  const takeTheOpening = vi.fn();
  const stepInside = vi.fn();
  const { result, rerender } = renderHook((props) => useSelectionShownOnTheGraph(props), {
    initialProps: { openedOn: { kind: "selection", selection: BLUR, opening_id: "opening-1" }, openingBefore: { taken: null }, comp: "main", selection: BLUR, graph: GRAPH, takeTheOpening, stepInside, ...given } as Parameters<typeof useSelectionShownOnTheGraph>[0],
  });
  return { result, rerender, takeTheOpening, stepInside };
}

test("a node two subgraphs deep is stepped to and its card brought into view, once", () => {
  const { result, takeTheOpening, stepInside } = shownOn();
  expect(stepInside).toHaveBeenCalledExactlyOnceWith(["look", "grade"]);
  expect(takeTheOpening).toHaveBeenCalledExactlyOnceWith("opening-1");
  expect(result.current).toMatchObject({ ask: "opening-1", node_ids: ["Blur"] });
  act(() => result.current?.onBrought("opening-1"));
  expect(result.current).toBeNull();
});

test("a wire brings the cards at both its ends into view", () => {
  const wire: StudioSelection = { kind: "wire", comp: "main", source: { node: "Blur", port: "out" }, target: { node: "Tint", port: "in" }, level: ["look", "grade"] };
  expect(shownOn({ openedOn: { kind: "selection", selection: wire, opening_id: "opening-1" }, selection: wire }).result.current?.node_ids).toEqual(["Blur", "Tint"]);
});

test("an opening taken before, one for another comp, one of a node gone, and one something else was selected since show nothing", () => {
  expect(shownOn({ openingBefore: { taken: "opening-1" } }).takeTheOpening).not.toHaveBeenCalled();
  expect(shownOn({ comp: "sound" }).takeTheOpening).not.toHaveBeenCalled();
  expect(shownOn({ openingBefore: null }).takeTheOpening).not.toHaveBeenCalled();
  for (const given of [{ graph: aCompGraph([], []) }, { selection: { kind: "nothing" } as const }]) {
    const { result, takeTheOpening, stepInside } = shownOn(given);
    expect(takeTheOpening).toHaveBeenCalledOnce();
    expect(stepInside).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  }
});
