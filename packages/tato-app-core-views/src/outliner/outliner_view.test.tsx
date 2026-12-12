import type { TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { aGraphLink, aGraphNode, aGraphPort, aStreamGraph } from "@tatolab/tato-app-view-sdk/stream_graph_builders";
import type { JsonValue, ListedStream, StreamGraph, StreamGraphNode, StreamGraphReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { OutlinerView } from "./outliner_view";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const PROJECT_FOLDER = "/w/room";
const STREAM = "main-id";
const mountedRoots: Root[] = [];

afterEach(() => {
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const LISTED: ListedStream = {
  stream: STREAM, project_id: STREAM,
  display_name: "main",
  location: { project_directory: PROJECT_FOLDER, project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", stream_asset: "comps/main.comp.json" },
  state: "running",
  node_count: 1,
  failed_because: null,
  capture_devices_whose_access_was_never_asked_for: [],
  time_held: false,
  condition: null,
  action: null,
  step: null,
};

const ROOM_PRIMS: StreamGraphNode["components"]["contents"] = [
  { path: "/World", kind: "Xform", properties: {} },
  { path: "/World/Lamp", kind: "Xform", properties: {} },
  { path: "/World/Lamp/Bulb", kind: "Sphere", properties: {} },
];

function theGraph({ withALampModel = false } = {}): StreamGraph {
  const room = aGraphNode("Room", { id: "room-id", type: "tatolab.scene:Scene", kind: "process", studio: { contract: 1, group: null }, outputs: [aGraphPort("stage")] });
  const roomWithItsPrims = { ...room, components: { ...room.components, contents: ROOM_PRIMS } };
  if (!withALampModel) return aStreamGraph([roomWithItsPrims], [], { asset: STREAM });
  const lamp = aGraphNode("lamp", { id: "lamp-id", type: "tatolab.scene.model:Model", inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: "/World/Lamp" })], outputs: [aGraphPort("stage")] });
  return aStreamGraph([roomWithItsPrims, lamp], [aGraphLink("room-lamp", ["Room", "stage"], ["lamp", "scene"])], { asset: STREAM });
}

/** The Outliner mounted on a connection the test drives: its selection and graph, and the settings it remembers. */
function theOutlinerMounted({ areTheSettingsReadAtOnce = true, withALampModel = false } = {}) {
  const remembered: JsonValue[] = [];
  let showTheSettings: (settings: ViewSettings) => void = () => undefined;
  let showTheSelection: (selection: StudioSelection) => void = () => undefined;
  let showTheGraph: (reading: StreamGraphReading) => void = () => undefined;
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: PROJECT_FOLDER, project: "p-uuid", name: "room" }, imports: [], imports_not_listed_because: null } }), () => undefined),
    watchListedStreams: (listener: (reading: unknown) => void) => (listener({ kind: "listed", streams: [LISTED] }), () => undefined),
    watchActiveStreamTab: (listener: (tab: unknown) => void) => (listener({ stream: STREAM, project_name: "room", display_name: "main" }), () => undefined),
    watchStreamGraph: (_stream: string, listener: (reading: StreamGraphReading) => void) => {
      showTheGraph = listener;
      listener({ kind: "read", graph: theGraph({ withALampModel }) });
      return () => undefined;
    },
    watchSelection: (listener: (selection: StudioSelection) => void) => {
      showTheSelection = listener;
      listener({ kind: "nothing" });
      return () => undefined;
    },
    watchSettings: (listener: (settings: ViewSettings) => void) => {
      showTheSettings = listener;
      if (areTheSettingsReadAtOnce) listener({});
      return () => undefined;
    },
    rememberSettings: (settings: JsonValue) => {
      remembered.push(settings);
      return Promise.resolve({ kind: "done" });
    },
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), {
    get: (_target, property: string): unknown => Reflect.get(methods, property) ?? (property.startsWith("watch") ? () => () => undefined : undefined),
  });
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = createRoot(holder);
  act(() => root.render(<OutlinerView connection={connection} />));
  mountedRoots.push(root);
  const row = (rowId: string) => document.querySelector<HTMLElement>(`[data-tree-row-id="${CSS.escape(rowId)}"]`);
  return {
    remembered,
    row,
    showTheSelection: (selection: StudioSelection) => act(() => showTheSelection(selection)),
    search: (words: string) =>
      act(() => {
        const field = document.querySelector<HTMLInputElement>("input[aria-label='Search the outliner']");
        if (field === null) throw new Error("no search field");
        Reflect.get(Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ?? {}, "set")?.call(field, words);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }),
    showTheSettings: (settings: ViewSettings) => act(() => showTheSettings(settings)),
    showTheGraph: () => act(() => showTheGraph({ kind: "read", graph: theGraph({ withALampModel }) })),
    toggle: (rowId: string) => act(() => row(rowId)?.querySelector<HTMLElement>("[data-tree-row-toggle]")?.click()),
  };
}

