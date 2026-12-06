// Sends the inputs a Scene view steers a node's editor view with, its camera, its size and a pick, as live
// values, which the project never saves and Undo never sees: one transaction at a time, each holding the
// inputs changed since the one before, so a drag of the camera sends its latest place and skips the ones it
// passed through while a send was under way. A refused send is sent again a moment later, so a stream
// reloading or a runtime starting doesn't leave the view without a camera. Letting go sets every input it set back to its saved value, so
// the node stops drawing the editor view once no Scene view steers it. An input it set that reads its saved value again, as a Scene
// view on the same stream in another window letting go leaves it, is sent again, so this view keeps drawing.

import { setNodeInputValueAction } from "@tatolab/tato-app-view-sdk/pin_model/input_value_actions";
import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import type { JsonValue, StreamGraphAction, StreamInputValuesReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** Sends `operations` live as one transaction; the refusal's words, or `null` once applied. */
export type SendLive = (operations: readonly StreamGraphAction[]) => Promise<string | null>;

/** How long after a refusal the inputs it refused are sent again. */
export const SENT_AGAIN_AFTER_A_REFUSAL_MS = 1000;

/** What an input set back to its saved value was last sent as. */
const SET_BACK = JSON.stringify(null);

export class EditorViewInputsSender {
  readonly #graph: GraphAddress;
  readonly #nodeId: string;
  readonly #sendLive: SendLive;
  readonly #whenRefused: (because: string | null) => void;
  readonly #wanted = new Map<string, JsonValue>();
  readonly #sent = new Map<string, string>();
  #sending: Promise<void> | null = null;
  #isLetGo = false;
  #sendingAgain: ReturnType<typeof setTimeout> | null = null;

  constructor(graph: GraphAddress, nodeId: string, sendLive: SendLive, whenRefused: (because: string | null) => void) {
    this.#graph = graph;
    this.#nodeId = nodeId;
    this.#sendLive = sendLive;
    this.#whenRefused = whenRefused;
  }

  /** Sets each input `values` names to its value, live, with the next send. */
  set(values: Readonly<Record<string, JsonValue>>): void {
    if (this.#isLetGo) return;
    for (const [input, value] of Object.entries(values)) {
      // An input this never set already reads its saved value, so setting it back sends nothing.
      if (value === null && !this.#sent.has(input)) this.#wanted.delete(input);
      else this.#wanted.set(input, value);
    }
    this.#sendWhatChanged();
  }

  /**
   * Sends again, with the next send, each input this set to a value that `reading` of the stream's input values says reads its saved or default
   * value now, rather than a live one or what a link feeds it. Another view's live value is left to stand, so two views steering the node don't send theirs back and forth.
   */
  takeTheInputValues(reading: StreamInputValuesReading): void {
    if (this.#isLetGo || reading.stream_asset !== this.#graph.stream_asset) return;
    const level = JSON.stringify(this.#graph.level);
    for (const read of reading.kind === "values" ? reading.values : [reading.change]) {
      const comesFrom = read.value_read.comes_from;
      if (read.node_id !== this.#nodeId || read.member !== null || comesFrom === "live" || comesFrom === "wire" || JSON.stringify(read.level) !== level) continue;
      // An input this set back already reads its saved value. A pick sent again is run again and reported under a request no longer awaited, so nothing follows it.
      const sent = this.#sent.get(read.input);
      if (sent !== undefined && sent !== SET_BACK) this.#sent.delete(read.input);
    }
    this.#sendWhatChanged();
  }

  /**
   * Sets every input this has set back to its saved value at once, and again once a send under way is answered, so its values don't
   * land after; then sends nothing more.
   */
  letGo(): void {
    if (this.#isLetGo) return;
    this.#isLetGo = true;
    if (this.#sendingAgain !== null) clearTimeout(this.#sendingAgain);
    const inputs = [...new Set([...this.#sent.keys(), ...this.#wanted.keys()])];
    if (inputs.length === 0) return;
    const setBack = () => this.#sendLive(inputs.map((input) => this.#action(input, null)));
    void setBack();
    if (this.#sending !== null) void this.#sending.then(setBack);
  }

  #action(input: string, value: JsonValue | null): StreamGraphAction {
    return setNodeInputValueAction({ graph: this.#graph, node_id: this.#nodeId, input, member: null }, value);
  }

  #sendWhatChanged(): void {
    if (this.#sending !== null || this.#isLetGo) return;
    const changed = [...this.#wanted].filter(([input, value]) => this.#sent.get(input) !== JSON.stringify(value));
    if (changed.length === 0) return;
    const sentNow = changed.map(([input, value]) => [input, JSON.stringify(value)] as const);
    for (const [input, json] of sentNow) this.#sent.set(input, json);
    this.#sending = this.#sendLive(changed.map(([input, value]) => this.#action(input, value))).then((refusal) => {
      this.#whenRefused(refusal);
      this.#sending = null;
      if (refusal !== null) {
        for (const [input, json] of sentNow) if (this.#sent.get(input) === json) this.#sent.delete(input);
        this.#sendingAgain ??= setTimeout(() => {
          this.#sendingAgain = null;
          this.#sendWhatChanged();
        }, SENT_AGAIN_AFTER_A_REFUSAL_MS);
        return;
      }
      this.#sendWhatChanged();
    });
  }
}
