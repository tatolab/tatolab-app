import type { ControlledPin, InputControlElementClass } from "@tatolab/tato-app-view-sdk/node_ui";
import type { PinAnnotations } from "@tatolab/tato-app-view-sdk/pin_types";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import FloatNumber from "../node_ui/float_number.ts";
import { NO_STUDIO_CALLS } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-float_number-test", FloatNumber);

/** A Float input's control as the host mounts one: `pin`, then `state` and `value`, then connected. */
function mountedFloatNumber(value: number, annotations: PinAnnotations = {}, state: "editable" | "read_only" = "editable"): FloatNumber {
  const control = new FloatNumber();
  const pin: ControlledPin<"float"> = { declaration: { input_name: "gain", label: "Gain", pin_type: { type: "float" }, annotations, may_be_unset: false }, surface: "node", studio: NO_STUDIO_CALLS };
  control.pin = pin;
  control.state = state;
  control.value = value;
  document.body.append(control);
  return control;
}

/** Each `input` and `change` `control` fires, with the value its detail carries. */
function eventsFiredBy(control: FloatNumber): { name: string; value: unknown }[] {
  const fired: { name: string; value: unknown }[] = [];
  for (const name of ["input", "change"]) {
    control.addEventListener(name, (event) => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : null;
      if (typeof detail === "object" && detail !== null && "value" in detail) fired.push({ name, value: detail.value });
    });
  }
  return fired;
}

function fieldOf(control: FloatNumber): HTMLElement {
  const field = control.shadowRoot?.querySelector<HTMLElement>(".field");
  if (field === null || field === undefined) throw new Error("the control draws no field");
  return field;
}

function wordsOf(control: FloatNumber): HTMLInputElement {
  const words = control.shadowRoot?.querySelector("input");
  if (words === null || words === undefined) throw new Error("the control draws no input");
  return words;
}

function arrowOf(control: FloatNumber, which: "up" | "down"): HTMLElement {
  const arrow = control.shadowRoot?.querySelector<HTMLElement>(`.arrow[data-arrow="${which}"]`);
  if (arrow === null || arrow === undefined) throw new Error(`the control draws no ${which} arrow`);
  return arrow;
}

/** A pointer event on `target` at height `clientY`, a smaller one higher up. */
function pointer(target: HTMLElement, type: string, clientY: number, shiftKey = false): void {
  target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientY, shiftKey, bubbles: true }));
}

