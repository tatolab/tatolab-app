import { cn } from "cn";
import { ChevronRight, Link, Lock } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { RightClickMenu } from "./menus";
import { studioIconNamed, type StudioIconName } from "./support/studio_icons";
import { MatchedWords } from "./matched_words";
import { useWordsEditedInPlace } from "./support/words_edited_in_place";
import { NodeGraphCardKindMark } from "./node_graph/node_card_kind_mark";
import type { NodeGraphCardKind } from "./support/node_graph_canvas_contract";

/** Whether a row holds others, and whether they show under it. */
export type TreeRowExpansion = "leaf" | "expanded" | "collapsed";

/** One row of a tree as it shows: where it sits, what it says, and whether it holds others. */
export interface TreeViewRow {
  row_id: string;
  /** 0 for a row at the tree's top. */
  depth: number;
  label: string;
  icon: StudioIconName;
  /** Code names, as a project or a file, read in the monospace face. */
  isMachineWords?: boolean;
  /** A heading row: a project, a project, a folder. */
  isHeading?: boolean;
  /** A row at the tree's top that heads a section, as a project heads its nodes: it and the rows under it sit in a block of their own, apart from the next, with its own row a band across the block's top. */
  isSection?: boolean;
  /** Rows the person cannot change from here, as an imported project, marked with a lock. */
  isReadOnly?: boolean;
  /** A row of a scene that a Model node drives, marked with a link; its words say which. */
  drivenBy?: string;
  /** How the row reads: plainly, as the project's imports, or as something unreadable, failed or waiting. */
  tone?: "plain" | "imports" | "unreadable" | "not_ready" | "failed" | "waiting";
  /** Quiet words in the row's second column that say what kind of thing it is, as a node's type or `group`. */
  aside?: string;
  /** The row the window works in now, as the project of the shown tab: a gray fill, its icon in the brand color and its name stronger; a selected row keeps the selection's fill. */
  isCurrent?: boolean;
  expansion: TreeRowExpansion;
  /** What a search field over the tree holds: the part of the label or aside it matches is marked. */
  searchWords?: string;
  /** A graph node's kind, drawn in place of the icon as its kind's icon alone in the quiet ink of the icons beside it; its card on the canvas carries the same icon in its kind's color. */
  kindMark?: NodeGraphCardKind;
}

const TREE_ROW_TONE_CLASS_NAMES: Record<NonNullable<TreeViewRow["tone"]>, string> = {
  plain: "text-fg-2",
  imports: "text-studio-imports",
  unreadable: "text-danger-text",
  not_ready: "text-warn-text",
  failed: "text-danger-text",
  waiting: "text-fg-3 italic",
};

/** The aside column, a fixed width so every row's aside starts at one edge under its heading; hidden where the tree is too narrow for two columns. */
const TREE_ASIDE_COLUMN_CLASS_NAMES = "hidden w-16 shrink-0 truncate text-left text-2xs @min-[12rem]:block";

/** A row's name as a field to rename it: focused with its words selected as it shows, Enter or leaving it ends it with the new name, Escape or no change with `null`. */
function TreeRowNameField({ label, name, onEnded }: { label: string; name: string; onEnded: (name: string | null) => void }) {
  const nameCommitted = useRef<string | null>(null);
  const editing = useWordsEditedInPlace(name, (words) => {
    nameCommitted.current = words.trim() === "" ? null : words;
  });
  return (
    <input
      aria-label={label}
      {...editing}
      ref={(field) => {
        if (field === null || document.activeElement === field) return;
        field.focus();
        field.select();
      }}
      onBlur={() => {
        editing.onBlur();
        onEnded(nameCommitted.current);
      }}
      onClick={(clickEvent) => clickEvent.stopPropagation()}
      onDoubleClick={(clickEvent) => clickEvent.stopPropagation()}
      className="h-5 min-w-0 flex-1 rounded-[3px] border-0 bg-studio-control px-1 text-xs text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring"
      data-tree-row-name-field=""
    />
  );
}

/** Where a selected row sits in the block that it and the selected rows right above and below it draw as one highlight. */
type SelectedBlockPlace = "alone" | "first" | "middle" | "last";

function selectedBlockPlaceOf(isTheRowAboveSelected: boolean, isTheRowBelowSelected: boolean): SelectedBlockPlace {
  if (isTheRowAboveSelected) return isTheRowBelowSelected ? "middle" : "last";
  return isTheRowBelowSelected ? "first" : "alone";
}

