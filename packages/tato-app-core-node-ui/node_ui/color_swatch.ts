// The default control of a Color input: a swatch, which opens the Studio's color picker, and the
// color's hex value to type. One open picker is one gesture: each color picked in it is `input`,
// Use is one `change`, and closing it any other way after a pick is `cancel`, which puts the input
// back; with nothing picked, Use and Cancel fire nothing. The hex value is a lone `change`:
// `#rrggbb` keeps the stored alpha and `#rrggbbaa` sets it.
// A color is held as sRGB numbers, each hex pair divided by 255 with no color conversion; a number
// outside 0 to 1 is shown held to that span and stays as stored until the color is changed.
// The picker is the design system's React part, which the Studio supplies by name. It is drawn from
// a root in the control's own children, made as the control is connected and unmounted as it is
// taken off, and opens over the page, where the design system's stylesheet applies.

import { ColorPickerDialog, isAHexColorWithAlpha } from "@tatolab/tato-app-view-sdk/design_system/color_picker_dialog";
import { noValueWords, fireInputControlCancel, fireInputControlEvent, type ControlledPin, type InputControlElement, type InputControlState } from "@tatolab/tato-app-view-sdk/node_ui";
import controlStyles from "@tatolab/tato-app-view-sdk/node_ui/input_control.css" with { type: "css" };
import type { ColorPinValue } from "@tatolab/tato-app-view-sdk/pin_types";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

/** The most a hex pair holds. */
const HEX_PAIR_MAXIMUM = 255;

/** `number` held to 0 to 1, as a part of a color is shown. */
function heldToTheUnitSpan(number: number): number {
  return Math.min(1, Math.max(0, number));
}

/** One part of a color as its hex pair. */
function hexPairOf(part: number): string {
  return Math.round(heldToTheUnitSpan(part) * HEX_PAIR_MAXIMUM)
    .toString(16)
    .padStart(2, "0");
}

/** `color` as `#rrggbb`, with its alpha pair after where `withAlpha` and its alpha is not full. */
function hexOf(color: ColorPinValue, withAlpha: boolean): string {
  const rgb = `#${hexPairOf(color.red)}${hexPairOf(color.green)}${hexPairOf(color.blue)}`;
  return withAlpha && hexPairOf(color.alpha) !== "ff" ? `${rgb}${hexPairOf(color.alpha)}` : rgb;
}

/** The color `hex` writes, `#rrggbb` or `#rrggbbaa`; a hex with no alpha pair takes `alphaWithNone`. */
function colorOfTheHex(hex: string, alphaWithNone: number): ColorPinValue {
  const part = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16) / HEX_PAIR_MAXIMUM;
  return { red: part(1), green: part(3), blue: part(5), alpha: hex.length === 9 ? part(7) : alphaWithNone };
}

function isTheSameColor(before: ColorPinValue, after: ColorPinValue): boolean {
  return before.red === after.red && before.green === after.green && before.blue === after.blue && before.alpha === after.alpha;
}

/** The picker while it is open: the color it opened on, and whether a color has been picked in it since. */
interface OpenPicker {
  readonly color_at_the_open: ColorPinValue;
  picked_a_color: boolean;
}