/** A turn of the wheel over `field`: a negative `deltaY` turns it up. */
function wheel(field: HTMLElement, deltaY: number, deltaMode: number = WheelEvent.DOM_DELTA_PIXEL, shiftKey = false): WheelEvent {
  const wheelEvent = new WheelEvent("wheel", { deltaY, deltaMode, shiftKey, bubbles: true, cancelable: true, composed: true });
  field.dispatchEvent(wheelEvent);
  return wheelEvent;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the Float number control", () => {
  it("names its value whole, with its unit, on the field's hover text, so a value cut off at the field's width can be read, and again after it changes", () => {
    const control = mountedFloatNumber(48000, { unit: "Hz", step: 1 });
    expect(fieldOf(control).title).toBe("48000 Hz");
    control.value = 1234567.5;
    expect(fieldOf(control).title).toBe("1234568 Hz");
    control.value = null;
    expect(fieldOf(control).title).toBe("None");
  });

  it("is the class the Studio defines for a Float input", () => {
    expectTypeOf(FloatNumber).toExtend<InputControlElementClass<"float">>();
  });

  it("draws in a shadow root that adopts the SDK's control stylesheet", () => {
    const control = mountedFloatNumber(0.5);
    expect(control.shadowRoot?.adoptedStyleSheets).toHaveLength(1);
    expect(wordsOf(control).value).toBe("0.5");
    expect(wordsOf(control).getAttribute("aria-label")).toBe("Gain");
  });

  it("draws its number beside a ▲ and a ▼, each a click moving it one step as one change", () => {
    const control = mountedFloatNumber(1, { step: 0.1 });
    const fired = eventsFiredBy(control);
    const field = fieldOf(control);
    expect([...field.children].map((child) => child.className)).toEqual(["", "unit", "arrows"]);
    for (const which of ["up", "up", "down"] as const) {
      pointer(arrowOf(control, which), "pointerdown", 100);
      pointer(arrowOf(control, which), "pointerup", 101);
    }
    expect(fired).toEqual([
      { name: "change", value: 1.1 },
      { name: "change", value: 1.2 },
      { name: "change", value: 1.1 },
    ]);
    expect(wordsOf(control).value).toBe("1.1");
  });

  it("fires input at each move of an arrow pulled up or down and change once on release, up for more", () => {
    const control = mountedFloatNumber(1, { step: 0.1 });
    const fired = eventsFiredBy(control);
    const arrow = arrowOf(control, "down");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 99);
    expect(fieldOf(control).hasAttribute("data-pulling")).toBe(false);
    pointer(arrow, "pointermove", 96);
    expect(fieldOf(control).hasAttribute("data-pulling")).toBe(true);
    pointer(arrow, "pointermove", 90);
    pointer(arrow, "pointermove", 95);
    pointer(arrow, "pointerup", 95);
    expect(fired).toEqual([
      { name: "input", value: 1.4 },
      { name: "input", value: 2 },
      { name: "input", value: 1.5 },
      { name: "change", value: 1.5 },
    ]);
    expect(wordsOf(control).value).toBe("1.5");
    expect(fieldOf(control).hasAttribute("data-pulling")).toBe(false);
  });

  it("holds a pull inside the input's range", () => {
    const control = mountedFloatNumber(0.9, { range: { minimum: 0, maximum: 1 } });
    const fired = eventsFiredBy(control);
    const arrow = arrowOf(control, "up");
    pointer(arrow, "pointerdown", 400);
    pointer(arrow, "pointermove", 0);
    pointer(arrow, "pointerup", 0);
    expect(fired).toEqual([
      { name: "input", value: 1 },
      { name: "change", value: 1 },
    ]);
  });

  it("moves one step a notch of the wheel over it, up for more, as input, then one change once the wheel rests, keeping the wheel from what holds it", () => {
    vi.useFakeTimers();
    try {
      const control = mountedFloatNumber(1, { step: 0.1 });
      const fired = eventsFiredBy(control);
      const field = fieldOf(control);
      let heardByTheHolder = 0;
      control.addEventListener("wheel", () => (heardByTheHolder += 1));
      const first = wheel(field, -100);
      wheel(field, -10);
      wheel(field, -30);
      wheel(field, 3, WheelEvent.DOM_DELTA_LINE);
      expect(first.defaultPrevented).toBe(true);
      expect(heardByTheHolder).toBe(0);
      expect(fired).toEqual([
        { name: "input", value: 1.2 },
        { name: "input", value: 1.3 },
        { name: "input", value: 1.2 },
      ]);
      vi.advanceTimersByTime(400);
      expect(fired.at(-1)).toEqual({ name: "change", value: 1.2 });
      expect(fired).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("puts the number back when it is made read only mid-turn of the wheel, with no change, and leaves the wheel to what holds it while read only", () => {
    vi.useFakeTimers();
    try {
      const control = mountedFloatNumber(1, { step: 0.1 });
      const fired = eventsFiredBy(control);
      const field = fieldOf(control);
      wheel(field, -40);
      control.state = "read_only";
      vi.advanceTimersByTime(400);
      expect(fired).toEqual([
        { name: "input", value: 1.1 },
        { name: "input", value: 1 },
      ]);
      expect(wheel(field, -40).defaultPrevented).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("fires nothing for a press on its number, and gives the field to typed words, which Enter commits as one change", () => {
    const control = mountedFloatNumber(0.25);
    const fired = eventsFiredBy(control);
    const words = wordsOf(control);
    pointer(words, "pointerdown", 50);
    pointer(words, "pointerup", 50);
    expect(fired).toEqual([]);
    expect(control.shadowRoot?.activeElement).toBe(words);
    words.value = "3.5";
    words.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(fired).toEqual([{ name: "change", value: 3.5 }]);
  });

  it("selects its whole number when it is taken, by a press or by Tab, and on a double-click", () => {
    const control = mountedFloatNumber(0.25);
    const words = wordsOf(control);
    const field = fieldOf(control);
    expect(field.hasAttribute("data-number-field")).toBe(true);
    pointer(words, "pointerdown", 50);
    pointer(words, "pointerup", 50);
    expect([words.selectionStart, words.selectionEnd]).toEqual([0, "0.25".length]);
    words.setSelectionRange(2, 2);
    words.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    expect([words.selectionStart, words.selectionEnd]).toEqual([0, "0.25".length]);
    words.blur();
    words.setSelectionRange(0, 0);
    words.focus();
    expect([words.selectionStart, words.selectionEnd]).toEqual([0, "0.25".length]);
  });

  it("puts typed words back on Escape and gives up the field, firing nothing", () => {
    const control = mountedFloatNumber(0.25);
    const fired = eventsFiredBy(control);
    const words = wordsOf(control);
    words.focus();
    words.value = "7";
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, composed: true });
    words.dispatchEvent(escape);
    expect(fired).toEqual([]);
    expect(words.value).toBe("0.25");
    expect(control.shadowRoot?.activeElement).not.toBe(words);
    expect(escape.defaultPrevented).toBe(true);
  });

  it("fires nothing for typed words that are no number, and shows the value again", () => {
    const control = mountedFloatNumber(0.25);
    const fired = eventsFiredBy(control);
    const words = wordsOf(control);
    words.focus();
    words.value = "loud";
    words.blur();
    expect(fired).toEqual([]);
    expect(words.value).toBe("0.25");
  });

  it("puts a typed number on the input's step, then inside its range, as a drag does", () => {
    const control = mountedFloatNumber(0.5, { step: 0.25, range: { minimum: 0, maximum: 2 } });
    const fired = eventsFiredBy(control);
    const words = wordsOf(control);
    words.focus();
    words.value = "1.3";
    words.blur();
    words.focus();
    words.value = "9";
    words.blur();
    expect(fired).toEqual([
      { name: "change", value: 1.25 },
      { name: "change", value: 2 },
    ]);
    expect(words.value).toBe("2.00");
  });

  it("never overwrites words being typed with a value or a pin the host sets", () => {
    const control = mountedFloatNumber(0.25);
    const words = wordsOf(control);
    words.focus();
    words.value = "4.5";
    control.value = 0.75;
    control.pin = { declaration: { input_name: "gain", label: "Gain", pin_type: { type: "float" }, annotations: {}, may_be_unset: false }, surface: "node", studio: NO_STUDIO_CALLS };
    expect(words.value).toBe("4.5");
  });

  it("moves one step for each arrow key, a finer one with Shift, inside the range, each as one change", () => {
    const control = mountedFloatNumber(0.5, { range: { minimum: 0, maximum: 1 } });
    const fired = eventsFiredBy(control);
    const words = wordsOf(control);
    const arrow = (key: string, shiftKey = false) => {
      const keyEvent = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true, composed: true });
      words.dispatchEvent(keyEvent);
      return keyEvent;
    };
    let heardByTheHolder = 0;
    control.addEventListener("keydown", () => (heardByTheHolder += 1));
    expect(arrow("ArrowUp").defaultPrevented).toBe(true);
    arrow("ArrowDown", true);
    for (let press = 0; press < 30; press += 1) arrow("ArrowUp");
    expect(fired.slice(0, 2)).toEqual([
      { name: "change", value: 0.55 },
      { name: "change", value: 0.545 },
    ]);
    expect(fired.at(-1)).toEqual({ name: "change", value: 1 });
    expect(fired.every((event) => event.name === "change")).toBe(true);
    expect(heardByTheHolder).toBe(0);
  });

  it("puts the number back when it is made read only mid-pull, with no change, and lets the pull go", () => {
    const control = mountedFloatNumber(1, { step: 0.1 });
    const fired = eventsFiredBy(control);
    const arrow = arrowOf(control, "up");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 90);
    control.state = "read_only";
    pointer(arrow, "pointermove", 80);
    pointer(arrow, "pointerup", 80);
    expect(fired).toEqual([
      { name: "input", value: 2 },
      { name: "input", value: 1 },
    ]);
    expect(fieldOf(control).hasAttribute("data-pulling")).toBe(false);
    expect(arrow.hasAttribute("data-pressed")).toBe(false);
    expect(wordsOf(control).value).toBe("1.0");
  });

  it("puts the number back when it is taken off the page mid-pull, with no change", () => {
    const control = mountedFloatNumber(1, { step: 0.1 });
    const fired = eventsFiredBy(control);
    const arrow = arrowOf(control, "up");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 95);
    control.remove();
    pointer(arrow, "pointerup", 95);
    expect(fired).toEqual([
      { name: "input", value: 1.5 },
      { name: "input", value: 1 },
    ]);
    expect(fieldOf(control).hasAttribute("data-pulling")).toBe(false);
  });

  it("changes nothing while it is read only", () => {
    const control = mountedFloatNumber(0.25, {}, "read_only");
    const fired = eventsFiredBy(control);
    const arrow = arrowOf(control, "up");
    pointer(arrow, "pointerdown", 50);
    pointer(arrow, "pointermove", 0);
    pointer(arrow, "pointerup", 0);
    pointer(arrow, "pointerdown", 50);
    pointer(arrow, "pointerup", 50);
    expect(wheel(fieldOf(control), -40).defaultPrevented).toBe(false);
    const words = wordsOf(control);
    words.focus();
    words.value = "9";
    words.blur();
    expect(fired).toEqual([]);
    expect(words.readOnly).toBe(true);
  });
});
