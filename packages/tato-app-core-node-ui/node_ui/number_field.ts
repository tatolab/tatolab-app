// The number field the Float and Integer controls draw, as Unreal's and Houdini's spin boxes are:
// the number, typed into like any text field, beside a ▲ and a ▼ arrow. Pressing the field takes it
// for typing with its whole number selected, as Tab and a double-click in it do; Enter or leaving
// the field commits the typed words as one `change` and Escape puts them back. A click on an arrow
// moves the number one step as one `change`. An arrow pressed and pulled up or down moves the number
// with the pointer, up for more, reported as `input` at each move and `change` once on release, so
// one pull is one undo step. The wheel over the field moves it one step a notch, up for more,
// reported as `input` and then one `change` once the wheel rests. ArrowUp and ArrowDown move it one
// step as one `change`, and Shift makes a pull, a notch or an arrow key finer. A pull or a turn of
// the wheel the host interrupts, by making the control read only or taking it off the page, puts
// the number back: it reports `input` with the value it began at and no `change`. A pulled, typed
// or stepped number is put on the input's step, a whole number for an Integer, then inside its range.
// It is not an element: a control builds one into its shadow root, or into a part of it when it holds
// several numbers, and fires what it reports.

import { noValueWords, type InputControlEventName } from "@tatolab/tato-app-view-sdk/node_ui";
import type { PinAnnotations } from "@tatolab/tato-app-view-sdk/pin_types";

/** How far a press on an arrow moves, in CSS pixels, before it is a pull rather than a click. */
const PIXELS_BEFORE_A_PULL = 3;

/** How much one pixel of pull moves a number whose input states neither a step nor a whole range. */
const MOVE_PER_PIXEL_WITH_NO_STEP = 0.01;

/** How many pixels of pull cross the whole range of an input that states one and no step. */
const PIXELS_ACROSS_A_RANGE = 200;

/** How many pixels of pull one step moves a number whose input states no step, as an arrow, a key or a notch of the wheel does. */
const PIXELS_IN_A_STEP = 10;

/** How much finer a pull, a key or a notch of the wheel moves while Shift is held; a stated step stays the finest move. */
const FINE_MOVE_SCALE = 0.1;

/** How many pixels of a wheel that scrolls by the pixel, as a trackpad does, make one notch. */
const WHEEL_PIXELS_IN_A_NOTCH = 40;

/** How long the wheel rests, in milliseconds, before its turn is committed as one `change`. */
const WHEEL_REST_MILLISECONDS = 400;

/** The most decimals a number is shown or rounded to. */
const MOST_DECIMALS = 6;

/** The path of the chevron an arrow draws, pointing up; the ▼ arrow turns it over. */
const CHEVRON_PATH = "M1.5 5.5 4 3l2.5 2.5";

/** How many decimals `number` is written with, at most `MOST_DECIMALS`. */
function decimalsOf(number: number): number {
  const [, fraction = ""] = number.toFixed(MOST_DECIMALS).replace(/0+$/, "").split(".");
  return fraction.length;
}

/** Which way an arrow, a key or the wheel moves the number: up for more. */
type Direction = 1 | -1;

/** A press of an arrow that has not ended: where it began, which arrow, and whether it has become a pull and moved the number. */
interface PressOfAnArrow {
  readonly pointer_id: number;
  readonly arrow: HTMLElement;
  readonly direction: Direction;
  readonly started_at_y: number;
  readonly value_at_the_start: number;
  /** Whether the input held no value when the press began, which an interrupted press puts back. */
  readonly held_no_value_at_the_start: boolean;
  pulling: boolean;
  moved_the_number: boolean;
}

/** A turn of the wheel that has not rested: the value it began at, what it has not yet made a notch, and the timer that commits it. */
interface TurnOfTheWheel {
  readonly value_at_the_start: number;
  /** Whether the input held no value when the turn began, which an interrupted turn puts back. */
  readonly held_no_value_at_the_start: boolean;
  pixels_left_over: number;
  rest_timer: ReturnType<typeof setTimeout>;
}

/** How a gesture ends: finished by the person, or interrupted by the host. */
type GestureEnding = "finished" | "interrupted";

