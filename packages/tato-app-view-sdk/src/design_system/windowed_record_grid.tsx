import { cn } from "cn";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { recordTableKeyMovesTo } from "./record_table";
import type { ControlDataAttributes } from "./support/control_data_attributes";

const ROW_HEIGHT = 26;
const HEADING_HEIGHT = 28;
const INDENT_OF_EACH_DEPTH = 14;
/** How many rows are drawn past each end of those in view, so a quick scroll shows no gap. */
const ROWS_DRAWN_PAST_EACH_END = 6;
/** How large the grid is taken to be until it is measured. */
const SIZE_BEFORE_IT_IS_MEASURED = { width: 1_200, height: 600 };

/** One column of a windowed grid: its heading, what the heading leaves unsaid, its width as a CSS grid track, whether its cells are figures, which line up at their end, how wide the grid is before it shows, in points, and its cell of a row. */
export interface WindowedRecordGridColumn<Row, ColumnId extends string> {
  column_id: ColumnId;
  heading: string;
  explanation?: string;
  width: string;
  isFigures?: boolean;
  showsFromWidth?: number;
  /** Whether pressing its heading sorts by it. */
  isSortable?: boolean;
  /** Its cell of `row`; `isShown` says whether another column is, so what that one says can be said here where it is not. */
  cell: (row: Row, isShown: (columnId: ColumnId) => boolean) => ReactNode;
}

/** The column a grid's rows are in the order of, and which way. */
export interface WindowedRecordGridOrder<ColumnId extends string> {
  column_id: ColumnId;
  isDescending: boolean;
}

/** Where a row sits in a grid that is a tree: how many rows it is inside of, whether those inside of it show, `null` for one that holds none, and its place from 1 among the `setSize` rows inside of the same one. */
export interface WindowedRecordRowInATree {
  depth: number;
  isExpanded: boolean | null;
  position: number;
  setSize: number;
}

function HeadingOfAColumn<ColumnId extends string>({ column, order, onPressed }: { column: Omit<WindowedRecordGridColumn<never, ColumnId>, "cell">; order: WindowedRecordGridOrder<ColumnId>; onPressed: () => void }) {
  if (column.isSortable !== true) return <span title={column.explanation}>{column.heading}</span>;
  const isInItsOrder = order.column_id === column.column_id;
  const Arrow = order.isDescending ? ArrowDown : ArrowUp;
  return (
    <button type="button" title={column.explanation} onClick={onPressed} className={cn("inline-flex max-w-full items-center gap-0.5 rounded-sm outline-none hover:text-fg focus-visible:ring-1 focus-visible:ring-ring", isInItsOrder && "text-fg")}>
      <span className="truncate">{column.heading}</span>
      {isInItsOrder && <Arrow className="size-3 shrink-0" strokeWidth={1.75} aria-hidden />}
    </button>
  );
}

/** The arrow before a row that holds others, which the keyboard reaches by the row's own keys; its room before one that holds none. */
function ExpansionArrow({ isExpanded, onPressed }: { isExpanded: boolean | null; onPressed: () => void }) {
  if (isExpanded === null) return <span aria-hidden className="w-4 shrink-0" />;
  return (
    <span
      aria-hidden
      className="flex h-6 w-4 shrink-0 items-center"
      onClick={(clickEvent) => {
        clickEvent.stopPropagation();
        onPressed();
      }}
      data-windowed-record-arrow=""
    >
      <ChevronRight className={cn("size-3", isExpanded && "rotate-90")} strokeWidth={1.75} />
    </span>
  );
}

/**
 * Any number of records as a grid under a sticky heading row, each a line of one height, of which only those in view are
 * drawn; in the order given, each sortable heading asking for another. A click or the arrow keys, Page Up, Page Down,
 * Home and End select a row, scrolled to where it is out of view. With no rows it stays in place and shows `whenEmpty`.
 */
