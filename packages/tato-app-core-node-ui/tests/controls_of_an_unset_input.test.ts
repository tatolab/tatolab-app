import { noValueWords, type InputControlElement } from "@tatolab/tato-app-view-sdk/node_ui";
import type { BuiltInPinTypeName, PinType } from "@tatolab/tato-app-view-sdk/pin_types";
import { afterEach, describe, expect, it, vi } from "vitest";
import BooleanCheckbox from "../node_ui/boolean_checkbox.ts";
import BooleanSwitch from "../node_ui/boolean_switch.ts";
import ColorSwatch from "../node_ui/color_swatch.ts";
import FloatDial from "../node_ui/float_dial.ts";
import FloatNumber from "../node_ui/float_number.ts";
import MenuChoice from "../node_ui/menu_choice.ts";
import RectangleFields from "../node_ui/rectangle_fields.ts";
import TextLine from "../node_ui/text_line.ts";
import VectorXyPad from "../node_ui/vector_xy_pad.ts";
import { eventsFiredBy, NO_STUDIO_CALLS, partOf } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-unset-boolean_checkbox-test", BooleanCheckbox);
customElements.define("tato-studio-unset-boolean_switch-test", BooleanSwitch);
customElements.define("tato-studio-unset-color_swatch-test", ColorSwatch);
customElements.define("tato-studio-unset-float_dial-test", FloatDial);
customElements.define("tato-studio-unset-float_number-test", FloatNumber);
customElements.define("tato-studio-unset-menu_choice-test", MenuChoice);
customElements.define("tato-studio-unset-rectangle_fields-test", RectangleFields);
customElements.define("tato-studio-unset-text_line-test", TextLine);
customElements.define("tato-studio-unset-vector_xy_pad-test", VectorXyPad);

/** `control` mounted as the host mounts one, shown `value` first and then set back to unset, as an undo to no value does. */
function setBackToUnset<Control extends HTMLElement & Pick<InputControlElement<BuiltInPinTypeName>, "state"> & { pin: unknown; value: unknown }>(control: Control, pinType: PinType, value: unknown, annotations: Record<string, unknown> = {}): Control {
  const pin = { declaration: { input_name: "input", label: "input", pin_type: pinType, annotations, may_be_unset: true }, surface: "properties", studio: NO_STUDIO_CALLS };
  control.pin = pin as Control["pin"];
  control.state = "editable";
  control.value = value as Control["value"];
  document.body.append(control);
  control.value = null;
  return control;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("a control whose input is set back to unset", () => {
  it("empties a number field, with None in it, and a step from there starts at the range's minimum", () => {
    const control = setBackToUnset(new FloatNumber(), { type: "float" }, 48000, { range: { minimum: 2, maximum: 10 }, step: 0.5 });
    const words = partOf<HTMLInputElement>(control, ".field input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(noValueWords());

    const fired = eventsFiredBy(control);
    words.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
    expect(fired.at(-1)?.name).toBe("change");
    expect(words.placeholder).toBe("");
    expect(Number(words.value)).toBe(2.5);
  });

  it("puts None back when the host makes it read only mid-turn of a wheel that began with no value", () => {
    const control = setBackToUnset(new FloatNumber(), { type: "float" }, 48000, { range: { minimum: 2, maximum: 10 }, step: 0.5 });
    const words = partOf<HTMLInputElement>(control, ".field input");
    words.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }));
    expect(words.value).not.toBe("");
    control.state = "read_only";
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(noValueWords());
  });

  it("empties every field of a value made of numbers", () => {
    const control = setBackToUnset(new RectangleFields(), { type: "rectangle" }, { x: 1, y: 2, width: 3, height: 4 });
    const fields = [...(control.shadowRoot?.querySelectorAll<HTMLInputElement>(".field input") ?? [])];
    expect(fields).toHaveLength(4);
    expect(fields.map((field) => field.value)).toEqual(["", "", "", ""]);
  });

  it("names None on a dial, not the number it held", () => {
    const control = setBackToUnset(new FloatDial(), { type: "float" }, 0.5);
    expect(partOf<HTMLOutputElement>(control, ".slider-words").value).toBe(noValueWords());
    expect(partOf(control, ".dial-knob").hasAttribute("aria-valuenow")).toBe(false);
  });

  it("shows a checkbox neither ticked nor clear", () => {
    const box = partOf<HTMLInputElement>(setBackToUnset(new BooleanCheckbox(), { type: "boolean" }, true), "input");
    expect(box.checked).toBe(false);
    expect(box.indeterminate).toBe(true);
  });

  it("shows a switch as neither off nor on, and says None", () => {
    const control = setBackToUnset(new BooleanSwitch(), { type: "boolean" }, true);
    const knob = partOf(control, "[role=switch]");
    expect(knob.getAttribute("aria-checked")).toBe("false");
    expect(knob.hasAttribute("data-holds-no-value")).toBe(true);
    expect(knob.getAttribute("aria-description")).toBe(noValueWords());
  });

  it("empties a text field, with None in it", () => {
    const words = partOf<HTMLInputElement>(setBackToUnset(new TextLine(), { type: "string" }, "Live"), "input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(noValueWords());
  });

  it("names None on a menu, not the option it held", async () => {
    const control = setBackToUnset(new MenuChoice(), { type: "menu", option_names: ["fit", "fill"] }, "fill");
    await vi.waitFor(() => expect(control.textContent).toContain(noValueWords()));
    expect(control.textContent).not.toContain("fill");
  });

  it("slashes a colour's swatch and clears its hex", () => {
    const control = setBackToUnset(new ColorSwatch(), { type: "color" }, { red: 1, green: 0.6, blue: 0.2, alpha: 1 });
    expect(partOf(control, ".swatch").hasAttribute("data-holds-no-value")).toBe(true);
    const words = partOf<HTMLInputElement>(control, ".field input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(noValueWords());
  });

  it("gives an unset colour black when #000000 is typed, though black is where a pick starts", () => {
    const control = setBackToUnset(new ColorSwatch(), { type: "color" }, { red: 1, green: 0.6, blue: 0.2, alpha: 1 });
    const words = partOf<HTMLInputElement>(control, ".field input");
    const fired = eventsFiredBy(control);
    words.value = "#000000";
    words.dispatchEvent(new Event("blur"));
    expect(fired.at(-1)?.name).toBe("change");
  });

  it("names None on an XY pad", () => {
    const control = setBackToUnset(new VectorXyPad(), { type: "vector", component_count: "two" }, { x: 0.5, y: 0.5 });
    expect(control.shadowRoot?.textContent ?? control.textContent).toContain(noValueWords());
  });
});
