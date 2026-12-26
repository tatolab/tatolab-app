import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, CompGraphNode, CompGraphReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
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
    { path: "/World/Looks/Glass", kind: "Material", properties: { "surface:coat": 0.5 }, described: { "surface:coat": { label: "Coat", kind: "number", group: "Coat", default: 0 } } },
  ];
  return aCompGraph([{ ...glasses, components: { ...glasses.components, contents } }, lens], [aGraphLink("glasses-lens", ["glasses", "stage"], ["lens", "scene"])], { project_id: STREAM, asset: "comp-asset" });
}

/** The Properties view mounted with the prim at `path` of the Scene node selected, and the selections it asks for. */
function thePropertiesOfThePrim(path: string) {
  const selected: StudioSelection[] = [];
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/w/glasses", project: "p-uuid", name: "glasses" }, imports: [], imports_not_listed_because: null } }), () => undefined),
    watchActiveCompTab: (listener: (tab: unknown) => void) => (listener({ comp: STREAM, project_name: "glasses", display_name: "main" }), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener({ kind: "read", graph: theGraph() }), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => (listener({ kind: "node_contents_row", comp: STREAM, node: "glasses", path }), () => undefined),
    select: (selection: StudioSelection) => {
      selected.push(selection);
      return Promise.resolve({ kind: "done" });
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
  return { selected };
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
