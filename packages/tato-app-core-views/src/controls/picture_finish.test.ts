import type { GraphAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { createInputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import type { GraphTransactionSending, TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { JsonValue, ProjectGraphTransactionApplying, StreamGraphAction, StreamGraphInputValueRead } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import { expect, test } from "vitest";
import { finishInputsOfTheStream, isTheFinishOff, switchTheFinish, type FinishInput } from "./picture_finish";

const PROJECT = "/projects/virtual-set";
const STREAM_LEVEL: GraphAddress = { project_folder: PROJECT, stream_asset: "0df4a7aa-1111-2222-3333-444444444444", level: [] };

const finishGraph = aStreamGraph(
  [
    aGraphNode("scene_render", {
      id: "s1",
      inputs: [
        aGraphPort("bloom", { pin_type: { type: "boolean" }, flow: "value", annotations: { finish_off: false }, value: true, value_comes_from: "saved" }),
        aGraphPort("exposure", { pin_type: { type: "float" }, flow: "value", value: 1, value_comes_from: "default" }),
        aGraphPort("scene", { pin_type: { type: "texture" }, flow: "stream" }),
      ],
    }),
    aGraphNode("colour_grade", { id: "c2", inputs: [aGraphPort("saturation", { pin_type: { type: "float" }, flow: "value", annotations: { finish_off: 1 }, value: 1.2, value_comes_from: "saved" })] }),
  ],
  [],
  { stream: "virtual-set-main" },
);

const BLOOM: FinishInput = { address: { graph: STREAM_LEVEL, node_id: "s1", input: "bloom", member: null }, finish_off: false };
const SATURATION: FinishInput = { address: { graph: STREAM_LEVEL, node_id: "c2", input: "saturation", member: null }, finish_off: 1 };

test("every input of the stream's nodes that states finish_off is part of the finish, with its off value, and an input stating none is not", () => {
  expect(finishInputsOfTheStream(finishGraph, STREAM_LEVEL)).toEqual([BLOOM, SATURATION]);
  expect(finishInputsOfTheStream(finishGraph, null)).toEqual([]);
});

function storeReading(reads: readonly (readonly [string, string, StreamGraphInputValueRead])[]) {
  const inputValues = createInputValues({ transactInTheProject: () => expect.unreachable("nothing is sent"), newGestureIdempotencyKey: () => "never" });
  inputValues.takeTheInputValues(PROJECT, {
    kind: "values",
    stream_asset: STREAM_LEVEL.stream_asset,
    values: reads.map(([node_id, input, read]) => ({ level: [], node_id, input, member: null, value_read: read })),
  });
  return inputValues;
}

test("the finish is off only while every finish input reads its off value live", () => {
  const live = (value: JsonValue): StreamGraphInputValueRead => ({ value, comes_from: "live" });
  expect(isTheFinishOff(storeReading([["s1", "bloom", live(false)], ["c2", "saturation", live(1)]]), [BLOOM, SATURATION])).toBe(true);
  expect(isTheFinishOff(storeReading([["s1", "bloom", live(false)], ["c2", "saturation", live(1.2)]]), [BLOOM, SATURATION])).toBe(false);
  expect(isTheFinishOff(storeReading([["s1", "bloom", { value: false, comes_from: "saved" }], ["c2", "saturation", live(1)]]), [BLOOM, SATURATION])).toBe(false);
  expect(isTheFinishOff(storeReading([]), [])).toBe(false);
});

test("the finish is switched off with each off value, and back on by taking each live value off, in one live transaction", async () => {
  const sent: { operations: readonly StreamGraphAction[]; mode: string; key: string | null }[] = [];
  let answer: ProjectGraphTransactionApplying = { kind: "applied", transaction: { mode: "live", transaction: null, commit: null, operations: [], added_nodes: [], connected_links: [], added_groups: [], added_notes: [] } };
  const connection: Pick<TatoAppViewConnection, "transactInTheProject"> = {
    transactInTheProject: async (_folder: string, operations: readonly StreamGraphAction[], sending: GraphTransactionSending) => {
      sent.push({ operations, mode: sending.mode, key: sending.idempotencyKey });
      return answer;
    },
  };

  expect(await switchTheFinish(connection, PROJECT, [BLOOM, SATURATION], true)).toEqual({ kind: "done" });
  expect(await switchTheFinish(connection, PROJECT, [BLOOM, SATURATION], false)).toEqual({ kind: "done" });
  const setOf = (node: string, input: string, value: JsonValue | null) => ({ operation: "set_node_input_value", stream: STREAM_LEVEL.stream_asset, node, input, value });
  expect(sent).toEqual([
    { operations: [setOf("s1", "bloom", false), setOf("c2", "saturation", 1)], mode: "live", key: null },
    { operations: [setOf("s1", "bloom", null), setOf("c2", "saturation", null)], mode: "live", key: null },
  ]);

  answer = { kind: "refused", refusal: new Proxy(Object.create(null), { get: (_target, property) => (property === "runtime_words" ? "Colour Grade is not running." : null) }) };
  expect(await switchTheFinish(connection, PROJECT, [BLOOM], true)).toEqual({ kind: "refused", because: "Colour Grade is not running." });
  answer = { kind: "not_sent", because: "No runtime is running." };
  expect(await switchTheFinish(connection, PROJECT, [BLOOM], true)).toEqual({ kind: "refused", because: "No runtime is running." });
});
