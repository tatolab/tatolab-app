// @vitest-environment happy-dom
import { fireEvent, waitFor } from "@testing-library/react";
import { fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState } from "@tatolab/tato-app-view-sdk/node_ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountedWindowOverTheMock, coreViewPage, cleanUpTheWindowsOfEarlierTests, PULSE_STAGE_MAIN_STREAM, tagOfTheStudiosControl, tagOfTheStudiosFloatControl } from "./tatolab_window_view_test_support";
import type { TatolabBackend } from "./backend/tatolab_backend";
import { inputValueReadOfThePort } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { PinType } from "@tatolab/tato-app-view-sdk/pin_types";

vi.mock("@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_monaco", () => {
  throw new Error("Monaco is not loaded in the window's tests.");
});

/** A Float control as a person drives one, standing in for the Studio's own, which its package's tests bind and drag. */
class StandInFloatControl extends HTMLElement implements InputControlElement<"float"> {
  set pin(_pin: ControlledPin<"float">) {}
  set value(value: number) {
    this.textContent = String(value);
  }
  set state(_state: InputControlState) {}
  commitTyped(value: number): void {
    this.textContent = String(value);
    fireInputControlEvent(this, "change", value);
  }
  /** One move of a wheel turn or a pull, which the value takes live until the gesture's `change`. */
  moveLive(value: number): void {
    this.textContent = String(value);
    fireInputControlEvent(this, "input", value);
  }
}

/** The same stand-in under the tag of the Studio's Float slider, which draws a Float input whose range has both ends. */
class StandInFloatSlider extends StandInFloatControl {}

/** A Pin type choice control as a person picks a type on one, standing in for the Studio's own, which its package's tests open and hover. */
class StandInTypeChoiceControl extends HTMLElement implements InputControlElement<"pin_type_choice"> {
  offered: PinType | null = null;
  held: PinType | null = null;
  set pin({ declaration }: ControlledPin<"pin_type_choice">) {
    this.offered = declaration.pin_type;
  }
  set value(value: PinType) {
    this.held = value;
  }
  set state(_state: InputControlState) {}
  pick(pinType: PinType): void {
    this.held = pinType;
    fireInputControlEvent(this, "change", pinType);
  }
}

customElements.define(tagOfTheStudiosFloatControl(null), StandInFloatControl);
customElements.define(tagOfTheStudiosFloatControl("slider"), StandInFloatSlider);
customElements.define(tagOfTheStudiosControl("pin_type_choice", null), StandInTypeChoiceControl);

afterEach(cleanUpTheWindowsOfEarlierTests);

/** Waits as long as a frame takes to list, load and bind its controls over the mock. */
const AS_LONG_AS_A_FRAME_BINDS = { timeout: 5_000 };

const properties = () => coreViewPage("properties");
const streamGraph = () => coreViewPage("stream_graph", "stream-graph");

/** Selects the card `nodeName` in the Stream graph and waits for Properties to show its node. */
async function selectInTheStreamGraph(nodeName: string): Promise<void> {
  fireEvent.click(await waitFor(() => streamGraph().querySelector<HTMLElement>(`[data-node-graph-card="${nodeName}"]`) ?? expect.unreachable(`no ${nodeName} card`), AS_LONG_AS_A_FRAME_BINDS));
  await waitFor(() => expect(properties().querySelector(`[data-properties-of-node="${nodeName}"]`)).not.toBeNull(), AS_LONG_AS_A_FRAME_BINDS);
}

/** Properties' row of the selected node's input `input`. */
function inputRow(input: string): HTMLElement {
  return properties().querySelector<HTMLElement>(`[data-properties-section="inputs"] [data-properties-port="${input}"]`) ?? expect.unreachable(`no ${input} row in Properties' Inputs`);
}

/** The Float control Properties draws on the row of `input`, or `null` while it draws none. */
function controlOnTheRow(input: string): StandInFloatControl | null {
  const control = properties().querySelector(`[data-properties-port="${input}"] [data-input-control="${input}"]`)?.firstElementChild ?? null;
  return control instanceof StandInFloatControl ? control : null;
}

/** The button on `row` that `selector` names. */
function buttonOn(row: HTMLElement, selector: string): HTMLElement {
  return row.querySelector<HTMLElement>(selector) ?? expect.unreachable(`no ${selector} on the row`);
}