/** Pixels from a row's start to the middle of its depth's chevron, where that depth's guide line runs. */
function guideLineOffset(guideDepth: number): number {
  return 4 + (guideDepth - 1) * 14 + 7;
}

/** Pixels from a nested row's start to where its connector from its parent's guide line stops: short of its chevron, or into the empty chevron slot of a leaf. */
function guideConnectorEnd(row: TreeViewRow): number {
  return 4 + row.depth * 14 + (row.expansion === "leaf" ? 11 : 1);
}

/** The row a key moves to from `focusedIndex`, with what pressing it opens or closes; `null` for a key the tree does not answer. */
function treeKeyOutcome(
  key: string,
  rows: readonly TreeViewRow[],
  focusedIndex: number,
): { moveTo: number } | { toggle: { rowId: string; expand: boolean } } | { activate: string } | null {
  const focusedRow = rows[focusedIndex];
  if (focusedRow === undefined) return null;
  switch (key) {
    case "ArrowDown":
      return { moveTo: Math.min(rows.length - 1, focusedIndex + 1) };
    case "ArrowUp":
      return { moveTo: Math.max(0, focusedIndex - 1) };
    case "Home":
      return { moveTo: 0 };
    case "End":
      return { moveTo: rows.length - 1 };
    case "ArrowRight":
      if (focusedRow.expansion === "collapsed") return { toggle: { rowId: focusedRow.row_id, expand: true } };
      return focusedRow.expansion === "expanded" ? { moveTo: Math.min(rows.length - 1, focusedIndex + 1) } : null;
    case "ArrowLeft": {
      if (focusedRow.expansion === "expanded") return { toggle: { rowId: focusedRow.row_id, expand: false } };
      for (let parentIndex = focusedIndex - 1; parentIndex >= 0; parentIndex -= 1) {
        if ((rows[parentIndex]?.depth ?? 0) < focusedRow.depth) return { moveTo: parentIndex };
      }
      return null;
    }
    case "Enter":
      return { activate: focusedRow.row_id };
    default:
      return null;
  }
}

/** `rows` cut where each section starts: a section's row with the rows under it, and each run of rows outside every section. */
function treeRowsInSections(rows: readonly TreeViewRow[]): { section: TreeViewRow | null; rows: TreeViewRow[] }[] {
  const runs: { section: TreeViewRow | null; rows: TreeViewRow[] }[] = [];
  for (const row of rows) {
    const lastRun = runs.at(-1);
    if (row.depth === 0 && row.isSection === true) runs.push({ section: row, rows: [row] });
    else if (lastRun !== undefined && (row.depth > 0 || lastRun.section === null)) lastRun.rows.push(row);
    else runs.push({ section: null, rows: [row] });
  }
  return runs;
}

/** The words over a tree's two columns: its rows' labels, and the kind of thing each is. */
export interface TreeViewColumnHeadings {
  label: string;
  aside: string;
}

/** A row scrolled into sight by the nearest scroller only, never an area frame around the tree; TypeScript's DOM types don't name `container` yet. */
const SCROLLED_IN_THE_NEAREST_SCROLLER: ScrollIntoViewOptions & { container: "nearest" } = { block: "nearest", container: "nearest" };

/** How a row was picked: on its own, toggled in or out of the rows selected with ⌘ or Ctrl, or extended to with ⇧. */
export type TreeRowPick = "alone" | "toggled" | "extended";

/**
 * A tree of rows, each at its depth with guide lines down its parents' depths and a connector from its parent's line: a click selects a row, ⌘ or ⇧ with it
 * adds rows where the tree selects several, and its chevron opens or closes it; from the keyboard the arrows, Home and
 * End move the selection, Right and Left open and close a row or move to its first child or its parent, and Enter
 * activates it; where the tree selects several, ⇧ with Up or Down extends the selection and Space toggles the focused row. A
 * right-click on a row opens the choices `rightClickChoicesOfRow` gives it, where it gives any.
 */
