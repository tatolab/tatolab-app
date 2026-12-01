// The `slider` control of a Float input, and the control of a Float input that states a range: its
// number in a field that fills as far as the number lies across the range, as Blender's slider does,
// which a drag changes live and typed words, the arrow keys or a release commit, as `number_field.ts` draws it.

import { fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState } from "@tatolab/tato-app-view-sdk/node_ui";
import controlStyles from "@tatolab/tato-app-view-sdk/node_ui/input_control.css" with { type: "css" };
import { NumberField } from "./number_field.ts";

/** A slider for a Float input. */
export default class FloatSlider extends HTMLElement implements InputControlElement<"float"> {
  readonly #slider: NumberField;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open", delegatesFocus: true });
    shadow.adoptedStyleSheets = [controlStyles];
    this.#slider = new NumberField(shadow, { whole_numbers: false, step_buttons: false, range_fill: true, report: (eventName, value) => fireInputControlEvent(this, eventName, value) });
  }

  set pin({ declaration }: ControlledPin<"float">) {
    this.#slider.takeTheDeclaration(declaration.annotations, declaration.label);
  }

  set value(value: number) {
    this.#slider.showTheNumber(value);
  }

  set state(state: InputControlState) {
    this.#slider.setEditable(state === "editable");
  }

  disconnectedCallback(): void {
    this.#slider.interrupt();
  }
}