/** How many entries the open project's history holds. */
async function historyLength(backend: TatolabBackend): Promise<number> {
  const reading = await backend.readOpenProjectTransactions();
  return reading.kind === "read" ? reading.project_transactions.transactions.length : -1;
}

/** What the main stream's node `nodeName` reads on its input `input`, as the mock's graph renders it. */
async function valueTheGraphReads(backend: TatolabBackend, nodeName: string, input: string): Promise<unknown> {
  const graph = await backend.describeStreamGraph(PULSE_STAGE_MAIN_STREAM);
  const port = graph.nodes.find((node) => node.name === nodeName)?.ports.inputs.find((candidate) => candidate.name === input);
  return port === undefined ? undefined : inputValueReadOfThePort(port);
}

/** The links of the main stream's graph into the node `nodeName`, as `source.port -> input`. */
async function linksInto(backend: TatolabBackend, nodeName: string): Promise<string[]> {
  const graph = await backend.describeStreamGraph(PULSE_STAGE_MAIN_STREAM);
  return graph.links.filter((link) => link.target.node === nodeName).map((link) => `${link.source.node}.${link.source.port} -> ${link.target.port}`);
}

describe("Properties' Inputs", () => {
  it("draws the recorded sample's unwired Float input's own control with where its value comes from, and its Reset to default is one Undo step", { timeout: 20_000 }, async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind");
    await selectInTheStreamGraph("sweep");
    const control = await waitFor(() => controlOnTheRow("width") ?? expect.unreachable("no control on Properties' width row"), AS_LONG_AS_A_FRAME_BINDS);
    expect(control.getAttribute("data-surface")).toBe("properties");
    expect(inputRow("width").querySelector("[data-properties-input-description]")?.textContent).toBe("How wide the band is.");
    expect(inputRow("width").querySelector("[data-property-pill]")?.getAttribute("data-property-value-comes-from")).toBe("default");
    expect(inputRow("width").querySelector("[data-properties-input-reset]")).toBeNull();

    control.commitTyped(0.4);
    await waitFor(async () => expect(await valueTheGraphReads(backend, "sweep", "width")).toEqual({ value: 0.4, comes_from: "saved" }));
    await waitFor(() => expect(inputRow("width").querySelector("[data-property-pill]")?.getAttribute("data-property-value-comes-from")).toBe("saved"));
    const entriesBefore = await historyLength(backend);

    fireEvent.click(buttonOn(inputRow("width"), "[data-properties-input-reset]"));
    await waitFor(async () => expect(await valueTheGraphReads(backend, "sweep", "width")).toEqual({ value: 0.1, comes_from: "default" }));
    expect(await historyLength(backend)).toBe(entriesBefore + 1);
    await waitFor(() => expect(controlOnTheRow("width")?.textContent).toBe("0.1"));
    await waitFor(() => expect(inputRow("width").querySelector("[data-properties-input-reset]")).toBeNull());

    await backend.undoInTheOpenProject({ kind: "person", name: "Sam" });
    await waitFor(async () => expect(await valueTheGraphReads(backend, "sweep", "width")).toEqual({ value: 0.4, comes_from: "saved" }));
    await waitFor(() => expect(controlOnTheRow("width")?.textContent).toBe("0.4"));
  });

  it("keeps an input's Reset to default while a wheel turn or a pull moves its value live, and writes no word beside it", { timeout: 20_000 }, async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind");
    await selectInTheStreamGraph("sweep");
    const control = await waitFor(() => controlOnTheRow("width") ?? expect.unreachable("no control on Properties' width row"), AS_LONG_AS_A_FRAME_BINDS);
    control.commitTyped(0.4);
    await waitFor(async () => expect(await valueTheGraphReads(backend, "sweep", "width")).toEqual({ value: 0.4, comes_from: "saved" }));
    await waitFor(() => expect(inputRow("width").querySelector("[data-properties-input-reset]")).not.toBeNull());

    control.moveLive(0.6);
    await waitFor(() => expect(inputRow("width").querySelector("[data-property-pill]")?.getAttribute("data-property-value-comes-from")).toBe("live"));
    expect(inputRow("width").querySelector("[data-properties-input-reset]")).not.toBeNull();
    expect(inputRow("width").querySelector("[data-property-link-column]")?.textContent).toBe("");
    control.commitTyped(0.6);
    await waitFor(async () => expect(await valueTheGraphReads(backend, "sweep", "width")).toEqual({ value: 0.6, comes_from: "saved" }));
  });

  it("names the node and pin that drive a wired input, with no value of its own, its disconnect is one Undo step, and it jumps to that node", { timeout: 20_000 }, async () => {
    const { backend } = await mountedWindowOverTheMock("state=running");
    await selectInTheStreamGraph("kaleidoscope");
    const linkedEnds = () => [...inputRow("image").querySelectorAll("[data-property-port-linked-end]")].map((linkedEnd) => linkedEnd.getAttribute("data-property-port-linked-end"));
    await waitFor(() => expect(linkedEnds()).toEqual(["orbits › result"]));
    expect(inputRow("image").querySelector("input, [data-input-control]")).toBeNull();

    const entriesBefore = await historyLength(backend);
    // The row offers no button that takes the link out, so a click on it never can: Disconnect is in the menu a right-click on the link opens.
    expect(inputRow("image").querySelector("[data-property-port-linked-end-disconnect]")).toBeNull();
    fireEvent.contextMenu(inputRow("image").querySelector("[data-property-port-linked-end]") ?? expect.unreachable("no linked end on image"));
    // A fake core view frame is drawn by the window's own React, so its menu's portal opens in the window's document.
    fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>("[data-property-port-linked-end-disconnect]") ?? expect.unreachable("no Disconnect in the link's menu")));
    await waitFor(async () => expect(await linksInto(backend, "kaleidoscope")).not.toContain("orbits.result -> image"));
    await waitFor(() => expect(linkedEnds()).toEqual([]));
    expect(inputRow("image").textContent).toContain("Not connected");
    expect(await historyLength(backend)).toBe(entriesBefore + 1);

    await backend.undoInTheOpenProject({ kind: "person", name: "Sam" });
    await waitFor(() => expect(linkedEnds()).toEqual(["orbits › result"]));

    fireEvent.click(buttonOn(inputRow("image"), "[data-property-port-linked-end-jump]"));
    await waitFor(() => expect(properties().querySelector('[data-properties-of-node="orbits"]')).not.toBeNull());
  });

  it("while the control table's listing loads, draws an input's value in words and no field that would write it", { timeout: 20_000 }, async () => {
    await mountedWindowOverTheMock("state=running", { listNodeUiElements: () => new Promise(() => undefined) });
    await selectInTheStreamGraph("kaleidoscope");
    await waitFor(() => expect(inputRow("spin").querySelector("[data-properties-input-value-words]")?.textContent).toBe("0.0"), AS_LONG_AS_A_FRAME_BINDS);
    expect(inputRow("spin").querySelector('input[aria-label="Value of spin"]')).toBeNull();
    expect(controlOnTheRow("spin")).toBeNull();
  });
});

