import type { TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import { aGraphLink, aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { CompGraph, CompGraphAction, CompGraphReading, CompInputValuesReading, PendingChange, ProjectBeforeAChangeReading, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CameraSeen, LightSeen, PickReported, PrimShown } from "./editor_view_report";
import { anEditorViewFrom } from "./editor_view_test_support";
import { WHEEL_ENDS_AFTER_MS } from "./camera_looked_through";
import { FIRST_ORBIT_CAMERA, orbitCameraTransform } from "./orbit_camera";
import { SceneView } from "./scene_view";
import { HELD_AFTER_THE_COMMIT_MS } from "../properties/prim_property_value_source";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

const PROJECT_FOLDER = "/projects/room";
const COMP_ASSET = "comps/main.comp.json";
const SURFACE = { left: 0, top: 0, width: 400, height: 300 };
/** What each resize observer mounted calls once its element changes size. */
const sizesMeasuredAgain: (() => void)[] = [];
const mountedRoots: Root[] = [];

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(measureAgain: () => void) {
        sizesMeasuredAgain.push(measureAgain);
      }
      observe(): void {}
      disconnect(): void {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ ...SURFACE, x: 0, y: 0, right: SURFACE.width, bottom: SURFACE.height, toJSON: () => SURFACE });
  Reflect.set(Element.prototype, "setPointerCapture", () => undefined);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => new Proxy(Object.create(null), { get: () => () => undefined }));
});

