// The default control of a Boolean input: a switch. A click, Space or Enter flips it, and each flip
// is one `change` and one undo step; a switch has no move to show live, so it fires no `input`.

import { fireInputControlEvent, noValueWords, type ControlledPin, type InputControlElement, type InputControlState } from "@tatolab/tato-app-view-sdk/node_ui";
import controlStyles from "@tatolab/tato-app-view-sdk/node_ui/input_control.css" with { type: "css" };

/** A switch for a Boolean input. */
export default class BooleanSwitch extends HTMLElement implements InputControlElement<"boolean"> {
  readonly #switch = document.createElement("button");
  #isOn = false;
  /** Whether the input holds no value, which the switch shows with its thumb in the middle and says as "None"; a flip turns it on. */
  #holdsNoValue = false;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open", delegatesFocus: true });
    shadow.adoptedStyleSheets = [controlStyles];
    this.#switch.type = "button";
    this.#switch.className = "switch";
    this.#switch.setAttribute("role", "switch");
    const thumb = document.createElement("span");
    thumb.className = "switch-thumb";
    this.#switch.append(thumb);
    shadow.append(this.#switch);
    this.#switch.addEventListener("click", () => this.#flipped());
    this.#show();
  }

  set pin({ declaration }: ControlledPin<"boolean">) {
    this.#switch.setAttribute("aria-label", declaration.label);
  }

  set value(value: boolean | null) {
    this.#holdsNoValue = value === null;
    this.#isOn = value === true;
    this.#show();
  }

  set state(state: InputControlState) {
    this.#switch.disabled = state !== "editable";
  }

  #flipped(): void {
    this.#isOn = !this.#isOn;
    this.#holdsNoValue = false;
    this.#show();
    fireInputControlEvent(this, "change", this.#isOn);
  }

  #show(): void {
    // A switch takes no "mixed", so one with no value reads as off and says "None" besides.
    this.#switch.setAttribute("aria-checked", String(this.#isOn));
    this.#switch.toggleAttribute("data-holds-no-value", this.#holdsNoValue);
    if (this.#holdsNoValue) this.#switch.setAttribute("aria-description", noValueWords());
    else this.#switch.removeAttribute("aria-description");
  }
}
