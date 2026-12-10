// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, type RenderResult } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NodeGraphCanvas } from "./node_graph_canvas";
import type { NodeGraphCanvasEditing, NodeGraphCanvasNode } from "./support/node_graph_canvas_contract";
import type { NodePin } from "../pin_model/node_pins";

afterEach(cleanup);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const GRAPH = { project_folder: "/projects/demo", stream_asset: "main.stream", level: [] } as const;

function aPin(name: string, fields: Partial<NodePin> = {}): NodePin {
  return { name, member: null, bundle: null, pin: { pin_type: { type: "texture" }, flow: "stream" }, description: null, annotations: {}, label: null, stream_facts_words: [], value_address: null, takes_a_wire: true, wire: null, link: null, slot: null, ...fields };
}

function aSlotPin(group: string, slot: number, pin: string): NodePin {
  return aPin(`${group}.${slot}.${pin}`, { slot: { kind: "element", group, slot, pin } });
}

function aCountPin(group: string): NodePin {
  return aPin(group, { pin: { pin_type: { type: "integer" }, flow: "value" }, takes_a_wire: false, value_address: { graph: GRAPH, node_id: "compositor", input: group, member: null }, slot: { kind: "count", group } });
}

const COMPOSITOR: NodeGraphCanvasNode = {
  node_id: "compositor",
  title: "compositor",
  type_name: null,
  node_type: null,
  description: null,
  condition: { look: "healthy" },
  inputs: [aCountPin("bands"), aCountPin("layers"), aSlotPin("layers", 0, "picture"), aSlotPin("layers", 0, "opacity"), aSlotPin("layers", 1, "picture"), aSlotPin("layers", 1, "opacity"), aCountPin("masks")],
  outputs: [aSlotPin("bands", 0, "banded"), aSlotPin("bands", 1, "banded")],
  saved_position: { x: 0, y: 0 },
  frame_id: null,
  is_collapsed: false,
  subgraph: null,
  kind: { look: "process" },
};

function editingRecorded(): { editing: NodeGraphCanvasEditing; onArrayEdited: ReturnType<typeof vi.fn> } {
  const applied = async () => "applied" as const;
  const onArrayEdited = vi.fn();
  return {
    onArrayEdited,
    editing: {
      onCardsMoved: applied,
      fitsOfAWireFrom: async () => new Map(),
      onPinsWired: vi.fn(),
      onWireLetGoOverTheCanvas: vi.fn(),
      onNodeAskedFor: vi.fn(),
      onNodeTypeDropped: vi.fn(),
      doesItTakeTheSceneObject: () => true,
      onSceneObjectDropped: vi.fn(),
      onNoteAskedFor: vi.fn(),
      onDeleted: vi.fn(),
      onFrameAskedFor: applied,
      onSubgraphAskedFor: vi.fn(),
      onNoteChanged: applied,
      onTidiedUp: applied,
      onFrameChanged: vi.fn(),
      onFrameRemoved: vi.fn(),
      onCardCollapsed: vi.fn(),
      onBundleOpened: vi.fn(),
      onArrayEdited,
    },
  };
}

async function drawnCompositor(editing: NodeGraphCanvasEditing | null): Promise<RenderResult> {
  const drawn = render(<NodeGraphCanvas label="Stream graph" nodes={[COMPOSITOR]} links={[]} selectedNodeIds={[]} onNodesSelected={vi.fn()} editing={editing} inputValues={null} />);
  await vi.waitFor(() => expect(drawn.container.querySelectorAll("[data-node-graph-card]")).toHaveLength(1));
  return drawn;
}

async function itemOfTheMenuOf(container: HTMLElement, element: string, item: string): Promise<HTMLElement> {
  await act(async () => fireEvent.click(container.querySelector<HTMLElement>(`[data-node-graph-element-group="layers"][data-node-graph-element-menu="${element}"] button`) ?? expect.unreachable(`no menu button on ${element}`)));
  return vi.waitFor(() => document.querySelector<HTMLElement>(`[data-node-graph-element-edit="${item}"]`) ?? expect.unreachable(`no ${item} in the menu`));
}

async function chosenFromTheMenuOf(container: HTMLElement, element: string, item: string): Promise<void> {
  const chosen = await itemOfTheMenuOf(container, element, item);
  await act(async () => fireEvent.click(chosen));
}

async function isDisabledInTheMenuOf(container: HTMLElement, element: string, item: string): Promise<boolean> {
  const disabled = (await itemOfTheMenuOf(container, element, item)).hasAttribute("data-disabled");
  await act(async () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }));
  await vi.waitFor(() => expect(document.querySelector("[data-node-graph-element-edit]")).toBeNull());
  return disabled;
}

