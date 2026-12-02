// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, type RenderResult } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NodeGraphCanvas } from "./node_graph_canvas";
import type { NodeGraphCanvasEditing, NodeGraphCanvasNode } from "./support/node_graph_canvas_contract";
import type { InputAddress } from "../pin_model/node_inputs";
import type { NodePin, NodePinSlot } from "../pin_model/node_pins";
import { createInputValues, type InputValues } from "../pin_services/input_values";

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
  return { name, member: null, bundle: null, pin: { pin_type: { type: "texture" }, flow: "stream" }, description: null, annotations: {}, stream_facts_words: [], value_address: null, takes_a_wire: true, wire: null, link: null, slot: null, ...fields };
}

function aSlotPin(group: string, slot: number, pin: string, slots: NodePinSlot["slots"], isTheEmptySlot: boolean): NodePin {
  return aPin(`${group}.${slot}.${pin}`, { slot: { group, slot, pin, slots, is_the_empty_slot: isTheEmptySlot } });
}

function countAddress(group: string): InputAddress {
  return { graph: GRAPH, node_id: "compositor", input: group, member: null };
}

const COMPOSITOR: NodeGraphCanvasNode = {
  node_id: "compositor",
  title: "compositor",
  type_name: null,
  node_type: null,
  description: null,
  condition: { look: "healthy" },
  inputs: [
    aPin("bands", { pin: { pin_type: { type: "integer" }, flow: "value" }, takes_a_wire: false, value_address: countAddress("bands") }),
    aSlotPin("layers", 0, "picture", "follow_their_wires", false),
    aSlotPin("layers", 1, "picture", "follow_their_wires", true),
  ],
  outputs: [aSlotPin("bands", 0, "banded", "set_by_the_input_of_the_groups_name", false), aSlotPin("bands", 1, "banded", "set_by_the_input_of_the_groups_name", false)],
  saved_position: { x: 0, y: 0 },
  frame_id: null,
  is_collapsed: false,
  subgraph: null,
  kind: { look: "process" },
};

function editing(): NodeGraphCanvasEditing {
  const applied = async () => "applied" as const;
  return {
    onCardsMoved: applied,
    fitsOfAWireFrom: async () => new Map(),
    onPinsWired: vi.fn(),
    onWireLetGoOverTheCanvas: vi.fn(),
    onNodeAskedFor: vi.fn(),
    onNodeTypeDropped: vi.fn(),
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
  };
}

/** The input values store, recording what each transaction it sends asks for and answering none. */
function inputValuesRecordingWhatTheySend(): { inputValues: InputValues; sent: unknown[] } {
  const sent: unknown[] = [];
  const inputValues = createInputValues({
    transactInTheProject: (...asked) => {
      sent.push(asked);
      return new Promise(() => undefined);
    },
    newGestureIdempotencyKey: () => `gesture-${sent.length}`,
  });
  return { inputValues, sent };
}

/** The compositor with one band, whose slot holds a pin on each side. */
const COMPOSITOR_WITH_ONE_BAND: NodeGraphCanvasNode = {
  ...COMPOSITOR,
  inputs: [...COMPOSITOR.inputs, aSlotPin("bands", 0, "weight", "set_by_the_input_of_the_groups_name", false)],
  outputs: [aSlotPin("bands", 0, "banded", "set_by_the_input_of_the_groups_name", false)],
};

async function drawnCompositor(inputValues: InputValues | null, compositor: NodeGraphCanvasNode = COMPOSITOR): Promise<RenderResult> {
  const drawn = render(<NodeGraphCanvas label="Stream graph" nodes={[compositor]} links={[]} selectedNodeIds={[]} onNodesSelected={vi.fn()} editing={editing()} inputValues={inputValues} />);
  await vi.waitFor(() => expect(drawn.container.querySelectorAll("[data-node-graph-card]")).toHaveLength(1));
  return drawn;
}

