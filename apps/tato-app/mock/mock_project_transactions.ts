// The mock's change feed for its open project: a few transactions by the person, an agent and the
// runtime, on its `main` project, newest first, and the actions the runtime refused, as the runtime's
// `streamlib://project/<project>/transactions` resource holds them. Undo and redo follow the
// runtime's per-author rule (`what_the_author_can_undo_and_redo` in streamlib's project
// repository): an author's edits are undone newest first, an undo can be redone until that author's
// next edit, and every undo and redo is a transaction of its own; each edit and redo carries the
// `undo_state` that rule gives it, and an undo or redo refused is kept as the runtime keeps it.
// `?history=empty` opens a project with no transactions, and `?history=pending_change` one an agent edited for one
// request, held as one pending change until it is accepted or undone, its values put back one by one.

import { mockGraphNodeIdOf, mockCompIdOf, mockCompLocationOf } from "./mock_comp_fixtures";
import { mockRecordedGraphOfThePulseStageSample } from "./mock_recordings";
import type {
  JsonValue,
  PendingChange,
  PendingChangeSettling,
  PendingChangeValue,
  PendingChangeValueAddress,
  ProjectActionRefusal,
  ProjectTransaction,
  ProjectTransactionAuthor,
  ProjectTransactions,
  ProjectTransactionsReading,
  RefusedProjectAction,
} from "../src/shared/tatolab_backend_contract";

/** What `?history=` names. */
export type MockProjectHistoryScenario = "edited" | "empty" | "pending_change";

/** The scenario `?history=` names: `edited` unless it names another. */
export function mockProjectHistoryScenarioNamed(historyInTheQuery: string | null): MockProjectHistoryScenario {
  return historyInTheQuery === "empty" || historyInTheQuery === "pending_change" ? historyInTheQuery : "edited";
}

/** The transaction one undoes or redoes, or the pending change one takes back or accepts. */
type MockTransactionLineage = { undoes?: string; redoes?: string; takes_back?: string[]; accepts_change?: string };

/** The transaction of the number `number`, counted from the project's first, `applied_at` seven minutes after the one before it. */
export function mockTransaction(
  number: number,
  author: { kind: string; name: string },
  operations: JsonValue[],
  inverseOperations: JsonValue[],
  lineage: MockTransactionLineage = {},
): ProjectTransaction {
  const hex = number.toString(16).padStart(4, "0");
  return {
    format_version: 2,
    transaction: `5b0e${hex}-0000-4000-8000-00000000${hex}`,
    commit: `c0ffee${hex}`.padEnd(40, "0"),
    parent_commit: number === 1 ? null : `c0ffee${(number - 1).toString(16).padStart(4, "0")}`.padEnd(40, "0"),
    author_kind: author.kind,
    author_name: author.name,
    operations,
    inverse_operations: inverseOperations,
    undoes: lineage.undoes ?? null,
    redoes: lineage.redoes ?? null,
    takes_back: lineage.takes_back ?? [],
    accepts_change: lineage.accepts_change ?? null,
    idempotency_key: null,
    undo_state: lineage.undoes === undefined ? "applied" : null,
    applied_at: mockAppliedAt(number),
  };
}

