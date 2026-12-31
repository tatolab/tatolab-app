// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { WindowedRecordGrid, type WindowedRecordGridOrder } from "./windowed_record_grid";

afterEach(cleanup);

type Column = "name" | "size";

const ROWS = Array.from({ length: 1_000 }, (_, index) => ({ id: `r${index}`, size: index }));

function Grid({ onOrdered }: { onOrdered: (columnId: Column) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const order: WindowedRecordGridOrder<Column> = { column_id: "size", isDescending: false };
  return (
    <WindowedRecordGrid
      label="Things"
      columns={[
        { column_id: "name", heading: "Name", width: "1fr", cell: (row) => row.id },
        { column_id: "size", heading: "Size", width: "80px", isFigures: true, isSortable: true, cell: (row) => row.size },
      ]}
      rows={ROWS}
      idOf={(row) => row.id}
      order={order}
      onOrdered={onOrdered}
      selectedRowId={selected}
      onRowSelected={setSelected}
    />
  );
}

const rowDrawn = (id: string) => document.querySelector(`[data-windowed-record-row="${id}"]`);

test("of a thousand rows only those near view are drawn, each saying which of them all it is, and others as it scrolls", () => {
  render(<Grid onOrdered={() => undefined} />);
  const grid = screen.getByRole("grid", { name: "Things" });
  expect(grid.getAttribute("aria-rowcount")).toBe("1001");
  expect(document.querySelectorAll("[data-windowed-record-row]").length).toBeLessThan(50);
  expect(rowDrawn("r500")).toBeNull();
  grid.scrollTop = 500 * 26;
  fireEvent.scroll(grid);
  expect(rowDrawn("r500")?.getAttribute("aria-rowindex")).toBe("502");
  expect(rowDrawn("r0")).toBeNull();
});

test("the keys select a row and bring it into view, the grid naming it as the active one", () => {
  render(<Grid onOrdered={() => undefined} />);
  const grid = screen.getByRole("grid");
  const selected = () => document.querySelector('[aria-selected="true"]');
  for (const [key, id] of [["ArrowDown", "r0"], ["ArrowDown", "r1"], ["End", "r999"], ["ArrowUp", "r998"], ["Home", "r0"], ["PageDown", "r22"], ["PageUp", "r0"]] as const) {
    fireEvent.keyDown(grid, { key });
    expect(selected()?.getAttribute("data-windowed-record-row")).toBe(id);
    expect(grid.getAttribute("aria-activedescendant")).toBe(selected()?.id);
  }
});

test("a sortable heading says its order and asks for its column, and one that isn't has no button", () => {
  const asked: Column[] = [];
  render(<Grid onOrdered={(columnId) => asked.push(columnId)} />);
  expect(screen.getByRole("columnheader", { name: "Size" }).getAttribute("aria-sort")).toBe("ascending");
  fireEvent.click(screen.getByRole("button", { name: "Size" }));
  expect([asked, screen.queryByRole("button", { name: "Name" })]).toEqual([["size"], null]);
});

test("a row that holds others says whether they show, and folds and expands by its arrow and its keys", () => {
  const asked: [string, boolean][] = [];
  const chosen: string[] = [];
  const treeOf = (isExpanded: boolean, selected = "group") => (
    <WindowedRecordGrid
      label="Things"
      columns={[{ column_id: "name", heading: "Name", width: "1fr", cell: (row: string) => row }]}
      rows={["group", "thing"]}
      idOf={(row) => row}
      order={{ column_id: "name", isDescending: false }}
      onOrdered={() => undefined}
      selectedRowId={selected}
      onRowSelected={(rowId) => chosen.push(rowId)}
      inTheTree={(row) => (row === "group" ? { depth: 0, isExpanded, position: 1, setSize: 1 } : { depth: 1, isExpanded: null, position: 1, setSize: 1 })}
      onRowExpanded={(rowId, toExpanded) => asked.push([rowId, toExpanded])}
    />
  );
  const { rerender } = render(treeOf(true));
  const tree = screen.getByRole("treegrid", { name: "Things" });
  expect(["group", "thing"].map((id) => [rowDrawn(id)?.getAttribute("aria-level"), rowDrawn(id)?.getAttribute("aria-expanded")])).toEqual([["1", "true"], ["2", null]]);
  for (const key of ["ArrowRight", "ArrowLeft", "Enter"]) fireEvent.keyDown(tree, { key });
  rerender(treeOf(false));
  for (const key of ["ArrowLeft", "ArrowRight", "Enter"]) fireEvent.keyDown(tree, { key });
  const arrow = rowDrawn("group")?.querySelector("[data-windowed-record-arrow]");
  if (arrow) fireEvent.click(arrow);
  rerender(treeOf(true, "thing"));
  fireEvent.keyDown(tree, { key: "ArrowLeft" });
  expect(chosen).toEqual(["thing", "group"]);
  expect(asked).toEqual([["group", false], ["group", false], ["group", true], ["group", true], ["group", true]]);
});
