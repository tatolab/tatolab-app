import { expect, test } from "vitest";
import { MockProjectTransactions } from "./mock_project_transactions";
import type { ProjectTransactionsReading } from "../src/shared/tatolab_backend_contract";

const SAM = { kind: "person", name: "Sam" } as const;
const CLAUDE = { kind: "agent", name: "claude-code" } as const;

function transactionsOf(reading: ProjectTransactionsReading) {
  return reading.kind === "read" ? reading.project_transactions.transactions : expect.unreachable(reading.because);
}

function refusedActionsOf(reading: ProjectTransactionsReading) {
  return reading.kind === "read" ? reading.project_transactions.refused_actions : expect.unreachable(reading.because);
}

test("undo and redo follow the runtime's per-author rule, each a transaction of its own told to every listener", () => {
  const history = new MockProjectTransactions("p", "/w/pattern", "edited");
  const readingsHeard: ProjectTransactionsReading[] = [];
  history.onChanged((reading) => readingsHeard.push(reading));
  const [samsUndo, , , samsRename] = transactionsOf(history.read());

  const samsRedo = history.redo(SAM);
  expect(samsRedo.redoes).toBe(samsUndo?.undoes);
  const undoneAgain = history.undo(SAM);
  expect(undoneAgain.undoes).toBe(samsRedo.transaction);
  expect(history.undo(SAM).undoes).toBe(samsRename?.transaction);
  const claudesUndo = history.undo(CLAUDE);
  expect(claudesUndo).toMatchObject({ author_kind: "agent", author_name: "claude-code" });
  expect(() => history.undo(CLAUDE)).toThrow("undo failed: claude-code has no transaction left to undo");
  expect(transactionsOf(readingsHeard.at(-1) ?? history.read())[0]?.transaction).toBe(claudesUndo.transaction);
  expect(readingsHeard).toHaveLength(5);
  expect(refusedActionsOf(history.read())[0]).toMatchObject({ author_name: "claude-code", refusal: { action: "undo", runtime_words: "claude-code has no transaction left to undo" } });
});

test("each edit carries the undo_state the per-author rule gives it, shared by its redos; an undo carries none", () => {
  const history = new MockProjectTransactions("p", "/w/pattern", "edited");
  const undoStates = () => transactionsOf(history.read()).map((transaction) => [transaction.author_name, transaction.undoes === null ? (transaction.redoes === null ? "edit" : "redo") : "undo", transaction.undo_state]);
  expect(undoStates()).toEqual([
    ["Sam", "undo", null],
    ["Sam", "edit", "undone_redoable"],
    ["claude-code", "edit", "applied"],
    ["Sam", "edit", "applied"],
    ["tatolab", "edit", "applied"],
    ["Sam", "edit", "applied"],
  ]);

  const samsRedo = history.redo(SAM);
  expect(samsRedo.undo_state).toBe("applied");
  history.undo(SAM);
  history.undo(SAM);
  expect(undoStates().slice(0, 5)).toEqual([
    ["Sam", "undo", null],
    ["Sam", "undo", null],
    ["Sam", "redo", "undone_redoable"],
    ["Sam", "undo", null],
    ["Sam", "edit", "undone_redoable"],
  ]);
});

test("the edited project holds a refusal the runtime kept, in its recorded words", () => {
  expect(refusedActionsOf(new MockProjectTransactions("p", "/w/pattern", "edited").read())).toMatchObject([
    { author_kind: "agent", author_name: "claude-code", operations: [], refusal: { action: "redo", runtime_words: "claude-code has undone nothing that is left to redo" } },
  ]);
  expect(refusedActionsOf(new MockProjectTransactions("p", "/w/pattern", "empty").read())).toEqual([]);
});

test("an empty history has nothing to undo or redo, in the runtime's words", () => {
  const history = new MockProjectTransactions("p", "/w/pattern", "empty");
  expect(transactionsOf(history.read())).toEqual([]);
  expect(() => history.undo(SAM)).toThrow("undo failed: Sam has no transaction left to undo");
  expect(() => history.redo(SAM)).toThrow("redo failed: Sam has undone nothing that is left to redo");
});

test("an agent's pending change is settled as the runtime settles one: accepted by a transaction with no undo, or undone whole by one its author can undo", () => {
  const pendingChangesOf = (history: MockProjectTransactions) => {
    const reading = history.read();
    return reading.kind === "read" ? reading.project_transactions.pending_changes : expect.unreachable(reading.because);
  };
  const undoStateOf = (history: MockProjectTransactions, transaction: string | undefined) => transactionsOf(history.read()).find((held) => held.transaction === transaction)?.undo_state;
  const accepting = new MockProjectTransactions("p", "/w/pattern", "pending_change");
  const [accepted] = pendingChangesOf(accepting);
  const acceptance = accepting.settleThePendingChange(SAM, accepted?.change ?? "", { kind: "accept" });
  expect(acceptance).toMatchObject({ accepts_change: accepted?.change, operations: [], undo_state: null });
  expect(pendingChangesOf(accepting)).toEqual([]);
  expect(undoStateOf(accepting, accepted?.transactions[0])).toBe("applied");

  const undoing = new MockProjectTransactions("p", "/w/pattern", "pending_change");
  const [undone] = pendingChangesOf(undoing);
  const [value] = undone?.values_changed ?? [];
  if (undone === undefined || value === undefined) return expect.unreachable("the mock holds a change with a value");
  undoing.settleThePendingChange(SAM, undone.change, { kind: "put_values_back", values: [value] });
  expect(pendingChangesOf(undoing)[0]?.values_changed[0]?.value_now).toEqual(value.old_value);
  const tookBack = undoing.settleThePendingChange(SAM, undone.change, { kind: "undo" });
  expect(new Set(tookBack.takes_back)).toEqual(new Set(undone.transactions));
  expect(undoStateOf(undoing, undone.transactions[0])).toBe("undone_not_redoable");
  undoing.undo(SAM);
  expect(undoStateOf(undoing, undone.transactions[0])).toBe("applied");
  expect(() => undoing.settleThePendingChange(SAM, "gone", { kind: "accept" })).toThrow("holds no pending change gone");
});
