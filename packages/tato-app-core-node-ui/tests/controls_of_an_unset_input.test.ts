import { NO_VALUE_WORDS, type ControlledPin, type InputControlElement } from "@tatolab/tato-app-view-sdk/node_ui";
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
function setBackToUnset<Control extends InputControlElement<BuiltInPinTypeName>>(control: Control, pinType: PinType, value: unknown): Control {
  const pin = { declaration: { input_name: "input", label: "input", pin_type: pinType, annotations: {}, may_be_unset: true }, surface: "properties", studio: NO_STUDIO_CALLS } as ControlledPin<BuiltInPinTypeName>;
  control.pin = pin;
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
  it("empties a number field, with None in it, and a step from there gives the input a value again", () => {
    const control = setBackToUnset(new FloatNumber(), { type: "float" }, 48000);
    const words = partOf<HTMLInputElement>(control, ".field input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(NO_VALUE_WORDS);

    const fired = eventsFiredBy(control);
    words.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
    expect(fired.at(-1)?.name).toBe("change");
    expect(words.placeholder).toBe("");
    expect(words.value).not.toBe("");
  });

  it("empties every field of a value made of numbers", () => {
    const control = setBackToUnset(new RectangleFields(), { type: "rectangle" }, { x: 1, y: 2, width: 3, height: 4 });
    const fields = [...(control.shadowRoot?.querySelectorAll<HTMLInputElement>(".field input") ?? [])];
    expect(fields).toHaveLength(4);
    expect(fields.map((field) => field.value)).toEqual(["", "", "", ""]);
  });

  it("names None on a dial, not the number it held", () => {
    const control = setBackToUnset(new FloatDial(), { type: "float" }, 0.5);
    expect(partOf<HTMLOutputElement>(control, ".slider-words").value).toBe(NO_VALUE_WORDS);
    expect(partOf(control, ".dial-knob").hasAttribute("aria-valuenow")).toBe(false);
  });

  it("shows a checkbox neither ticked nor clear", () => {
    const box = partOf<HTMLInputElement>(setBackToUnset(new BooleanCheckbox(), { type: "boolean" }, true), "input");
    expect(box.checked).toBe(false);
    expect(box.indeterminate).toBe(true);
  });

  it("shows a switch as mixed", () => {
    const control = setBackToUnset(new BooleanSwitch(), { type: "boolean" }, true);
    expect(partOf(control, "[role=switch]").getAttribute("aria-checked")).toBe("mixed");
  });

  it("empties a text field, with None in it", () => {
    const words = partOf<HTMLInputElement>(setBackToUnset(new TextLine(), { type: "string" }, "Live"), "input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(NO_VALUE_WORDS);
  });

  it("names None on a menu, not the option it held", async () => {
    const control = setBackToUnset(new MenuChoice(), { type: "menu", option_names: ["fit", "fill"] }, "fill");
    await vi.waitFor(() => expect(control.textContent).toContain(NO_VALUE_WORDS));
    expect(control.textContent).not.toContain("fill");
  });

  it("clears a colour's swatch and its hex", () => {
    const control = setBackToUnset(new ColorSwatch(), { type: "color" }, { red: 1, green: 0.6, blue: 0.2, alpha: 1 });
    expect(partOf(control, ".swatch").style.getPropertyValue("--swatch-colour")).toBe("transparent");
    const words = partOf<HTMLInputElement>(control, ".field input");
    expect(words.value).toBe("");
    expect(words.placeholder).toBe(NO_VALUE_WORDS);
  });

  it("names None on an XY pad", () => {
    const control = setBackToUnset(new VectorXyPad(), { type: "vector", component_count: 2 }, { x: 0.5, y: 0.5 });
    expect(control.shadowRoot?.textContent ?? control.textContent).toContain(NO_VALUE_WORDS);
  });
});
