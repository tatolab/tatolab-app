import type { ControlledPin, InputControlElementClass } from "@tatolab/tato-app-view-sdk/node_ui";
import type { PinAnnotations } from "@tatolab/tato-app-view-sdk/pin_types";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import FloatSlider from "../node_ui/float_slider.ts";
import IntegerSlider from "../node_ui/integer_slider.ts";
import { eventsFiredBy, NO_STUDIO_CALLS, partOf } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-float_slider-test", FloatSlider);
customElements.define("tato-studio-integer_slider-test", IntegerSlider);

/** A Float input's slider as the host mounts one: `pin`, then `state` and `value`, then connected. */
function mountedFloatSlider(value: number, annotations: PinAnnotations, state: "editable" | "read_only" = "editable"): FloatSlider {
  const control = new FloatSlider();
  const pin: ControlledPin<"float"> = { declaration: { input_name: "base", label: "Base", pin_type: { type: "float" }, annotations, may_be_unset: false }, surface: "node", studio: NO_STUDIO_CALLS };
  control.pin = pin;
  control.state = state;
  control.value = value;
  document.body.append(control);
  return control;
}

/** An Integer input's slider as the host mounts one. */
function mountedIntegerSlider(value: number, annotations: PinAnnotations): IntegerSlider {
  const control = new IntegerSlider();
  const pin: ControlledPin<"integer"> = { declaration: { input_name: "beats_per_bar", label: "Beats per bar", pin_type: { type: "integer" }, annotations, may_be_unset: false }, surface: "node", studio: NO_STUDIO_CALLS };
  control.pin = pin;
  control.state = "editable";
  control.value = value;
  document.body.append(control);
  return control;
}

function pointer(field: HTMLElement, type: string, clientX: number): void {
  field.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX, bubbles: true }));
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the ranged number sliders", () => {
  it("are the classes the Studio registers as the slider of a Float and an Integer input", () => {
    expectTypeOf(FloatSlider).toExtend<InputControlElementClass<"float">>();
    expectTypeOf(IntegerSlider).toExtend<InputControlElementClass<"integer">>();
  });

  it("show the number on its step with its unit, in a field filled as far as it lies across the range", () => {
    const control = mountedFloatSlider(0.25, { range: { minimum: 0, maximum: 1 }, step: 0.01, unit: "Hz" });
    const field = partOf<HTMLElement>(control, ".field");
    expect(partOf<HTMLInputElement>(control, "input").value).toBe("0.25");
    expect(partOf<HTMLInputElement>(control, "input").getAttribute("aria-label")).toBe("Base");
    expect(partOf<HTMLElement>(control, ".unit").textContent).toBe("Hz");
    expect(field.hasAttribute("data-range-fill")).toBe(true);
    expect(field.style.getPropertyValue("--range-fill")).toBe("25.00%");
  });

  it("fire input at each move of a drag and change once on release, the fill following the number", () => {
    const control = mountedFloatSlider(0.1, { range: { minimum: 0, maximum: 1 }, step: 0.01 });
    const fired = eventsFiredBy(control);
    const field = partOf<HTMLElement>(control, ".field");
    pointer(field, "pointerdown", 100);
    pointer(field, "pointermove", 110);
    pointer(field, "pointermove", 140);
    pointer(field, "pointerup", 140);
    expect(fired).toEqual([
      { name: "input", value: 0.2 },
      { name: "input", value: 0.5 },
      { name: "change", value: 0.5 },
    ]);
    expect(field.style.getPropertyValue("--range-fill")).toBe("50.00%");
  });

  it("put the number back as input and no change when the host takes a drag away", () => {
    const control = mountedFloatSlider(0.1, { range: { minimum: 0, maximum: 1 }, step: 0.01 });
    const fired = eventsFiredBy(control);
    const field = partOf<HTMLElement>(control, ".field");
    pointer(field, "pointerdown", 100);
    pointer(field, "pointermove", 165);
    control.state = "read_only";
    pointer(field, "pointerup", 165);
    expect(fired).toEqual([
      { name: "input", value: 0.75 },
      { name: "input", value: 0.1 },
    ]);
    expect(partOf<HTMLInputElement>(control, "input").readOnly).toBe(true);
  });

  it("hold an Integer's slider on whole numbers, a step of at least one, and keep the fill inside the range", () => {
    const control = mountedIntegerSlider(40, { range: { minimum: 1, maximum: 16 }, step: 0.3 });
    expect(partOf<HTMLInputElement>(control, "input").value).toBe("40");
    expect(partOf<HTMLElement>(control, ".field").style.getPropertyValue("--range-fill")).toBe("100.00%");
  });
});