export function TreeView({
  label,
  rows,
  selectedRowId,
  alsoSelectedRowIds,
  onRowSelected,
  onRowActivated,
  onExpansionToggled,
  columnHeadings,
  rightClickChoicesOfRow,
  dragOfTheRow,
  hoverActionsOfRow,
  renamingRowId = null,
  onRenameEnded,
  selectsTheRowRightClicked = false,
}: {
  label: string;
  /** The rows that show, in order: a collapsed row's rows are left out. */
  rows: readonly TreeViewRow[];
  /** The row selected, or picked last among several. */
  selectedRowId: string | null;
  /** The other rows selected with it, for a tree that selects several; left out, a ⌘-click or ⇧-click picks a row on its own. */
  alsoSelectedRowIds?: ReadonlySet<string>;
  onRowSelected: (rowId: string, pick: TreeRowPick) => void;
  onRowActivated: (rowId: string) => void;
  onExpansionToggled: (rowId: string, expand: boolean) => void;
  /** Headings over the label and aside columns, held at the top as the tree scrolls; left out, the tree shows none. */
  columnHeadings?: TreeViewColumnHeadings;
  /** What a right-click on the row `rowId` offers; `null`, or left out, for a row a right-click offers nothing on. */
  rightClickChoicesOfRow?: (rowId: string) => ReactNode | null;
  /** What dragging the row `rowId` carries, put on the drag as it starts; `null`, or left out, for a row that does not drag. */
  dragOfTheRow?: (rowId: string) => ((dataTransfer: DataTransfer) => void) | null;
  /** The buttons that show at the row `rowId`'s end, over its aside, while the pointer rests on it or it holds the focus; `null`, or left out, for none. */
  hoverActionsOfRow?: (rowId: string) => ReactNode | null;
  /** The row whose name shows as a field to rename it, focused with its words selected; `null`, or left out, for none. */
  renamingRowId?: string | null;
  /** The renaming of `rowId` ended: Enter or leaving the field gives the new name, Escape or no change gives `null`. */
  onRenameEnded?: (rowId: string, name: string | null) => void;
  /** Whether a right-click on a row not selected selects it alone first, so its menu acts on it, as Finder's does. */
  selectsTheRowRightClicked?: boolean;
}) {
  const treeElement = useRef<HTMLDivElement>(null);
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);
  const focusableRowId = rows.some((row) => row.row_id === focusedRowId)
    ? focusedRowId
    : rows.some((row) => row.row_id === selectedRowId)
      ? selectedRowId
      : (rows[0]?.row_id ?? null);

  // The row selected scrolls into sight once it shows, as when a pick elsewhere selects a row the tree had scrolled past or opens the rows above it.
  const isTheSelectedRowShown = rows.some((row) => row.row_id === selectedRowId);
  useLayoutEffect(() => {
    if (selectedRowId === null || !isTheSelectedRowShown) return;
    treeElement.current?.querySelector<HTMLElement>(`[data-tree-row-id="${CSS.escape(selectedRowId)}"]`)?.scrollIntoView?.(SCROLLED_IN_THE_NEAREST_SCROLLER);
  }, [selectedRowId, isTheSelectedRowShown]);

  const focusRow = (rowId: string) => {
    setFocusedRowId(rowId);
    treeElement.current?.querySelector<HTMLElement>(`[data-tree-row-id="${CSS.escape(rowId)}"]`)?.focus();
  };

  const selectsSeveralRows = alsoSelectedRowIds !== undefined;
  const answerKey = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.target instanceof HTMLInputElement) return;
    const focusedIndex = rows.findIndex((row) => row.row_id === focusableRowId);
    if (selectsSeveralRows && keyboardEvent.key === " " && focusableRowId !== null) {
      keyboardEvent.preventDefault();
      onRowSelected(focusableRowId, "toggled");
      return;
    }
    const outcome = treeKeyOutcome(keyboardEvent.key, rows, focusedIndex);
    if (outcome === null) return;
    keyboardEvent.preventDefault();
    if ("moveTo" in outcome) {
      const movedToRow = rows[outcome.moveTo];
      if (movedToRow === undefined) return;
      focusRow(movedToRow.row_id);
      const extendsTheSelection = selectsSeveralRows && keyboardEvent.shiftKey && (keyboardEvent.key === "ArrowDown" || keyboardEvent.key === "ArrowUp");
      onRowSelected(movedToRow.row_id, extendsTheSelection ? "extended" : "alone");
    } else if ("toggle" in outcome) {
      onExpansionToggled(outcome.toggle.rowId, outcome.toggle.expand);
    } else {
      onRowActivated(outcome.activate);
    }
  };

  const isRowSelected = (row: TreeViewRow | undefined) => row !== undefined && (row.row_id === selectedRowId || alsoSelectedRowIds?.has(row.row_id) === true);

  const rowElementOf = (row: TreeViewRow, rowIndex: number, runRows: readonly TreeViewRow[]) => {
    const RowIcon = studioIconNamed(row.icon);
    const isSelected = isRowSelected(row);
    const selectedBlockPlace = isSelected ? selectedBlockPlaceOf(isRowSelected(runRows[rowIndex - 1]), isRowSelected(runRows[rowIndex + 1])) : undefined;
    const isCurrent = row.isCurrent === true;
    const isSectionRow = row.isSection === true && row.depth === 0;
    const rightClickChoices = rightClickChoicesOfRow?.(row.row_id) ?? null;
    const putTheDragOn = dragOfTheRow?.(row.row_id) ?? null;
    const hoverActions = hoverActionsOfRow?.(row.row_id) ?? null;
    const rowElement = (
      <div
        key={row.row_id}
        role="treeitem"
        aria-level={row.depth + 1}
        aria-expanded={row.expansion === "leaf" ? undefined : row.expansion === "expanded"}
        aria-selected={isSelected}
        tabIndex={row.row_id === focusableRowId ? 0 : -1}
        data-tree-row-id={row.row_id}
        data-tree-row-current={isCurrent ? "" : undefined}
        data-tree-row-selected-block={selectedBlockPlace}
        draggable={putTheDragOn === null ? undefined : true}
        onDragStart={putTheDragOn === null ? undefined : (dragEvent) => putTheDragOn(dragEvent.dataTransfer)}
        onFocus={() => setFocusedRowId(row.row_id)}
        onClick={(clickEvent) => {
          focusRow(row.row_id);
          const pick: TreeRowPick = !selectsSeveralRows ? "alone" : clickEvent.metaKey || clickEvent.ctrlKey ? "toggled" : clickEvent.shiftKey ? "extended" : "alone";
          onRowSelected(row.row_id, pick);
        }}
        onDoubleClick={() => onRowActivated(row.row_id)}
        onContextMenu={selectsTheRowRightClicked && !isSelected ? () => onRowSelected(row.row_id, "alone") : undefined}
        className={cn(
          "group/tree-row relative flex h-(--studio-tree-row-height) shrink-0 cursor-default items-center rounded-sm outline-none select-none hover:bg-studio-tree-hover focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
          isSectionRow && "rounded-b-none bg-studio-tree-section-heading",
          isCurrent && "bg-studio-tree-current hover:bg-studio-tree-current",
          isSelected && "bg-studio-tree-selected hover:bg-studio-tree-selected",
          (selectedBlockPlace === "middle" || selectedBlockPlace === "last") && "rounded-t-none",
          (selectedBlockPlace === "first" || selectedBlockPlace === "middle") && "rounded-b-none",
        )}
      >
        {Array.from({ length: row.depth }, (_, guideIndex) => (
          <span key={guideIndex} aria-hidden data-tree-row-guide-line="" className="absolute inset-y-0 w-px bg-studio-tree-guide" style={{ left: guideLineOffset(guideIndex + 1) }} />
        ))}
        {row.depth > 0 && (
          <span
            aria-hidden
            data-tree-row-guide-connector=""
            className="absolute top-1/2 h-px bg-studio-tree-guide"
            style={{ left: guideLineOffset(row.depth), width: guideConnectorEnd(row) - guideLineOffset(row.depth) }}
          />
        )}
        <span aria-hidden className="shrink-0" style={{ width: 4 + row.depth * 14 }} />
        <span
          aria-hidden
          data-tree-row-toggle=""
          onClick={(clickEvent) => {
            if (row.expansion === "leaf") return;
            clickEvent.stopPropagation();
            onExpansionToggled(row.row_id, row.expansion === "collapsed");
          }}
          className="flex h-full w-3.5 shrink-0 items-center justify-center text-fg-3"
        >
          {row.expansion !== "leaf" && <ChevronRight className={cn("size-3 transition-transform", row.expansion === "expanded" && "rotate-90")} strokeWidth={2} />}
        </span>
        <span className={cn("flex min-w-0 flex-1 items-center gap-1.5 px-1", TREE_ROW_TONE_CLASS_NAMES[row.tone ?? "plain"], (row.tone ?? "plain") === "plain" && "group-hover/tree-row:text-fg", (row.isHeading || isCurrent || isSelected) && "text-fg")}>
          {row.kindMark === undefined ? (
            <RowIcon className={cn("size-3.5 shrink-0", isCurrent ? "text-brand-text" : "text-fg-3")} strokeWidth={isCurrent ? 2 : 1.5} aria-hidden />
          ) : (
            <span className="flex shrink-0" data-tree-row-kind={row.kindMark.look}>
              <NodeGraphCardKindMark kind={row.kindMark} look="glyph" />
            </span>
          )}
          {row.row_id === renamingRowId && onRenameEnded !== undefined ? (
            <TreeRowNameField label={`New name of ${row.label}`} name={row.label} onEnded={(name) => onRenameEnded(row.row_id, name)} />
          ) : (
            <span className={cn("min-w-0 flex-1 truncate", row.isMachineWords && "font-mono text-2xs", (row.isHeading || isSectionRow) && "font-semibold", isCurrent && "font-medium", row.tone === "imports" && "text-studio-imports")}>
              <MatchedWords words={row.label} searchWords={row.searchWords ?? ""} />
            </span>
          )}
          {row.aside !== undefined && (
            <span className={cn(TREE_ASIDE_COLUMN_CLASS_NAMES, isSelected ? "text-fg-2" : "text-fg-3", hoverActions !== null && "group-focus-within/tree-row:hidden group-hover/tree-row:hidden")}>
              <MatchedWords words={row.aside} searchWords={row.searchWords ?? ""} />
            </span>
          )}
          {hoverActions !== null && (
            <span className="hidden shrink-0 items-center gap-0.5 group-focus-within/tree-row:flex group-hover/tree-row:flex" data-tree-row-hover-actions="">
              {hoverActions}
            </span>
          )}
        </span>
        <span className="flex w-5 shrink-0 justify-center text-studio-read-only">
          {row.isReadOnly === true && <Lock className="size-[11px]" strokeWidth={1.75} role="img" aria-label="Read only" />}
          {row.drivenBy !== undefined && <Link className="size-[11px] text-fg-3" strokeWidth={1.75} role="img" aria-label={row.drivenBy} data-tree-row-driven="" />}
        </span>
      </div>
    );
    if (rightClickChoices === null) return rowElement;
    return (
      <RightClickMenu key={row.row_id} label={`${row.label}: what to do`} choices={rightClickChoices} returnsFocusToTheRowOnClosing={row.row_id !== renamingRowId}>
        {rowElement}
      </RightClickMenu>
    );
  };

  return (
    <div ref={treeElement} role="tree" aria-label={label} aria-multiselectable={selectsSeveralRows ? true : undefined} onKeyDown={answerKey} className="@container flex flex-col p-1 text-xs">
      {columnHeadings !== undefined && (
        <div aria-hidden data-tree-column-headings="" className="sticky top-0 z-10 -mx-1 -mt-1 mb-0.5 flex h-(--studio-tree-row-height) shrink-0 items-center border-b border-studio-area-outline bg-studio-area px-1 text-2xs font-medium text-fg-3 select-none">
          <span className="shrink-0" style={{ width: 4 + 14 }} />
          <span className="flex min-w-0 flex-1 items-center gap-1.5 px-1">
            <span className="min-w-0 flex-1 truncate">{columnHeadings.label}</span>
            <span className={TREE_ASIDE_COLUMN_CLASS_NAMES}>{columnHeadings.aside}</span>
          </span>
          <span className="w-5 shrink-0" />
        </div>
      )}
      {treeRowsInSections(rows).map((run) => {
        const runRows = run.rows.map((row, rowIndex) => rowElementOf(row, rowIndex, run.rows));
        if (run.section === null) return <Fragment key={`rows:${run.rows[0]?.row_id ?? ""}`}>{runRows}</Fragment>;
        return (
          // Clipped, not hidden: an overflow-hidden section would be the nearest scroller a row scrolls into sight in, and never move.
          <div key={`section:${run.section.row_id}`} role="none" data-tree-section="" className="mb-1 flex flex-col overflow-clip rounded-md bg-studio-tree-section last:mb-0">
            {runRows}
          </div>
        );
      })}
    </div>
  );
}

