import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type {
  CompGraphReading,
  CompInputValuesReading,
  CompTabAddress,
  ExternalControlBindingListed,
  ExternalControlLearning,
  ExternalControlsChange,
  ExternalControlsReading,
  ListExternalControlsToolResult,
  OpenProjectReading,
  RemoteEventsAsked,
  RemoteEventsSetting,
} from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { ControlsView } from "../controls/controls_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const PROJECT = "/projects/virtual-set";
const COMP_ASSET = "0df4a7aa-1111-2222-3333-444444444444";
const VIRTUAL_SET: CompTabAddress = { comp: "virtual-set-main", project_name: "Virtual set", display_name: "Virtual set" };
const KNOB = { kind: "midi", device: "nanoKONTROL2", channel: 1, message: "control_change", number: 7 } as const;
const EXPOSURE_ON_THE_KNOB: ExternalControlBindingListed = {
  binding: "b1",
  control: KNOB,
  target: { kind: "input", node: "g1", input: "value" },
  behavior: "follow",
  low: 0,
  high: 2,
  control_is_heard: true,
};
const CONTROLLER_CONNECTED: ListExternalControlsToolResult = { midi_devices: [{ name: "nanoKONTROL2", sends: true, takes: true }], osc: { listening: false, port: 9000, from_other_machines: false }, bindings: [] };

const THE_TOKEN = "5b0f8a1c2d3e4f50";

const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

/** An object answering `fields` and nothing else, for a reading whose other fields the view never reads. */
function answering<Shape>(fields: Record<string, unknown>): Shape {
  return new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(fields, property) });
}

/** Perform drawn over a project with one input, `exposure`, whose controls are `listing`, and every change it asks for. */
async function performOver(listing: ListExternalControlsToolResult, changeAnswer: Record<string, unknown> = { kind: "done" }) {
  const changes: ExternalControlsChange[] = [];
  const remoteEventsAsked: RemoteEventsAsked[] = [];
  const learnsStopped: number[] = [];
  const learns: ((learning: ExternalControlLearning) => void)[] = [];
  const port = aGraphPort("value", { pin_type: { type: "float" }, flow: "value", value: 1, value_comes_from: "saved" });
  const graph: CompGraphReading = {
    kind: "read",
    graph: aCompGraph([aGraphNode("exposure", { id: "g1", type: "tatolab.sdk:GraphInput", inputs: [port], outputs: [port] })], [], { project_id: VIRTUAL_SET.comp, asset: COMP_ASSET }),
  };
  const values: CompInputValuesReading = { kind: "values", comp_asset: COMP_ASSET, values: [{ level: [], node_id: "g1", input: "value", member: null, value_read: { value: 1, comes_from: "saved" } }] };
  const openProject: OpenProjectReading = { kind: "read", open_project: answering({ project: answering({ folder: PROJECT }) }) };
  const answers: Record<string, unknown> = {
    watchActiveCompTab: (listener: (tab: CompTabAddress | null) => void) => (listener(VIRTUAL_SET), () => undefined),
    watchOpenProject: (listener: (reading: OpenProjectReading) => void) => (listener(openProject), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener(graph), () => undefined),
    watchCompInputValues: (_comp: string, listener: (reading: CompInputValuesReading) => void) => (listener(values), () => undefined),
    listExternalControlsInTheProject: async (): Promise<ExternalControlsReading> => ({ kind: "listed", listing: listed.now }),
    learnAnExternalControl: () => new Promise<ExternalControlLearning>((resolve) => learns.push(resolve)),
    stopLearningAnExternalControl: () => learnsStopped.push(learns.length),
    changeTheExternalControlsOfTheProject: async (_folder: string, change: ExternalControlsChange) => (changes.push(change), changeAnswer),
    setRemoteEventsOfTheProject: async (_folder: string, asked: RemoteEventsAsked): Promise<RemoteEventsSetting> => (remoteEventsAsked.push(asked), { kind: "set", set: { remote_events: { taking: asked.taking, port: 9020, from_other_machines: false }, token: THE_TOKEN } }),
  };
  const listed = { now: listing };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  await act(async () => root.render(<ControlsView connection={connection} />));
  const press = (selector: string) => act(async () => document.querySelector<HTMLElement>(selector)?.click());
  const typeIn = async (fieldId: string, words: string) => {
    const field = holder.querySelector<HTMLInputElement>(`[id='${fieldId}']`);
    await act(async () => {
      if (field === null) return;
      field.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, words);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => field?.blur());
  };
  return {
    holder,
    changes,
    learnsStopped,
    remoteEventsAsked,
    typeIn,
    listed,
    press,
    rightClickTheInput: () => act(async () => holder.querySelector("[data-graph-input]")?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }))),
    moveTheControl: (learning: ExternalControlLearning) => act(async () => learns.at(-1)?.(learning)),
  };
}

