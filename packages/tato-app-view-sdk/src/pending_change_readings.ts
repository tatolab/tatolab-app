// What the runtime says of an agent's edits for one request that nobody has accepted or undone yet, and what a person
// settles about them.

import type { JsonValue } from "./studio_readings.js";

/** One node a pending change added or removed, in the comp whose asset `comp` names. */
export type PendingChangeNode = { comp: string; node: string; name: string; type: string };

/** One end of a link a pending change made or took out: a node by UUID, its port, and the member of a bundle it names, `null` for the whole port. */
export type PendingChangeLinkEnd = { node: string; port: string; member: string | null };

/** One link a pending change made or took out, in the comp whose asset `comp` names. */
export type PendingChangeLink = { comp: string; source: PendingChangeLinkEnd; target: PendingChangeLinkEnd };

/** One input a pending change's value is on: a node by UUID, its input, and the member of a bundle input, `null` for the whole input. */
export type PendingChangeValueAddress = { comp: string; node: string; input: string; member: string | null };

/** One input value a pending change changed: before it, as it left it, and now; `null` where the input held none. */
export type PendingChangeValue = PendingChangeValueAddress & { old_value: JsonValue; new_value: JsonValue; value_now: JsonValue };

/** Every edit made for one request, neither accepted nor undone yet, as the runtime's `list_pending_changes` sums them up: what a later edit of it took back is left out. */
export type PendingChange = {
  /** The request's id, which names the change. */
  change: string;
  /** The request, in the words its first edit carried. */
  request_text: string;
  author_kind: string;
  author_name: string;
  /** The UUID of each transaction it holds, oldest first. */
  transactions: string[];
  nodes_added: PendingChangeNode[];
  nodes_removed: PendingChangeNode[];
  links_added: PendingChangeLink[];
  links_removed: PendingChangeLink[];
  values_changed: PendingChangeValue[];
  /** Everything else it did, in order, as history records it. */
  other_operations: JsonValue[];
};

/** What the person settles about a pending change: accept it as it stands, undo all of it at once, or put single values back while the rest stays pending. */
export type PendingChangeSettling = { kind: "accept" } | { kind: "undo" } | { kind: "put_values_back"; values: PendingChangeValueAddress[] };

/** A project as it was before one of its pending changes, open on the runtime as a duplicate beside it: each comp the two share, by its asset in the project and in the duplicate. Its nodes keep their ids. */
export type ProjectBeforeAChange = { comps: { comp: string; before: string }[] };

/** The project before a pending change once the runtime has made and opened it, or why it is not shown. */
export type ProjectBeforeAChangeReading = { kind: "shown"; before: ProjectBeforeAChange } | { kind: "not_shown"; because: string };
