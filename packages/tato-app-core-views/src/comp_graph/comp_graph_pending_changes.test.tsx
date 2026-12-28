import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { PendingChange, PendingChangeSettling } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { changeMarksOf, CompGraphPendingChangeBars, pendingChangesInTheComp } from "./comp_graph_pending_changes";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const COMP = "30c076a8-91cc-4340-9e15-9b89ca6c0b45";
const FOLLOW = aGraphNode("follow", { id: "follow-id", type: "Follow", inputs: [aGraphPort("rate")], outputs: [aGraphPort("result")] });
const GLOW = aGraphNode("glow", { id: "glow-id", type: "Glow", inputs: [aGraphPort("strength")], outputs: [] });
const GRAPH = aCompGraph([FOLLOW, GLOW], [aGraphLink("follow-to-glow", ["follow", "result"], ["glow", "strength"])]);

const CHANGE: PendingChange = {
  change: "r1",
  request_text: "Make it glow",
  author_kind: "agent",
  author_name: "claude-code",
  transactions: ["t1"],
  nodes_added: [{ comp: COMP, node: "glow-id", name: "glow", type: "Glow" }, { comp: COMP, node: "inside-a-subgraph-id", name: "blur", type: "Blur" }],
  nodes_removed: [],
  links_added: [{ comp: COMP, source: { node: "follow-id", port: "result", member: null }, target: { node: "glow-id", port: "strength", member: null } }],
  links_removed: [],
  values_changed: [
    { comp: COMP, node: "follow-id", input: "rate", member: null, old_value: 0.6, new_value: 0.35, value_now: 0.35 },
    { comp: COMP, node: "glow-id", input: "strength", member: null, old_value: null, new_value: 2, value_now: 2 },
  ],
  other_operations: [],
};

test("the level's added cards and links are marked, and a value changed on a card that was there says what it was and is put back alone", () => {
  const settled: [string, PendingChangeSettling][] = [];
  const marks = changeMarksOf(GRAPH, [CHANGE], { canPutBack: true, settle: (change, settling) => settled.push([change.change, settling]) });
  expect([...(marks?.added_node_ids ?? [])]).toEqual(["glow"]);
  expect([...(marks?.added_link_ids ?? [])]).toEqual(["follow-to-glow"]);
  expect([...(marks?.changed_values_by_node_id.keys() ?? [])]).toEqual(["follow"]);
  const [rate] = marks?.changed_values_by_node_id.get("follow") ?? [];
  expect(rate).toMatchObject({ input_words: "Rate", change_words: "was 0.6 → 0.35" });
  rate?.onPutBack();
  expect(settled).toEqual([["r1", { kind: "put_values_back", values: [{ comp: COMP, node: "follow-id", input: "rate", member: null }] }]]);
  expect(changeMarksOf(GRAPH, [], { canPutBack: true, settle: () => undefined })).toBeNull();
});

test("a change shows on the comps it did something in alone, one that only moved cards too", () => {
  const arranged: PendingChange = { ...CHANGE, change: "r2", nodes_added: [], links_added: [], values_changed: [], other_operations: [{ comp: "another", operation: "set_studio_fields" }] };
  expect(pendingChangesInTheComp([CHANGE, arranged], COMP).map(({ change }) => change)).toEqual(["r1"]);
  expect(pendingChangesInTheComp([CHANGE, arranged], "another").map(({ change }) => change)).toEqual(["r2"]);
  expect(pendingChangesInTheComp([CHANGE], null)).toEqual([]);
});

test("the bar over the graph names the request and what it did, and its buttons accept or undo that change", () => {
  const settled: [string, PendingChangeSettling][] = [];
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  act(() => root.render(<CompGraphPendingChangeBars pendingChanges={[CHANGE]} isSettling={false} settle={(change, settling) => settled.push([change.change, settling])} />));
  expect(container.querySelector("[data-comp-graph-pending-change=r1]")?.textContent).toContain("Make it glowclaude-code · 2 nodes added · 1 wire · 2 values changed");
  for (const action of ["accept", "undo"]) act(() => container.querySelector<HTMLButtonElement>(`[data-pending-change-action=${action}]`)?.click());
  expect(settled).toEqual([
    ["r1", { kind: "accept" }],
    ["r1", { kind: "undo" }],
  ]);
});