/** What kind of number a field holds. */
export interface NumberFieldShape {
  /** Whether it holds whole numbers only, as an Integer input does: its step is then a whole number, one when none is stated. */
  readonly whole_numbers: boolean;
  /** Called with each number the field reports, as `input` while a gesture moves and `change` as it ends. */
  readonly report: (eventName: InputControlEventName, value: number) => void;
}

/** A number field, which typed words, its arrows, a pull on them, the wheel or the arrow keys change. */
export class NumberField {
  readonly #field = document.createElement("div");
  readonly #words = document.createElement("input");
  readonly #unit = document.createElement("span");
  /** The unit its declaration names, empty for none. */
  #unitWords = "";
  readonly #arrows = document.createElement("div");
  readonly #shape: NumberFieldShape;
  /** The control the field is the whole of, which a Properties row's pill it fills; `null` for one field among several. */
  readonly #controlItFills: Element | null;
  #value = 0;
  /** Whether the input holds no value, which the field shows as empty with "None" in it; a move then starts from the range's lowest end, or 0. */
  #holdsNoValue = false;
  #minimum: number | null = null;
  #maximum: number | null = null;
  #step: number | null = null;
  #editable = false;
  #press: PressOfAnArrow | null = null;
  #wheel: TurnOfTheWheel | null = null;
  #puttingTheWordsBack = false;

