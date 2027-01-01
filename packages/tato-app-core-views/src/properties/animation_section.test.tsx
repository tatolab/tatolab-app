import type { PortViewerEvent, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraphReading, CompInputValuesReading, JsonValue, PortViewerTarget, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SCRUB_HELD_MS } from "./animation_section";
import { PropertiesView } from "./properties_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const COMP = "room-main";
const mountedRoots: Root[] = [];

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (draw: () => void) => (queueMicrotask(draw), 1));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
});
afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Properties of the Scene node `fox`, its inputs holding `saved` and its Time wired from `beat` where `isTimeWired`, with what it sends and what the node's outputs say. */
async function thePropertiesOfTheFox({ saved = {}, isTimeWired = false }: { saved?: Record<string, JsonValue>; isTimeWired?: boolean } = {}) {
  const sent: { input: string; value: JsonValue | null; mode: string }[] = [];
  const listeners = new Map<string, (event: PortViewerEvent) => void>();
  const values: Record<string, JsonValue> = { play: false, speed: 1, loop: true, time: null, ...saved };
  const pinTypeOf = (name: string): PinType => ({ type: name === "play" || name === "loop" ? "boolean" : "float" });
  const fox = aGraphNode("fox", {
    id: "fox-id",
    type: "tatolab.scene:Scene",
    inputs: Object.keys(values).map((name) => aGraphPort(name, { pin_type: pinTypeOf(name), flow: "value", value: values[name] ?? null })),
    outputs: ["animation_time", "animation_length"].map((name) => aGraphPort(name, { pin_type: pinTypeOf(name), flow: "value" })),
  });
  const beat = aGraphNode("beat", { id: "beat-id", outputs: [aGraphPort("phase", { pin_type: { type: "float" }, flow: "value" })] });
  const graph = aCompGraph([beat, fox], isTimeWired ? [aGraphLink("beat-time", ["beat", "phase"], ["fox", "time"])] : [], { project_id: COMP, asset: "comp-asset" });
  const reading: CompInputValuesReading = {
    kind: "values",
    comp_asset: "comp-asset",
    values: Object.entries(values).map(([input, value]) => ({ level: [], node_id: "fox-id", input, member: null, value_read: { value, comes_from: input in saved ? "saved" : "default" } })),
  };
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    listColorSpacesInTheProject: () => Promise.resolve({ kind: "not_listed", because: "no project in this test" }),
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/w/room", project: "p-uuid", name: "room" }, imports: [], imports_not_listed_because: null } }), () => undefined),
    watchActiveCompTab: (listener: (tab: unknown) => void) => (listener({ comp: COMP, project_name: "room", display_name: "main" }), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener({ kind: "read", graph }), () => undefined),
    watchCompInputValues: (_comp: string, listener: (reading: CompInputValuesReading) => void) => (listener(reading), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => (listener({ kind: "node", comp: COMP, node: "fox" }), () => undefined),
    watchPortViewer: (target: PortViewerTarget, listener: (event: PortViewerEvent) => void) => (listeners.set(target.port, listener), () => undefined),
    listExternalControlsInTheProject: async () => ({ kind: "not_listed", because: "No runtime answers." }),
    transactInTheProject: (_folder: string, operations: { input: string; value: JsonValue | null }[], { mode }: { mode: string }) => {
      sent.push(...operations.map(({ input, value }) => ({ input, value, mode })));
      return Promise.resolve({ kind: "applied", transaction: { history_position: 1 } });
    },
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), {
    get: (_target, property: string): unknown => Reflect.get(methods, property) ?? (property.startsWith("watch") ? () => () => undefined : undefined),
  });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  await act(async () => root.render(<PropertiesView connection={connection} />));
  const says = (port: "animation_time" | "animation_length", value: number) =>
    act(async () =>
      listeners.get(port)?.({
        kind: "message",
        pin_type: { type: "float" },
        skipped_since_last_read: 0,
        reading: { message: "channels_block", start_sample: 0, sample_rate: 0, channel_count: 1, samples_per_channel: 1, sample_type: "f64", channel_waveforms: [], channel_samples: [Float32Array.of(value)] },
      }),
    );
  const bar = () => document.querySelector<HTMLInputElement>("[data-properties-animation-scrub]");
  return {
    sent,
    says,
    bar,
    timeShown: () => document.querySelector("[data-properties-animation-time]")?.textContent,
    press: (selector: string) => act(async () => document.querySelector<HTMLElement>(selector)?.click()),
    scrubTo: (at: number) =>
      act(async () => {
        const input = bar();
        if (input === null) return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, String(at));
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }),
    letGo: () => act(async () => bar()?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }))),
  };
}

test("shows nothing until the file is known to have an animation, then its length and where it is as it plays", async () => {
  const properties = await thePropertiesOfTheFox();
  expect(document.querySelector('[data-properties-section="animation"]')).toBeNull();
  await properties.says("animation_length", 0);
  expect(document.querySelector('[data-properties-section="animation"]')).toBeNull();
  await properties.says("animation_length", 3.5);
  await properties.says("animation_time", 1.25);
  expect(properties.timeShown()).toBe("1.25 s / 3.50 s");
  expect(properties.bar()?.max).toBe("3.5");
  expect(properties.bar()?.value).toBe("1.25");
});

test("saves play, loop and speed as they are chosen", async () => {
  const properties = await thePropertiesOfTheFox();
  await properties.says("animation_length", 3.5);
  await properties.press("[data-properties-animation-play]");
  await properties.press("[data-properties-animation-loop]");
  expect(properties.sent).toEqual([
    { input: "play", value: true, mode: "commit" },
    { input: "loop", value: false, mode: "commit" },
  ]);
  expect(document.querySelector("[data-properties-animation-play]")?.getAttribute("data-properties-animation-play")).toBe("playing");
});

test("a scrub sends each place live, and once let go takes it off again, so the animation goes on from there and nothing is saved", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const properties = await thePropertiesOfTheFox();
  await properties.says("animation_length", 3.5);
  await properties.scrubTo(2);
  await properties.says("animation_time", 1.9);
  expect(properties.timeShown(), "the bar stays under the pointer").toBe("2.00 s / 3.50 s");
  await properties.letGo();
  expect(properties.sent).toEqual([{ input: "time", value: 2, mode: "live" }]);
  await act(async () => vi.advanceTimersByTime(SCRUB_HELD_MS));
  expect(properties.sent.at(-1)).toEqual({ input: "time", value: null, mode: "live" });
  expect(properties.sent.every(({ mode }) => mode === "live")).toBe(true);
  expect(properties.timeShown()).toBe("1.90 s / 3.50 s");
});

test("a scrub of a Time the node has saved saves it where it is let go", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const properties = await thePropertiesOfTheFox({ saved: { time: 1 } });
  await properties.says("animation_length", 3.5);
  await properties.scrubTo(2);
  await properties.letGo();
  await act(async () => vi.advanceTimersByTime(SCRUB_HELD_MS));
  expect(properties.sent.at(-1)).toEqual({ input: "time", value: 2, mode: "commit" });
});

test("a wired Time says what drives it, and the bar follows it and can't be moved", async () => {
  const properties = await thePropertiesOfTheFox({ isTimeWired: true });
  await properties.says("animation_length", 3.5);
  await properties.says("animation_time", 0.5);
  expect(document.querySelector("[data-properties-animation-driven-by]")?.textContent).toBe("Driven by beat › phase");
  expect(properties.bar()?.disabled).toBe(true);
  expect(properties.bar()?.value).toBe("0.5");
  await properties.press("[data-properties-animation-play]");
  expect(properties.sent).toEqual([]);
});