test("right-clicking an input and moving a knob binds the input to follow it, and a pressed pad toggles it", async () => {
  const perform = await performOver(CONTROLLER_CONNECTED);
  for (const [actedAsAButton, behavior] of [[false, "follow"], [true, "toggle"]] as const) {
    await perform.rightClickTheInput();
    await perform.press("[data-learn-a-control]");
    expect(perform.holder.querySelector("[data-learning-a-control]")).not.toBeNull();
    await perform.moveTheControl({ kind: "learned", learned: { control: KNOB, acted_as_a_button: actedAsAButton } });
    expect(perform.holder.querySelector("[data-learning-a-control]")).toBeNull();
    expect(perform.changes.at(-1)).toEqual({ kind: "set_binding", binding: { control: KNOB, target: { kind: "input", node: "g1", input: "value" }, behavior } });
  }
});

test("a learn canceled binds nothing when a control moves later, and one nothing moved in says so", async () => {
  const perform = await performOver(CONTROLLER_CONNECTED);
  await perform.rightClickTheInput();
  await perform.press("[data-learn-a-control]");
  await perform.press("[data-stop-learning]");
  expect(perform.learnsStopped).toEqual([1]);
  await perform.moveTheControl({ kind: "learned", learned: { control: KNOB, acted_as_a_button: false } });
  expect(perform.changes).toEqual([]);

  await perform.rightClickTheInput();
  await perform.press("[data-learn-a-control]");
  await perform.moveTheControl({ kind: "learned", learned: { acted_as_a_button: false } });
  expect(perform.changes).toEqual([]);
  expect(perform.holder.textContent).toContain("no key was pressed and no control moved within half a minute");
});

test("with no controller and OSC off, a key is learned from the menu, and a learn the person left says nothing", async () => {
  const perform = await performOver({ ...CONTROLLER_CONNECTED, midi_devices: [] });
  const jumpKey = { kind: "key", code: "Space", shift: true } as const;
  await perform.rightClickTheInput();
  await perform.press("[data-learn-a-control]");
  expect(document.activeElement).toBe(document.body);
  await perform.moveTheControl({ kind: "learned", learned: { control: jumpKey, acted_as_a_button: true } });
  expect(perform.changes).toEqual([{ kind: "set_binding", binding: { control: jumpKey, target: { kind: "input", node: "g1", input: "value" }, behavior: "toggle" } }]);

  await perform.rightClickTheInput();
  await perform.press("[data-learn-a-control]");
  await perform.moveTheControl({ kind: "left" });
  expect(perform.holder.querySelector("[data-learning-a-control]")).toBeNull();
  expect(perform.holder.textContent).not.toContain("Didn't learn");
});

