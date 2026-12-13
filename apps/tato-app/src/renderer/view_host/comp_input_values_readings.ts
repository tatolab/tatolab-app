// One project's input values as the host serves them to its views: every input's value at every
// level as the comp's latest graph reading holds it, with each change the runtime announced since
// applied on top, so a value set live reaches every view with no graph read. A change announced
// while a read is in flight may be missing from what that read answers, so it is applied again once
// the read lands; one announced before the read started is in the read already.

import { fragmentOfTheNode, inputValueReadOfThePort, memberValueReadsOfThePort, type CompGraph, type CompGraphInputValueChange, type CompGraphNode } from "../../shared/tatolab_backend_contract";
import type { CompInputValue, CompInputValuesReading } from "./studio_view_contract";
import { jsonTextOf } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The values of one graph reading, each input's by its node, its name and, on a bundle input, each member's name. */
interface ValuesOfAReading {
  readonly comp_asset: string | null;
  readonly values: Map<string, CompInputValue>;
}

const keyOfTheInput = (nodeId: string, input: string, member: string | null): string => JSON.stringify([nodeId, input, member]);

/** Every input of `nodes` at `level`, each member of a bundle input, and those of the subgraphs inside them, that holds a value or names the link that feeds it. */
function keepTheValuesOfTheLevel(nodes: readonly CompGraphNode[], level: string[], kept: ValuesOfAReading): void {
  for (const node of nodes) {
    for (const port of node.ports.inputs) {
      const valueRead = inputValueReadOfThePort(port);
      if (valueRead !== null) kept.values.set(keyOfTheInput(node.id, port.name, null), { level, node_id: node.id, input: port.name, member: null, value_read: valueRead });
      for (const { member, value_read } of memberValueReadsOfThePort(port)) kept.values.set(keyOfTheInput(node.id, port.name, member), { level, node_id: node.id, input: port.name, member, value_read });
    }
    const fragment = fragmentOfTheNode(node);
    if (fragment !== null) keepTheValuesOfTheLevel(fragment.nodes, [...level, node.id], kept);
  }
}

function valuesOfTheReading(graph: CompGraph): ValuesOfAReading {
  const kept: ValuesOfAReading = { comp_asset: graph.asset ?? null, values: new Map() };
  keepTheValuesOfTheLevel(graph.nodes, [], kept);
  return kept;
}

const readTheSame = (a: CompInputValue["value_read"], b: CompInputValue["value_read"]): boolean => a.comes_from === b.comes_from && jsonTextOf(a.value) === jsonTextOf(b.value);

/** Apply `change` to `kept`, answering the input's new value; `null` when the reading holds no such input, or it already reads that. */
function applyTheChange(kept: ValuesOfAReading, change: CompGraphInputValueChange): CompInputValue | null {
  const key = keyOfTheInput(change.node, change.input, change.member);
  const before = kept.values.get(key);
  if (before === undefined || readTheSame(before.value_read, change.value_read)) return null;
  const after: CompInputValue = { ...before, value_read: change.value_read };
  kept.values.set(key, after);
  return after;
}

const valuesReadingOf = (kept: ValuesOfAReading): CompInputValuesReading => ({ kind: "values", comp_asset: kept.comp_asset, values: [...kept.values.values()] });

/** One project's input values, kept from its graph readings and the changes the runtime announces, told to each watcher. */
export class CompInputValuesReadings {
  private kept: ValuesOfAReading | null = null;
  /** The changes announced since the read in flight started; `null` while none is. */
  private changesSinceTheReadStarted: CompGraphInputValueChange[] | null = null;
  private readonly listeners = new Set<(reading: CompInputValuesReading) => void>();

  get watcherCount(): number {
    return this.listeners.size;
  }

  /** Tell `listener` every input's value once there is a reading, then each change. */
  watch(listener: (reading: CompInputValuesReading) => void): () => void {
    this.listeners.add(listener);
    if (this.kept !== null) listener(valuesReadingOf(this.kept));
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** A read of the graph starts: a change announced from now on may be missing from what it answers. */
  readStarting(): void {
    this.changesSinceTheReadStarted = [];
  }

  /** The read in flight landed with `graph`, or `null` when it failed; what it reads is told to every watcher. */
  readLanded(graph: CompGraph | null): void {
    const changesSinceTheReadStarted = this.changesSinceTheReadStarted ?? [];
    this.changesSinceTheReadStarted = null;
    if (graph === null) return;
    const kept = valuesOfTheReading(graph);
    for (const change of changesSinceTheReadStarted) applyTheChange(kept, change);
    this.kept = kept;
    // A reading like the last is told too: a view's value sent ahead waits for the runtime's word, which may be that nothing changed.
    this.tellEveryWatcher(valuesReadingOf(kept));
  }

  /** The runtime announced `change`: apply it to the values kept and tell every watcher, when it changes what an input reads. */
  takeTheChange(change: CompGraphInputValueChange): void {
    this.changesSinceTheReadStarted?.push(change);
    if (this.kept === null) return;
    const changed = applyTheChange(this.kept, change);
    if (changed === null) return;
    this.tellEveryWatcher({ kind: "changed", comp_asset: this.kept.comp_asset, change: changed });
  }

  private tellEveryWatcher(reading: CompInputValuesReading): void {
    for (const listener of [...this.listeners]) listener(reading);
  }
}
