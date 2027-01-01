import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { OpenProjectReading, ProjectGraphTransactionApplying, CompGraphAction, CompGraphPort, CompGraphReading, CompInputValuesReading, CompTabAddress } from "@tatolab/tato-app-view-sdk/studio_readings";
import { aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { ControlsView } from "./controls_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const PROJECT = "/projects/virtual-set";
const COMP_ASSET = "0df4a7aa-1111-2222-3333-444444444444";
const VIRTUAL_SET: CompTabAddress = { comp: "virtual-set-main", project_name: "Virtual set", display_name: "Virtual set" };

const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

/** An object answering `fields` and nothing else, for a reading whose other fields the view never reads. */
function answering<Shape>(fields: Record<string, unknown>): Shape {
  return new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(fields, property) });
}

const bloom = (annotations: CompGraphPort["annotations"]) => aGraphPort("bloom", { pin_type: { type: "boolean" }, flow: "value", annotations, value: true, value_comes_from: "saved" });

/** Perform drawn on a connection whose open project, active tab and graph are these, answering each transaction with `answer`. */
function performDrawn({ openProject, graphPorts, answer }: { openProject: OpenProjectReading; graphPorts: CompGraphPort[]; answer: ProjectGraphTransactionApplying }) {
  const sent: (readonly CompGraphAction[])[] = [];
  const graph: CompGraphReading = { kind: "read", graph: aCompGraph([aGraphNode("scene_render", { id: "s1", inputs: graphPorts })], [], { project_id: VIRTUAL_SET.comp, asset: COMP_ASSET }) };
  const values: CompInputValuesReading = { kind: "values", comp_asset: COMP_ASSET, values: [{ level: [], node_id: "s1", input: "bloom", member: null, value_read: { value: true, comes_from: "saved" } }] };
  const answers: Record<string, unknown> = {
    watchActiveCompTab: (listener: (tab: CompTabAddress | null) => void) => (listener(VIRTUAL_SET), () => undefined),
    watchOpenProject: (listener: (reading: OpenProjectReading) => void) => (listener(openProject), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener(graph), () => undefined),
    watchCompInputValues: (_comp: string, listener: (reading: CompInputValuesReading) => void) => (listener(values), () => undefined),
    listExternalControlsInTheProject: async () => ({ kind: "not_listed", because: "No runtime answers." }),
    transactInTheProject: async (_folder: string, operations: readonly CompGraphAction[]) => (sent.push(operations), answer),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  act(() => root.render(<ControlsView connection={connection} />));
  mountedRoots.push(root);
  return { holder, sent, toggle: () => holder.querySelector<HTMLButtonElement>("[data-perform-finish-toggle]") };
}

const OPEN_PROJECT: OpenProjectReading = { kind: "read", open_project: answering({ project: answering({ folder: PROJECT }) }) };
const REFUSED: ProjectGraphTransactionApplying = { kind: "refused", refusal: answering({ runtime_words: "Scene Render is not running." }) };

test("Perform shows the finish toggle only on a comp whose nodes mark a finish input, in an open project", () => {
  expect(performDrawn({ openProject: OPEN_PROJECT, graphPorts: [bloom({})], answer: REFUSED }).toggle()).toBeNull();
  expect(performDrawn({ openProject: { kind: "none_open" }, graphPorts: [bloom({ finish_off: false })], answer: REFUSED }).toggle()).toBeNull();
  expect(performDrawn({ openProject: OPEN_PROJECT, graphPorts: [bloom({ finish_off: false })], answer: REFUSED }).toggle()).not.toBeNull();
});

test("a switch of the finish the runtime refuses shows its words after what was asked, and sends the comp's own finish inputs", async () => {
  const perform = performDrawn({ openProject: OPEN_PROJECT, graphPorts: [bloom({ finish_off: false })], answer: REFUSED });

  await act(async () => perform.toggle()?.click());

  expect(perform.sent).toEqual([[{ operation: "set_node_input_value", comp: COMP_ASSET, node: "s1", input: "bloom", value: false }]]);
  expect(perform.holder.textContent).toContain("Didn't take the finish off:");
  expect(perform.holder.textContent).toContain("Scene Render is not running.");
});
