// What the mock runtime announces of a transaction that sets input values: for each input it set in
// a project the window follows, what that input reads now, as `input_value_changed` carries it.

import { inputValueReadOfThePort, memberValueReadsOfThePort, type CompGraph, type CompGraphAction, type CompGraphInputValueChange } from "../src/shared/tatolab_backend_contract";
import type { MockCompGraphTarget } from "./mock_graph_transactions";

/** A change of what one input reads, in the project `comp_id`. */
export interface MockInputValueChanged {
  readonly comp_id: string;
  readonly change: CompGraphInputValueChange;
}

/** What each input, or member of a bundle input, `actions` set reads now, in the graph `followedGraphOf` renders of each followed project a target of the open project names; nothing for a project not followed. */
export function inputValuesChangedBy(actions: readonly CompGraphAction[], graphTargets: ReadonlyMap<string, MockCompGraphTarget>, followedGraphOf: (compId: string) => CompGraph | null): MockInputValueChanged[] {
  return actions.flatMap((action) => {
    if (action.operation !== "set_node_input_value") return [];
    const compId = graphTargets.get(action.comp)?.comp_id;
    const graph = compId === undefined ? null : followedGraphOf(compId);
    const node = graph?.nodes.find((candidate) => candidate.id === action.node || candidate.name === action.node);
    const port = node?.ports.inputs.find((input) => input.name === action.input);
    const member = action.member ?? null;
    const valueRead = port === undefined ? null : member === null ? inputValueReadOfThePort(port) : (memberValueReadsOfThePort(port).find((row) => row.member === member)?.value_read ?? null);
    return compId === undefined || node === undefined || valueRead === null ? [] : [{ comp_id: compId, change: { node: node.id, input: action.input, member, value_read: valueRead } }];
  });
}
