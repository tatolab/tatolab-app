// @vitest-environment happy-dom
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RightClickMenuItem } from "./menus";
import { TreeView, type TreeViewRow } from "./tree_view";

afterEach(cleanup);

const ROWS: TreeViewRow[] = ["camera", "halftone", "display"].map((rowId) => ({ row_id: rowId, depth: 0, label: rowId, icon: "graph_node", expansion: "leaf" }));

function treeOfThreeRows({ alsoSelectedRowIds }: { alsoSelectedRowIds?: ReadonlySet<string> }) {
  const onRowSelected = vi.fn();
  render(<TreeView label="Nodes" rows={ROWS} selectedRowId="camera" alsoSelectedRowIds={alsoSelectedRowIds} onRowSelected={onRowSelected} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />);
  return { onRowSelected, row: (rowId: string) => screen.getByRole("treeitem", { name: rowId }) };
}

describe("a tree that selects several rows", () => {
  it("says it selects several, marks every row selected with the one picked last, and reads ⌘ or Ctrl as a toggle and ⇧ as an extend", () => {
    const { onRowSelected, row } = treeOfThreeRows({ alsoSelectedRowIds: new Set(["camera", "display"]) });
    expect(screen.getByRole("tree").getAttribute("aria-multiselectable")).toBe("true");
    expect(ROWS.map(({ row_id }) => row(row_id).getAttribute("aria-selected"))).toEqual(["true", "false", "true"]);

    fireEvent.click(row("halftone"));
    fireEvent.click(row("halftone"), { metaKey: true });
    fireEvent.click(row("halftone"), { ctrlKey: true });
    fireEvent.click(row("display"), { shiftKey: true });
    expect(onRowSelected.mock.calls).toEqual([
      ["halftone", "alone"],
      ["halftone", "toggled"],
      ["halftone", "toggled"],
      ["display", "extended"],
    ]);
  });

  it("draws neighbouring selected rows as one block, and rows apart as blocks of their own", () => {
    const blockPlaces = () => ROWS.map(({ row_id }) => screen.getByRole("treeitem", { name: row_id }).getAttribute("data-tree-row-selected-block"));
    treeOfThreeRows({ alsoSelectedRowIds: new Set(["camera", "halftone", "display"]) });
    expect(blockPlaces()).toEqual(["first", "middle", "last"]);
    expect(screen.getByRole("treeitem", { name: "camera" }).className).toContain("rounded-b-none");
    expect(screen.getByRole("treeitem", { name: "halftone" }).className).toMatch(/rounded-t-none.*rounded-b-none/);
    expect(screen.getByRole("treeitem", { name: "display" }).className).toContain("rounded-t-none");
    cleanup();
    treeOfThreeRows({ alsoSelectedRowIds: new Set(["camera", "display"]) });
    expect(blockPlaces()).toEqual(["alone", null, "alone"]);
    expect(screen.getByRole("treeitem", { name: "camera" }).className).not.toMatch(/rounded-[tb]-none/);
  });

  it("extends with ⇧ and Down or Up, toggles the focused row with Space, and moves alone with a bare arrow", () => {
    const { onRowSelected, row } = treeOfThreeRows({ alsoSelectedRowIds: new Set(["camera"]) });
    fireEvent.keyDown(row("camera"), { key: "ArrowDown", shiftKey: true });
    fireEvent.keyDown(row("halftone"), { key: " " });
    fireEvent.keyDown(row("halftone"), { key: "ArrowUp", shiftKey: true });
    fireEvent.keyDown(row("camera"), { key: "ArrowDown" });
    expect(onRowSelected.mock.calls).toEqual([
      ["halftone", "extended"],
      ["halftone", "toggled"],
      ["camera", "extended"],
      ["halftone", "alone"],
    ]);
  });
});

describe("a tree that selects one row", () => {
  it("doesn't say it selects several, and picks a row alone whatever key is held", () => {
    const { onRowSelected, row } = treeOfThreeRows({});
    expect(screen.getByRole("tree").hasAttribute("aria-multiselectable")).toBe(false);
    fireEvent.click(row("halftone"), { metaKey: true });
    fireEvent.click(row("display"), { shiftKey: true });
    fireEvent.keyDown(row("display"), { key: "ArrowUp", shiftKey: true });
    fireEvent.keyDown(row("halftone"), { key: " " });
    expect(onRowSelected.mock.calls).toEqual([
      ["halftone", "alone"],
      ["display", "alone"],
      ["halftone", "alone"],
    ]);
  });
});

