import type { ProjectActionRefusal, ProjectGraphTransactionApplying, CompGraphAction } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { NodeGraphWireLetGo } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test } from "vitest";
import { useCompGraphEditsSentToTheRuntime } from "../shared/comp_graph_edit_sending";
import { CompGraphRefusedWireCard } from "./comp_graph_refused_wire_card";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const COMP = "8b0c2d4e-6f71-4a3b-9c5d-1e2f3a4b5c6d";
const FACE = "3e8b1c47-9d2a-4f60-b5e8-1a7c4d9f2e36";
const COPIES = "2f44fe9c-94cb-4bf0-af2c-b91345adc7c9";
const FACE_INTO_COPIES: CompGraphAction = { operation: "connect", comp: COMP, source: { node: FACE, port: "points" }, target: { node: COPIES, port: "positions" } };
const INSERTED = { operation: "add_node", comp: COMP, type: "tatolab.scene.face_points:FacePointsTo3D", as: "conversion" };
const WIRED_IN = { operation: "connect", comp: COMP, source: { node: FACE, port: "points" }, target: { node: "conversion", port: "face_points" } };
const WIRED_OUT = { operation: "connect", comp: COMP, source: { node: "conversion", port: "positions" }, target: { node: COPIES, port: "positions" } };
const RUNTIME_WORDS = "`Face.points` gives places in the picture. `Copies.positions` needs places in the scene.";
const LET_GO: NodeGraphWireLetGo = { at: { on_the_canvas: { x: 500, y: 240 }, in_the_element: { x: 420, y: 200 } }, halfway_along_the_wire: { x: 300, y: 140 } };

function refused(suggested: ProjectActionRefusal["suggested_call"]): ProjectGraphTransactionApplying {
  return {
    kind: "refused",
    refusal: {
      refusal_code: "link_needs_a_module_conversion",
      action: "transact",
      refused_operation_index: 0,
      refused_node: null,
      refused_link: { source: { node: FACE, port: "points" }, target: { node: COPIES, port: "positions" } },
      refused_input: null,
      refused_params_pointer: null,
      refused_file: null,
      suggested_call: suggested,
      runtime_words: RUNTIME_WORDS,
    },
  };
}

const SUGGESTING_THE_CONVERTER = refused({ operation: "transact", params: { operations: [INSERTED, WIRED_IN, WIRED_OUT] } });
const APPLIED: ProjectGraphTransactionApplying = { kind: "applied", transaction: { mode: "commit", transaction: "t1", commit: "c1", operations: [], added_nodes: [], connected_links: [], added_groups: [], added_notes: [] } };

/** The graph's refused-wire card over a Studio answering each transaction with the next of `answers`, once a wire was let go on a pin. */
async function dropAWireOverAStudioAnswering(answers: ProjectGraphTransactionApplying[]) {
  const asked: (readonly CompGraphAction[])[] = [];
  const connection = {
    transactInTheProject: async (_projectFolder: string, operations: readonly CompGraphAction[]) => {
      asked.push(operations);
      return answers.shift() ?? APPLIED;
    },
  };
  let dropTheWire: () => Promise<unknown> = () => Promise.resolve();
  function GraphStandIn() {
    const { sendTheGesture, sendTheSuggestedEdit, putAwayTheRefusal, refusalOfTheLatestEdit } = useCompGraphEditsSentToTheRuntime(connection, "/projects/lanterns");
    dropTheWire = () => sendTheGesture([FACE_INTO_COPIES], [], undefined, LET_GO);
    const wireLetGo = refusalOfTheLatestEdit?.wireLetGo ?? null;
    return refusalOfTheLatestEdit === null || wireLetGo === null ? null : (
      <CompGraphRefusedWireCard refusal={refusalOfTheLatestEdit} wireLetGo={wireLetGo} sendTheSuggestedEdit={(suggested) => sendTheSuggestedEdit(suggested, wireLetGo)} onPutAway={putAwayTheRefusal} />
    );
  }
  const container = document.createElement("div");
  document.body.replaceChildren(container);
  act(() => createRoot(container).render(<GraphStandIn />));
  await act(async () => void (await dropTheWire()));
  return { asked, card: () => container.querySelector<HTMLElement>("[data-comp-graph-refused-wire]"), insertButton: () => container.querySelector<HTMLButtonElement>("[data-suggested-graph-edit='take']") };
}

test("a refused wire's card opens where it was let go, says why in the runtime's words, and its button inserts the converter halfway along the wire in one transaction", async () => {
  const graph = await dropAWireOverAStudioAnswering([SUGGESTING_THE_CONVERTER]);
  expect(graph.card()?.textContent).toContain(RUNTIME_WORDS);
  expect(graph.card()?.style.top).toBe("214px");
  expect(graph.insertButton()?.textContent).toBe("Insert Face Points To 3D");

  await act(async () => graph.insertButton()?.click());
  expect(graph.asked).toEqual([[FACE_INTO_COPIES], [{ ...INSERTED, studio: { position: { x: 205, y: 100 } } }, WIRED_IN, WIRED_OUT]]);
  expect(graph.card()).toBeNull();
});

test("a refused wire no node fixes shows why with no button, and Escape or a press outside it puts it away", async () => {
  for (const putAway of [() => new KeyboardEvent("keydown", { key: "Escape", bubbles: true }), () => new Event("pointerdown", { bubbles: true })]) {
    const graph = await dropAWireOverAStudioAnswering([refused(null)]);
    expect(graph.card()?.textContent).toContain(RUNTIME_WORDS);
    expect(graph.insertButton()).toBeNull();
    act(() => void graph.card()?.dispatchEvent(new Event("pointerdown", { bubbles: true })));
    expect(graph.card()).not.toBeNull();
    act(() => void document.body.dispatchEvent(putAway()));
    expect(graph.card()).toBeNull();
  }
});

test("a converter the runtime refuses in turn keeps the card where the wire was let go, with what it says now", async () => {
  const graph = await dropAWireOverAStudioAnswering([SUGGESTING_THE_CONVERTER, { kind: "not_sent", because: "The runtime didn't answer." }]);
  await act(async () => graph.insertButton()?.click());
  expect(graph.card()?.textContent).toContain("The runtime didn't answer.");
  expect(graph.card()?.style.top).toBe("214px");
  expect(graph.insertButton()?.textContent).toBe("Insert Face Points To 3D");
});
