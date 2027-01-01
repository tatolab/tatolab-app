import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, CompGraphAction, CompGraphNode, CompGraphReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { PropertiesView } from "./properties_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const STREAM = "glasses-main";
const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function theGraph(): CompGraph {
  const glasses = aGraphNode("glasses", { id: "glasses-id", type: "tatolab.scene:Scene", outputs: [aGraphPort("stage")] });
  const lens = aGraphNode("lens", { id: "lens-id", type: "tatolab.scene.model:Model", inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: "/World/Face/Lens" })], outputs: [aGraphPort("stage")] });
  const contents: CompGraphNode["components"]["contents"] = [
    { path: "/World/Face", kind: "Xform", properties: {} },
    { path: "/World/Face/Lens", kind: "Mesh", properties: {}, also_shows: "/World/Looks/Glass" },
    { path: "/World/Looks/Glass", kind: "Material", properties: { "surface:coat": 0.5, "dirt:file": { texture: "dirt.png" } }, described: { "surface:coat": { label: "Coat", kind: "number", group: "Coat", default: 0 }, "dirt:file": { label: "Dirt", kind: "image", group: "dirt", default: null } } },
  ];
  return aCompGraph([{ ...glasses, components: { ...glasses.components, contents } }, lens], [aGraphLink("glasses-lens", ["glasses", "stage"], ["lens", "scene"])], { project_id: STREAM, asset: "comp-asset" });
}

/** The graph with a node drawing the scene, a camera, and the picture `isWired` says it sends into the glass's image. */
function theGraphDrawn(isWired: boolean): CompGraph {
  const graph = theGraph();
  const pin = (name: string, value?: string) => aGraphPort(`material_pictures.0.${name}`, { pin_group_slot: { group: "material_pictures", slot: 0, pin: name }, ...(value === undefined ? {} : { value }) });
  const element = isWired ? [pin("picture"), pin("material", "/World/Looks/Glass"), pin("input", "dirt:file")] : [];
  const render = aGraphNode("render", { id: "render-id", inputs: [aGraphPort("scene"), aGraphPort("material_pictures", { counts_the_pin_group: "material_pictures" }), ...element] });
  const camera = aGraphNode("camera", { id: "camera-id", outputs: [aGraphPort("video", { pin_type: { type: "texture" }, flow: "stream" })] });
  const drawn = aGraphLink("lens-render", ["lens", "stage"], ["render", "scene"]);
  return { ...graph, nodes: [...graph.nodes, render, camera], links: [...graph.links, drawn, ...(isWired ? [aGraphLink("camera-dirt", ["camera", "video"], ["render", "material_pictures.0.picture"])] : [])] };
}

/** The Properties view mounted with the prim at `path` of the Scene node selected, and the selections and edits it asks for. */
function thePropertiesOfThePrim(path: string, graph: CompGraph = theGraph()) {
  const selected: StudioSelection[] = [];
  const edits: (readonly CompGraphAction[])[] = [];
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    listColorSpacesInTheProject: () => Promise.resolve({ kind: "not_listed", because: "no project in this test" }),
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/w/glasses", project: "p-uuid", name: "glasses" }, imports: [], imports_not_listed_because: null } }), () => undefined),
    watchActiveCompTab: (listener: (tab: unknown) => void) => (listener({ comp: STREAM, project_name: "glasses", display_name: "main" }), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener({ kind: "read", graph }), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => (listener({ kind: "node_contents_row", comp: STREAM, node: "glasses", path }), () => undefined),
    select: (selection: StudioSelection) => {
      selected.push(selection);
      return Promise.resolve({ kind: "done" });
    },
    listExternalControlsInTheProject: async () => ({ kind: "not_listed", because: "No runtime answers." }),
    transactInTheProject: (_folder: string, operations: readonly CompGraphAction[]) => {
      edits.push(operations);
      return Promise.resolve({ kind: "applied" });
    },
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), {
    get: (_target, property: string): unknown => Reflect.get(methods, property) ?? (property.startsWith("watch") ? () => () => undefined : undefined),
  });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  act(() => root.render(<PropertiesView connection={connection} />));
  mountedRoots.push(root);
  return { selected, edits };
}

