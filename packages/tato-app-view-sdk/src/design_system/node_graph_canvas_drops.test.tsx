import { cleanup, createEvent, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NodeGraphCanvas } from "./node_graph_canvas";
import type { NodeGraphCanvasEditing, NodeGraphCanvasNode } from "./support/node_graph_canvas_contract";
import { putTheNodeTypeOnTheDrag } from "./support/node_type_drag";
import { putTheSceneObjectOnTheDrag } from "./support/scene_object_drag";

afterEach(cleanup);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

const PATTERN: NodeGraphCanvasNode = {
  node_id: "pattern",
  title: "pattern",
  type_name: null,
  node_type: null,
  description: null,
  condition: { look: "healthy" },
  inputs: [],
  outputs: [],
  saved_position: { x: 0, y: 0 },
  frame_id: null,
  is_collapsed: false,
  subgraph: null,
  kind: { look: "process" },
};

function editingRecorded() {
  const applied = async () => "applied" as const;
  const editing: NodeGraphCanvasEditing = {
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
    onArrayEdited: vi.fn(),
  };
  return { editing };
}

function drawnCanvas(editing: NodeGraphCanvasEditing | null) {
  return render(<NodeGraphCanvas label="Stream graph" nodes={[PATTERN]} links={[]} frames={[]} selectedNodeIds={[]} onNodesSelected={vi.fn()} editing={editing} />);
}

/** A drag's data as the browser holds it, nothing on it yet. */
function dragHolding(): DataTransfer {
  return new DataTransfer();
}

/** Fire `kind` on `element` carrying `dragged` itself, at `clientPoint`; whether the canvas left it to the browser. */
function dragFired(element: HTMLElement, kind: "dragOver" | "drop", dragged: DataTransfer, clientPoint = { clientX: 0, clientY: 0 }): boolean {
  const event = createEvent[kind](element, clientPoint);
  Object.defineProperty(event, "dataTransfer", { value: dragged });
  return fireEvent(element, event);
}

describe("a node type dragged onto the canvas", () => {
  it("is taken while held over and placed where it is let go, a drag carrying no node type left to the browser", async () => {
    const recorded = editingRecorded();
    const { container } = drawnCanvas(recorded.editing);
    const canvas = await vi.waitFor(() => container.querySelector<HTMLElement>("[data-node-graph-editable]") ?? expect.unreachable("no editable canvas"));
    const carryingANodeType = dragHolding();
    putTheNodeTypeOnTheDrag(carryingANodeType, "tatolab.stream:SetVariable");
    expect(dragFired(canvas, "dragOver", carryingANodeType)).toBe(false);
    expect(carryingANodeType.dropEffect).toBe("copy");
    dragFired(canvas, "drop", carryingANodeType, { clientX: 120, clientY: 80 });
    expect(recorded.editing.onNodeTypeDropped).toHaveBeenCalledTimes(1);
    expect(vi.mocked(recorded.editing.onNodeTypeDropped).mock.calls[0]?.[0]).toBe("tatolab.stream:SetVariable");

    const carryingWords = dragHolding();
    carryingWords.setData("text/plain", "tatolab.stream:SetVariable");
    expect(dragFired(canvas, "dragOver", carryingWords)).toBe(true);
    dragFired(canvas, "drop", carryingWords);
    expect(recorded.editing.onNodeTypeDropped).toHaveBeenCalledTimes(1);
  });

  it("is not taken by a canvas that edits nothing", async () => {
    const { container } = drawnCanvas(null);
    const canvas = await vi.waitFor(() => container.querySelector<HTMLElement>('[data-node-graph-card="pattern"]')?.closest<HTMLElement>(".relative") ?? expect.unreachable("no canvas"));
    const carryingANodeType = dragHolding();
    putTheNodeTypeOnTheDrag(carryingANodeType, "tatolab.stream:SetVariable");
    expect(dragFired(canvas, "dragOver", carryingANodeType)).toBe(true);
  });
});

describe("a scene object dragged onto the canvas", () => {
  it("says while held over that letting go makes a Model node for it by name, and makes one where it is let go", async () => {
    const recorded = editingRecorded();
    const { container } = drawnCanvas(recorded.editing);
    const canvas = await vi.waitFor(() => container.querySelector<HTMLElement>("[data-node-graph-editable]") ?? expect.unreachable("no editable canvas"));
    const carryingFrames = dragHolding();
    const frames = { stream: "glasses-main", node: "glasses", path: "/World/Face/Frames", name: "Frames" };
    putTheSceneObjectOnTheDrag(carryingFrames, frames);
    expect(dragFired(canvas, "dragOver", carryingFrames)).toBe(false);
    expect(carryingFrames.dropEffect).toBe("link");
    expect(container.querySelector("[data-node-graph-drop-hint]")?.textContent).toBe("Drop to make a Model node for Frames");
    dragFired(canvas, "drop", carryingFrames, { clientX: 120, clientY: 80 });
    expect(container.querySelector("[data-node-graph-drop-hint]")).toBeNull();
    expect(recorded.editing.onSceneObjectDropped).toHaveBeenCalledTimes(1);
    expect(vi.mocked(recorded.editing.onSceneObjectDropped).mock.calls[0]?.[0]).toEqual(frames);
    expect(recorded.editing.onNodeTypeDropped).not.toHaveBeenCalled();
  });

  it("names an object of any name, and lets the hint go when the drag leaves the canvas", async () => {
    const recorded = editingRecorded();
    const { container } = drawnCanvas(recorded.editing);
    const canvas = await vi.waitFor(() => container.querySelector<HTMLElement>("[data-node-graph-editable]") ?? expect.unreachable("no editable canvas"));
    const carrying = dragHolding();
    putTheSceneObjectOnTheDrag(carrying, { stream: "s", node: "n", path: "/World/Café Ünïcode", name: "Café Ünïcode" });
    dragFired(canvas, "dragOver", carrying);
    expect(container.querySelector("[data-node-graph-drop-hint]")?.textContent).toBe("Drop to make a Model node for Café Ünïcode");
    fireEvent.dragLeave(canvas, { relatedTarget: null });
    expect(container.querySelector("[data-node-graph-drop-hint]")).toBeNull();
  });

  it("leaves to the browser, with no hint, an object it cannot make a Model node for, and makes none when it is let go", async () => {
    const recorded = editingRecorded();
    const editing = { ...recorded.editing, doesItTakeTheSceneObject: vi.fn(() => false) };
    const { container } = drawnCanvas(editing);
    const canvas = await vi.waitFor(() => container.querySelector<HTMLElement>("[data-node-graph-editable]") ?? expect.unreachable("no editable canvas"));
    const carrying = dragHolding();
    const elsewhere = { stream: "other-stream", node: "n", path: "/World/Lamp", name: "Lamp" };
    putTheSceneObjectOnTheDrag(carrying, elsewhere);
    expect(dragFired(canvas, "dragOver", carrying)).toBe(true);
    expect(editing.doesItTakeTheSceneObject).toHaveBeenCalledWith(elsewhere);
    expect(container.querySelector("[data-node-graph-drop-hint]")).toBeNull();
    expect(dragFired(canvas, "drop", carrying)).toBe(true);
    expect(editing.onSceneObjectDropped).not.toHaveBeenCalled();
  });
});
