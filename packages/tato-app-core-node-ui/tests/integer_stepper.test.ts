import type { ControlledPin, InputControlElementClass } from "@tatolab/tato-app-view-sdk/node_ui";
import type { PinAnnotations } from "@tatolab/tato-app-view-sdk/pin_types";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import IntegerStepper from "../node_ui/integer_stepper.ts";
import { eventsFiredBy, NO_STUDIO_CALLS, partOf } from "./control_test_support.ts";

vi.mock("@tatolab/tato-app-view-sdk/node_ui/input_control.css", () => ({ default: new CSSStyleSheet() }));

customElements.define("tato-studio-integer_stepper-test", IntegerStepper);

/** An Integer input's control as the host mounts one: `pin`, then `state` and `value`, then connected. */
function mountedStepper(value: number, annotations: PinAnnotations = {}, state: "editable" | "read_only" = "editable"): IntegerStepper {
  const control = new IntegerStepper();
  const pin: ControlledPin<"integer"> = { declaration: { input_name: "beats_per_bar", label: "Beats per bar", pin_type: { type: "integer" }, annotations, may_be_unset: false }, surface: "node", studio: NO_STUDIO_CALLS };
  control.pin = pin;
  control.state = state;
  control.value = value;
  document.body.append(control);
  return control;
}

function pointer(target: HTMLElement, type: string, clientY: number): void {
  target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientY, bubbles: true }));
}

/** A click on the field's ▲ or ▼. */
function clickTheArrow(control: IntegerStepper, which: "up" | "down"): void {
  const arrow = partOf(control, `.arrow[data-arrow="${which}"]`);
  pointer(arrow, "pointerdown", 100);
  pointer(arrow, "pointerup", 100);
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the Integer stepper", () => {
  it("is the class the Studio defines for an Integer input", () => {
    expectTypeOf(IntegerStepper).toExtend<InputControlElementClass<"integer">>();
  });

  it("draws its whole number in a field beside a ▲ and a ▼", () => {
    const control = mountedStepper(4);
    expect([...partOf(control, ".arrows").children].map((arrow) => arrow.getAttribute("data-arrow"))).toEqual(["up", "down"]);
    expect(partOf<HTMLInputElement>(control, "input").value).toBe("4");
  });

  it("moves one step at each click of an arrow, each click one change", () => {
    const control = mountedStepper(4);
    const fired = eventsFiredBy(control);
    clickTheArrow(control, "up");
    clickTheArrow(control, "up");
    clickTheArrow(control, "down");
    expect(fired).toEqual([
      { name: "change", value: 5 },
      { name: "change", value: 6 },
      { name: "change", value: 5 },
    ]);
  });

  it("moves by the input's step, rounded to a whole number, and holds inside its range, a press at its end changing nothing", () => {
    const control = mountedStepper(14, { step: 2.4, range: { minimum: 1, maximum: 16 } });
    const fired = eventsFiredBy(control);
    clickTheArrow(control, "up");
    clickTheArrow(control, "up");
    expect(fired).toEqual([{ name: "change", value: 16 }]);
  });

  it("settles a pull on whole numbers", () => {
    const control = mountedStepper(4);
    const fired = eventsFiredBy(control);
    const arrow = partOf(control, ".arrow[data-arrow='up']");
    pointer(arrow, "pointerdown", 100);
    pointer(arrow, "pointermove", 96);
    pointer(arrow, "pointerup", 96);
    expect(fired.every(({ value }) => Number.isInteger(value))).toBe(true);
    expect(fired.at(-1)?.name).toBe("change");
  });

  it("takes no click while the input is read only", () => {
    const control = mountedStepper(4, {}, "read_only");
    const fired = eventsFiredBy(control);
    expect(partOf(control, ".arrows").hasAttribute("data-disabled")).toBe(true);
    clickTheArrow(control, "up");
    expect(fired).toEqual([]);
  });
});