test("opens the rows above a prim selected elsewhere, as by a pick in a Scene view, once, so the person may close them again", () => {
  const outliner = theOutlinerMounted();
  const bulb = "contents:main-id/Room/World/Lamp/Bulb";
  expect(outliner.row("node:main-id/Room")?.getAttribute("aria-expanded")).toBe("false");
  expect(outliner.row(bulb)).toBeNull();

  outliner.showTheSelection({ kind: "node_contents_row", stream: STREAM, node: "Room", path: "/World/Lamp/Bulb" });
  expect(outliner.row(bulb)?.getAttribute("aria-selected")).toBe("true");
  expect(outliner.remembered).toEqual([{ row_expansion: { "node:main-id/Room": true, "contents:main-id/Room/World": true, "contents:main-id/Room/World/Lamp": true } }]);

  outliner.toggle("node:main-id/Room");
  outliner.showTheGraph();
  expect(outliner.row("node:main-id/Room")?.getAttribute("aria-expanded")).toBe("false");
  expect(outliner.remembered).toHaveLength(2);

  // Picked again after nothing was selected, as a click on empty space in the Scene view leaves it, the row shows again.
  outliner.showTheSelection({ kind: "nothing" });
  outliner.showTheSelection({ kind: "node_contents_row", stream: STREAM, node: "Room", path: "/World/Lamp/Bulb" });
  expect(outliner.row("node:main-id/Room")?.getAttribute("aria-expanded")).toBe("true");
  expect(outliner.row(bulb)?.getAttribute("aria-selected")).toBe("true");
});

test("waits for the area's settings before opening the rows above a row selected elsewhere, so the rows kept open stay open", () => {
  const outliner = theOutlinerMounted({ areTheSettingsReadAtOnce: false });
  outliner.showTheSelection({ kind: "node_contents_row", stream: STREAM, node: "Room", path: "/World/Lamp/Bulb" });
  expect(outliner.remembered).toEqual([]);
  outliner.showTheSettings({ row_expansion: { "group:main-id/kept": true, "node:main-id/Room": true } });
  expect(outliner.remembered).toEqual([{ row_expansion: { "group:main-id/kept": true, "node:main-id/Room": true, "contents:main-id/Room/World": true, "contents:main-id/Room/World/Lamp": true } }]);
});

test("opens nothing for a row selected while a search shows every row it keeps, even once the search is cleared", () => {
  const outliner = theOutlinerMounted();
  outliner.search("lamp");
  outliner.showTheSelection({ kind: "node_contents_row", stream: STREAM, node: "Room", path: "/World/Lamp/Bulb" });
  outliner.search("");
  expect(outliner.remembered).toEqual([]);
  expect(outliner.row("node:main-id/Room")?.getAttribute("aria-expanded")).toBe("false");
});

test("marks a prim a Model node drives with a link, and says under the tree what the link marks", () => {
  const outliner = theOutlinerMounted({ withALampModel: true });
  outliner.toggle("node:main-id/Room");
  outliner.toggle("contents:main-id/Room/World");
  expect(outliner.row("contents:main-id/Room/World/Lamp")?.querySelector("[data-tree-row-driven]")?.getAttribute("aria-label")).toBe("Driven by the Model node lamp");
  expect(outliner.row("contents:main-id/Room/World")?.querySelector("[data-tree-row-driven]")).toBeNull();
  expect(document.querySelector("[data-outliner-driven-key]")?.textContent).toBe("marks an object a Model node is driving.");
});

test("says nothing of links while no Model drives a prim shown", () => {
  const outliner = theOutlinerMounted();
  outliner.toggle("node:main-id/Room");
  outliner.toggle("contents:main-id/Room/World");
  expect(document.querySelector("[data-tree-row-driven]")).toBeNull();
  expect(document.querySelector("[data-outliner-driven-key]")).toBeNull();
});

test("a prim's row drags its object, to make a Model node for it on the canvas; a node's row drags nothing", () => {
  const outliner = theOutlinerMounted();
  outliner.toggle("node:main-id/Room");
  outliner.toggle("contents:main-id/Room/World");
  const lamp = outliner.row("contents:main-id/Room/World/Lamp");
  expect(lamp?.getAttribute("draggable")).toBe("true");
  expect(outliner.row("node:main-id/Room")?.getAttribute("draggable")).toBeNull();
  const dragged = new DataTransfer();
  const dragStart = new Event("dragstart", { bubbles: true });
  Object.defineProperty(dragStart, "dataTransfer", { value: dragged });
  act(() => lamp?.dispatchEvent(dragStart));
  expect(JSON.parse(dragged.getData("application/x-tatolab-scene-object"))).toEqual({ stream: STREAM, node: "Room", path: "/World/Lamp", name: "Lamp" });
});