describe("the row selected", () => {
  it("scrolls into sight once it shows, as when a pick elsewhere opens the rows above it, and not again while it stays selected", () => {
    const scrolled: string[] = [];
    const scrolledWith: unknown[] = [];
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement, options?: boolean | ScrollIntoViewOptions) {
      scrolled.push(this.getAttribute("data-tree-row-id") ?? "");
      scrolledWith.push(options);
    });
    try {
      const tree = (rows: readonly TreeViewRow[], selectedRowId: string | null) => (
        <TreeView label="Nodes" rows={rows} selectedRowId={selectedRowId} onRowSelected={vi.fn()} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />
      );
      const parent: TreeViewRow = { row_id: "room", depth: 0, label: "room", icon: "graph_node", expansion: "collapsed" };
      const child: TreeViewRow = { row_id: "room/chair", depth: 1, label: "chair", icon: "node_contents_row", expansion: "leaf" };
      const { rerender } = render(tree([parent], "room/chair"));
      expect(scrolled).toEqual([]);
      rerender(tree([{ ...parent, expansion: "expanded" }, child], "room/chair"));
      rerender(tree([{ ...parent, expansion: "expanded" }, child], "room/chair"));
      expect(scrolled).toEqual(["room/chair"]);
      rerender(tree([{ ...parent, expansion: "expanded" }, child], "room"));
      expect(scrolled).toEqual(["room/chair", "room"]);
      // Only the tree's own scroller moves, never an area frame around it.
      expect(scrolledWith).toEqual([
        { block: "nearest", container: "nearest" },
        { block: "nearest", container: "nearest" },
      ]);
    } finally {
      scrollIntoView.mockRestore();
    }
  });
});

describe("a tree's guide lines", () => {
  it("connects each nested row to its parent's guide line, and leaves a row at the top unconnected", () => {
    const rows: TreeViewRow[] = [
      { row_id: "stream", depth: 0, label: "stream", icon: "graph_node", expansion: "expanded" },
      { row_id: "group", depth: 1, label: "group", icon: "graph_group", expansion: "expanded" },
      { row_id: "camera", depth: 2, label: "camera", icon: "graph_node", expansion: "leaf" },
      { row_id: "display", depth: 1, label: "display", icon: "graph_node", expansion: "leaf" },
    ];
    render(<TreeView label="Outliner" rows={rows} selectedRowId={null} onRowSelected={vi.fn()} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />);
    const connectorOf = (rowId: string) => screen.getByRole("treeitem", { name: rowId }).querySelector<HTMLElement>("[data-tree-row-guide-connector]");
    const guideLinesOf = (rowId: string) => [...screen.getByRole("treeitem", { name: rowId }).querySelectorAll<HTMLElement>("[data-tree-row-guide-line]")].map((guideLine) => guideLine.style.left);

    expect(connectorOf("stream")).toBeNull();
    for (const rowId of ["group", "camera", "display"]) {
      expect(connectorOf(rowId)?.style.left).toBe(guideLinesOf(rowId).at(-1));
    }
    expect(Number.parseFloat(connectorOf("display")?.style.width ?? "0")).toBeGreaterThan(Number.parseFloat(connectorOf("group")?.style.width ?? "0"));
  });
});

describe("a tree whose rows offer right-click choices", () => {
  it("opens a row's choices on a right-click, and nothing on a row that offers none", async () => {
    const onChosen = vi.fn();
    render(
      <TreeView
        label="Nodes"
        rows={ROWS}
        selectedRowId={null}
        onRowSelected={vi.fn()}
        onRowActivated={vi.fn()}
        onExpansionToggled={vi.fn()}
        rightClickChoicesOfRow={(rowId) =>
          rowId === "halftone" ? (
            <RightClickMenuItem onChosen={onChosen} data-tree-test-choice="edit_code">
              Edit code
            </RightClickMenuItem>
          ) : null
        }
      />,
    );
    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "camera" }));
    expect(document.querySelector("[data-tree-test-choice]")).toBeNull();
    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "halftone" }));
    fireEvent.click(await vi.waitFor(() => document.querySelector<HTMLElement>('[data-tree-test-choice="edit_code"]') ?? expect.unreachable("no Edit code")));
    expect(onChosen).toHaveBeenCalledOnce();
  });
});

describe("a tree whose rows drag", () => {
  it("makes a row draggable that carries something, puts it on the drag as it starts, and leaves the other rows still", () => {
    const carried: string[] = [];
    render(
      <TreeView
        label="Nodes"
        rows={ROWS}
        selectedRowId={null}
        onRowSelected={vi.fn()}
        onRowActivated={vi.fn()}
        onExpansionToggled={vi.fn()}
        dragOfTheRow={(rowId) => (rowId === "halftone" ? (dataTransfer) => dataTransfer.setData("text/plain", rowId) : null)}
      />,
    );
    const row = (rowId: string) => screen.getByRole("treeitem", { name: rowId });
    expect(ROWS.map(({ row_id }) => row(row_id).getAttribute("draggable"))).toEqual([null, "true", null]);
    const dragStart = createEvent.dragStart(row("halftone"));
    Object.defineProperty(dragStart, "dataTransfer", { value: { setData: (_type: string, data: string) => void carried.push(data) } });
    fireEvent(row("halftone"), dragStart);
    expect(carried).toEqual(["halftone"]);
  });
});