describe("a card's pin groups", () => {
  it("draws each pin group as an array of its slots, each titled and labelling its pins by their names in the slot, and draws the empty slot empty", async () => {
    const { container } = await drawnCompositor(null);

    expect([...container.querySelectorAll("[data-node-graph-input-pin]")].map((label) => label.textContent)).toEqual(["bands", "picture", "picture"]);
    expect([...container.querySelectorAll("[data-node-graph-array]")].map((array) => [array.getAttribute("data-node-graph-array"), array.querySelector("[data-node-graph-array-count]")?.textContent])).toEqual([
      ["bands", "2"],
      ["layers", "1"],
    ]);
    expect([...container.querySelectorAll("[data-node-graph-element]")].map((element) => element.getAttribute("data-node-graph-element"))).toEqual(["Band 1", "Band 2", "Layer 1", "Layer 2"]);
    expect(container.querySelector(".node-graph-pin-group-slot-tag")).toBeNull();
    expect([...container.querySelectorAll("[data-node-graph-empty-slot]")].map((row) => row.querySelector("[data-node-graph-input-pin]")?.getAttribute("data-node-graph-input-pin"))).toEqual(["layers.1.picture"]);
    expect([...container.querySelectorAll(".node-graph-pin[data-empty-slot]")].map((socket) => socket.getAttribute("data-handleid"))).toEqual(["input:layers.1.picture"]);
    expect(container.querySelector('[data-handleid="input:layers.1.picture"]')?.getAttribute("title")).toBe("layers 2 › picture · Texture, a stream");
  });

  it("folds an element away, its sockets meeting its row, and the whole array the same", async () => {
    const { container } = await drawnCompositor(null);
    const layerOne = () => container.querySelector<HTMLElement>('[data-node-graph-element="Layer 1"]') ?? expect.unreachable("no Layer 1");

    await act(async () => container.querySelector<HTMLButtonElement>('[data-node-graph-element-fold="Layer 1"]')?.click());
    expect(container.querySelector('[data-node-graph-pin-row] [data-node-graph-input-pin="layers.0.picture"]')).toBeNull();
    expect(layerOne().querySelector('[data-handleid="input:layers.0.picture"]')).not.toBeNull();

    await act(async () => container.querySelector<HTMLButtonElement>('[data-node-graph-array-fold="layers"]')?.click());
    expect(container.querySelector('[data-node-graph-element="Layer 1"]')).toBeNull();
    expect(container.querySelector('[data-node-graph-array="layers"] [data-handleid="input:layers.1.picture"]')).not.toBeNull();
  });

  it("its add button on a group whose count is set commits the count 3, one Undo step, and a group that follows its wires has none", async () => {
    const { inputValues, sent } = inputValuesRecordingWhatTheySend();
    const { container } = await drawnCompositor(inputValues);

    expect(container.querySelectorAll("[data-node-graph-add-slot]")).toHaveLength(1);
    expect(container.querySelectorAll('[data-node-graph-add-slot="layers"]')).toHaveLength(0);
    await act(async () => container.querySelector<HTMLButtonElement>('[data-node-graph-add-slot="bands"]')?.click());

    expect(sent).toEqual([[GRAPH.project_folder, [{ operation: "set_node_input_value", stream: GRAPH.stream_asset, node: "compositor", input: "bands", value: 3 }], { mode: "commit", idempotencyKey: "gesture-0" }]]);
  });

  it("gives the last element of a group whose count is set a menu that removes it, committing the count 1, and none to a group's only slot", async () => {
    const { inputValues, sent } = inputValuesRecordingWhatTheySend();
    const { container } = await drawnCompositor(inputValues);
    expect([...container.querySelectorAll("[data-node-graph-element-menu]")].map((menu) => menu.getAttribute("data-node-graph-element-menu"))).toEqual(["Band 2"]);
    await act(async () => fireEvent.click(container.querySelector<HTMLElement>('[data-node-graph-element-menu="Band 2"] button') ?? expect.unreachable("no menu button on Band 2")));
    const remove = await vi.waitFor(() => document.querySelector<HTMLElement>('[data-node-graph-remove-slot="bands"]') ?? expect.unreachable("no Remove in the menu"));
    await act(async () => fireEvent.click(remove));
    expect(sent).toEqual([[GRAPH.project_folder, [{ operation: "set_node_input_value", stream: GRAPH.stream_asset, node: "compositor", input: "bands", value: 1 }], { mode: "commit", idempotencyKey: "gesture-0" }]]);
    cleanup();

    const withOneBand = await drawnCompositor(inputValuesRecordingWhatTheySend().inputValues, COMPOSITOR_WITH_ONE_BAND);
    expect(withOneBand.container.querySelectorAll('[data-node-graph-add-slot="bands"]')).toHaveLength(1);
    expect(withOneBand.container.querySelector("[data-node-graph-element-menu]")).toBeNull();
  });
});