afterEach(() => {
  sizesMeasuredAgain.length = 0;
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const CUBE_SHOWN: PrimShown = { path: "/World/Cube", pivot: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };

function theGraph(reports: { picked?: PickReported; shown?: PrimShown; cubeTranslate?: number[]; withALogoModel?: boolean; withASecondRenderer?: boolean; withACubeModel?: boolean; drivingALidGoneFromTheFile?: boolean; lights?: readonly LightSeen[]; isTheKeyWired?: boolean; cameras?: readonly CameraSeen[]; isTheShotWired?: boolean } = {}): CompGraph {
  const { picked, shown, cubeTranslate = [0, 0, 0], withALogoModel = false, withASecondRenderer = false, withACubeModel = false, drivingALidGoneFromTheFile = false, lights, isTheKeyWired = false, cameras, isTheShotWired = false } = reports;
  const reported = anEditorViewFrom({ target: [0, 0, 0], distance: 10, turn_degrees: 0, tilt_degrees: 0 }, SURFACE.width, SURFACE.height, 90);
  const nodes = [
    ...(lights === undefined ? [] : [{ path: "/AddedLights/Key", node_id: "key-id", is_its: "light" }]),
    ...(cameras === undefined ? [] : [{ path: "/AddedCameras/Shot", node_id: "shot-id", is_its: "camera" }]),
    ...(withALogoModel ? [{ path: "/Added/Logo", node_id: "logo-id", is_its: "object" }] : []),
    ...(withACubeModel && !drivingALidGoneFromTheFile ? [{ path: "/World/Cube", node_id: "cube-id", is_its: "part" }] : []),
  ];
  const editorViewRow = {
    path: "/EditorView",
    kind: "EditorView",
    properties: { view: reported.view, projection: reported.projection, width: reported.width, height: reported.height, nodes, ...(lights === undefined ? {} : { lights }), ...(cameras === undefined ? {} : { cameras }), ...(picked === undefined ? {} : { picked }), ...(shown === undefined ? {} : { shown }) },
  };
  const sceneRows = [{ path: "/World/Cube", kind: "Mesh", properties: { translate: cubeTranslate, rotate: [0, 0, 0], scale: [1, 1, 1] } }, ...(lights === undefined ? [] : [{ path: "/World/Lamp/Bulb", kind: "SphereLight", properties: { translate: [0, 2, 0] } }]), ...(cameras === undefined ? [] : [{ path: "/World/Wide", kind: "Camera", properties: { translate: [0, 0, 6] } }])];
  const renderer = (name: string) =>
    aGraphNode(name, {
      id: `${name}-id`,
      inputs: [aGraphPort("scene"), aGraphPort("view_camera"), aGraphPort("view_width"), aGraphPort("view_height"), aGraphPort("pick_at"), aGraphPort("view_copy"), ...(cameras === undefined ? [] : [aGraphPort("camera"), aGraphPort("view_field_of_view")])],
      outputs: [aGraphPort("editor_view")],
      components: { state: "Running", contents: [editorViewRow] },
    });
  const logo = aGraphNode("Logo", { id: "logo-id", inputs: [aGraphPort("scene"), aGraphPort("shape", { value: { asset: "logo.glb" } }), aGraphPort("part", { value: "" })], outputs: [aGraphPort("stage")], components: { state: "Running" } });
  const cube = aGraphNode("cube", { id: "cube-id", inputs: [aGraphPort("scene"), aGraphPort("shape"), aGraphPort("part", { value: drivingALidGoneFromTheFile ? "/World/Lid" : "/World/Cube" })], outputs: [aGraphPort("stage")], components: { state: "Running", not_ready_because: drivingALidGoneFromTheFile ? "Model passes the scene on unchanged: /World/Lid is not in the scene." : null } });
  const key = aGraphNode("Key", { id: "key-id", inputs: [aGraphPort("scene"), aGraphPort("place_at")], outputs: [aGraphPort("stage")], components: { state: "Running" } });
  const shot = aGraphNode("Shot", { id: "shot-id", inputs: [aGraphPort("scene"), aGraphPort("place_at")], outputs: [aGraphPort("stage")], components: { state: "Running" } });
  const throughTheShot = [aGraphLink("room-shot", ["room", "stage"], ["Shot", "scene"]), aGraphLink("shot-draw", ["Shot", "stage"], ["draw", "scene"]), ...(isTheShotWired ? [aGraphLink("beat-shot", ["beat", "place"], ["Shot", "place_at"])] : [])];
  const beat = aGraphNode("beat", { id: "beat-id", outputs: [aGraphPort("place")], components: { state: "Running" } });
  const throughTheKey = [aGraphLink("room-key", ["room", "stage"], ["Key", "scene"]), aGraphLink("key-draw", ["Key", "stage"], ["draw", "scene"]), ...(isTheKeyWired ? [aGraphLink("beat-key", ["beat", "place"], ["Key", "place_at"])] : [])];
  const throughTheCube = [aGraphLink("room-cube", ["room", "stage"], ["cube", "scene"]), aGraphLink("cube-draw", ["cube", "stage"], ["draw", "scene"])];
  const intoTheRenderer = cameras !== undefined ? throughTheShot : lights !== undefined ? throughTheKey : withACubeModel ? throughTheCube : withALogoModel ? [aGraphLink("room-logo", ["room", "stage"], ["Logo", "scene"]), aGraphLink("logo-draw", ["Logo", "stage"], ["draw", "scene"])] : [aGraphLink("stage-in", ["room", "stage"], ["draw", "scene"])];
  return aCompGraph(
    [
      aGraphNode("room", { id: "room-id", outputs: [aGraphPort("stage")], components: { state: "Running", contents: sceneRows } }),
      ...(withALogoModel ? [logo] : []),
      ...(lights === undefined ? [] : [key, beat]),
      ...(cameras === undefined ? [] : [shot, beat]),
      ...(withACubeModel ? [cube] : []),
      renderer("draw"),
      ...(withASecondRenderer ? [renderer("draw two")] : []),
    ],
    [...intoTheRenderer, ...(withASecondRenderer ? [aGraphLink("stage-in-two", ["room", "stage"], ["draw two", "scene"])] : [])],
    { asset: COMP_ASSET },
  );
}

/** The Scene view mounted on a connection the test drives: the graph it reads, the selection, and what it sends. */
function theSceneViewMounted(graph: CompGraph, selection: StudioSelection = { kind: "nothing" }, { areCommitsHeld = false, pendingChanges = [], settings = null }: { areCommitsHeld?: boolean; pendingChanges?: readonly PendingChange[]; settings?: ViewSettings } = {}) {
  const commitsHeld: (() => void)[] = [];
  const transactions: { operations: readonly CompGraphAction[]; mode: string; ends_with_the_view: boolean }[] = [];
  const selected: StudioSelection[] = [];
  let showTheGraph: (reading: CompGraphReading) => void = () => undefined;
  let showTheSelection: (selection: StudioSelection) => void = () => undefined;
  let showTheInputValues: (reading: CompInputValuesReading) => void = () => undefined;
  let showTheTransactions: (changes: readonly PendingChange[]) => void = () => undefined;
  let showTheProjectBefore: (reading: ProjectBeforeAChangeReading) => void = () => undefined;
  const beforeWatched: string[] = [];
  const portViewerTargets: unknown[] = [];
  const settingsRemembered: unknown[] = [];
  const portViewerOpenings: ((event: { kind: "ended"; because: string; recovery: "shows_once_the_node_runs" }) => void)[] = [];
  const methods: Partial<Record<keyof TatoAppViewConnection, unknown>> = {
    watchActiveCompTab: (listener: (tab: unknown) => void) => (listener({ comp: "main", project_name: "room", display_name: "Main" }), () => undefined),
    watchOpenProject: (listener: (reading: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: PROJECT_FOLDER } } }), () => undefined),
    watchProjectTransactions: (_folder: string, listener: (reading: unknown) => void) => {
      showTheTransactions = (changes) => listener({ kind: "read", project_transactions: { pending_changes: changes } });
      showTheTransactions(pendingChanges);
      return () => undefined;
    },
    watchTheProjectBeforeAChange: (_folder: string, change: string, listener: (reading: ProjectBeforeAChangeReading) => void) => {
      beforeWatched.push(`watch ${change}`);
      showTheProjectBefore = listener;
      return () => void beforeWatched.push(`stop ${change}`);
    },
    watchCompGraph: (comp: string, listener: (reading: CompGraphReading) => void) => {
      if (comp === "main-before") {
        listener({ kind: "read", graph: { ...graph, asset: "main-before" } });
        return () => undefined;
      }
      showTheGraph = listener;
      listener({ kind: "read", graph });
      return () => undefined;
    },
    watchSelection: (listener: (selection: StudioSelection) => void) => {
      showTheSelection = listener;
      listener(selection);
      return () => undefined;
    },
    transactInTheProject: (_folder: string, operations: readonly CompGraphAction[], sending: { mode: string; endsWithTheView?: boolean }) => {
      transactions.push({ operations, mode: sending.mode, ends_with_the_view: sending.endsWithTheView ?? false });
      const applied = { kind: "applied", transaction: {} };
      if (areCommitsHeld && sending.mode === "commit") return new Promise((resolve) => commitsHeld.push(() => resolve(applied)));
      return Promise.resolve(applied);
    },
    watchPortViewer: (target: unknown, onEvent: (event: { kind: "ended"; because: string; recovery: "shows_once_the_node_runs" }) => void) => {
      portViewerTargets.push(target);
      portViewerOpenings.push(onEvent);
      return () => undefined;
    },
    watchCompInputValues: (_comp: string, listener: (reading: CompInputValuesReading) => void) => {
      showTheInputValues = listener;
      return () => (showTheInputValues = () => undefined);
    },
    watchSettings: (listener: (settings: ViewSettings) => void) => (listener(settings), () => undefined),
    rememberSettings: (next: ViewSettings) => {
      settingsRemembered.push(next);
      return Promise.resolve({ kind: "done" });
    },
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
  act(() => root.render(<SceneView connection={connection} />));
  mountedRoots.push(root);
  const surface = () => document.querySelector<HTMLElement>("[data-scene-surface]");
  const pointer = (target: Element | null, type: string, x: number, y: number) =>
    act(async () => {
      target?.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 }));
      await Promise.resolve();
    });
  return {
    transactions,
    applyTheCommits: () => act(async () => (commitsHeld.splice(0).forEach((apply) => apply()), await Promise.resolve())),
    selected,
    surface,
    pointer,
    showTheGraph: (next: CompGraph) => act(() => showTheGraph({ kind: "read", graph: next })),
    showTheSelection: (next: StudioSelection) => act(() => showTheSelection(next)),
    portViewerOpenings,
    portViewerTargets,
    settingsRemembered,
    beforeWatched,
    showTheTransactions: (changes: readonly PendingChange[]) => act(() => showTheTransactions(changes)),
    showTheProjectBefore: (reading: ProjectBeforeAChangeReading) => act(() => showTheProjectBefore(reading)),
    choose: (which: "before" | "after") => act(() => document.querySelector<HTMLElement>(`[data-scene-before-or-after="${which}"]`)?.click()),
    showTheInputValues: (next: CompInputValuesReading) => act(async () => (showTheInputValues(next), await Promise.resolve())),
    press: (key: string) => act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key }))),
    settle: () => act(async () => await Promise.resolve()),
    unmount: () => act(() => root.unmount()),
  };
}