describe("a card's pin groups", () => {
  it("draws each pin group as an array of its items, its count input on the array's own row with no socket, an item of one pin as that pin's row under the item's title, and a group of no item as an empty array", async () => {
    const { container } = await drawnCompositor(null);

    expect([...container.querySelectorAll("[data-node-graph-input-pin]")].map((label) => label.textContent)).toEqual(["Picture", "Opacity", "Picture", "Opacity"]);
    expect([...container.querySelectorAll("[data-node-graph-output-pin]")].map((label) => label.textContent)).toEqual(["Item 1", "Item 2"]);
    expect([...container.querySelectorAll("[data-node-graph-array]")].map((array) => [array.getAttribute("data-node-graph-array"), array.querySelector("[data-node-graph-array-count]")?.textContent])).toEqual([
      ["bands", "2 items"],
      ["layers", "2 items"],
      ["masks", "No items"],
    ]);
    expect([...container.querySelectorAll("[data-node-graph-array] [data-node-graph-element]")].map((element) => `${element.closest("[data-node-graph-array]")?.getAttribute("data-node-graph-array")} ${element.getAttribute("data-node-graph-element")}`)).toEqual(["bands Item 1", "bands Item 2", "layers Item 1", "layers Item 2"]);
    expect(container.querySelector("[data-node-graph-array-fold=\"masks\"]")).toBeNull();
    expect(container.querySelector('[data-node-graph-array="masks"]')).not.toBeNull();
    expect(container.querySelectorAll('[data-handleid="input:bands"], [data-handleid="input:layers"], [data-handleid="input:masks"]')).toHaveLength(0);
    const rowOfLayer2sPicture = container.querySelector('[data-handleid="input:layers.1.picture"]')?.closest("[data-node-graph-pin-row]") ?? expect.unreachable("no row of layer 2's picture");
    fireEvent.pointerEnter(rowOfLayer2sPicture, { pointerType: "mouse" });
    fireEvent.mouseEnter(rowOfLayer2sPicture);
    fireEvent.mouseMove(rowOfLayer2sPicture);
    fireEvent.pointerMove(rowOfLayer2sPicture, { pointerType: "mouse" });
    const pinCard = await vi.waitFor(() => document.querySelector('[data-node-graph-pin-card="layers.1.picture"]') ?? expect.unreachable("no pin card"), { timeout: 2_000 });
    expect(pinCard.querySelector(".font-mono")?.textContent).toBe("layers 2 › picture");
    const rowOfMasks = container.querySelector('[data-node-graph-array-row="masks"]') ?? expect.unreachable("no row of the masks array");
    fireEvent.pointerEnter(rowOfMasks, { pointerType: "mouse" });
    fireEvent.mouseEnter(rowOfMasks);
    fireEvent.mouseMove(rowOfMasks);
    fireEvent.pointerMove(rowOfMasks, { pointerType: "mouse" });
    await vi.waitFor(() => document.querySelector('[data-node-graph-pin-card="masks"]') ?? expect.unreachable("no pin card of the count"), { timeout: 2_000 });
  });

  it("folds an element away, its sockets meeting its row, and the whole array the same", async () => {
    const { container } = await drawnCompositor(null);
    const layerOne = () => container.querySelector<HTMLElement>('[data-node-graph-array="layers"] [data-node-graph-element="Item 1"]') ?? expect.unreachable("no first layer");

    await act(async () => layerOne().querySelector<HTMLButtonElement>('[data-node-graph-element-fold="Item 1"]')?.click());
    expect(container.querySelector('[data-node-graph-pin-row] [data-node-graph-input-pin="layers.0.picture"]')).toBeNull();
    expect(layerOne().querySelector('[data-handleid="input:layers.0.picture"]')).not.toBeNull();

    await act(async () => container.querySelector<HTMLButtonElement>('[data-node-graph-array-fold="layers"]')?.click());
    expect(container.querySelector('[data-node-graph-array="layers"] [data-node-graph-element]')).toBeNull();
    expect(container.querySelector('[data-node-graph-array="layers"] [data-handleid="input:layers.1.picture"]')).not.toBeNull();
  });

  it("gives every array an add button that asks for one add, and none where the canvas takes no edits", async () => {
    const { editing, onArrayEdited } = editingRecorded();
    const { container } = await drawnCompositor(editing);

    expect([...container.querySelectorAll("[data-node-graph-add-slot]")].map((button) => button.getAttribute("data-node-graph-add-slot"))).toEqual(["bands", "layers", "masks"]);
    await act(async () => container.querySelector<HTMLButtonElement>('[data-node-graph-add-slot="masks"]')?.click());
    expect(onArrayEdited).toHaveBeenCalledWith("compositor", "masks", { kind: "add" });
    cleanup();

    const readOnly = await drawnCompositor(null);
    expect(readOnly.container.querySelector("[data-node-graph-add-slot]")).toBeNull();
    expect(readOnly.container.querySelector("[data-node-graph-element-menu]")).toBeNull();
  });

  it("gives every element a menu that removes, duplicates or moves it, moving the first no higher and the last no lower", async () => {
    const { editing, onArrayEdited } = editingRecorded();
    const { container } = await drawnCompositor(editing);
    expect([...container.querySelectorAll("[data-node-graph-element-menu]")].map((menu) => `${menu.getAttribute("data-node-graph-element-group")} ${menu.getAttribute("data-node-graph-element-menu")}`)).toEqual(["bands Item 1", "bands Item 2", "layers Item 1", "layers Item 2"]);

    await chosenFromTheMenuOf(container, "Item 1", "remove");
    expect(onArrayEdited).toHaveBeenLastCalledWith("compositor", "layers", { kind: "remove", element: 0 });
    await chosenFromTheMenuOf(container, "Item 1", "duplicate");
    expect(onArrayEdited).toHaveBeenLastCalledWith("compositor", "layers", { kind: "duplicate", element: 0 });
    await chosenFromTheMenuOf(container, "Item 1", "move_down");
    expect(onArrayEdited).toHaveBeenLastCalledWith("compositor", "layers", { kind: "move", element: 0, to: 1 });
    expect(await isDisabledInTheMenuOf(container, "Item 1", "move_up")).toBe(true);
    expect(await isDisabledInTheMenuOf(container, "Item 2", "move_down")).toBe(true);
    expect(await isDisabledInTheMenuOf(container, "Item 2", "move_up")).toBe(false);
    await chosenFromTheMenuOf(container, "Item 2", "move_up");
    expect(onArrayEdited).toHaveBeenLastCalledWith("compositor", "layers", { kind: "move", element: 1, to: 0 });
  });
});
