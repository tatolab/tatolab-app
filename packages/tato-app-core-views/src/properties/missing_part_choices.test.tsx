import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { ProjectAssetsReading, CompGraph, CompGraphReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { PropertiesView } from "./properties_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const STREAM = "glasses-main";
const GLASSES_ASSET = "glasses-asset";
const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function theGraph(): CompGraph {
  const glasses = aGraphNode("glasses", { id: "glasses-id", type: "tatolab.scene:Scene", inputs: [aGraphPort("scene", { value: { asset: GLASSES_ASSET } })], outputs: [aGraphPort("stage")] });
  const lens = aGraphNode("lens", { id: "lens-id", type: "tatolab.scene.model:Model", inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: "/World/Face/Lens" })], outputs: [aGraphPort("stage")] });
  const contents = [
    { path: "/World", kind: "Xform", properties: {} },
    { path: "/World/Face", kind: "Xform", properties: {} },
    { path: "/World/Face/Lens_L", kind: "Mesh", properties: {} },
    { path: "/World/Face/Lens_R", kind: "Mesh", properties: {} },
  ];
  return aCompGraph(
    [
      { ...glasses, components: { ...glasses.components, state: "Running", contents } },
      { ...lens, components: { ...lens.components, state: "Running", not_ready_because: "Model passes the scene on unchanged: /World/Face/Lens is not in glasses.usdz." } },
    ],
    [aGraphLink("glasses-lens", ["glasses", "stage"], ["lens", "scene"])],
    { project_id: STREAM, asset: "comp-asset" },
  );
}

/** The Properties view mounted with the Model `lens` selected, the selection it can be moved to, the selections it asks for, and the operations it commits. */
function thePropertiesOfTheModel() {
  const selected: StudioSelection[] = [];
  const committed: unknown[] = [];
  const selectionListeners = new Set<(selection: StudioSelection) => void>();
  const assets: ProjectAssetsReading = {
    kind: "listed",
    listing: { project_directory: "/w/glasses", project: "p-uuid", project_name: "glasses", assets: [{ asset: GLASSES_ASSET, kind: "scene", path: "assets/glasses.usdz", content_sha256: "", content_byte_len: 1, import_settings: {}, preview: null, media_its_bytes_hold: null }] },
  };
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    listColorSpacesInTheProject: () => Promise.resolve({ kind: "not_listed", because: "no project in this test" }),
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/w/glasses", project: "p-uuid", name: "glasses" }, imports: [], imports_not_listed_because: null } }), () => undefined),
    watchActiveCompTab: (listener: (tab: unknown) => void) => (listener({ comp: STREAM, project_name: "glasses", display_name: "main" }), () => undefined),
    watchCompGraph: (_comp: string, listener: (reading: CompGraphReading) => void) => (listener({ kind: "read", graph: theGraph() }), () => undefined),
    watchProjectAssets: (_folder: string, listener: (reading: ProjectAssetsReading) => void) => (listener(assets), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => {
      selectionListeners.add(listener);
      listener({ kind: "node", comp: STREAM, node: "lens" });
      return () => selectionListeners.delete(listener);
    },
    select: (selection: StudioSelection) => {
      selected.push(selection);
      return Promise.resolve({ kind: "done" });
    },
    listExternalControlsInTheProject: async () => ({ kind: "not_listed", because: "No runtime answers." }),
    transactInTheProject: (_folder: string, operations: unknown[]) => {
      committed.push(...operations);
      return Promise.resolve({ kind: "applied", transaction: { history_position: 1 } });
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
  const selectInTheStudio = (selection: StudioSelection) => act(() => selectionListeners.forEach((listener) => listener(selection)));
  return { selected, committed, selectInTheStudio };
}

const PART_SET_TO = (path: string) => expect.objectContaining({ operation: "set_node_input_value", comp: "comp-asset", node: "lens-id", input: "part", value: path });

test("a Model whose part is missing names it and its file, and a button per object in its place sets the part to it", async () => {
  const properties = thePropertiesOfTheModel();
  const missing = document.querySelector("[data-properties-missing-part]");
  expect(missing?.textContent).toContain("Lens not found in glasses.usdz");
  expect([...document.querySelectorAll("[data-properties-use-object]")].map((button) => button.textContent)).toEqual(["Use Lens_L", "Use Lens_R"]);
  expect(document.querySelector("[data-properties-pick-in-the-scene-view]")?.textContent).toBe("Pick in Scene view");

  await act(async () => document.querySelector<HTMLButtonElement>('[data-properties-use-object="/World/Face/Lens_R"]')?.click());
  expect(properties.committed).toEqual([PART_SET_TO("/World/Face/Lens_R")]);
});

test("Pick in Scene view takes the next prim of the scene selected as the part, and selects the Model again", async () => {
  const properties = thePropertiesOfTheModel();
  act(() => document.querySelector<HTMLButtonElement>("[data-properties-pick-in-the-scene-view]")?.click());
  expect(document.querySelector("[data-properties-pick-in-the-scene-view]")?.getAttribute("data-properties-pick-in-the-scene-view")).toBe("picking");

  await act(async () => properties.selectInTheStudio({ kind: "node_contents_row", comp: STREAM, node: "glasses", path: "/World/Face/Lens_L" }));
  expect(properties.committed).toEqual([PART_SET_TO("/World/Face/Lens_L")]);
  expect(properties.selected).toEqual([{ kind: "node", comp: STREAM, node: "lens" }]);
});

test("a pick awaited lets go when something else is selected, and commits nothing", async () => {
  const properties = thePropertiesOfTheModel();
  act(() => document.querySelector<HTMLButtonElement>("[data-properties-pick-in-the-scene-view]")?.click());
  await act(async () => properties.selectInTheStudio({ kind: "node", comp: STREAM, node: "glasses" }));
  await act(async () => properties.selectInTheStudio({ kind: "node_contents_row", comp: STREAM, node: "glasses", path: "/World/Face/Lens_L" }));
  expect(properties.committed).toEqual([]);
});
