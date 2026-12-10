// A stream's picture finish as Perform switches it: every input of the stream's own level whose node
// marks it with `finish_off`, the value that turns its part of the finish off. The finish is off while
// each of them reads that value live, and it is switched in one live transaction: off sets each to its
// value, on takes each live value off, so each input reads its saved value again and nothing is recorded.
// The switch is sent as that one transaction, not through the frame's input-values store, which sets one
// input per write: the finish goes off or on whole, and the store shows the result as the runtime announces it.

import type { GraphAddress, InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { setNodeInputValueAction } from "@tatolab/tato-app-view-sdk/pin_model/input_value_actions";
import type { InputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { StopWatching, TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import type { JsonValue, StreamGraph } from "@tatolab/tato-app-view-sdk/studio_readings";
import { nodeInputs } from "../shared/node_pins_of_the_graph";

/** One input that is part of the picture's finish, and the value its node says turns its part off. */
export interface FinishInput {
  readonly address: InputAddress;
  readonly finish_off: JsonValue;
}

/** Whether `annotated` is a value a finish-off is stated in: a node states a Boolean's, a number's or a Menu option's. */
function isAFinishOffValue(annotated: unknown): annotated is boolean | number | string {
  return typeof annotated === "boolean" || typeof annotated === "number" || typeof annotated === "string";
}

/** Each input of `graph`'s nodes that holds a value addressed at `valuesAt` and states `finish_off`, in the graph's order; none where `valuesAt` is `null`. */
export function finishInputsOfTheStream(graph: StreamGraph, valuesAt: GraphAddress | null): FinishInput[] {
  return graph.nodes.flatMap((node) =>
    nodeInputs(graph, node, undefined, valuesAt, null).flatMap((input): FinishInput[] => {
      const finishOff = input.annotations.finish_off;
      if (input.value_address === null || !isAFinishOffValue(finishOff)) return [];
      return [{ address: input.value_address, finish_off: finishOff }];
    }),
  );
}

/** Whether every one of `finishInputs` reads its finish-off value live in `inputValues`, so the picture shows without its finish; `false` for none. */
export function isTheFinishOff(inputValues: InputValues, finishInputs: readonly FinishInput[]): boolean {
  return (
    finishInputs.length > 0 &&
    finishInputs.every((finishInput) => {
      const shown = inputValues.shownValue(finishInput.address);
      return shown.comes_from === "live" && JSON.stringify(shown.value) === JSON.stringify(finishInput.finish_off);
    })
  );
}

/** Watch each of `finishInputs` in `inputValues`, calling `listener` on any change. */
export function watchTheFinishInputs(inputValues: InputValues, finishInputs: readonly FinishInput[], listener: () => void): StopWatching {
  const stops = finishInputs.map((finishInput) => inputValues.watchValue(finishInput.address, listener));
  return () => {
    for (const stop of stops) stop();
  };
}

/** Switch the finish of the project in `projectFolder` off or back on, in one live transaction over every one of `finishInputs`, answered as an ask. */
export function switchTheFinish(connection: Pick<TatoAppViewConnection, "transactInTheProject">, projectFolder: string, finishInputs: readonly FinishInput[], isOff: boolean): Promise<ViewAskDone> {
  const operations = finishInputs.map((finishInput) => setNodeInputValueAction(finishInput.address, isOff ? finishInput.finish_off : null));
  return connection.transactInTheProject(projectFolder, operations, { mode: "live", idempotencyKey: null }).then((applying): ViewAskDone => {
    if (applying.kind === "applied") return { kind: "done" };
    return { kind: "refused", because: applying.kind === "refused" ? applying.refusal.runtime_words : applying.because };
  });
}