const liveSets = (transactions: { operations: readonly CompGraphAction[]; mode: string }[]) =>
  transactions.filter((each) => each.mode === "live").flatMap((each) => each.operations.map((operation) => (operation.operation === "set_node_input_value" ? [operation.input, operation.value] : [])));

test("steers the Scene Render node's editor view live from its camera at the view's size, and lets go when closed", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  expect(liveSets(view.transactions)).toEqual([
    ["view_camera", orbitCameraTransform(FIRST_ORBIT_CAMERA)],
    ["view_width", 400],
    ["view_height", 300],
  ]);
  expect(view.transactions[0]?.operations[0]).toMatchObject({ comp: COMP_ASSET, node: "draw-id" });
  view.unmount();
  await view.settle();
  expect(liveSets(view.transactions).slice(3)).toEqual([
    ["view_camera", null],
    ["view_width", null],
    ["view_height", null],
  ]);
});

test("sends its camera and size again once a Scene view in another window lets go of them and they read their saved values", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  const sentFirst = liveSets(view.transactions);
  const savedAgain = (input: string) => ({ level: [], node_id: "draw-id", input, member: null, value_read: { value: null, comes_from: "saved" as const } });
  await view.showTheInputValues({ kind: "values", comp_asset: COMP_ASSET, values: ["view_camera", "view_width", "view_height"].map(savedAgain) });
  await view.settle();
  expect(liveSets(view.transactions)).toEqual([...sentFirst, ...sentFirst]);
});

test("says why its picture's port ended rather than showing the last picture as live", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  expect(view.portViewerOpenings).toHaveLength(1);
  act(() => view.portViewerOpenings[0]?.({ kind: "ended", because: "the node stopped writing", recovery: "shows_once_the_node_runs" }));
  expect(document.querySelector("[data-scene-waiting]")?.textContent).toContain("can't be read now");
  expect(view.portViewerOpenings).toHaveLength(1);
});

test("sends its editor view inputs live, to end with the view", async () => {
  const view = theSceneViewMounted(theGraph(), { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" });
  await view.settle();
  const live = view.transactions.filter((each) => each.mode === "live");
  expect(live.length).toBeGreaterThan(0);
  expect(live.every((each) => each.ends_with_the_view)).toBe(true);
});

test("picks the prim under a press and selects it in the Scene node once the node reports the pick", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  await view.pointer(view.surface(), "pointerdown", 120, 80);
  await view.pointer(view.surface(), "pointerup", 121, 81);
  expect(document.activeElement).toBe(view.surface());
  const [input, pick] = liveSets(view.transactions).at(-1) ?? [];
  expect(input).toBe("pick_at");
  expect(pick).toMatchObject({ x: 121, y: 81 });
  const request = typeof pick === "object" && pick !== null && "z" in pick && typeof pick.z === "number" ? pick.z : Number.NaN;
  // A pick reported under another number, as one an earlier view sent, selects nothing.
  view.showTheGraph(theGraph({ picked: { request: request - 1, path: "/World/Lamp" } }));
  expect(view.selected).toEqual([]);
  view.showTheGraph(theGraph({ picked: { request, path: "/World/Cube" } }));
  expect(view.selected).toEqual([{ kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" }]);
});

test("picks at the view's new size while the node still reports the one before a resize", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  const resized = { ...SURFACE, width: 800 };
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ ...resized, x: 0, y: 0, right: resized.width, bottom: resized.height, toJSON: () => resized });
  act(() => sizesMeasuredAgain.forEach((measureAgain) => measureAgain()));
  await view.settle();
  await view.pointer(view.surface(), "pointerdown", 700, 80);
  await view.pointer(view.surface(), "pointerup", 700, 80);
  await view.settle();
  const sent = Object.fromEntries(liveSets(view.transactions));
  expect(sent).toMatchObject({ view_width: 800, pick_at: { x: 700, y: 80 } });
});

test("orbits rather than picks when a press is dragged", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  await view.pointer(view.surface(), "pointerdown", 120, 80);
  await view.pointer(view.surface(), "pointermove", 160, 80);
  await view.pointer(view.surface(), "pointerup", 160, 80);
  await view.settle();
  const cameras = liveSets(view.transactions).filter(([input]) => input === "view_camera");
  expect(cameras.length).toBeGreaterThan(1);
  expect(liveSets(view.transactions).some(([input]) => input === "pick_at")).toBe(false);
});

