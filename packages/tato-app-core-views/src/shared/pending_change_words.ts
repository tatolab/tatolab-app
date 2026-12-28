// What an agent's pending change did, in the words History and the graph say it in: every edit made for one request,
// neither accepted nor undone yet.

import { readableName } from "@tatolab/tato-app-view-sdk/pin_model/node_pins";
import { wordsOfAValueOfNoType } from "@tatolab/tato-app-view-sdk/pin_model/value_words";
import type { JsonValue, PendingChange, PendingChangeValue } from "@tatolab/tato-app-view-sdk/studio_readings";

function counted(count: number, one: string, many: string, verb: string): string[] {
  return count === 0 ? [] : [`${count} ${count === 1 ? one : many} ${verb}`.trimEnd()];
}

/** The values of `change` that still differ from what they were before it: one put back is changed no more. */
export function valuesStillChangedBy(change: PendingChange): PendingChangeValue[] {
  return change.values_changed.filter((value) => JSON.stringify(value.value_now) !== JSON.stringify(value.old_value));
}

/** "2 nodes added · 3 wires · 2 values changed", with what it took out and its other edits after them. */
export function pendingChangeSummaryWords(change: PendingChange): string {
  const words = [
    ...counted(change.nodes_added.length, "node", "nodes", "added"),
    ...counted(change.links_added.length, "wire", "wires", ""),
    ...counted(valuesStillChangedBy(change).length, "value", "values", "changed"),
    ...counted(change.nodes_removed.length, "node", "nodes", "removed"),
    ...counted(change.links_removed.length, "wire", "wires", "removed"),
    ...counted(change.other_operations.length, "other edit", "other edits", ""),
  ];
  return words.length === 0 ? "Nothing is left of it" : words.join(" · ");
}

function wordsOfAChangedValue(value: JsonValue): string {
  if (typeof value === "number") return String(Number(value.toPrecision(4)));
  return wordsOfAValueOfNoType(value) ?? "not set";
}

/** "was 0.4 → 0.8", and what it is now where a later edit set it again. */
export function changedValueWords({ old_value: oldValue, new_value: newValue, value_now: valueNow }: PendingChangeValue): string {
  const words = `was ${wordsOfAChangedValue(oldValue)} → ${wordsOfAChangedValue(newValue)}`;
  return JSON.stringify(valueNow) === JSON.stringify(newValue) ? words : `${words}, now ${wordsOfAChangedValue(valueNow)}`;
}

/** The input a changed value is on as its row names it, and the member of a bundle after it. */
export function changedValueInputWords({ input, member }: PendingChangeValue): string {
  return member === null ? readableName(input) : `${readableName(input)}.${member}`;
}
