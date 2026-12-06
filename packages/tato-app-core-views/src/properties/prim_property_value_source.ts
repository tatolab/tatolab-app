// Where the control of one property of a prim a node holds reads its value and sends each gesture, in
// place of the store of input values, which holds no input for it: the value the node last reported of
// the property, and each gesture's release sent as one commit of an edit of the node's contents, so one
// gesture is one undo step. A pull or a turn of the wheel shows each value it moves through and sends
// none until it is released: a node keeps a contents edit in an input's saved value, and a value set
// live on that input would hold over every later commit. A released value stays shown until the node
// reports it, or, once the commit is applied, any value other than the one it reported before, as a
// pose it reads back a hair off what was typed, or, at the latest, a moment after the commit is applied, as
// where an undo puts the value from before back before the node reports the edit; a refused commit shows
// the reported value again. So a report from before the edit does not put the old value back for a moment.

import type { InputControlValueSource } from "@tatolab/tato-app-view-sdk/pin_services/input_control_binding";
import type { InputValueGesture, ShownValue } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { StopWatching } from "@tatolab/tato-app-view-sdk";

/** Sends the edit setting the property to `value` as one commit; whether it was applied. */
export type CommitThePrimPropertyEdit = (value: JsonValue) => Promise<boolean>;

/** How long a released value stays shown once its commit is applied, where the node reports neither it nor another value. */
export const HELD_AFTER_THE_COMMIT_MS = 1500;

function isTheSameJson(before: JsonValue | null, after: JsonValue | null): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

/** The value a release sent, what the node reported before it, and whether its commit was applied. */
interface HeldValue {
  readonly value: JsonValue;
  readonly reported_before: JsonValue | null;
  applied: boolean;
}

/** One property's value source, told each value the node reports with `takeTheReportedValue`. */
export class PrimPropertyValueSource implements InputControlValueSource {
  readonly #commit: CommitThePrimPropertyEdit;
  readonly #listeners = new Set<(shown: ShownValue) => void>();
  #reported: JsonValue | null;
  #shown: ShownValue;
  /** The value a release sent, what the node reported before it, and whether its commit was applied; `null` while none is held. */
  #held: HeldValue | null = null;

  constructor(reported: JsonValue | null, commit: CommitThePrimPropertyEdit) {
    this.#reported = reported;
    this.#shown = { value: reported, comes_from: "saved" };
    this.#commit = commit;
  }

  shownValue(): ShownValue {
    return this.#shown;
  }

  watchValue(listener: (shown: ShownValue) => void): StopWatching {
    this.#listeners.add(listener);
    listener(this.#shown);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Takes `value`, the property's value as the node reports it now, which shows unless a released value is held and this is not it. */
  takeTheReportedValue(value: JsonValue | null): void {
    this.#reported = value;
    const held = this.#held;
    if (held !== null) {
      const isTheEditReported = isTheSameJson(held.value, value) || (held.applied && !isTheSameJson(held.reported_before, value));
      if (!isTheEditReported) return;
      this.#held = null;
    }
    this.#show({ value, comes_from: "saved" });
  }

  beginGesture(): InputValueGesture {
    const beganAt = this.#shown;
    let isOpen = true;
    return {
      move: (value) => {
        if (isOpen && value !== null) this.#show({ value, comes_from: "live" });
      },
      release: (value) => {
        if (!isOpen) return;
        isOpen = false;
        if (value === null) {
          this.#show(beganAt);
          return;
        }
        const held: HeldValue = { value, reported_before: this.#reported, applied: false };
        this.#held = held;
        this.#show({ value, comes_from: "saved" });
        void this.#commit(value).then((applied) => {
          if (this.#held !== held) return;
          held.applied = applied;
          if (applied) {
            setTimeout(() => this.#letGoOf(held), HELD_AFTER_THE_COMMIT_MS);
            return;
          }
          this.#letGoOf(held);
        });
      },
      cancel: () => {
        if (!isOpen) return;
        isOpen = false;
        this.#show(beganAt);
      },
    };
  }

  /** Shows the reported value again where `held` is still the value held. */
  #letGoOf(held: HeldValue): void {
    if (this.#held !== held) return;
    this.#held = null;
    this.#show({ value: this.#reported, comes_from: "saved" });
  }

  #show(shown: ShownValue): void {
    this.#shown = shown;
    for (const listener of [...this.#listeners]) listener(shown);
  }
}