test("moves the selected prim with the Move gizmo, sending the drag as one commit, and holds it where it was left until the nodes report it", async () => {
  const view = theSceneViewMounted(theGraph({ shown: CUBE_SHOWN }), { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" });
  await view.settle();
  expect(document.querySelector("[data-scene-gizmo]")).toBeNull();
  view.press("w");
  expect(document.querySelector("[data-scene-gizmo]")?.getAttribute("data-scene-gizmo")).toBe("move");
  // 10 units off with a 90° view over 300 pixels, one unit at the pivot is 15 pixels.
  await view.pointer(document.querySelector("[data-scene-gizmo-handle='X'] polyline"), "pointerdown", 260, 150);
  await view.pointer(view.surface(), "pointermove", 290, 150);
  await view.pointer(view.surface(), "pointerup", 290, 150);
  const commits = view.transactions.filter((each) => each.mode === "commit");
  expect(commits).toHaveLength(1);
  const edit = commits[0]?.operations[0];
  expect(edit).toMatchObject({
    operation: "edit_node_contents",
    comp: COMP_ASSET,
    node: "room-id",
    edit: { path: "/World/Cube", properties: { translate: [expect.closeTo(2, 6), expect.closeTo(0, 6), expect.closeTo(0, 6)] } },
  });
  const arrowEndX = () => Number(document.querySelector("[data-scene-gizmo-handle='X'] circle")?.getAttribute("cx"));
  // Released, the gizmo stays two units along X while the nodes still report the pose from before, then follows their report.
  view.showTheGraph(theGraph({ shown: CUBE_SHOWN }));
  expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
  view.showTheGraph(theGraph({ shown: { ...CUBE_SHOWN, pivot: [2, 0, 0] }, cubeTranslate: [2, 0, 0] }));
  expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
  view.showTheGraph(theGraph({ shown: { ...CUBE_SHOWN, pivot: [1, 0, 0] }, cubeTranslate: [1, 0, 0] }));
  expect(arrowEndX()).toBeCloseTo(200 + 15 + 90, 6);
});

test("holds a released drag for as long as its commit takes to apply, and only a moment after", async () => {
  vi.useFakeTimers();
  try {
    const view = theSceneViewMounted(theGraph({ shown: CUBE_SHOWN }), { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" }, { areCommitsHeld: true });
    await view.settle();
    view.press("w");
    await view.pointer(document.querySelector("[data-scene-gizmo-handle='X'] polyline"), "pointerdown", 260, 150);
    await view.pointer(view.surface(), "pointermove", 290, 150);
    await view.pointer(view.surface(), "pointerup", 290, 150);
    const arrowEndX = () => Number(document.querySelector("[data-scene-gizmo-handle='X'] circle")?.getAttribute("cx"));
    act(() => vi.advanceTimersByTime(HELD_AFTER_THE_COMMIT_MS * 3));
    expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
    await view.applyTheCommits();
    act(() => vi.advanceTimersByTime(HELD_AFTER_THE_COMMIT_MS - 1));
    expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
    act(() => vi.advanceTimersByTime(1));
    expect(arrowEndX()).toBeCloseTo(200 + 90, 6);
  } finally {
    vi.useRealTimers();
  }
});

const KEY_LIGHT: LightSeen = { path: "/AddedLights/Key", kind: "spot", pivot: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
const BULB: LightSeen = { path: "/World/Lamp/Bulb", kind: "sphere", pivot: [0, 2, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
const KEY_SELECTED: StudioSelection = { kind: "node", comp: "main", node: "Key" };
/** The Place at two units along X from the origin, turned nowhere. */
const TWO_UNITS_ALONG_X = [1, 0, 0, 2, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

test("draws a gizmo for each light, and a press on one selects its Light node, or its prim where the scene's file holds it", async () => {
  const view = theSceneViewMounted(theGraph({ lights: [KEY_LIGHT, BULB] }));
  await view.settle();
  const light = (path: string) => document.querySelector(`[data-scene-light="${path}"]`);
  expect([light(KEY_LIGHT.path), light(BULB.path)].map((each) => each?.getAttribute("data-scene-light-kind"))).toEqual(["spot", "sphere"]);
  // Only its lines take a press: what is seen between them stays pressable.
  expect([...(light(KEY_LIGHT.path)?.querySelectorAll("circle, polygon, polyline") ?? [])].map((each) => each.getAttribute("pointer-events")).filter((each) => each !== "none").every((each) => each === "stroke")).toBe(true);
  expect(light(KEY_LIGHT.path)?.querySelectorAll("[data-scene-gizmo-pressed-line]").length).toBeGreaterThan(0);
  await view.pointer(light(KEY_LIGHT.path), "pointerdown", 200, 150);
  await view.pointer(light(BULB.path), "pointerdown", 200, 120);
  expect(view.selected).toEqual([KEY_SELECTED, { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Lamp/Bulb" }]);
  view.showTheSelection(KEY_SELECTED);
  expect([...document.querySelectorAll("[data-scene-light-selected]")].map((each) => each.getAttribute("data-scene-light"))).toEqual([KEY_LIGHT.path]);
});

test("moves a Light node's light live through its Place at, and sends where the drag ends as one commit", async () => {
  const view = theSceneViewMounted(theGraph({ lights: [KEY_LIGHT] }), KEY_SELECTED);
  await view.settle();
  view.press("w");
  await view.pointer(document.querySelector("[data-scene-gizmo-handle='X'] polyline"), "pointerdown", 260, 150);
  await view.pointer(view.surface(), "pointermove", 275, 150);
  await view.pointer(view.surface(), "pointermove", 290, 150);
  await view.pointer(view.surface(), "pointerup", 290, 150);
  await view.settle();
  const placed = view.transactions.flatMap(({ operations, mode }) => operations.flatMap((each) => (each.operation === "set_node_input_value" && each.input === "place_at" ? [{ mode, node: each.node, value: each.value }] : [])));
  expect(placed.map(({ mode, node }) => [mode, node])).toEqual([["live", "key-id"], ["live", "key-id"], ["commit", "key-id"]]);
  expect(placed.at(-1)?.value).toEqual(TWO_UNITS_ALONG_X);
  const arrowEndX = () => Number(document.querySelector("[data-scene-gizmo-handle='X'] circle")?.getAttribute("cx"));
  expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
  // A report from partway through the drag doesn't move it back.
  view.showTheGraph(theGraph({ lights: [{ ...KEY_LIGHT, pivot: [1, 0, 0] }] }));
  expect(arrowEndX()).toBeCloseTo(200 + 30 + 90, 6);
  view.showTheGraph(theGraph({ lights: [{ ...KEY_LIGHT, pivot: [2, 0, 0] }] }));
  view.showTheGraph(theGraph({ lights: [KEY_LIGHT] }));
  expect(arrowEndX(), "once reported, an undo is followed").toBeCloseTo(200 + 90, 6);
});

test("moves a light of the scene's file as an edit of its prim, and puts it back where the drag began when the drag is taken away", async () => {
  const view = theSceneViewMounted(theGraph({ lights: [BULB] }), { kind: "node_contents_row", comp: "main", node: "room", path: BULB.path });
  await view.settle();
  view.press("w");
  await view.pointer(document.querySelector("[data-scene-gizmo-handle='X'] polyline"), "pointerdown", 260, 120);
  await view.pointer(view.surface(), "pointermove", 275, 120);
  await view.pointer(view.surface(), "pointercancel", 275, 120);
  await view.settle();
  const edits = view.transactions.flatMap(({ operations, mode }) => operations.flatMap((each) => (each.operation === "edit_node_contents" ? [{ mode, edit: each.edit }] : [])));
  expect(edits).toEqual([
    { mode: "live", edit: { path: BULB.path, properties: { translate: [expect.closeTo(1, 6), expect.closeTo(2, 6), expect.closeTo(0, 6)] } } },
    { mode: "live", edit: { path: BULB.path, properties: { translate: [0, 2, 0] } } },
  ]);
});

test("says what drives a light whose Place at is wired, with no gizmo to drag", async () => {
  const view = theSceneViewMounted(theGraph({ lights: [KEY_LIGHT], isTheKeyWired: true }), KEY_SELECTED);
  await view.settle();
  expect(document.querySelector("[data-scene-driven-by]")).toBeNull();
  view.press("w");
  expect(document.querySelector("[data-scene-driven-by]")?.textContent).toMatch(/^Driven by beat.* › place$/);
  expect(document.querySelector("svg:has([data-scene-lights]) ~ [data-scene-driven-by]"), "its words lie over the lights' lines").not.toBeNull();
  expect(document.querySelector("[data-scene-gizmo-handle]")).toBeNull();
});

test("asks the node to show the prim selected anywhere, and draws its gizmo once the node reports where it is", async () => {
  const view = theSceneViewMounted(theGraph(), { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Lamp" });
  await view.settle();
  view.press("e");
  view.showTheSelection({ kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" });
  await view.settle();
  expect(liveSets(view.transactions).filter(([input]) => input === "view_prim")).toEqual([["view_prim", "/World/Lamp"], ["view_prim", "/World/Cube"]]);
  expect(document.querySelector("[data-scene-gizmo]")).toBeNull();
  view.showTheGraph(theGraph({ shown: { ...CUBE_SHOWN, path: "/World/Lamp" } }));
  expect(document.querySelector("[data-scene-gizmo]")).toBeNull();
  view.showTheGraph(theGraph({ shown: CUBE_SHOWN }));
  expect(document.querySelector("[data-scene-gizmo]")?.getAttribute("data-scene-gizmo")).toBe("rotate");
});

test("says what to add while the comp has no node drawing an editor view", () => {
  theSceneViewMounted(aCompGraph([aGraphNode("room", { outputs: [aGraphPort("stage")] })], [], { asset: COMP_ASSET }));
  expect(document.querySelector("[data-scene-state]")?.getAttribute("data-scene-state")).toBe("no_editor_view");
});

test("an instance selected elsewhere is the copy the node picks, until another node is selected", async () => {
  const view = theSceneViewMounted(theGraph({ withALogoModel: true }));
  await view.settle();
  const copiesAsked = () => liveSets(view.transactions).filter(([input]) => input === "view_copy").map(([, copy]) => copy);
  view.showTheSelection({ kind: "node", comp: "main", node: "Logo" });
  await view.settle();
  expect(copiesAsked()).toEqual([]);
  view.showTheSelection({ kind: "node", comp: "main", node: "Logo", instance: 3 });
  await view.settle();
  view.showTheSelection({ kind: "node", comp: "main", node: "Logo" });
  await view.settle();
  expect(copiesAsked()).toEqual([3, null]);
});

test("a press on an object a Model added selects the Model, and the Model selected anywhere is the prim the node shows", async () => {
  const view = theSceneViewMounted(theGraph({ withALogoModel: true }));
  await view.settle();
  await view.pointer(view.surface(), "pointerdown", 120, 80);
  await view.pointer(view.surface(), "pointerup", 120, 80);
  const pick = liveSets(view.transactions).at(-1)?.[1];
  const request = typeof pick === "object" && pick !== null && "z" in pick && typeof pick.z === "number" ? pick.z : Number.NaN;
  view.showTheGraph(theGraph({ withALogoModel: true, picked: { request, path: "/Added/Logo/Mesh_0" } }));
  expect(view.selected).toEqual([{ kind: "node", comp: "main", node: "Logo" }]);
  view.showTheSelection({ kind: "node", comp: "main", node: "Logo" });
  await view.settle();
  expect(liveSets(view.transactions).filter(([input]) => input === "view_prim").at(-1)).toEqual(["view_prim", "/Added/Logo"]);
  // A prim of the Scene node's own file, drawn through the Model, still selects its row in the Scene node.
  view.showTheGraph(theGraph({ withALogoModel: true, picked: { request, path: "/World/Cube" } }));
  await view.pointer(view.surface(), "pointerdown", 120, 80);
  await view.pointer(view.surface(), "pointerup", 120, 80);
  const secondPick = liveSets(view.transactions).at(-1)?.[1];
  const secondRequest = typeof secondPick === "object" && secondPick !== null && "z" in secondPick && typeof secondPick.z === "number" ? secondPick.z : Number.NaN;
  view.showTheGraph(theGraph({ withALogoModel: true, picked: { request: secondRequest, path: "/World/Cube" } }));
  expect(view.selected.at(-1)).toEqual({ kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" });
});

test("a press on an object a Model drives selects the Model, and the Model selected anywhere is the prim the node shows", async () => {
  const view = theSceneViewMounted(theGraph({ withACubeModel: true }));
  await view.settle();
  await view.pointer(view.surface(), "pointerdown", 120, 80);
  await view.pointer(view.surface(), "pointerup", 120, 80);
  const pick = liveSets(view.transactions).at(-1)?.[1];
  const request = typeof pick === "object" && pick !== null && "z" in pick && typeof pick.z === "number" ? pick.z : Number.NaN;
  view.showTheGraph(theGraph({ withACubeModel: true, picked: { request, path: "/World/Cube" } }));
  expect(view.selected).toEqual([{ kind: "node", comp: "main", node: "cube" }]);
  view.showTheSelection({ kind: "node", comp: "main", node: "cube" });
  await view.settle();
  expect(liveSets(view.transactions).filter(([input]) => input === "view_prim").at(-1)).toEqual(["view_prim", "/World/Cube"]);
});

test("notes a part a Model drives that the scene no longer holds as not being driven", async () => {
  const view = theSceneViewMounted(theGraph({ withACubeModel: true, drivingALidGoneFromTheFile: true }));
  await view.settle();
  expect([...document.querySelectorAll("[data-scene-object-missing]")].map((note) => [note.getAttribute("data-scene-object-missing"), note.textContent])).toEqual([["cube", "Lid is not being driven: cube can't find it in room"]]);
  view.showTheGraph(theGraph({ withACubeModel: true }));
  await view.settle();
  expect(document.querySelector("[data-scene-objects-missing]")).toBeNull();
});

test("offers a menu of the comp's Scene Renders only where it has several, the first shown until another is chosen", async () => {
  theSceneViewMounted(theGraph());
  expect(document.querySelector("[data-scene-renderer-menu]")).toBeNull();
  for (const root of mountedRoots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
  const view = theSceneViewMounted(theGraph({ withASecondRenderer: true }));
  await view.settle();
  const menu = document.querySelector<HTMLElement>("[data-scene-renderer-menu]");
  expect(menu?.getAttribute("aria-label")).toBe("Scene shown: draw");
  expect(view.transactions.find((each) => each.mode === "live")?.operations[0]).toMatchObject({ node: "draw-id" });
  await act(async () => {
    menu?.click();
    await Promise.resolve();
  });
  const choice = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[data-scene-renderer-choice='draw two-id']");
    if (found === null) throw new Error("the menu has not opened");
    return found;
  });
  await act(async () => {
    choice.click();
    await Promise.resolve();
  });
  await view.settle();
  expect(document.querySelector("[data-scene-renderer-menu]")?.getAttribute("aria-label")).toBe("Scene shown: draw two");
  expect(view.transactions.filter((each) => each.mode === "live").at(-1)?.operations[0]).toMatchObject({ node: "draw two-id" });
});

test("keeps its frame and toolbar in place while the comp's graph is read again and its Scene Renders change", async () => {
  const view = theSceneViewMounted(theGraph());
  await view.settle();
  const selectButton = document.querySelector("[data-scene-tool-button='select']");
  view.showTheGraph(theGraph({ withASecondRenderer: true }));
  expect(document.querySelector("[data-scene-renderer-menu]")).not.toBeNull();
  view.showTheGraph(theGraph());
  expect(document.querySelector("[data-scene-renderer-menu]")).toBeNull();
  expect(document.querySelector("[data-scene-tool-button='select']")).toBe(selectButton);
});

const aChangeOfTheRoom = (change: string): PendingChange => ({
  change,
  request_text: "Warm up the room",
  author_kind: "agent",
  author_name: "claude-code",
  transactions: ["t1"],
  nodes_added: [{ comp: COMP_ASSET, node: "logo-id", name: "Logo", type: "tatolab.scene.model:Model" }],
  nodes_removed: [],
  links_added: [],
  links_removed: [],
  values_changed: [],
  other_operations: [],
});

const PROJECT_BEFORE: ProjectBeforeAChangeReading = { kind: "shown", before: { comps: [{ comp: "main", before: "main-before" }] } };

test("offers Before and After only while a change of the comp waits, and asks for the project before it once Before is chosen", async () => {
  const view = theSceneViewMounted(theGraph(), undefined, { pendingChanges: [{ ...aChangeOfTheRoom("elsewhere"), nodes_added: [] }] });
  await view.settle();
  expect(document.querySelector("[data-scene-before-or-after]")).toBeNull();
  view.showTheTransactions([aChangeOfTheRoom("first"), aChangeOfTheRoom("newest")]);
  expect(view.beforeWatched).toEqual([]);
  view.choose("before");
  expect(view.beforeWatched).toEqual(["watch newest"]);
  expect(document.querySelector('[data-scene-state="preparing_before"]')).not.toBeNull();
  view.showTheProjectBefore(PROJECT_BEFORE);
  expect(view.portViewerTargets.at(-1)).toMatchObject({ comp: "main-before", node_id: "draw-id" });
  view.choose("after");
  view.choose("before");
  expect(view.beforeWatched).toEqual(["watch newest"]);
  // Accepted, the change waits no more: the view shows the project as it is, and lets go of the one before.
  view.showTheTransactions([]);
  expect(view.beforeWatched).toEqual(["watch newest", "stop newest"]);
  expect(view.portViewerTargets.at(-1)).toMatchObject({ comp: "main" });
});

test("shows the scene before a change from the camera the scene after it is seen from, and edits nothing there", async () => {
  const view = theSceneViewMounted(theGraph({ shown: CUBE_SHOWN }), { kind: "node_contents_row", comp: "main", node: "room", path: "/World/Cube" }, { pendingChanges: [aChangeOfTheRoom("newest")] });
  await view.settle();
  view.press("w");
  expect(document.querySelector("[data-scene-gizmo]")).not.toBeNull();
  await view.pointer(view.surface(), "pointerdown", 200, 150);
  await view.pointer(view.surface(), "pointermove", 260, 150);
  await view.pointer(view.surface(), "pointerup", 260, 150);
  await view.settle();
  const cameraAfter = liveSets(view.transactions).filter(([input, value]) => input === "view_camera" && value !== null).at(-1);
  view.choose("before");
  view.showTheProjectBefore(PROJECT_BEFORE);
  await view.settle();
  const toTheProjectBefore = view.transactions.filter((each) => each.operations.some((operation) => operation.comp === "main-before"));
  expect(liveSets(toTheProjectBefore).find(([input]) => input === "view_camera")).toEqual(cameraAfter);
  expect(document.querySelector("[data-scene-gizmo]")).toBeNull();
  await view.pointer(view.surface(), "pointerdown", 100, 100);
  await view.pointer(view.surface(), "pointerup", 100, 100);
  await view.settle();
  expect(liveSets(view.transactions).some(([input, value]) => input === "pick_at" && value !== null)).toBe(false);
  expect(view.transactions.every((each) => each.mode === "live")).toBe(true);
});

test.each([
  { kind: null, state: "preparing_before" },
  { kind: "process" as const, state: "no_scene_before" },
])("says the copy before a change is still being prepared while its node types load, and only then that it draws no scene: $state", async ({ kind, state }) => {
  const view = theSceneViewMounted(aCompGraph([aGraphNode("draw", { kind })], [], { asset: COMP_ASSET }), undefined, { pendingChanges: [aChangeOfTheRoom("newest")] });
  await view.settle();
  view.choose("before");
  view.showTheProjectBefore(PROJECT_BEFORE);
  expect(document.querySelector("[data-scene-state]")?.getAttribute("data-scene-state")).toBe(state);
});

test("says why the scene before a change can't be shown, and that the change made the comp or its Scene Render", async () => {
  const view = theSceneViewMounted(theGraph(), undefined, { pendingChanges: [aChangeOfTheRoom("newest")] });
  await view.settle();
  view.choose("before");
  view.showTheProjectBefore({ kind: "not_shown", because: "a node it added was removed since" });
  expect(document.querySelector('[data-scene-state="before_not_shown"]')?.textContent).toContain("a node it added was removed since");
  view.showTheProjectBefore({ kind: "shown", before: { comps: [] } });
  expect(document.querySelector('[data-scene-state="no_comp_before"]')?.textContent).toContain("Main is new");
});

const ASIS: CameraSeen["axes"] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const SHOT: CameraSeen = { path: "/AddedCameras/Shot", pivot: [-2, 0, 4], axes: ASIS, sees: [0.4, 0.3], orthographic: false, looked_through: false };
const WIDE: CameraSeen = { path: "/World/Wide", pivot: [2, 0, 6], axes: ASIS, sees: [0.8, 0.45], orthographic: false, looked_through: true };
const CAMERAS = [SHOT, WIDE];

/** Chooses `choice`, a choice's data attribute, in the menu of cameras. */
async function chooseOfTheCameras(choice: string) {
  await act(async () => (document.querySelector<HTMLElement>("[data-scene-camera-menu]")?.click(), await Promise.resolve()));
  await act(async () => (document.querySelector<HTMLElement>(choice)?.click(), await Promise.resolve()));
}

const lastLive = (view: ReturnType<typeof theSceneViewMounted>, wanted: string) => liveSets(view.transactions).filter(([input]) => input === wanted).at(-1)?.[1];

test("draws the outline of each camera, the one the node's picture is seen through marked, and a press on one selects its node or its prim", async () => {
  const view = theSceneViewMounted(theGraph({ cameras: CAMERAS }));
  await view.settle();
  const camera = (path: string) => document.querySelector(`[data-scene-camera="${path}"]`);
  expect([...document.querySelectorAll("[data-scene-camera-looked-through]")].map((each) => each.getAttribute("data-scene-camera"))).toEqual([WIDE.path]);
  // Only its lines take a press: what is seen between them stays pressable.
  expect([...(camera(SHOT.path)?.querySelectorAll("circle, polygon, polyline") ?? [])].map((each) => each.getAttribute("pointer-events")).filter((each) => each !== "none").every((each) => each === "stroke")).toBe(true);
  expect(camera(SHOT.path)?.querySelectorAll("[data-scene-gizmo-pressed-line]").length).toBeGreaterThan(0);
  await view.pointer(camera(SHOT.path), "pointerdown", 140, 150);
  await view.pointer(camera(WIDE.path), "pointerdown", 260, 150);
  expect(view.selected).toEqual([{ kind: "node", comp: "main", node: "Shot" }, { kind: "node_contents_row", comp: "main", node: "room", path: WIDE.path }]);
  view.showTheSelection({ kind: "node", comp: "main", node: "Shot" });
  view.press("w");
  expect(document.querySelectorAll("[data-scene-gizmo-handle]").length).toBeGreaterThan(0);
  view.press("r");
  expect(document.querySelectorAll("[data-scene-gizmo-handle]")).toHaveLength(0);
});

test("looking through a camera a node adds, a drag moves that camera live and is one commit, and the wheel is another once it rests", async () => {
  vi.useFakeTimers();
  const view = theSceneViewMounted(theGraph({ cameras: CAMERAS }));
  await view.settle();
  await chooseOfTheCameras(`[data-scene-look-through="${SHOT.path}"]`);
  await view.settle();
  expect(lastLive(view, "view_camera")).toEqual([1, 0, 0, -2, 0, 1, 0, 0, 0, 0, 1, 4, 0, 0, 0, 1]);
  expect(lastLive(view, "view_field_of_view")).toBeCloseTo((2 * Math.atan(0.3 / 0.9) * 180) / Math.PI, 6);
  expect(document.querySelector(`[data-scene-picture-edges="${SHOT.path}"]`)).not.toBeNull();
  expect(document.querySelector(`[data-scene-camera="${SHOT.path}"]`)).toBeNull();
  await view.pointer(view.surface(), "pointerdown", 200, 150);
  await view.pointer(view.surface(), "pointermove", 260, 150);
  await view.settle();
  expect(view.transactions.at(-1)?.mode).toBe("live");
  await view.pointer(view.surface(), "pointerup", 260, 150);
  await view.settle();
  const commits = () => view.transactions.filter((each) => each.mode === "commit");
  expect(commits()).toHaveLength(1);
  const committed = commits()[0]?.operations[0];
  expect(committed).toMatchObject({ operation: "set_node_input_value", node: "shot-id", input: "place_at" });
  expect(lastLive(view, "view_camera")).toEqual(committed?.operation === "set_node_input_value" ? committed.value : null);
  for (let turn = 0; turn < 3; turn += 1) act(() => void view.surface()?.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 100 })));
  expect(commits()).toHaveLength(1);
  await act(async () => await vi.advanceTimersByTimeAsync(WHEEL_ENDS_AFTER_MS));
  expect(commits()).toHaveLength(2);
  vi.useRealTimers();
});

test("moves a camera of the scene's file as one edit of its place and turn, and leaves one a wire places to look on from there", async () => {
  const view = theSceneViewMounted(theGraph({ cameras: CAMERAS, isTheShotWired: true }));
  await view.settle();
  const drag = async () => {
    await view.pointer(view.surface(), "pointerdown", 200, 150);
    await view.pointer(view.surface(), "pointermove", 220, 150);
    await view.pointer(view.surface(), "pointerup", 220, 150);
    await view.settle();
  };
  await chooseOfTheCameras(`[data-scene-look-through="${WIDE.path}"]`);
  await drag();
  const commits = () => view.transactions.filter((each) => each.mode === "commit");
  expect(commits()).toHaveLength(1);
  expect(commits()[0]?.operations).toMatchObject([{ operation: "edit_node_contents", node: "room-id", edit: { path: WIDE.path, properties: { rotate: [0, -8, 0] } } }]);
  await chooseOfTheCameras(`[data-scene-look-through="${SHOT.path}"]`);
  await drag();
  expect(commits()).toHaveLength(1);
  expect(document.querySelector("[data-scene-picture-edges]")).toBeNull();
  expect(lastLive(view, "view_field_of_view")).toBeNull();
  expect(lastLive(view, "view_camera")).not.toEqual([1, 0, 0, -2, 0, 1, 0, 0, 0, 0, 1, 4, 0, 0, 0, 1]);
});

test("chooses the camera the Scene Render's own picture is seen through, and adds one where the view looks from, right before it", async () => {
  const view = theSceneViewMounted(theGraph({ cameras: CAMERAS }));
  await view.settle();
  await chooseOfTheCameras(`[data-scene-renderer-camera="${SHOT.path}"]`);
  await chooseOfTheCameras("[data-scene-add-camera]");
  await view.settle();
  const [chosen, added] = view.transactions.filter((each) => each.mode === "commit");
  expect(chosen?.operations).toMatchObject([{ operation: "set_node_input_value", node: "draw-id", input: "camera", value: SHOT.path }]);
  const through = { node: "placed", port: "stage" };
  expect(added?.operations).toMatchObject([
    { operation: "add_node", type: "tatolab.scene.scene_camera:SceneCamera", name: "camera", as: "placed" },
    { operation: "set_node_input_value", node: "placed", input: "place_at" },
    { operation: "set_node_input_value", node: "placed", input: "field_of_view", value: 90 },
    { operation: "disconnect", source: { node: "shot-id", port: "stage" }, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", source: through, target: { node: "draw-id", port: "scene" } },
    { operation: "connect", source: { node: "shot-id", port: "stage" }, target: { node: "placed", port: "scene" } },
  ]);
  expect(view.selected.at(-1)).toEqual({ kind: "node", comp: "main", node: "camera" });
});

/** `graph` with a Scene Render that draws the grid and the outlines into its scene, and its own picture. */
function drawnByANewerSceneRender(graph: CompGraph): CompGraph {
  const inputs = ["view_ground_grid", "view_outlines", "view_through_camera", "view_pixels_per_point"].map((name) => aGraphPort(name));
  return { ...graph, nodes: graph.nodes.map((node) => (node.name === "draw" ? { ...node, ports: { inputs: [...node.ports.inputs, ...inputs], outputs: [...node.ports.outputs, aGraphPort("render")] } } : node)) };
}

const pressTheButton = (button: string) => act(async () => (document.querySelector<HTMLElement>(button)?.click(), await Promise.resolve()));

test("has the Scene Render draw the grid and the outlines in the scene, hides the grid at its button, and remembers that it is hidden", async () => {
  const view = theSceneViewMounted(drawnByANewerSceneRender(theGraph({ cameras: CAMERAS })));
  await view.settle();
  expect(lastLive(view, "view_ground_grid")).toBe(true);
  expect(lastLive(view, "view_outlines")).toBe(true);
  expect(lastLive(view, "view_pixels_per_point")).toBe(1);
  expect(document.querySelector("[data-scene-camera]")).toBeNull();

  await pressTheButton("[data-scene-ground-grid-button]");
  await view.settle();
  expect(lastLive(view, "view_ground_grid")).toBe(false);
  expect(lastLive(view, "view_outlines")).toBe(true);
  expect(view.settingsRemembered).toEqual([{ ground_grid: false, rendered_picture: true }]);

  await chooseOfTheCameras(`[data-scene-look-through="${SHOT.path}"]`);
  await view.settle();
  expect(lastLive(view, "view_through_camera")).toBe(SHOT.path);
});

test("shows what the Scene Render's camera sees until its button hides it, and keeps it hidden where it was left so", async () => {
  const graph = drawnByANewerSceneRender(theGraph());
  const rendered = { comp: "main", node_id: "draw-id", port: "render" };
  const view = theSceneViewMounted(graph);
  await view.settle();
  expect(view.portViewerTargets).toContainEqual(rendered);
  expect(document.querySelector("[data-scene-rendered-picture]")).not.toBeNull();
  await pressTheButton("[data-scene-rendered-picture-button]");
  expect(document.querySelector("[data-scene-rendered-picture]")).toBeNull();
  expect(view.settingsRemembered).toEqual([{ ground_grid: true, rendered_picture: false }]);
  view.unmount();

  const later = theSceneViewMounted(graph, undefined, { settings: { ground_grid: false, rendered_picture: false } });
  await later.settle();
  expect(later.portViewerTargets).not.toContainEqual(rendered);
  expect(lastLive(later, "view_ground_grid")).toBe(false);
});

test("asks a Scene Render that can't draw the grid or the outlines for neither, and draws the outlines itself", async () => {
  const view = theSceneViewMounted(theGraph({ cameras: CAMERAS }));
  await view.settle();
  expect(liveSets(view.transactions).some(([input]) => input === "view_ground_grid" || input === "view_outlines")).toBe(false);
  expect(document.querySelectorAll("[data-scene-camera]")).toHaveLength(2);
  expect(document.querySelector("[data-scene-ground-grid-button], [data-scene-rendered-picture-button]")).toBeNull();
});
