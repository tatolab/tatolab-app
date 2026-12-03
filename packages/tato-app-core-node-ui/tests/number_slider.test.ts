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

function pointer(target: HTMLElement, type: string, clientY: number): void {
  target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientY, bubbles: true }));
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the ranged number sliders", () => {
  it("are the classes the Studio registers as the slider of a Float and an Integer input", () => {
    expectTypeOf(FloatSlider).toExtend<InputControlElementClass<"float">>();
    expectTypeOf(IntegerSlider).toExtend<InputControlElementClass<"integer">>();
  });

  it("show the number on its step with its unit, in a field beside a ▲ and a ▼, with no fill", () => {
    const control = mountedFloatSlider(0.25, { range: { minimum: 0, maximum: 1 }, step: 0.01, unit: "Hz" });
    const field = partOf<HTMLElement>(control, ".field");
    expect(partOf<HTMLInputElement>(control, "input").value).toBe("0.25");
    expect(partOf<HTMLInputElement>(control, "input").getAttribute("aria-label")).toBe("Base");
    expect(partOf<HTMLElement>(control, ".unit").textContent).toBe("Hz");
    expect(field.querySelectorAll(".arrow")).toHaveLength(2);
    expect(field.getAttribute("style")).toBeNull();
  });

  it("fire input at each move of a pull and change once on release", () => {
    const control = mountedFloatSlider(0.1, { range: { minimum: 0, maximum: 1 }, step: 0.01 });
    const fired = eventsFiredBy(control);
    const arrow = partOf<HTMLElement>(control, ".arrow[data-arrow='up']");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 90);
    pointer(arrow, "pointermove", 60);
    pointer(arrow, "pointerup", 60);
    expect(fired).toEqual([
      { name: "input", value: 0.2 },
      { name: "input", value: 0.5 },
      { name: "change", value: 0.5 },
    ]);
  });

  it("put the number back as input and no change when the host takes a pull away", () => {
    const control = mountedFloatSlider(0.1, { range: { minimum: 0, maximum: 1 }, step: 0.01 });
    const fired = eventsFiredBy(control);
    const arrow = partOf<HTMLElement>(control, ".arrow[data-arrow='up']");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 35);
    control.state = "read_only";
    pointer(arrow, "pointerup", 35);
    expect(fired).toEqual([
      { name: "input", value: 0.75 },
      { name: "input", value: 0.1 },
    ]);
    expect(partOf<HTMLInputElement>(control, "input").readOnly).toBe(true);
  });

  it("hold an Integer's slider on whole numbers, a step of at least one, inside the range", () => {
    const control = mountedIntegerSlider(15, { range: { minimum: 1, maximum: 16 }, step: 0.3 });
    const fired = eventsFiredBy(control);
    expect(partOf<HTMLInputElement>(control, "input").value).toBe("15");
    for (let click = 0; click < 3; click += 1) {
      pointer(partOf(control, ".arrow[data-arrow='up']"), "pointerdown", 100);
      pointer(partOf(control, ".arrow[data-arrow='up']"), "pointerup", 100);
    }
    expect(fired).toEqual([{ name: "change", value: 16 }]);
  });
});