test("events from other programs are turned on with the port typed before, and the token is copied, never shown", async () => {
  const perform = await performOver({ ...CONTROLLER_CONNECTED, remote_events: { taking: false, port: 9010, from_other_machines: false } });
  await perform.press("[data-perform-controls-toggle]");
  expect(perform.holder.querySelector("[data-copy-the-token]")).toBeNull();
  await perform.typeIn("remote-events-port", "9020");
  expect(perform.remoteEventsAsked).toEqual([]);
  perform.listed.now = { ...CONTROLLER_CONNECTED, remote_events: { taking: true, port: 9020, from_other_machines: false } };
  await perform.press("[data-remote-events]");
  const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  await perform.press("[data-replace-the-token]");
  expect(perform.remoteEventsAsked).toEqual([{ taking: true, port: 9020 }, { taking: true, replace_token: true }]);
  expect(copied).toHaveBeenCalledWith(THE_TOKEN);
  expect(perform.holder.textContent).not.toContain(THE_TOKEN);
});

test("the list shows each control and what it moves, and removing one or turning on OSC asks the runtime, a refusal in its words", async () => {
  const unplugged = { ...EXPOSURE_ON_THE_KNOB, control_is_heard: false, input_does_not_follow_because: "the node has no input `value`" };
  const perform = await performOver({ ...CONTROLLER_CONNECTED, bindings: [unplugged] }, { kind: "refused", because: "set_osc_listening failed: port 9000 is taken" });
  await perform.press("[data-perform-controls-toggle]");
  const row = perform.holder.querySelector("[data-control-binding='b1']");
  for (const words of ["CC 7", "nanoKONTROL2, channel 1", "Not connected", "exposure", "the node has no input `value`"]) expect(row?.textContent).toContain(words);

  await perform.press("[data-control-binding='b1'] [data-remove-the-control]");
  await perform.press("[data-osc-listening]");
  expect(perform.changes).toEqual([
    { kind: "remove_binding", binding: "b1" },
    { kind: "set_osc_listening", listening: true, port: 9000, from_other_machines: false },
  ]);
  expect(perform.holder.textContent).toContain("set_osc_listening failed: port 9000 is taken");
});

test("the shown list follows a controller plugged in or out by itself", async () => {
  const perform = await performOver({ ...CONTROLLER_CONNECTED, midi_devices: [] });
  perform.listed.now = CONTROLLER_CONNECTED;
  vi.useFakeTimers();
  try {
    await perform.press("[data-perform-controls-toggle]");
    expect(perform.holder.querySelector("[data-midi-devices]")?.textContent).toContain("nanoKONTROL2");
    perform.listed.now = { ...CONTROLLER_CONNECTED, midi_devices: [] };
    await act(async () => vi.advanceTimersByTimeAsync(2_000));
    expect(perform.holder.querySelector("[data-midi-devices]")?.textContent).toContain("No MIDI controller is connected.");
  } finally {
    vi.useRealTimers();
  }
});

test.each([["follow", "toggle"], ["hold", "hold"]] as const)("a press learned for an input that is already to %s it changes that binding to %s, its low and high kept", async (behaviorBefore, behavior) => {
  const perform = await performOver({ ...CONTROLLER_CONNECTED, bindings: [{ ...EXPOSURE_ON_THE_KNOB, behavior: behaviorBefore }] });
  await perform.rightClickTheInput();
  await perform.press("[data-learn-a-control]");
  await perform.moveTheControl({ kind: "learned", learned: { control: KNOB, acted_as_a_button: true } });
  const { binding, control, target, low, high } = EXPOSURE_ON_THE_KNOB;
  expect(perform.changes).toEqual([{ kind: "set_binding", binding: { binding, control, target, behavior, low, high } }]);
});

test("the OSC port can be changed while OSC is off, so a taken one is no dead end", async () => {
  const perform = await performOver(CONTROLLER_CONNECTED);
  await perform.press("[data-perform-controls-toggle]");
  expect(perform.holder.querySelector("[data-osc-from-other-computers]")).toBeNull();
  await perform.typeIn("osc-port", "9100");
  expect(perform.changes).toEqual([{ kind: "set_osc_listening", listening: false, port: 9100, from_other_machines: false }]);
});