describe("a tree whose top rows head sections", () => {
  const SECTIONED_ROWS: TreeViewRow[] = [
    { row_id: "lobby", depth: 0, label: "Lobby wall", icon: "stream", expansion: "expanded", isSection: true },
    { row_id: "lobby/camera", depth: 1, label: "Camera Source", icon: "graph_node", expansion: "leaf" },
    { row_id: "door", depth: 0, label: "Door", icon: "stream", expansion: "expanded", isSection: true },
    { row_id: "door/bell", depth: 1, label: "Doorbell", icon: "graph_node", expansion: "leaf" },
    { row_id: "note", depth: 0, label: "Streams not read yet", icon: "waiting", expansion: "leaf" },
  ];

  it("holds each section row and the rows under it in a section of its own, and leaves a top row that heads none outside every section", () => {
    const { container } = render(<TreeView label="Outliner" rows={SECTIONED_ROWS} selectedRowId={null} onRowSelected={vi.fn()} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />);
    const sections = [...container.querySelectorAll("[data-tree-section]")].map((section) => [...section.querySelectorAll("[role=treeitem]")].map((row) => row.getAttribute("data-tree-row-id")));
    expect(sections).toEqual([
      ["lobby", "lobby/camera"],
      ["door", "door/bell"],
    ]);
    expect(screen.getByRole("treeitem", { name: "Streams not read yet" }).closest("[data-tree-section]")).toBeNull();
    // A section clips its rows to its rounded corners without becoming a scroller, so a row scrolled into sight moves the tree's own scroller.
    for (const section of container.querySelectorAll("[data-tree-section]")) expect(section.className.split(" ")).toContain("overflow-clip");
    expect(screen.getAllByRole("treeitem").map((row) => row.getAttribute("data-tree-row-id"))).toEqual(SECTIONED_ROWS.map((row) => row.row_id));
  });

  it("moves from the last row of one section to the heading of the next with Down", () => {
    const onRowSelected = vi.fn();
    render(<TreeView label="Outliner" rows={SECTIONED_ROWS} selectedRowId="lobby/camera" onRowSelected={onRowSelected} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("treeitem", { name: "Camera Source" }), { key: "ArrowDown" });
    expect(onRowSelected).toHaveBeenCalledWith("door", "alone");
    expect(document.activeElement?.getAttribute("data-tree-row-id")).toBe("door");
  });
});

describe("renaming a row in place", () => {
  function treeRenaming(onRenameEnded: (rowId: string, name: string | null) => void, onRowSelected = vi.fn()) {
    render(<TreeView label="Nodes" rows={ROWS} selectedRowId={null} onRowSelected={onRowSelected} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} renamingRowId="halftone" onRenameEnded={onRenameEnded} />);
    const field = screen.getByRole("textbox", { name: "New name of halftone" });
    if (!(field instanceof HTMLInputElement)) throw new Error("the name field is no input");
    return field;
  }

  it("shows the row's name as a focused field, and Return ends it with the new name", () => {
    const onRenameEnded = vi.fn();
    const field = treeRenaming(onRenameEnded);
    expect(field.value).toBe("halftone");
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "dots" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onRenameEnded.mock.calls).toEqual([["halftone", "dots"]]);
  });

  it("ends with no name on Escape, on no change and on a blank name, and leaves the tree's keys to the field", () => {
    const onRenameEnded = vi.fn();
    const onRowSelected = vi.fn();
    const field = treeRenaming(onRenameEnded, onRowSelected);
    fireEvent.change(field, { target: { value: "dots" } });
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(onRowSelected).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: "Escape" });
    cleanup();
    const unchanged = treeRenaming(onRenameEnded);
    fireEvent.blur(unchanged);
    cleanup();
    const blank = treeRenaming(onRenameEnded);
    fireEvent.change(blank, { target: { value: "  " } });
    fireEvent.blur(blank);
    expect(onRenameEnded.mock.calls).toEqual([["halftone", null], ["halftone", null], ["halftone", null]]);
  });
});

describe("a right-click on a row", () => {
  it("selects a row not selected alone first where the tree asks it to, and leaves the selection where it doesn't", () => {
    const onRowSelected = vi.fn();
    render(<TreeView label="Nodes" rows={ROWS} selectedRowId="camera" alsoSelectedRowIds={new Set(["camera"])} onRowSelected={onRowSelected} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} selectsTheRowRightClicked />);
    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "camera" }));
    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "display" }));
    expect(onRowSelected.mock.calls).toEqual([["display", "alone"]]);
    cleanup();
    onRowSelected.mockClear();
    render(<TreeView label="Nodes" rows={ROWS} selectedRowId={null} onRowSelected={onRowSelected} onRowActivated={vi.fn()} onExpansionToggled={vi.fn()} />);
    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "display" }));
    expect(onRowSelected).not.toHaveBeenCalled();
  });
});
