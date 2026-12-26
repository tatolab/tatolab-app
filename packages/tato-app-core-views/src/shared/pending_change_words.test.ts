import type { PendingChange, PendingChangeValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { changedValueInputWords, changedValueWords, pendingChangeSummaryWords } from "./pending_change_words";

const STREAM = "30c076a8-91cc-4340-9e15-9b89ca6c0b45";
const NOTHING_CHANGED: PendingChange = {
  change: "r1",
  request_text: "Make it glow",
  author_kind: "agent",
  author_name: "claude-code",
  transactions: ["t1"],
  nodes_added: [],
  nodes_removed: [],
  links_added: [],
  links_removed: [],
  values_changed: [],
  other_operations: [],
};
const end = (node: string) => ({ node, port: "image", member: null });
const link = { comp: STREAM, source: end("a"), target: end("b") };
const valueChanged = (value: Partial<PendingChangeValue>): PendingChangeValue => ({ comp: STREAM, node: "a", input: "rate", member: null, old_value: 0.4, new_value: 0.8, value_now: 0.8, ...value });

test("a change is summed up by what it added, wired and set, and a value put back is changed no more", () => {
  const node = (name: string) => ({ comp: STREAM, node: name, name, type: "nodes.looks:Glow" });
  const change = { ...NOTHING_CHANGED, nodes_added: [node("a"), node("b")], links_added: [link, link, link], values_changed: [valueChanged({}), valueChanged({ input: "gain" }), valueChanged({ input: "bias", value_now: 0.4 })] };
  expect(pendingChangeSummaryWords(change)).toBe("2 nodes added · 3 wires · 2 values changed");
  expect(pendingChangeSummaryWords({ ...NOTHING_CHANGED, nodes_removed: [node("a")], links_removed: [link], other_operations: [{ operation: "add_group" }] })).toBe("1 node removed · 1 wire removed · 1 other edit");
  expect(pendingChangeSummaryWords(NOTHING_CHANGED)).toBe("Nothing is left of it");
});

test("a changed value reads what it was and is, what a later edit made it since, and an input that held none", () => {
  expect(changedValueWords(valueChanged({}))).toBe("was 0.4 → 0.8");
  expect(changedValueWords(valueChanged({ new_value: 0.30000000000000004, value_now: 0.5 }))).toBe("was 0.4 → 0.3, now 0.5");
  expect(changedValueWords(valueChanged({ old_value: null, new_value: "soft", value_now: "soft" }))).toBe("was not set → soft");
  expect(changedValueInputWords(valueChanged({ input: "beats_per_minute" }))).toBe("Beats per minute");
  expect(changedValueInputWords(valueChanged({ input: "wave", member: "gain" }))).toBe("Wave.gain");
});