  /** Draws the field into `parent`: the shadow root of the control that holds it, or a part of that root. */
  constructor(parent: ShadowRoot | HTMLElement, shape: NumberFieldShape) {
    this.#shape = shape;
    this.#controlItFills = parent instanceof ShadowRoot ? parent.host : null;
    this.#field.className = "field";
    this.#field.toggleAttribute("data-number-field", true);
    this.#words.inputMode = shape.whole_numbers ? "numeric" : "decimal";
    this.#words.spellcheck = false;
    this.#unit.className = "unit";
    this.#unit.hidden = true;
    this.#arrows.className = "arrows";
    this.#arrows.append(this.#arrow(1, "One step more"), this.#arrow(-1, "One step less"));
    this.#field.append(this.#words, this.#unit, this.#arrows);
    parent.append(this.#field);
    this.#words.addEventListener("pointerdown", (pointerEvent) => this.#wordsPressed(pointerEvent));
    this.#words.addEventListener("keydown", (keyEvent) => this.#keyPressedInTheField(keyEvent));
    this.#words.addEventListener("blur", () => this.#typingEnded());
    // Taking the field, by a press or by Tab, and a double-click in it select its whole number, which typing then replaces.
    this.#words.addEventListener("focus", () => this.#words.select());
    this.#words.addEventListener("dblclick", () => this.#words.select());
    this.#field.addEventListener("wheel", (wheelEvent) => this.#wheelTurned(wheelEvent), { passive: false });
  }

  /** Takes the range, step and unit `annotations` state, and the input's `label`. */
  takeTheDeclaration(annotations: PinAnnotations, label: string): void {
    const { range, step, unit } = annotations;
    this.#minimum = range?.minimum ?? null;
    this.#maximum = range?.maximum ?? null;
    const statedStep = step !== undefined && step !== null && step > 0 ? step : null;
    this.#step = this.#shape.whole_numbers ? Math.max(1, Math.round(statedStep ?? 1)) : statedStep;
    this.#words.setAttribute("aria-label", label);
    this.#controlItFills?.toggleAttribute("data-fills-the-pill", true);
    this.#unitWords = unit ?? "";
    this.#unit.textContent = this.#unitWords;
    this.#unit.hidden = this.#unitWords === "";
    this.#showTheValue();
  }

  /** Shows `value`, the number the host sets, or an empty field for `null`, an input that holds none. */
  showTheNumber(value: number | null): void {
    this.#holdsNoValue = value === null;
    this.#value = value ?? this.#valueAMoveFromNoValueStartsAt();
    this.#showTheValue();
  }

  /** Lets a person change the number, or not; taking that away ends any pull or turn of the wheel, as `interrupt` does. */
  setEditable(editable: boolean): void {
    this.#editable = editable;
    this.#words.readOnly = !editable;
    this.#arrows.toggleAttribute("data-disabled", !editable);
    if (!editable) this.interrupt();
  }

  /** Ends any pull or turn of the wheel as the host interrupting it: one that moved the number puts it back. */
  interrupt(): void {
    this.#endThePress("interrupted");
    this.#endTheWheel("interrupted");
  }

  /** An arrow that moves the number one step in `direction` when clicked, and with the pointer when pulled. */
  #arrow(direction: Direction, label: string): HTMLElement {
    const arrow = document.createElement("span");
    arrow.className = "arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.title = label;
    arrow.setAttribute("data-arrow", direction === 1 ? "up" : "down");
    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("viewBox", "0 0 8 8");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", CHEVRON_PATH);
    if (direction === -1) path.setAttribute("transform", "rotate(180 4 4)");
    chevron.append(path);
    arrow.append(chevron);
    arrow.addEventListener("pointerdown", (pointerEvent) => this.#arrowPressed(pointerEvent, arrow, direction));
    arrow.addEventListener("pointermove", (pointerEvent) => this.#pointerMoved(pointerEvent));
    arrow.addEventListener("pointerup", (pointerEvent) => this.#arrowReleased(pointerEvent));
    arrow.addEventListener("pointercancel", (pointerEvent) => {
      if (pointerEvent.pointerId === this.#press?.pointer_id) this.#endThePress("interrupted");
    });
    return arrow;
  }

  /** A press on the words takes the field for typing with its whole number selected, unless it already takes typed words, where it places the caret. */
  #wordsPressed(pointerEvent: PointerEvent): void {
    if (!this.#editable || pointerEvent.button !== 0 || this.#isTyping()) return;
    pointerEvent.preventDefault();
    this.#words.focus();
  }

  #arrowPressed(pointerEvent: PointerEvent, arrow: HTMLElement, direction: Direction): void {
    if (!this.#editable || pointerEvent.button !== 0) return;
    pointerEvent.preventDefault();
    this.#endTheWheel("finished");
    arrow.setPointerCapture(pointerEvent.pointerId);
    this.#press = { pointer_id: pointerEvent.pointerId, arrow, direction, started_at_y: pointerEvent.clientY, value_at_the_start: this.#value, held_no_value_at_the_start: this.#holdsNoValue, pulling: false, moved_the_number: false };
    arrow.toggleAttribute("data-pressed", true);
  }

  /** A pull moves the number with the pointer, up for more, once it has moved far enough not to be a click. */
  #pointerMoved(pointerEvent: PointerEvent): void {
    const press = this.#press;
    if (press === null || pointerEvent.pointerId !== press.pointer_id) return;
    const pixelsUp = press.started_at_y - pointerEvent.clientY;
    if (!press.pulling && Math.abs(pixelsUp) < PIXELS_BEFORE_A_PULL) return;
    if (!press.pulling) {
      press.pulling = true;
      this.#field.toggleAttribute("data-pulling", true);
    }
    const movePerPixel = this.#movePerPixel() * (pointerEvent.shiftKey ? FINE_MOVE_SCALE : 1);
    const pulled = this.#settled(press.value_at_the_start + pixelsUp * movePerPixel, movePerPixel);
    if (pulled === this.#value) return;
    press.moved_the_number = true;
    this.#value = pulled;
    this.#holdsNoValue = false;
    this.#showTheValue();
    this.#shape.report("input", pulled);
  }

  /** A press released without a pull is a click, which moves the number one step; one that pulled ends as `#endThePress` says. */
  #arrowReleased(pointerEvent: PointerEvent): void {
    const press = this.#press;
    if (press === null || pointerEvent.pointerId !== press.pointer_id) return;
    this.#endThePress("finished");
    if (!press.pulling) this.#stepped(press.direction, pointerEvent.shiftKey);
  }

  /** Ends the open press, if any: finished, a pull that moved the number fires one `change`; interrupted, it puts the number back and fires `input` with it, and no `change`. */
  #endThePress(ending: GestureEnding): void {
    const press = this.#press;
    if (press === null) return;
    this.#press = null;
    this.#field.toggleAttribute("data-pulling", false);
    press.arrow.toggleAttribute("data-pressed", false);
    if (press.arrow.hasPointerCapture(press.pointer_id)) press.arrow.releasePointerCapture(press.pointer_id);
    if (!press.moved_the_number) return;
    this.#endAGestureThatMovedTheNumber(ending, press.value_at_the_start, press.held_no_value_at_the_start);
  }

  /** Each notch of the wheel moves the number one step, up for more, as `input`; the turn is one `change` once the wheel rests. */
  #wheelTurned(wheelEvent: WheelEvent): void {
    if (!this.#editable || this.#press !== null || wheelEvent.deltaY === 0) return;
    // The wheel is the field's while the pointer is over it, so neither the page nor a canvas around it scrolls or zooms.
    wheelEvent.preventDefault();
    wheelEvent.stopPropagation();
    if (this.#wheel === null) this.#wheel = { value_at_the_start: this.#value, held_no_value_at_the_start: this.#holdsNoValue, pixels_left_over: 0, rest_timer: this.#timerTillTheWheelRests() };
    else {
      clearTimeout(this.#wheel.rest_timer);
      this.#wheel.rest_timer = this.#timerTillTheWheelRests();
    }
    const turn = this.#wheel;
    let notchesDown: number;
    if (wheelEvent.deltaMode === WheelEvent.DOM_DELTA_PIXEL) {
      turn.pixels_left_over += wheelEvent.deltaY;
      notchesDown = Math.trunc(turn.pixels_left_over / WHEEL_PIXELS_IN_A_NOTCH);
      if (notchesDown === 0 && Math.abs(wheelEvent.deltaY) >= WHEEL_PIXELS_IN_A_NOTCH / 2) notchesDown = Math.sign(wheelEvent.deltaY);
      turn.pixels_left_over -= notchesDown * WHEEL_PIXELS_IN_A_NOTCH;
    } else {
      // A wheel that scrolls by the line moves three lines a notch; one that scrolls by the page, a page.
      const linesInANotch = wheelEvent.deltaMode === WheelEvent.DOM_DELTA_LINE ? 3 : 1;
      notchesDown = Math.sign(wheelEvent.deltaY) * Math.max(1, Math.round(Math.abs(wheelEvent.deltaY) / linesInANotch));
    }
    if (notchesDown === 0) return;
    const move = this.#stepMove(wheelEvent.shiftKey);
    const turned = this.#settled(this.#value - notchesDown * move, move);
    if (turned === this.#value) return;
    this.#value = turned;
    this.#holdsNoValue = false;
    this.#writeTheValue();
    this.#shape.report("input", turned);
  }

  #timerTillTheWheelRests(): ReturnType<typeof setTimeout> {
    return setTimeout(() => this.#endTheWheel("finished"), WHEEL_REST_MILLISECONDS);
  }

  /** Ends the open turn of the wheel, if any: finished, one that moved the number fires one `change`; interrupted, it puts the number back and fires `input` with it. */
  #endTheWheel(ending: GestureEnding): void {
    const turn = this.#wheel;
    if (turn === null) return;
    this.#wheel = null;
    clearTimeout(turn.rest_timer);
    if (turn.value_at_the_start === this.#value) return;
    this.#endAGestureThatMovedTheNumber(ending, turn.value_at_the_start, turn.held_no_value_at_the_start);
  }

  #endAGestureThatMovedTheNumber(ending: GestureEnding, valueAtTheStart: number, heldNoValueAtTheStart: boolean): void {
    if (ending === "finished") {
      this.#shape.report("change", this.#value);
      return;
    }
    this.#value = valueAtTheStart;
    this.#holdsNoValue = heldNoValueAtTheStart;
    this.#showTheValue();
    this.#shape.report("input", valueAtTheStart);
  }

  #keyPressedInTheField(keyEvent: KeyboardEvent): void {
    switch (keyEvent.key) {
      case "Enter":
        this.#keptByTheField(keyEvent);
        this.#words.blur();
        return;
      case "Escape":
        this.#keptByTheField(keyEvent);
        this.#puttingTheWordsBack = true;
        this.#words.blur();
        return;
      case "ArrowUp":
      case "ArrowDown":
        this.#keptByTheField(keyEvent);
        this.#stepped(keyEvent.key === "ArrowUp" ? 1 : -1, keyEvent.shiftKey);
        return;
      default:
    }
  }

  /** Keeps a key the field acts on from the page and from whatever holds the control. */
  #keptByTheField(keyEvent: KeyboardEvent): void {
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
  }

  /** Moves the number one step in `direction` as one `change`, from an arrow or an arrow key; `fine` moves a finer one where no step is stated. */
  #stepped(direction: Direction, fine: boolean): void {
    if (!this.#editable || this.#press !== null) return;
    this.#endTheWheel("finished");
    const move = this.#stepMove(fine);
    const stepped = this.#settled(this.#value + direction * move, move);
    if (stepped === this.#value && !this.#holdsNoValue) return;
    this.#value = stepped;
    this.#holdsNoValue = false;
    this.#writeTheValue();
    this.#shape.report("change", stepped);
  }

  /** How far one step moves the number: its stated step, which is always the move since a finer one would settle back onto it, or ten pixels of pull, a tenth of that when `fine`. */
  #stepMove(fine: boolean): number {
    return this.#step ?? this.#movePerPixel() * PIXELS_IN_A_STEP * (fine ? FINE_MOVE_SCALE : 1);
  }

  /** Commits the typed words as one `change` when they read as a number that settles on another value, and shows the value again. */
  #typingEnded(): void {
    const puttingTheWordsBack = this.#puttingTheWordsBack;
    this.#puttingTheWordsBack = false;
    const typedWords = this.#words.value.trim();
    const typed = typedWords === "" ? Number.NaN : Number(typedWords);
    if (!puttingTheWordsBack && this.#editable && Number.isFinite(typed)) {
      const committed = this.#settled(typed, null);
      if (committed !== this.#value || this.#holdsNoValue) {
        this.#value = committed;
        this.#holdsNoValue = false;
        this.#shape.report("change", committed);
      }
    }
    this.#writeTheValue();
  }

  #isTyping(): boolean {
    const root = this.#words.getRootNode();
    return (root instanceof ShadowRoot || root instanceof Document) && root.activeElement === this.#words;
  }