test("a prim a Model drives says which node drives it, and its name selects that node", () => {
  const properties = thePropertiesOfThePrim("/World/Face/Lens");
  const line = document.querySelector("[data-properties-prim-driven-by-a-model]");
  expect(line?.getAttribute("data-properties-prim-driven-by-a-model")).toBe("lens");
  expect(line?.textContent).toBe("This object is driven by the node lens (Model, a part of glasses).");
  act(() => document.querySelector<HTMLButtonElement>("[data-properties-prim-driving-model-jump]")?.click());
  expect(properties.selected).toEqual([{ kind: "node", comp: STREAM, node: "lens" }]);
});

test("a prim no Model drives says nothing of one", () => {
  thePropertiesOfThePrim("/World/Face");
  expect(document.querySelector("[data-properties-of-prim]")).not.toBeNull();
  expect(document.querySelector("[data-properties-prim-driven-by-a-model]")).toBeNull();
});

test("a prim lists the inputs of the material it is drawn with by group, and the material's name selects it", () => {
  const properties = thePropertiesOfThePrim("/World/Face/Lens");
  expect(document.querySelector("[data-properties-prim-listed-with]")?.textContent).toBe("Drawn with Glass. An edit of it shows on every object drawn with it.");
  expect(document.querySelector("[data-properties-section='group:Coat'] [data-properties-port='surface:coat'] [data-properties-port-name]")?.textContent).toBe("Coat");
  act(() => document.querySelector<HTMLButtonElement>("[data-properties-prim-listed-with-jump]")?.click());
  expect(properties.selected).toEqual([{ kind: "node_contents_row", comp: STREAM, node: "glasses", path: "/World/Looks/Glass" }]);
});

test("an image of the material has a menu that wires a picture of the comp into it, where a node draws the scene with pictures", async () => {
  const properties = thePropertiesOfThePrim("/World/Face/Lens", theGraphDrawn(false));
  expect([...document.querySelectorAll("[data-properties-wire-a-picture]")].map((menu) => menu.getAttribute("aria-label"))).toEqual(["Wire a picture into Dirt"]);
  await act(async () => document.querySelector<HTMLButtonElement>("[data-properties-wire-a-picture]")?.click());
  const choice = document.querySelector<HTMLElement>("[data-properties-picture-output='camera.video']");
  expect(choice?.textContent).toBe("camera › video");
  await act(async () => choice?.click());
  expect(properties.edits.map((edit) => edit.map(({ operation }) => operation))).toEqual([["edit_pin_group", "set_node_input_value", "set_node_input_value", "connect"]]);
});

test("an image a picture drives says which output drives it, and disconnecting takes its element out", async () => {
  const properties = thePropertiesOfThePrim("/World/Face/Lens", theGraphDrawn(true));
  const row = document.querySelector("[data-properties-port='dirt:file']");
  expect(row?.querySelector("[data-properties-driven-by-a-picture]")?.textContent).toBe("Driven by camera › video");
  expect(row?.querySelector("[data-properties-wire-a-picture]")).toBeNull();
  await act(async () => row?.querySelector("[data-property-port-linked-mark]")?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })));
  await act(async () => document.querySelector<HTMLElement>("[data-property-port-linked-end-disconnect]")?.click());
  expect(properties.edits).toEqual([[{ operation: "edit_pin_group", comp: "comp-asset", node: "render-id", group: "material_pictures", edit: { kind: "remove", element: 0 } }]]);
});

test("no input offers a picture where no node drawing the scene takes any", () => {
  thePropertiesOfThePrim("/World/Face/Lens");
  expect(document.querySelector("[data-properties-wire-a-picture]")).toBeNull();
});
