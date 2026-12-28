// Where the control of one property of a prim a node holds reads its value and sends each gesture, in
// place of the store of input values, which holds no input for it: the value the node last reported of
// the property, and each gesture's release sent as one commit of an edit of the node's contents, so one
// gesture is one undo step. A pull or a turn of the wheel sends each value it moves through live, one at a
// time, the newest in place of any still waiting, so the picture follows it; the commit that ends it takes
// their place, and a canceled one sends the value it began at. A released value stays shown until the node
// reports it, or, once the commit is applied, any value other than the one it reported before, as a
// pose it reads back a hair off what was typed, or, at the latest, a moment after the commit is applied, as
// where an undo puts the value from before back before the node reports the edit; a refused commit shows
// the reported value again. So a report from before the edit, or of a value the gesture went through, does
// not put that value back for a moment.

import type { InputControlValueSource } from "@tatolab/tato-app-view-sdk/pin_services/input_control_binding";
import { createInputValueSender, type InputValueSender } from "@tatolab/tato-app-view-sdk/pin_services/input_value_sender";
import type { InputValueGesture, ShownValue } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { StopWatching } from "@tatolab/tato-app-view-sdk";

/** How the edit setting the property to a value is sent, each answering whether it was applied. */
export interface PrimPropertyEditSending {
  /** Recorded as one commit. */
  commit(value: JsonValue): Promise<boolean>;
  /** On the running node alone, recorded nowhere. */
  applyLive(value: JsonValue): Promise<boolean>;
}

/** How long a released value stays shown once its commit is applied, where the node reports neither it nor another value. */
export const HELD_AFTER_THE_COMMIT_MS = 1500;

function isTheSameJson(before: JsonValue | null, after: JsonValue | null): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

/** The value a release sent, what the node may still report from before it, and whether its commit was applied. */
interface HeldValue {
  readonly value: JsonValue;
  /** What the node reported before the release, and each value its gesture sent live. */
  readonly overtaken: readonly (JsonValue | null)[];
  /** The gesture it was released by, which its commit is sent under. */
  readonly gesture: string;
  applied: boolean;
}

/** One property's value source, told each value the node reports with `takeTheReportedValue`. */
export class PrimPropertyValueSource implements InputControlValueSource {
  readonly #sender: InputValueSender;
  readonly #listeners = new Set<(shown: ShownValue) => void>();
  #reported: JsonValue | null;
  #shown: ShownValue;
  /** The value a release sent, until the node reports it; `null` while none is held. */
  #held: HeldValue | null = null;
  #gesturesReleased = 0;

  constructor(reported: JsonValue | null, sending: PrimPropertyEditSending) {
    this.#reported = reported;
    this.#shown = { value: reported, comes_from: "saved" };
    this.#sender = createInputValueSender(
      ({ mode, value }) => {
        const applying = value === null ? Promise.resolve(false) : mode === "live" ? sending.applyLive(value) : sending.commit(value);
        return applying.then((applied) => (applied ? { kind: "applied" } : { kind: "refused", because: "" }));
      },
      {
        onWriteAnswered: (write, answer) => {
          if (write.mode === "commit" && this.#held?.gesture === write.idempotency_key) this.#takeTheCommitsAnswer(this.#held, answer.kind === "applied");
        },
        onSettled: () => undefined,
      },
    );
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
      const isTheEditReported = isTheSameJson(held.value, value) || (held.applied && !held.overtaken.some((overtaken) => isTheSameJson(overtaken, value)));
      if (!isTheEditReported) return;
      this.#held = null;
    }
    this.#show({ value, comes_from: "saved" });
  }

  beginGesture(): InputValueGesture {
    const beganAt = this.#shown;
    const sentLive: JsonValue[] = [];
    const goBack = (): void => {
      if (sentLive.length > 0 && beganAt.value !== null) this.#sender.sendLive(beganAt.value);
      this.#show(beganAt);
    };
    let isOpen = true;
    return {
      move: (value) => {
        if (!isOpen || value === null) return;
        this.#show({ value, comes_from: "live" });
        sentLive.push(value);
        this.#sender.sendLive(value);
      },
      release: (value) => {
        if (!isOpen) return;
        isOpen = false;
        if (value === null) {
          goBack();
          return;
        }
        this.#gesturesReleased += 1;
        const gesture = String(this.#gesturesReleased);
        this.#held = { value, overtaken: [this.#reported, ...sentLive], gesture, applied: false };
        this.#show({ value, comes_from: "saved" });
        this.#sender.sendCommit(value, gesture);
      },
      cancel: () => {
        if (!isOpen) return;
        isOpen = false;
        goBack();
      },
    };
  }

  /** Keeps `held` shown a moment after its commit is applied, and no longer once it is refused. */
  #takeTheCommitsAnswer(held: HeldValue, applied: boolean): void {
    held.applied = applied;
    if (applied) setTimeout(() => this.#letGoOf(held), HELD_AFTER_THE_COMMIT_MS);
    else this.#letGoOf(held);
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