describe("Properties' bundle type of a Make Bundle", () => {
  const READING: PinType = {
    type: "bundle",
    name: "Reading",
    members: [
      { name: "level", member_type: { type: "float" } },
      { name: "pitch", member_type: { type: "integer" } },
    ],
  };
  const TONE: PinType = { type: "bundle", name: "Tone", members: [{ name: "hertz", member_type: { type: "float" } }] };

  /** The Pin type choice control Properties draws on the row of `input`, once it draws one. */
  async function typeChoiceOnTheRow(input: string): Promise<StandInTypeChoiceControl> {
    return waitFor(() => {
      const control = properties().querySelector(`[data-properties-port="${input}"] [data-input-control="${input}"]`)?.firstElementChild;
      return control instanceof StandInTypeChoiceControl ? control : expect.unreachable(`no type choice on the ${input} row`);
    }, AS_LONG_AS_A_FRAME_BINDS);
  }

  /** The words Properties names the type of the selected node's port `port` by. */
  const typeWordsOf = (port: string) => properties().querySelector(`[data-properties-port="${port}"] [data-properties-port-type-words]`)?.textContent;

  it("hands its control the stream's bundles by name and the bundle saved unnamed as its named match, and a pick retypes the node as one Undo step", { timeout: 20_000 }, async () => {
    const { backend } = await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind_with_a_make_bundle");
    await selectInTheStreamGraph("make_reading");
    const control = await typeChoiceOnTheRow("bundle_type");
    expect(control.offered).toEqual({ type: "pin_type_choice", among: [READING, TONE], among_the_bundles_its_project_declares: true });
    await waitFor(() => expect(control.held).toEqual(READING));
    expect(typeWordsOf("bundle")).toBe("Bundle · level, pitch, one value at a time");

    const historyBefore = await historyLength(backend);
    control.pick(TONE);
    await waitFor(async () => expect(await valueTheGraphReads(backend, "make_reading", "bundle_type")).toEqual({ value: TONE, comes_from: "saved" }));
    await waitFor(() => expect(typeWordsOf("bundle")).toBe("Bundle Tone · hertz, one value at a time"), AS_LONG_AS_A_FRAME_BINDS);
    expect(await historyLength(backend)).toBe(historyBefore + 1);

    await backend.undoInTheOpenProject({ kind: "person", name: "Sam" });
    await waitFor(() => expect(typeWordsOf("bundle")).toBe("Bundle · level, pitch, one value at a time"), AS_LONG_AS_A_FRAME_BINDS);
  });
});

