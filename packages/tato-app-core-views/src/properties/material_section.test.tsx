import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aCompGraph, aGraphLink, aGraphNode, aGraphPort } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraphAction, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import type { GraphEditsOfTheNode } from "./graph_edits_in_the_open_project";
import { MakeAMaterialNode, MaterialSection } from "./material_section";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const mountedRoots: Root[] = [];
afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

const drawnWithAMaterial = (name: string) => aGraphNode(name, { id: `${name}-id`, inputs: [aGraphPort("scene"), aGraphPort("material")], outputs: [aGraphPort("stage")] });
const PAPER = aGraphNode("Paper", {
  id: "paper-id",
  inputs: [aGraphPort("preview"), aGraphPort("inputs.0.picture", { pin_group_slot: { group: "inputs", slot: 0, pin: "picture" } }), aGraphPort("inputs.0.color", { pin_group_slot: { group: "inputs", slot: 0, pin: "color" } })],
  outputs: [aGraphPort("material"), aGraphPort("lit_ball")],
  components: { contents: [{ path: "/Material", kind: "Material", properties: { "surface:roughness": 0.35, "surface:base_color": [1, 1, 1] }, wired: { "surface:base_color": { input: "inputs", element: 0 } }, described: { "surface:base_color": { label: "Base Color", kind: "color", group: "Base" }, "surface:roughness": { label: "Roughness", kind: "number", group: "Specular" } } }] },
});
const [LAMP, DESK] = [drawnWithAMaterial("Lamp"), drawnWithAMaterial("Desk")];
const GRAPH = { ...aCompGraph([PAPER, LAMP, DESK, aGraphNode("camera", { outputs: [aGraphPort("video")] })], [aGraphLink("0", ["camera", "video"], ["Paper", "inputs.0.picture"]), aGraphLink("1", ["Paper", "material"], ["Lamp", "material"]), aGraphLink("2", ["Paper", "material"], ["Desk", "material"])]), asset: "comp-asset" };

function mounted(section: (panel: { connection: TatoAppViewConnection; comp: string; graphEdits: GraphEditsOfTheNode }) => React.ReactNode) {
  const selected: StudioSelection[] = [];
  const committed: CompGraphAction[][] = [];
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => (property === "select" ? (selection: StudioSelection) => (selected.push(selection), Promise.resolve({ kind: "done" })) : undefined) });
  const graphEdits: GraphEditsOfTheNode = { refusalsByPlace: new Map(), commit: (_place, operations) => (committed.push(operations), Promise.resolve(true)), applyLive: () => Promise.resolve(true), keepTheRefusal: () => undefined };
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  mountedRoots.push(root);
  act(() => root.render(section({ connection, comp: "main", graphEdits })));
  return { holder, selected, committed };
}

test("a node drawn with a wired Material shows that material's inputs, where they are edited and what else uses it", () => {
  const { holder, selected } = mounted((panel) => <MaterialSection {...panel} graph={GRAPH} node={LAMP} />);
  expect(holder.querySelector("[data-properties-material-shared-with]")?.textContent).toBe("Shown here, edited on the Paper node. Also used by Desk.");
  expect(holder.querySelector('[data-properties-material-input="surface:roughness"]')?.textContent).toBe("Roughness0.35");
  expect(holder.querySelector('[data-properties-material-input="surface:base_color"]')?.textContent).toMatch(/^Base ColorDriven by camera.* › video$/);
  expect(holder.querySelector("input")).toBeNull();
  act(() => holder.querySelector<HTMLElement>("[data-properties-material-node-jump]")?.click());
  expect(selected).toEqual([{ kind: "node", comp: "main", node: "Paper" }]);
});

test("an object with a material of its own can be given a Material node made from it, which is then selected", async () => {
  const room = aGraphNode("room", { id: "room-id", outputs: [aGraphPort("stage")], components: { contents: [{ path: "/World/Lens", kind: "Mesh", properties: {}, also_shows: "/World/Looks/Glass" }, { path: "/World/Looks/Glass", kind: "Material", properties: {} }] } });
  const graph = { ...aCompGraph([room], []), asset: "comp-asset" };
  const { holder, selected, committed } = mounted((panel) => <MakeAMaterialNode {...panel} graph={graph} holder={room} path="/World/Lens" />);
  const button = holder.querySelector<HTMLElement>("[data-properties-make-a-material]");
  expect(button?.textContent).toBe("Make a Material node from Glass");
  await act(async () => (button?.click(), await Promise.resolve()));
  expect(committed).toHaveLength(1);
  expect(selected).toEqual([{ kind: "node", comp: "main", node: "glass" }]);
});
