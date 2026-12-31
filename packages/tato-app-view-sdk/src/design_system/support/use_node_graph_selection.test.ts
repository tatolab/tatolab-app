// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { NodeGraphCanvasNode } from "./node_graph_canvas_contract";
import { useNodeGraphSelection } from "./use_node_graph_selection";

afterEach(cleanup);

const NO_NODES: readonly string[] = [];
const CARD: NodeGraphCanvasNode = { node_id: "card", title: "card", type_name: null, node_type: null, description: null, condition: { look: "healthy" }, inputs: [], outputs: [], saved_position: null, frame_id: null, is_collapsed: false, subgraph: null, kind: { look: "process" } };

/** The canvas's selection for a caller that takes up each link it is told of only when told to. */
function selectionDrawn(selectedLinkId: string | null = null) {
  const onNodesSelected = vi.fn();
  const onLinkSelected = vi.fn();
  const nodeById = new Map(["card", "card 2", "card 3"].map((node_id) => [node_id, { ...CARD, node_id }]));
  const { result, rerender } = renderHook(({ linkId, nodeIds }) => useNodeGraphSelection(nodeIds, nodeById, onNodesSelected, linkId, onLinkSelected), { initialProps: { linkId: selectedLinkId, nodeIds: NO_NODES } });
  const click = (...changes: [id: string, selected: boolean][]) => act(() => result.current.followTheLinkChanges(changes.map(([id, selected]) => ({ type: "select", id, selected }))));
  return { links: () => [...result.current.selectedLinkIds], click, cards: () => [...result.current.selectedIds],
    box: (cardIds: string[], linkIds: string[]) => act(() => result.current.selectWhatTheBoxHolds({ cardIds: new Set(cardIds), noteIds: new Set(), linkIds: new Set(linkIds) })),
    callerSelects: (linkId: string | null, nodeIds: readonly string[] = NO_NODES) => rerender({ linkId, nodeIds }), pressTheCanvas: () => act(() => result.current.selectNothing()), onNodesSelected, onLinkSelected };
}

test("a link clicked is told of once, and stays selected as the caller takes it up", () => {
  const { links, click, callerSelects, onLinkSelected, onNodesSelected } = selectionDrawn();
  click(["a", true]);
  callerSelects("a");
  expect(onLinkSelected).toHaveBeenCalledExactlyOnceWith("a");
  expect(onNodesSelected).not.toHaveBeenCalled();
  expect(links()).toEqual(["a"]);
});

test("a link the caller selects is selected and not told back, and one it lets go of is let go of", () => {
  const { links, callerSelects, onLinkSelected } = selectionDrawn("a");
  expect(links()).toEqual(["a"]);
  callerSelects("b");
  expect(links()).toEqual(["b"]);
  callerSelects(null);
  expect(links()).toEqual([]);
  expect(onLinkSelected).not.toHaveBeenCalled();
});

test("a second link selected with the first, or the canvas pressed, leaves nothing selected for the caller, told once", () => {
  const { links, click, callerSelects, pressTheCanvas, onNodesSelected } = selectionDrawn("a");
  click(["b", true]);
  expect(onNodesSelected).toHaveBeenCalledExactlyOnceWith([]);
  callerSelects(null);
  expect(links()).toEqual(["a", "b"]);
  callerSelects("a");
  onNodesSelected.mockClear();
  pressTheCanvas();
  expect(onNodesSelected).toHaveBeenCalledExactlyOnceWith([]);
  expect(links()).toEqual([]);
});

test("a card and its link boxed together go together when the caller selects something else, and the link is not told of", () => {
  const { links, cards, box, callerSelects, onLinkSelected } = selectionDrawn();
  box(["card"], ["a"]);
  callerSelects(null, ["card"]);
  expect([cards(), links()]).toEqual([["card"], ["a"]]);
  callerSelects(null, []);
  expect([cards(), links()]).toEqual([[], []]);
  expect(onLinkSelected).not.toHaveBeenCalled();
});

test("the caller giving back an earlier step of a box leaves what the box holds by now selected", () => {
  const { links, cards, box, callerSelects } = selectionDrawn();
  box(["card"], []);
  box(["card", "card 2"], ["a"]);
  box(["card", "card 2", "card 3"], ["a", "b"]);
  callerSelects(null, ["card"]);
  callerSelects(null, ["card", "card 2"]);
  expect([cards(), links()]).toEqual([["card", "card 2", "card 3"], ["a", "b"]]);
  callerSelects(null, ["card", "card 2", "card 3"]);
  callerSelects(null, ["card"]);
  expect([cards(), links()]).toEqual([["card"], []]);
});