describe("Properties' arrays of a pin group", () => {
  it("draws a pin group as one array beside the ports around it, its count beside its name and an element for each wired slot, which folds away", { timeout: 20_000 }, async () => {
    await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind_with_a_compositor");
    await selectInTheStreamGraph("compositor");
    const inputs = () => properties().querySelector<HTMLElement>('[data-properties-section="inputs"]') ?? expect.unreachable("no Inputs section");
    const array = () => inputs().querySelector<HTMLElement>('[data-property-array="layers"]') ?? expect.unreachable("no layers array");
    await waitFor(() => expect(array().querySelector("[data-property-array-count]")?.textContent).toBe("2 items"));
    expect([...array().querySelectorAll("[data-property-array-element]")].map((element) => element.getAttribute("data-property-array-element"))).toEqual(["Item 1", "Item 2"]);
    const secondLayer = () => array().querySelector<HTMLElement>('[data-property-array-element="Item 2"]') ?? expect.unreachable("no Item 2");
    expect([...secondLayer().querySelectorAll("[data-properties-port-name]")].map((name) => name.textContent)).toEqual(["Picture", "X", "Y", "Opacity"]);
    expect(inputRow("layers 2 › x").closest("[data-property-array-element]")).toBe(secondLayer());
    expect([...inputs().querySelectorAll(":scope > div > [data-properties-port], :scope > div > [data-property-array]")].map((row) => row.getAttribute("data-properties-port") ?? row.getAttribute("data-property-array"))).toEqual(["width", "height", "layers"]);

    fireEvent.click(buttonOn(secondLayer(), "[data-property-array-element-fold]"));
    expect(secondLayer().querySelector("[data-properties-port]")).toBeNull();
    fireEvent.click(buttonOn(array(), "[data-property-array-fold]"));
    expect(array().querySelector("[data-property-array-element]")).toBeNull();
  });
  it("draws an item of one pin as that pin's row under the item's title", { timeout: 20_000 }, async () => {
    await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind_with_a_browser_source_of_several_items");
    await selectInTheStreamGraph("browser");
    const inputs = () => properties().querySelector<HTMLElement>('[data-properties-section="inputs"]') ?? expect.unreachable("no Inputs section");
    const videoIn = () => inputs().querySelector<HTMLElement>('[data-property-array="video_in"]') ?? expect.unreachable("no Video in array");
    await waitFor(() => expect(videoIn().querySelector("[data-property-array-count]")?.textContent).toBe("3 items"));
    expect([...videoIn().querySelectorAll("[data-property-array-element] [data-properties-port-name]")].map((name) => name.textContent)).toEqual(["Item 1", "Item 2", "Item 3"]);
    expect(videoIn().querySelector("[data-property-array-element-fold]")).toBeNull();
  });

  it("draws a pin group of no item as its words and an add button, never a number field", { timeout: 20_000 }, async () => {
    const inputs = () => properties().querySelector<HTMLElement>('[data-properties-section="inputs"]') ?? expect.unreachable("no Inputs section");
    const videoIn = () => inputs().querySelector<HTMLElement>('[data-property-array="video_in"]') ?? expect.unreachable("no Video in array");
    await mountedWindowOverTheMock("state=running&main_graph=every_pin_kind_with_a_browser_source_of_no_items");
    await selectInTheStreamGraph("browser");
    await waitFor(() => expect(videoIn().querySelector("[data-property-array-count]")?.textContent).toBe("No items"));
    expect(videoIn().querySelector("input")).toBeNull();
    expect(videoIn().querySelector("[data-property-array-add]")).not.toBeNull();
    expect(videoIn().querySelector("[data-property-array-fold]")).toBeNull();
  });
});
