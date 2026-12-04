// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { aGraphNode, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { ProjectGraphTransactionApplying, StreamGraph, StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { afterEach, expect, it, vi } from "vitest";
import { WatchedStudioValue } from "../view_host/watched_studio_value";
import { NodeMenuDialogsView, type NodeMenuSources } from "./node_menu_dialogs_view";

afterEach(cleanup);

/** The graph of `main` holding the node `kaleidoscope`, under the name `nodeName`. */
function graphWithTheNodeNamed(nodeName: string): StreamGraph {
  return aStreamGraph([aGraphNode(nodeName, { id: "uuid-kaleidoscope", type: "nodes.kaleidoscope:Kaleidoscope" })], [], { asset: "asset-main" });
}

it("keeps Rename node… as it is while the graph is read again with the node renamed before the runtime's answer, and says nothing went wrong", async () => {
  const graphReading = new WatchedStudioValue<StreamGraphReading>({ kind: "read", graph: graphWithTheNodeNamed("kaleidoscope") });
  let answerTheRename: (applying: ProjectGraphTransactionApplying) => void = () => undefined;
  const refusalsShown: string[] = [];
  const select = vi.fn();
  const onClosed = vi.fn();
  const sources: NodeMenuSources = {
    projectFolder: "/show",
    hostServices: {
      watchStreamGraph: (_stream, listener) => graphReading.watch(listener),
      transactInTheProject: () =>
        new Promise((resolve) => {
          answerTheRename = resolve;
        }),
    },
    select,
    showTheRefusal: (refusal) => refusalsShown.push(refusal),
  };
  render(<NodeMenuDialogsView question={{ kind: "rename_node", stream: "main", display_name: "main", node: "kaleidoscope", level: [] }} sources={sources} onClosed={onClosed} />);
  const newName = await waitFor(() => document.querySelector<HTMLInputElement>("[data-naming-dialog-name]") ?? expect.unreachable("no Rename node dialog"));
  fireEvent.change(newName, { target: { value: "Mirror Ball" } });
  fireEvent.click(screen.getByRole("button", { name: "Rename" }));

  act(() => graphReading.publish({ kind: "read", graph: graphWithTheNodeNamed("mirror-ball") }));
  expect(document.querySelector("[data-name-form-dialog=\"rename_node\"]")).not.toBeNull();
  expect(refusalsShown).toEqual([]);
  expect(onClosed).not.toHaveBeenCalled();

  await act(async () =>
    answerTheRename({
      kind: "applied",
      transaction: { mode: "commit", transaction: "t-1", commit: null, operations: [{ operation: "rename_node", node: "uuid-kaleidoscope", from: "kaleidoscope", to: "mirror-ball" }], added_nodes: [], connected_links: [], added_groups: [], added_notes: [] },
    }),
  );
  await waitFor(() => expect(select).toHaveBeenCalledWith({ kind: "node", stream: "main", node: "mirror-ball" }));
  expect(refusalsShown).toEqual([]);
});

it("says the node is gone when the graph no longer holds it as the question opens", async () => {
  const graphReading = new WatchedStudioValue<StreamGraphReading>({ kind: "read", graph: graphWithTheNodeNamed("glow") });
  const refusalsShown: string[] = [];
  const sources: NodeMenuSources = {
    projectFolder: "/show",
    hostServices: { watchStreamGraph: (_stream, listener) => graphReading.watch(listener), transactInTheProject: vi.fn() },
    select: vi.fn(),
    showTheRefusal: (refusal) => refusalsShown.push(refusal),
  };
  render(<NodeMenuDialogsView question={{ kind: "delete_node", stream: "main", display_name: "main", node: "kaleidoscope", level: [] }} sources={sources} onClosed={vi.fn()} />);
  await waitFor(() => expect(refusalsShown).toEqual(["kaleidoscope is no longer in main's graph."]));
});
