import type { PortViewerEvent, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PortViewerMessageReading, PortViewerTarget } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { itemCountTheMessageCarries, ValueTheWireCarries } from "./value_the_wire_carries";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const TEXTS: PinType = { type: "list_of", element_type: { type: "string" } };
const mountedRoots: Root[] = [];

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => (queueMicrotask(draw), 1));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

test("counts the items of a List sent as a record or as an array, and none of any other message", () => {
  expect(itemCountTheMessageCarries({ message: "records_message", record: { value: ["car 0.97", "dog 0.81"] } })).toBe(2);
  expect(itemCountTheMessageCarries({ message: "array_frame", attributes: [{ name: "values", dtype: "float64", shape: [14, 3], residency: "cpu", statistics: null }] })).toBe(14);
  expect(itemCountTheMessageCarries({ message: "records_message", record: { value: "car" } })).toBeNull();
  expect(itemCountTheMessageCarries({ message: "bytes", byte_length: 4 })).toBeNull();
});

test("shows how many items a wired List holds as each arrives, over what drives it", async () => {
  let listener: ((event: PortViewerEvent) => void) | null = null;
  const methods = { watchPortViewer: (_target: PortViewerTarget, listenerOfTheWatch: (event: PortViewerEvent) => void) => ((listener = listenerOfTheWatch), () => undefined) };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property: string): unknown => Reflect.get(methods, property) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  await act(async () =>
    root.render(<ValueTheWireCarries connection={connection} displayView={null} source={{ comp: "c", node_id: "boxes", port: "labels" }} pinType={TEXTS} portName="labels" drivenByWords="Driven by Boxes › labels" />),
  );
  expect(holder.textContent).toBe("Driven by Boxes › labels");
  const sends = (reading: PortViewerMessageReading) => act(async () => listener?.({ kind: "message", pin_type: TEXTS, skipped_since_last_read: 0, reading }));
  await sends({ message: "records_message", record: { value: ["car 0.97"] } });
  expect(holder.textContent).toBe("1 itemDriven by Boxes › labels");
  await sends({ message: "records_message", record: { value: Array.from({ length: 1400 }, () => "car") } });
  expect(holder.textContent).toBe("1,400 itemsDriven by Boxes › labels");
});
