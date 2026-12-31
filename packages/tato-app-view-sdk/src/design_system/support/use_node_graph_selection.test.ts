// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useNodeGraphSelection } from "./use_node_graph_selection";

afterEach(cleanup);

const NO_NODES: readonly string[] = [];

/** The canvas's selection for a caller that takes up each link it is told of only when told to. */
function selectionDrawn(selectedLinkId: string | null = null) {
  const onNodesSelected = vi.fn();
  const onLinkSelected = vi.fn();
  const nodeById = new Map();
  const { result, rerender } = renderHook(({ linkId }) => useNodeGraphSelection(NO_NODES, nodeById, onNodesSelected, linkId, onLinkSelected), { initialProps: { linkId: selectedLinkId } });
  const click = (...changes: [id: string, selected: boolean][]) => act(() => result.current.followTheLinkChanges(changes.map(([id, selected]) => ({ type: "select", id, selected }))));
  return { links: () => [...result.current.selectedLinkIds], click, callerSelects: (linkId: string | null) => rerender({ linkId }), pressTheCanvas: () => act(() => result.current.selectNothing()), onNodesSelected, onLinkSelected };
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