function mockAppliedAt(number: number): string {
  return new Date(Date.UTC(2026, 10, 9, 18, 0) + number * 7 * 60_000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** What a mock history refusal names beside its action and words: the general code `refused`, and no place or suggested call. */
const MOCK_HISTORY_REFUSAL_NAMING_NOTHING: Omit<ProjectActionRefusal, "action" | "refused_operation_index" | "runtime_words"> = {
  refusal_code: "refused",
  refused_node: null,
  refused_link: null,
  refused_input: null,
  refused_params_pointer: null,
  refused_file: null,
  suggested_call: null,
};

function mockRefusedUndoOrRedo(author: ProjectTransactionAuthor, undoOrRedo: "undo" | "redo", runtimeWords: string, refusedAt: string): RefusedProjectAction {
  return {
    author_kind: author.kind,
    author_name: author.name,
    mode: "commit",
    operations: [],
    idempotency_key: null,
    refusal: { ...MOCK_HISTORY_REFUSAL_NAMING_NOTHING, action: undoOrRedo, refused_operation_index: null, runtime_words: runtimeWords },
    refused_at: refusedAt,
  };
}

/** The person editing in the mock Studio, whose edits the mock history records under them. */
export const MOCK_PERSON_EDITING_IN_STUDIO = { kind: "person", name: "Sam" } as const;
const YOU = MOCK_PERSON_EDITING_IN_STUDIO;
const REFUSED_ACTIONS_THE_RUNTIME_KEEPS = 100;
const CLAUDE = { kind: "agent", name: "claude-code" } as const;
const THE_RUNTIME = { kind: "runtime", name: "tatolab" };

/** The mock project's transactions, oldest first, each operation in the shape the runtime records it (`ProjectOperation`): a graph one names its project by its asset's UUID and its nodes by UUID. */
function mockTransactionsOldestFirst(projectDirectory: string, scenario: MockProjectHistoryScenario): { transactions: ProjectTransaction[]; pendingChanges: PendingChange[] } {
  const mainCompAddress = { project_directory: projectDirectory, comp_name: "main" };
  const mainComp = mockCompLocationOf(mainCompAddress).comp_asset;
  const mainCompId = mockCompIdOf(mainCompAddress);
  const recordedNodes = mockRecordedGraphOfThePulseStageSample().nodes;
  const nodeOf = (nodeName: string) => {
    const node = recordedNodes.find((recorded) => recorded.name === nodeName);
    if (node === undefined) throw new Error(`Pulse Stage's recorded graph holds no node ${nodeName}`);
    return mockGraphNodeIdOf(mainCompId, node);
  };
  const warmLut = { asset: "a7c1e0d2-5b3f-4e8a-9d61-0f2c4b8e7a15", kind: "data", path: "media/warm.cube", content_sha256: "9f".repeat(32), content_byte_len: 1_048_576, import_settings: {} };
  const imported = mockTransaction(1, YOU, [{ operation: "import_asset", asset: warmLut }], [{ operation: "delete_asset", asset: warmLut }]);
  const micLevelsBefore = { type: "nodes.mic_levels:mic_levels", config: { bands: 8 }, fragment: { nodes: [], links: [] } };
  const micLevelsAfter = { type: "nodes.mic_levels:mic_levels", config: { bands: 16 }, fragment: { nodes: [], links: [] } };
  const refreshed = mockTransaction(
    2,
    THE_RUNTIME,
    [{ comp: mainComp, operation: "refresh_fragment", node: "e3b0c442-98fc-4c14-9afb-f4c8996fb924", from: micLevelsBefore, to: micLevelsAfter }],
    [{ comp: mainComp, operation: "refresh_fragment", node: "e3b0c442-98fc-4c14-9afb-f4c8996fb924", from: micLevelsAfter, to: micLevelsBefore }],
  );
  const renamed = mockTransaction(
    3,
    YOU,
    [{ comp: mainComp, operation: "rename_node", node: nodeOf("kaleidoscope"), from: "fold", to: "kaleidoscope" }],
    [{ comp: mainComp, operation: "rename_node", node: nodeOf("kaleidoscope"), from: "kaleidoscope", to: "fold" }],
  );
  const glow = { id: nodeOf("glow"), name: "glow", type: "nodes.looks:glow_look", config: { passes: 3, strength: 0.9 } };
  const glowLinks = [{ source: { node: nodeOf("kaleidoscope"), port: "result" }, target: { node: glow.id, port: "video_in" } }];
  const added = mockTransaction(4, CLAUDE, [{ comp: mainComp, operation: "add_node", node: glow, links: glowLinks }], [{ comp: mainComp, operation: "remove_node", node: glow.id, links: glowLinks }]);
  if (scenario === "pending_change") {
    const [beat, title] = [nodeOf("beat"), nodeOf("title")];
    const glowWired = [...glowLinks, { source: { node: glow.id, port: "video_out" }, target: { node: title, port: "video_in" } }];
    const beatSet = (from: number, to: number) => ({ comp: mainComp, operation: "set_node_input_value", node: beat, input: "beats_per_minute", from, to });
    const followSet = (from: number, to: number) => ({ comp: mainComp, operation: "set_node_input_value", node: nodeOf("follow"), input: "rate", from, to });
    const glowAdded = mockTransaction(4, CLAUDE, [{ comp: mainComp, operation: "add_node", node: glow, links: glowWired }], [{ comp: mainComp, operation: "remove_node", node: glow.id, links: glowWired }]);
    const valuesSet = mockTransaction(5, CLAUDE, [beatSet(96, 120), followSet(0.6, 0.35)], [followSet(0.35, 0.6), beatSet(120, 96)]);
    const valueOf = (node: string, input: string, before: number, after: number) => ({ comp: mainComp, node, input, member: null, old_value: before, new_value: after, value_now: after });
    const pending: PendingChange = {
      change: "glow-and-tempo",
      request_text: "Add a glow over the kaleidoscope and make the beat faster",
      author_kind: CLAUDE.kind,
      author_name: CLAUDE.name,
      transactions: [glowAdded.transaction, valuesSet.transaction],
      nodes_added: [{ comp: mainComp, node: glow.id, name: glow.name, type: glow.type }],
      nodes_removed: [],
      links_added: glowWired.map(({ source, target }) => ({ comp: mainComp, source: { ...source, member: null }, target: { ...target, member: null } })),
      links_removed: [],
      values_changed: [valueOf(beat, "beats_per_minute", 96, 120), valueOf(nodeOf("follow"), "rate", 0.6, 0.35)],
      other_operations: [],
    };
    return { transactions: [imported, refreshed, renamed, glowAdded, valuesSet], pendingChanges: [pending] };
  }
  // An edit from before contract version 4: its history still serves it as `set_node_config`.
  const fitted = mockTransaction(
    5,
    YOU,
    [{ comp: mainComp, operation: "set_node_config", node: nodeOf("click"), from: { volume: 0.8 }, to: { volume: 0.4 } }],
    [{ comp: mainComp, operation: "set_node_config", node: nodeOf("click"), from: { volume: 0.4 }, to: { volume: 0.8 } }],
  );
  const fittedUndone = mockTransaction(6, YOU, fitted.inverse_operations, fitted.operations, { undoes: fitted.transaction });
  return { transactions: [imported, refreshed, renamed, added, fitted, fittedUndone], pendingChanges: [] };
}

/** The redo claude-code asked for after its edit, refused in the runtime's recorded words. */
function mockRefusedActionsNewestFirst(): RefusedProjectAction[] {
  return [mockRefusedUndoOrRedo(CLAUDE, "redo", `${CLAUDE.name} has undone nothing that is left to redo`, mockAppliedAt(4.5))];
}

function lastPositionOf(transactions: readonly ProjectTransaction[], transaction: string): number {
  for (let position = transactions.length - 1; position >= 0; position -= 1) if (transactions[position]?.transaction === transaction) return position;
  return -1;
}

function isTheAuthor(transaction: ProjectTransaction, author: { kind: string; name: string }): boolean {
  return transaction.author_kind === author.kind && transaction.author_name === author.name;
}

/** The mock project's change feed, and its undo and redo. */
export class MockProjectTransactions {
  private readonly transactionsOldestFirst: ProjectTransaction[];
  private pendingChanges: PendingChange[];
  private readonly refusedActionsNewestFirst: RefusedProjectAction[];
  private readonly listeners = new Set<(reading: ProjectTransactionsReading) => void>();

  constructor(
    private readonly project: string,
    private readonly projectDirectory: string,
    scenario: MockProjectHistoryScenario,
  ) {
    const history = scenario === "empty" ? { transactions: [], pendingChanges: [] } : mockTransactionsOldestFirst(projectDirectory, scenario);
    this.transactionsOldestFirst = history.transactions;
    this.pendingChanges = history.pendingChanges;
    this.refusedActionsNewestFirst = scenario === "empty" ? [] : mockRefusedActionsNewestFirst();
  }

  /** The feed as the runtime's resource holds it. */
  read(): ProjectTransactionsReading {
    const undoStates = this.undoStateOfEachEditAndRedo();
    const projectTransactions: ProjectTransactions = {
      project: this.project,
      project_directory: this.projectDirectory,
      transactions: [...this.transactionsOldestFirst].reverse().map((transaction) => ({ ...transaction, undo_state: undoStates.get(transaction.transaction) ?? null })),
      refused_actions: this.refusedActionsNewestFirst,
      pending_changes: this.pendingChanges,
    };
    return { kind: "read", project_transactions: structuredClone(projectTransactions) };
  }

  /** Calls `listener` with the feed after each transaction; the answer stops it. */
  onChanged(listener: (reading: ProjectTransactionsReading) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Undo `author`'s latest transaction not undone yet, in the runtime's words when there is none or `whyTheUndoIsRefused` gives a reason. */
  undo(author: ProjectTransactionAuthor, whyTheUndoIsRefused: (undone: ProjectTransaction) => string | null = () => null): ProjectTransaction {
    const undone = this.whatTheAuthorCanUndoAndRedo(author).undoable.at(-1);
    if (undone === undefined) throw this.refuse(author, "undo", `${author.name} has no transaction left to undo`);
    const refusal = whyTheUndoIsRefused(undone);
    if (refusal !== null) throw this.refuse(author, "undo", refusal);
    return this.apply(author, undone.inverse_operations, undone.operations, { undoes: undone.transaction });
  }

  /** Redo what `author`'s latest undo reversed, in the runtime's words when there is none. */
  redo(author: ProjectTransactionAuthor): ProjectTransaction {
    const redone = this.whatTheAuthorCanUndoAndRedo(author).redoable.at(-1);
    if (redone === undefined) throw this.refuse(author, "redo", `${author.name} has undone nothing that is left to redo`);
    return this.apply(author, redone.operations, redone.inverse_operations, { redoes: redone.transaction });
  }

  /** Settle the pending change `change` as `author`: accepted by a transaction holding no operation, undone by the inverse of each of its edits, or the values named put back while the rest stays pending. */
  settleThePendingChange(author: ProjectTransactionAuthor, change: string, settling: PendingChangeSettling): ProjectTransaction {
    const pending = this.pendingChanges.find((waiting) => waiting.change === change);
    if (pending === undefined) throw `the project holds no pending change ${change}`;
    if (settling.kind === "put_values_back") {
      const isPutBack = (value: PendingChangeValueAddress) => settling.values.some((named) => named.comp === value.comp && named.node === value.node && named.input === value.input && named.member === value.member);
      const putBack = pending.values_changed.filter(isPutBack);
      const setTo = (value: PendingChangeValue, from: JsonValue, to: JsonValue) => ({ comp: value.comp, operation: "set_node_input_value", node: value.node, input: value.input, from, to });
      this.pendingChanges = this.pendingChanges.map((waiting) =>
        waiting === pending ? { ...pending, values_changed: pending.values_changed.map((value) => (isPutBack(value) ? { ...value, value_now: value.old_value } : value)) } : waiting,
      );
      return this.apply(author, putBack.map((value) => setTo(value, value.value_now, value.old_value)), putBack.map((value) => setTo(value, value.old_value, value.value_now)), {});
    }
    this.pendingChanges = this.pendingChanges.filter((waiting) => waiting !== pending);
    if (settling.kind === "accept") return this.apply(author, [], [], { accepts_change: change });
    const editsOldestFirst = this.transactionsOldestFirst.filter((transaction) => pending.transactions.includes(transaction.transaction));
    return this.apply(
      author,
      [...editsOldestFirst].reverse().flatMap((edit) => edit.inverse_operations),
      editsOldestFirst.flatMap((edit) => edit.operations),
      { takes_back: [...editsOldestFirst].reverse().map((edit) => edit.transaction) },
    );
  }

  /** Keeps the refusal as the runtime keeps it, tells each listener, and answers the tool's words. */
  private refuse(author: ProjectTransactionAuthor, undoOrRedo: "undo" | "redo", runtimeWords: string): string {
    const latestAppliedAt = this.transactionsOldestFirst.at(-1)?.applied_at ?? mockAppliedAt(0);
    this.refusedActionsNewestFirst.unshift(mockRefusedUndoOrRedo(author, undoOrRedo, runtimeWords, latestAppliedAt));
    this.refusedActionsNewestFirst.splice(REFUSED_ACTIONS_THE_RUNTIME_KEEPS);
    this.tellTheListeners();
    return `${undoOrRedo} failed: ${runtimeWords}`;
  }

  private tellTheListeners(): ProjectTransactionsReading {
    const reading = this.read();
    for (const listener of this.listeners) listener(structuredClone(reading));
    return reading;
  }

  /** Record a graph transaction `author` applied, with what undoes it. */
  record(author: ProjectTransactionAuthor, operations: JsonValue[], inverseOperations: JsonValue[]): ProjectTransaction {
    return this.apply(author, operations, inverseOperations, {});
  }

  private apply(author: ProjectTransactionAuthor, operations: JsonValue[], inverseOperations: JsonValue[], lineage: MockTransactionLineage): ProjectTransaction {
    const applied = mockTransaction(this.transactionsOldestFirst.length + 1, author, operations, inverseOperations, lineage);
    this.transactionsOldestFirst.push(applied);
    const reading = this.tellTheListeners();
    const appliedAsRead = reading.kind === "read" ? reading.project_transactions.transactions.find((transaction) => transaction.transaction === applied.transaction) : undefined;
    return structuredClone(appliedAsRead ?? applied);
  }

  /** Each edit and redo's `undo_state`, the same for an edit and every redo of it; an undo has none. */
  private undoStateOfEachEditAndRedo(): Map<string, string> {
    const editOfTheTransaction = new Map<string, string>();
    for (const transaction of this.transactionsOldestFirst) {
      if (transaction.undoes !== null || transaction.accepts_change !== null) continue;
      editOfTheTransaction.set(transaction.transaction, transaction.redoes === null ? transaction.transaction : (editOfTheTransaction.get(transaction.redoes) ?? transaction.redoes));
    }
    const undoStateOfTheEdit = new Map<string, string>();
    const undone = new Set(this.transactionsOldestFirst.flatMap((transaction) => transaction.undoes ?? []));
    const takenBack = new Set(this.transactionsOldestFirst.flatMap((transaction) => (undone.has(transaction.transaction) ? [] : transaction.takes_back)));
    const authors = new Map(this.transactionsOldestFirst.map((transaction) => [`${transaction.author_kind}\u0000${transaction.author_name}`, { kind: transaction.author_kind, name: transaction.author_name }]));
    for (const author of authors.values()) {
      const { undoable, redoable } = this.whatTheAuthorCanUndoAndRedo(author);
      for (const transaction of undoable) if (!takenBack.has(transaction.transaction)) undoStateOfTheEdit.set(editOfTheTransaction.get(transaction.transaction) ?? transaction.transaction, "applied");
      for (const transaction of redoable) undoStateOfTheEdit.set(editOfTheTransaction.get(transaction.transaction) ?? transaction.transaction, "undone_redoable");
    }
    return new Map(
      [...editOfTheTransaction].map(([transaction, edit]) => [transaction, undoStateOfTheEdit.get(edit) ?? "undone_not_redoable"]),
    );
  }

  private whatTheAuthorCanUndoAndRedo(author: { kind: string; name: string }): { undoable: ProjectTransaction[]; redoable: ProjectTransaction[] } {
    const undoable: ProjectTransaction[] = [];
    const redoable: ProjectTransaction[] = [];
    for (const transaction of this.transactionsOldestFirst) {
      if (!isTheAuthor(transaction, author) || transaction.accepts_change !== null) continue;
      if (transaction.undoes !== null) {
        const position = lastPositionOf(undoable, transaction.undoes);
        if (position !== -1) redoable.push(...undoable.splice(position, 1));
      } else if (transaction.redoes !== null) {
        const position = lastPositionOf(redoable, transaction.redoes);
        if (position !== -1) {
          redoable.splice(position, 1);
          undoable.push(transaction);
        }
      } else {
        redoable.length = 0;
        undoable.push(transaction);
      }
    }
    return { undoable, redoable };
  }
}
