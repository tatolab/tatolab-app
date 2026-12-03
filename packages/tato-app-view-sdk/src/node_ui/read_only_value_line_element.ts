// The line the host draws for an input no control draws: its stored value in words, and why no
// control draws it. It is the end of the control table, and what an element that is blocked or
// does not load becomes. A panel styles it through its `value` and `because` parts.

import type { BuiltInPinTypeName } from "../pin_types.js";
import { noValueWords, type ControlledPin, type InputControlElement, type InputControlState, type StoredPinValue } from "./input_control_element.js";
import { jsonTextOf } from "../json_text.js";

/** A stored value in words: text as it is, a number or a truth value as written, any other form as JSON. */
export function wordsForTheStoredValue(value: StoredPinValue<BuiltInPinTypeName> | null): string {
  if (value === null) return noValueWords();
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean") return String(value);
  return jsonTextOf(value);
}

/** Shows an input's stored value, which a person cannot change here, and the reason no control draws it. */
export class ReadOnlyValueLineElement extends HTMLElement implements InputControlElement<BuiltInPinTypeName> {
  readonly #valueWords = document.createElement("span");
  readonly #becauseWords = document.createElement("span");
  #storedValue: StoredPinValue<BuiltInPinTypeName> | null = null;
  #drivenByWire = false;

  constructor() {
    super();
    this.#valueWords.setAttribute("part", "value");
    this.#becauseWords.setAttribute("part", "because");
    const style = document.createElement("style");
    // The reason follows the value words in the same run of text, set apart from them.
    style.textContent = `[part="because"]:not([hidden])::before { content: " · "; }`;
    this.attachShadow({ mode: "open" }).append(style, this.#valueWords, this.#becauseWords);
  }

  /** Names the line after its input; a `group` role is what makes a screen reader read that name. */
  set pin(pin: ControlledPin<BuiltInPinTypeName>) {
    this.setAttribute("role", "group");
    this.setAttribute("aria-label", pin.declaration.label);
  }

  set value(value: StoredPinValue<BuiltInPinTypeName> | null) {
    this.#storedValue = value;
    this.#showTheValue();
  }

  set state(state: InputControlState) {
    this.#drivenByWire = state === "driven_by_wire";
    this.#showTheValue();
  }

  /** Why no control draws the input; `null` shows no reason. */
  set because(because: string | null) {
    this.#becauseWords.textContent = because ?? "";
    this.#becauseWords.hidden = because === null;
  }

  #showTheValue(): void {
    this.#valueWords.textContent = this.#drivenByWire ? "Set by its wire" : wordsForTheStoredValue(this.#storedValue);
  }
}
