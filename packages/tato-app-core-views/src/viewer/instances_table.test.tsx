import type { PortViewerEvent, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PortViewerMessageReading, PortViewerTarget, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aCompDrawingTheDots, aPickOfTheCopy, theDots } from "../scene/instances_of_a_node_test_support";
import { InstancesTable } from "./instances_table";
import { nodeVisualizerSubjectOf } from "./node_visualizer_subject";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const DOTS = theDots();
const mountedRoots: Root[] = [];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
});

/** The table of `Dots`, its positions and labels wired, with `picked` as the Scene Render reports it and `instanceSelected` as the selection holds it. */
function theTable({ picked, instanceSelected = null }: { picked?: ReturnType<typeof aPickOfTheCopy>; instanceSelected?: number | null } = {}) {
  const graph = { ...aCompDrawingTheDots(DOTS, { wired: ["positions", "labels"], ...(picked === undefined ? {} : { picked }) }), asset: "room" };
  const subject = nodeVisualizerSubjectOf(graph, { kind: "node", comp: "room", node: "Dots" });
  if (subject.kind !== "instances") throw new Error(`shows ${subject.kind}`);
  const listeners: ((event: PortViewerEvent) => void)[] = [];
  const selected: StudioSelection[] = [];
  const methods = {
    watchPortViewer: (_target: PortViewerTarget, listener: (event: PortViewerEvent) => void) => (listeners.push(listener), () => undefined),
    select: (selection: StudioSelection) => (selected.push(selection), Promise.resolve({ kind: "done" })),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property: string): unknown => Reflect.get(methods, property) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() => root.render(<InstancesTable connection={connection} comp="room" graph={graph} instancesNode={subject.instances_node} wires={subject.wires} instanceSelected={instanceSelected} />));
  const sends = (wire: number, reading: PortViewerMessageReading) => act(() => listeners[wire]?.({ kind: "message", pin_type: null, skipped_since_last_read: 0, reading }));
  return {
    selected,
    /** Sends one frame of `count` instances, labeled "car 1" on, at 0.5 along X more each. */
    sendsAFrameOf: (count: number) => {
      sends(0, { message: "records_message", record: { value: Array.from({ length: count }, (_, index) => `car ${index + 1}`) } });
      sends(1, { message: "array_frame", attributes: [{ name: "values", dtype: "float32", shape: [count, 3], residency: "cpu", statistics: null, row_numbers: Float32Array.from({ length: count * 3 }, (_, index) => (index % 3 === 0 ? index / 6 : 0)) }] });
      act(() => vi.advanceTimersByTime(200));
    },
    rows: () => [...holder.querySelectorAll("tbody tr")].map((row) => [...row.querySelectorAll("td")].slice(0, 3).map((cell) => cell.textContent)),
    text: () => holder.textContent,
    row: (index: number) => holder.querySelector<HTMLElement>(`[data-record-table-row="${index}"]`),
    press: (selector: string) => act(() => holder.querySelector<HTMLElement>(selector)?.click()),
  };
}

test("lists one instance a row and one wire a column, following each frame, the first until all are asked for", () => {
  const table = theTable();
  expect(table.text()).toContain("Waiting for the first instances.");
  table.sendsAFrameOf(2);
  expect(table.text()).toContain("2 instances · frame 1");
  expect(table.rows()).toEqual([["1", "car 1", "0.00, 0.00, 0.00"], ["2", "car 2", "0.50, 0.00, 0.00"]]);
  table.sendsAFrameOf(20);
  expect(table.text()).toContain("20 instances · frame 2");
  expect(table.rows()).toHaveLength(14);
  expect(table.text()).toContain("14 of 20 shown");
  table.press("[data-viewer-instances-show-all]");
  expect(table.rows()).toHaveLength(20);
});

test("selects the instance whose row is clicked, and lights the one picked in the Scene view, or else the one selected", () => {
  const table = theTable({ instanceSelected: 1 });
  table.sendsAFrameOf(3);
  expect(table.row(1)?.getAttribute("aria-selected")).toBe("true");
  table.press('[data-record-table-row="2"]');
  expect(table.selected).toEqual([{ kind: "node", comp: "room", node: "Dots", instance: 2 }]);

  const pickedElsewhere = theTable({ picked: aPickOfTheCopy(0, [0, 0, 0]), instanceSelected: 1 });
  pickedElsewhere.sendsAFrameOf(3);
  expect([0, 1].map((index) => pickedElsewhere.row(index)?.getAttribute("aria-selected"))).toEqual(["true", "false"]);

  const selectedFarDown = theTable({ instanceSelected: 40 });
  selectedFarDown.sendsAFrameOf(50);
  expect(selectedFarDown.rows().at(-1)?.slice(0, 2), "under the first ones").toEqual(["41", "car 41"]);
});

test("shows the wires a node sends an Instances node together, and an Instances node's own", () => {
  const graph = { ...aCompDrawingTheDots(DOTS, { wired: ["colors", "positions"] }), asset: "room" };
  const subjectOf = (node: string) => nodeVisualizerSubjectOf(graph, { kind: "node", comp: "room", node });
  for (const node of ["source", "Dots"]) {
    const subject = subjectOf(node);
    expect(subject.kind === "instances" && [subject.instances_node.name, subject.wires.map(({ input }) => input)], node).toEqual(["Dots", ["positions", "colors"]]);
  }
  expect(subjectOf("draw").kind, "a node sending no instances plays its port").toBe("port");
});