export function WindowedRecordGrid<Row, ColumnId extends string>({
  label,
  columns,
  rows,
  idOf,
  order,
  onOrdered,
  selectedRowId,
  onRowSelected,
  inTheTree,
  onRowExpanded,
  whenEmpty,
  ...controlDataAttributes
}: {
  /** The grid's accessible name, as "Wires". */
  label: string;
  columns: readonly WindowedRecordGridColumn<Row, ColumnId>[];
  rows: readonly Row[];
  idOf: (row: Row) => string;
  order: WindowedRecordGridOrder<ColumnId>;
  onOrdered: (columnId: ColumnId) => void;
  selectedRowId: string | null;
  onRowSelected: (rowId: string) => void;
  /** Where each row sits, for rows that hold others: a row's first cell is set in by its depth and shows whether it is expanded. */
  inTheTree?: (row: Row) => WindowedRecordRowInATree;
  /** The row `rowId` is to be expanded, or folded: its arrow was pressed, or the right or left arrow key, or Enter, on it. Where they fold and expand nothing, the arrow keys go to the row it is inside of and to the first inside of it. */
  onRowExpanded?: (rowId: string, isExpanded: boolean) => void;
  /** What shows in place of the rows while there are none. */
  whenEmpty?: ReactNode;
} & ControlDataAttributes) {
  const gridRef = useRef<HTMLDivElement>(null);
  const idOfTheGrid = useId();
  const [size, setSize] = useState(SIZE_BEFORE_IT_IS_MEASURED);
  const [scrolledTo, setScrolledTo] = useState(0);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (grid === null) return;
    const observer = new ResizeObserver(() => {
      if (grid.clientHeight > 0) setSize({ width: grid.clientWidth, height: grid.clientHeight });
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);
  // Fewer rows than before can leave the grid scrolled less than it was, with no scroll event yet.
  useEffect(() => setScrolledTo(gridRef.current?.scrollTop ?? 0), [rows.length]);

  const columnsShown = columns.filter((column) => size.width >= (column.showsFromWidth ?? 0));
  const gridTemplateColumns = columnsShown.map((column) => column.width).join(" ");
  const rowsInView = Math.max(1, Math.floor((size.height - HEADING_HEIGHT) / ROW_HEIGHT));
  const firstDrawn = Math.max(0, Math.floor(scrolledTo / ROW_HEIGHT) - ROWS_DRAWN_PAST_EACH_END);
  const rowsDrawn = rows.slice(firstDrawn, firstDrawn + rowsInView + 1 + 2 * ROWS_DRAWN_PAST_EACH_END);
  const elementIdOf = (rowId: string) => `${idOfTheGrid}-${rowId}`;
  const isTheSelectedDrawn = selectedRowId !== null && rowsDrawn.some((row) => idOf(row) === selectedRowId);

  const isShown = (columnId: ColumnId) => columnsShown.some((column) => column.column_id === columnId);
  const scrollToTheRowAt = (place: number) => {
    const grid = gridRef.current;
    if (grid === null || place < 0) return;
    const top = place * ROW_HEIGHT;
    const roomForRows = size.height - HEADING_HEIGHT;
    if (top < grid.scrollTop) grid.scrollTop = top;
    else if (top + ROW_HEIGHT > grid.scrollTop + roomForRows) grid.scrollTop = top + ROW_HEIGHT - roomForRows;
    setScrolledTo(grid.scrollTop);
  };
  // What opens for the selected row can take the room it was in. Rows put in another order leave the grid where it is.
  const scrollToTheSelected = useEffectEvent(() => scrollToTheRowAt(rows.findIndex((row) => idOf(row) === selectedRowId)));
  useLayoutEffect(() => scrollToTheSelected(), [selectedRowId, size.height]);

  /** Where the left or right arrow key goes from the row at `selectedAt` when it folds and expands nothing: out to the row it is inside of, or in to the first inside of it; `null` for neither. */
  const rowTheSidewaysKeyMovesTo = (key: string, selectedAt: number, place: WindowedRecordRowInATree): number | null => {
    if (key === "ArrowRight") return place.isExpanded === true && selectedAt < rows.length - 1 ? selectedAt + 1 : null;
    if (key !== "ArrowLeft") return null;
    for (let at = selectedAt - 1; at >= 0; at -= 1) {
      const row = rows[at];
      if (row !== undefined && (inTheTree?.(row).depth ?? 0) < place.depth) return at;
    }
    return null;
  };

  const answerKey = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.target !== keyboardEvent.currentTarget) return;
    const selectedAt = rows.findIndex((row) => idOf(row) === selectedRowId);
    const selectedRow = rows[selectedAt];
    const placeInTheTree = selectedRow === undefined ? undefined : inTheTree?.(selectedRow);
    const isExpanded = placeInTheTree?.isExpanded ?? null;
    const isToExpand = { ArrowRight: true, ArrowLeft: false, Enter: isExpanded !== true }[keyboardEvent.key];
    if (selectedRow !== undefined && isExpanded !== null && isToExpand !== undefined && isToExpand !== isExpanded) {
      keyboardEvent.preventDefault();
      onRowExpanded?.(idOf(selectedRow), isToExpand);
      return;
    }
    const lastRow = rows.length - 1;
    const movedSideways = placeInTheTree === undefined ? null : rowTheSidewaysKeyMovesTo(keyboardEvent.key, selectedAt, placeInTheTree);
    const movedTo =
      movedSideways !== null ? movedSideways : keyboardEvent.key === "PageDown" ? Math.min(lastRow, Math.max(selectedAt, 0) + rowsInView) : keyboardEvent.key === "PageUp" ? Math.max(0, selectedAt - rowsInView) : recordTableKeyMovesTo(keyboardEvent.key, selectedAt, rows.length);
    const row = movedTo === null ? undefined : rows[movedTo];
    if (movedTo === null || row === undefined) return;
    keyboardEvent.preventDefault();
    onRowSelected(idOf(row));
    scrollToTheRowAt(movedTo);
  };

  return (
    <div
      ref={gridRef}
      role={inTheTree === undefined ? "grid" : "treegrid"}
      aria-label={label}
      aria-rowcount={rows.length + 1}
      aria-colcount={columnsShown.length}
      aria-activedescendant={isTheSelectedDrawn ? elementIdOf(selectedRowId) : undefined}
      tabIndex={0}
      onKeyDown={answerKey}
      onScroll={(scrollEvent) => setScrolledTo(scrollEvent.currentTarget.scrollTop)}
      className="group/windowed-grid scrollbar-thin min-h-0 flex-1 overflow-auto text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
      {...controlDataAttributes}
    >
      <div role="row" aria-rowindex={1} className="sticky top-0 z-1 grid items-center border-b border-studio-area-header-line bg-studio-area-header px-1 font-medium text-fg-3" style={{ gridTemplateColumns, height: HEADING_HEIGHT }}>
        {columnsShown.map((column) => (
          <div
            key={column.column_id}
            role="columnheader"
            aria-sort={order.column_id !== column.column_id ? undefined : order.isDescending ? "descending" : "ascending"}
            className={cn("min-w-0 truncate px-2", column.isFigures === true && "text-right")}
          >
            <HeadingOfAColumn column={column} order={order} onPressed={() => onOrdered(column.column_id)} />
          </div>
        ))}
      </div>
      {rows.length === 0 && whenEmpty}
      <div className="relative" style={{ height: rows.length * ROW_HEIGHT }}>
        {rowsDrawn.map((row, index) => {
          const rowId = idOf(row);
          const isSelected = rowId === selectedRowId;
          const placeInTheTree = inTheTree?.(row);
          return (
            <div
              key={rowId}
              id={elementIdOf(rowId)}
              role="row"
              aria-rowindex={firstDrawn + index + 2}
              aria-selected={isSelected}
              aria-level={placeInTheTree === undefined ? undefined : placeInTheTree.depth + 1}
              aria-expanded={placeInTheTree?.isExpanded ?? undefined}
              aria-posinset={placeInTheTree?.position}
              aria-setsize={placeInTheTree?.setSize}
              onClick={() => onRowSelected(rowId)}
              data-windowed-record-row={rowId}
              className={cn("absolute inset-x-0 grid cursor-default items-center border-b border-line px-1 text-fg-2", isSelected ? "bg-studio-tree-selected text-fg" : "hover:bg-hover")}
              style={{ gridTemplateColumns, height: ROW_HEIGHT, top: (firstDrawn + index) * ROW_HEIGHT }}
            >
              {columnsShown.map((column, place) => (
                <div key={column.column_id} role="gridcell" className={cn("min-w-0 truncate px-2", column.isFigures === true && "text-right tabular-nums")}>
                  {place === 0 && placeInTheTree !== undefined ? (
                    <span className="flex min-w-0 items-center" style={{ paddingLeft: placeInTheTree.depth * INDENT_OF_EACH_DEPTH }}>
                      <ExpansionArrow isExpanded={placeInTheTree.isExpanded} onPressed={() => onRowExpanded?.(rowId, placeInTheTree.isExpanded !== true)} />
                      <span className="min-w-0 truncate">{column.cell(row, isShown)}</span>
                    </span>
                  ) : (
                    column.cell(row, isShown)
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