  /** How much one pixel of pull moves the number: its step, a two-hundredth of its range, or a hundredth. */
  #movePerPixel(): number {
    if (this.#step !== null) return this.#step;
    if (this.#minimum !== null && this.#maximum !== null && this.#maximum > this.#minimum) return (this.#maximum - this.#minimum) / PIXELS_ACROSS_A_RANGE;
    return MOVE_PER_PIXEL_WITH_NO_STEP;
  }

  /**
   * The one rule every new number follows: on the input's step when it states one, otherwise to the
   * decimals of `finestMove` when a gesture moved it, then inside the input's range.
   */
  #settled(number: number, finestMove: number | null): number {
    const rounded =
      this.#step !== null ? Number((Math.round(number / this.#step) * this.#step).toFixed(decimalsOf(this.#step))) : finestMove === null ? number : Number(number.toFixed(decimalsOf(finestMove)));
    const atLeastTheMinimum = this.#minimum === null ? rounded : Math.max(this.#minimum, rounded);
    return this.#maximum === null ? atLeastTheMinimum : Math.min(this.#maximum, atLeastTheMinimum);
  }

  /** The number a move from no value starts at: the range's lowest end, or 0 held to its highest. */
  #valueAMoveFromNoValueStartsAt(): number {
    return this.#minimum ?? Math.min(0, this.#maximum ?? 0);
  }

  /** Shows the value, unless the field holds words being typed, which a value the host sets never overwrites. */
  #showTheValue(): void {
    if (!this.#isTyping()) this.#writeTheValue();
  }

  /** Writes the value, and names it whole, with its unit, on the field's hover text, for a value cut off at the field's width. */
  #writeTheValue(): void {
    this.#words.placeholder = this.#holdsNoValue ? noValueWords() : "";
    this.#words.value = this.#holdsNoValue ? "" : this.#step === null ? String(Number(this.#value.toFixed(MOST_DECIMALS))) : this.#value.toFixed(decimalsOf(this.#step));
    this.#field.title = this.#holdsNoValue ? noValueWords() : this.#unitWords === "" ? this.#words.value : `${this.#words.value} ${this.#unitWords}`;
  }
}