/** A swatch and a hex value for a Color input. */
export default class ColorSwatch extends HTMLElement implements InputControlElement<"color"> {
  readonly #swatch = document.createElement("button");
  readonly #words = document.createElement("input");
  readonly #pickerRootElement = document.createElement("div");
  #pickerRoot: Root | null = null;
  #label = "";
  #color: ColorPinValue = { red: 0, green: 0, blue: 0, alpha: 1 };
  /** Whether the input holds no value; any color a person picks or types gives it one. */
  #holdsNoValue = false;
  #editable = false;
  #openPicker: OpenPicker | null = null;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open", delegatesFocus: true });
    shadow.adoptedStyleSheets = [controlStyles];
    const row = document.createElement("div");
    row.className = "color-row";
    this.#swatch.type = "button";
    this.#swatch.className = "swatch";
    const field = document.createElement("div");
    field.className = "field";
    this.#words.spellcheck = false;
    field.append(this.#words);
    row.append(this.#swatch, field);
    shadow.append(row);
    this.#swatch.addEventListener("click", () => this.#openThePicker());
    this.#words.addEventListener("keydown", (keyEvent) => this.#keyPressedInTheWords(keyEvent));
    this.#words.addEventListener("blur", () => this.#commitTheWords());
    this.#show(this.#color);
  }

  set pin({ declaration }: ControlledPin<"color">) {
    this.#label = declaration.label;
    this.#swatch.setAttribute("aria-label", `Pick ${declaration.label}`);
    this.#words.setAttribute("aria-label", `${declaration.label} hex`);
  }

  /** An input that holds no value shows a slashed swatch and "None" in place of its hex; a color picked starts from black. */
  set value(color: ColorPinValue | null) {
    this.#holdsNoValue = color === null;
    this.#color = color ?? { red: 0, green: 0, blue: 0, alpha: 1 };
    if (this.#openPicker === null) this.#show(this.#color, { over_typed_words: false });
  }

  set state(state: InputControlState) {
    this.#editable = state === "editable";
    this.#swatch.disabled = !this.#editable;
    this.#words.readOnly = !this.#editable;
    if (!this.#editable) this.#closeThePickerPuttingTheColorBack();
  }

  connectedCallback(): void {
    if (this.#pickerRootElement.parentNode !== this) this.append(this.#pickerRootElement);
    this.#pickerRoot ??= createRoot(this.#pickerRootElement);
    this.#drawThePicker();
  }

  disconnectedCallback(): void {
    this.#closeThePickerPuttingTheColorBack();
    const pickerRoot = this.#pickerRoot;
    this.#pickerRoot = null;
    pickerRoot?.unmount();
  }

  #openThePicker(): void {
    if (!this.#editable || this.#openPicker !== null) return;
    this.#openPicker = { color_at_the_open: this.#color, picked_a_color: false };
    this.#drawThePicker();
  }

  /** A color picked in the open picker: shown and fired as `input`. */
  #colorMoved(hex: string): void {
    const openPicker = this.#openPicker;
    if (openPicker === null) return;
    openPicker.picked_a_color = true;
    this.#color = colorOfTheHex(hex, 1);
    this.#holdsNoValue = false;
    this.#show(this.#color);
    fireInputControlEvent(this, "input", this.#color);
  }

  /** Use: the color picked is one `change`, and nothing at all when none was picked. */
  #colorUsed(hex: string): void {
    const openPicker = this.#openPicker;
    if (openPicker === null) return;
    this.#openPicker = null;
    if (openPicker.picked_a_color) {
      this.#color = colorOfTheHex(hex, 1);
      this.#holdsNoValue = false;
      fireInputControlEvent(this, "change", this.#color);
    }
    this.#show(this.#color);
    this.#drawThePicker();
  }

  /** The picker closed other than by Use: after a pick, the color it opened on is put back and the gesture is `cancel`. */
  #pickerClosed(): void {
    const openPicker = this.#openPicker;
    if (openPicker === null) return;
    this.#closeThePickerPuttingTheColorBack();
    if (openPicker.picked_a_color) fireInputControlCancel(this);
  }

  /** Closes an open picker and shows the color it opened on, firing nothing; the host ends the gesture itself. */
  #closeThePickerPuttingTheColorBack(): void {
    const openPicker = this.#openPicker;
    if (openPicker === null) return;
    this.#openPicker = null;
    this.#color = openPicker.color_at_the_open;
    this.#show(this.#color);
    this.#drawThePicker();
  }

  #drawThePicker(): void {
    const openPicker = this.#openPicker;
    this.#pickerRoot?.render(
      createElement(ColorPickerDialog, {
        isOpen: openPicker !== null,
        onOpenChange: (isOpen: boolean) => {
          if (!isOpen) this.#pickerClosed();
        },
        title: this.#label,
        startingColor: hexOf(openPicker?.color_at_the_open ?? this.#color, true),
        recentColors: [],
        onColorPicked: (hex: string) => this.#colorUsed(hex),
        onColorMoved: (hex: string) => this.#colorMoved(hex),
        withAlpha: true,
        "data-color-swatch-picker": "",
      }),
    );
  }

  #keyPressedInTheWords(keyEvent: KeyboardEvent): void {
    if (keyEvent.key === "Enter") {
      keyEvent.preventDefault();
      this.#commitTheWords();
    } else if (keyEvent.key === "Escape") {
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      this.#show(this.#color);
      this.#words.blur();
    }
  }

  /** The typed hex as one `change`: `#rrggbb` keeps the stored alpha and `#rrggbbaa` sets it; words that are no color are put back. */
  #commitTheWords(): void {
    const typed = this.#words.value.trim();
    if (this.#editable && isAHexColorWithAlpha(typed)) {
      const committed = colorOfTheHex(typed.toLowerCase(), this.#color.alpha);
      if (!isTheSameColor(committed, this.#color) || this.#holdsNoValue) {
        this.#color = committed;
        this.#holdsNoValue = false;
        fireInputControlEvent(this, "change", committed);
      }
    }
    this.#show(this.#color);
  }

  /** Shows `color` on the swatch and in the hex value; a color the host sets leaves words being typed as they are. */
  #show(color: ColorPinValue, { over_typed_words }: { over_typed_words: boolean } = { over_typed_words: true }): void {
    const hex = hexOf(color, true);
    this.#swatch.style.setProperty("--swatch-color", hex);
    this.#swatch.toggleAttribute("data-holds-no-value", this.#holdsNoValue);
    this.#words.placeholder = this.#holdsNoValue ? noValueWords() : "";
    if (over_typed_words || this.shadowRoot?.activeElement !== this.#words) this.#words.value = this.#holdsNoValue ? "" : hex;
  }
}
