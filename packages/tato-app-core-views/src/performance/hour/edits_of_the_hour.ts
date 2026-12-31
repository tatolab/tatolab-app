// The edits made to a project in the past hour, numbered from the oldest, and the marks they share on a chart.

import type { JsonValue, ProjectTransaction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeNamesTheFeedGives, whatATransactionChanged, whoMadeTheEdit } from "../../history/history_rows_of_the_feed";
import type { NodeNamesById, WhatAnEditChanged } from "../../history/what_an_edit_changed";

/** One edit of the hour. */
export interface EditOfTheHour {
  /** The edit's transaction. */
  readonly id: string;
  /** Which of the hour's edits it is, the oldest being 1. */
  readonly number: number;
  /** The clock time it was applied. */
  readonly atMs: number;
  /** What it changed, in the words History has for it. */
  readonly what: WhatAnEditChanged["what"];
  readonly who: string;
}

/** The operations that move and color a graph's cards, and change nothing that runs. */
const ONLY_ARRANGES_THE_GRAPH: ReadonlySet<JsonValue> = new Set(["set_studio_fields", "add_group", "set_group_fields", "remove_group"]);

const changesNothingThatRuns = (operation: JsonValue): boolean => typeof operation === "object" && operation !== null && !Array.isArray(operation) && ONLY_ARRANGES_THE_GRAPH.has(operation["operation"] ?? null);

/** The edits of `transactionsNewestFirst` applied from `fromMs` of the clock on that change more than where cards are, the oldest first, each node named as `namesNow` does, or as the edits last did. An undo and a redo are edits too. */
export function editsOfTheHour(transactionsNewestFirst: readonly ProjectTransaction[], fromMs: number, namesNow: NodeNamesById): readonly EditOfTheHour[] {
  const nodeNames = new Map([...nodeNamesTheFeedGives(transactionsNewestFirst), ...namesNow]);
  return [...transactionsNewestFirst]
    .reverse()
    .filter((transaction) => transaction.accepts_change === null && Date.parse(transaction.applied_at) >= fromMs && !(transaction.operations.length > 0 && transaction.operations.every(changesNothingThatRuns)))
    .map((transaction, index) => {
      const { what } = whatATransactionChanged(transaction, nodeNames);
      const of = transaction.undoes !== null ? "Undo: " : transaction.redoes !== null ? "Redo: " : "";
      return { id: transaction.transaction, number: index + 1, atMs: Date.parse(transaction.applied_at), what: { ...what, lead: `${of}${what.lead}` }, who: whoMadeTheEdit(transaction.author_kind, transaction.author_name) };
    });
}

/** What `edit` changed as one sentence. */
export const wordsOfTheEdit = ({ what: { lead, subject, rest } }: EditOfTheHour): string => [lead, subject, rest].filter((words) => words !== null && words !== "").join(" ");

/** One mark on a chart: the edits it stands for, the oldest first. */
export type MarkOfEdits = readonly [EditOfTheHour, ...EditOfTheHour[]];

const LEAST_APART_MS = 60_000;

/** `edits`, the oldest first, those under a minute after a mark's first, or under `leastApartMs`, sharing it. */
export function marksOfTheEdits(edits: readonly EditOfTheHour[], leastApartMs: number): readonly MarkOfEdits[] {
  const marks: [EditOfTheHour, ...EditOfTheHour[]][] = [];
  for (const edit of edits) {
    const mark = marks.at(-1);
    if (mark !== undefined && edit.atMs - mark[0].atMs < Math.max(LEAST_APART_MS, leastApartMs)) mark.push(edit);
    else marks.push([edit]);
  }
  return marks;
}

/** The numbers on `mark`: "3", or "4–9" for those it groups. */
export function numbersOnTheMark(mark: MarkOfEdits): string {
  const last = mark.at(-1) ?? mark[0];
  return mark.length === 1 ? `${mark[0].number}` : `${mark[0].number}–${last.number}`;
}
