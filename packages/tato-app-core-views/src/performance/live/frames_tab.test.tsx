// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { FinishedPicturesReading, LivePerformanceMeasured, MeasuredNode, ProjectTickAsked, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PerformanceView } from "../performance_view";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const TICK_MS = 20;
const PORTS_OF_A_PICTURE = { inputs: [], outputs: [{ name: "picture", pin_type: { type: "texture" } }] };

const graphNode = (name: string, ports: unknown = PORTS_OF_A_PICTURE) => ({ id: `id of ${name}`, name, kind: "node", ports, fragment: null, components: {} });
const wire = (from: string, to: string) => ({ source: { node: from, port: "picture" }, target: { node: to, port: "picture" } });

/** The camera and Render feed Mix, whose picture nothing reads; Level puts out no picture. */
const GRAPH = { nodes: [graphNode("Camera"), graphNode("Render"), graphNode("Mix"), graphNode("Level", { inputs: [], outputs: [{ name: "level", pin_type: { type: "float" } }] })], links: [wire("Camera", "Mix"), wire("Render", "Mix")] };

const measuredNode = (node: string, runs: MeasuredNode["runs"] = "on_each_tick_or_message"): MeasuredNode => ({ node_id: `id of ${node}`, node, comp: "main", runs });

/** What Render, Mix and the camera did in the second that ends at `at`, Render's step `draw` for up to `longestDraw`. */
const secondAt = (at: number, longestDraw: number): LivePerformanceMeasured["seconds"][number] => ({
  measured_at_us: at * 1e6,
  wires: { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] },
  nodes: { node_list: 1, runs: [50, 50, null], median_ms: [4, 1, null], ninety_ninth_percentile_ms: [4, 1, null], longest_ms: [40, 1, null], processor_ms: [50, 50, null], ticks_skipped: [0, 2, null], graphics_ms: [null, null, null] },
  steps_and_values: { step_and_value_list: 1, times: [50, 50], median_ms: [3, 0.5], longest_ms: [longestDraw, 0.5], total_ms: [150, 25], own_ms: [150, 25], last_value: [], graphics_pass_average_ms: [] },
  ticks_skipped_for_the_graphics_card: 0,
});

const measured = (seconds: LivePerformanceMeasured["seconds"]): LivePerformanceMeasured => ({
  project_id: "p",
  starts_over: true,
  wire_lists: [{ wire_list: 1, counted: [], worked_out_at_each_read: [] }],
  node_lists: [{ node_list: 1, nodes: [measuredNode("Render"), measuredNode("Mix"), measuredNode("Camera", "on_its_own")] }],
  step_and_value_lists: [{ step_and_value_list: 1, steps: ["draw", "sort"].map((name) => ({ node_id: "id of Render", name })), values: [], graphics_passes: [] }],
  seconds,
});

/** The pictures of `ticks`, each finished as its tick ends. */
const finished = (ticks: readonly number[], others: { untimed?: number; hasTicks?: boolean } = {}): FinishedPicturesReading => ({
  kind: "finished",
  finished: {
    project_id: "p",
    node: "any",
    starts_over: true,
    tick_ms: TICK_MS,
    pictures: { finished_at_us: ticks.map((tick) => tick * TICK_MS * 1000), tick: ticks.map((tick) => (others.hasTicks === false ? null : tick)), beat_epoch: ticks.map(() => (others.hasTicks === false ? null : 3)), while_held: ticks.map(() => false) },
    untimed: others.untimed ?? 0,
  },
});

/** Three seconds of ticks from the 1,000th, without the 1,040th and the 1,100th to the 1,102nd. */
const TICKS = Array.from({ length: 150 }, (_, at) => 1_001 + at).filter((tick) => tick !== 1_040 && (tick < 1_100 || tick > 1_102));

/** The Frames tab of a project whose nodes finish the pictures of `reading`, with what was watched and asked. */
async function framesTabDrawn(reading: FinishedPicturesReading | null = finished(TICKS), { selection = { kind: "nothing" }, seconds = [secondAt(21, 3), secondAt(22, 3), secondAt(23, 38)] }: { selection?: StudioSelection; seconds?: LivePerformanceMeasured["seconds"] } = {}) {
  const watched: string[] = [];
  const asked: ProjectTickAsked[] = [];
  const selected: unknown[] = [];
  let tellTheSeconds: (seconds: LivePerformanceMeasured["seconds"]) => void = () => undefined;
  const answers: Record<string, unknown> = {
    watchOpenProject: (listener: (openProject: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/projects/set" } } }), () => undefined),
    watchListedComps: (listener: (listed: unknown) => void) => (listener({ kind: "listed", comps: [{ comp: "set-main", location: { project_directory: "/projects/set" } }] }), () => undefined),
    watchSelection: (listener: (selection: unknown) => void) => (listener(selection), () => undefined),
    watchCompGraph: (_comp: string, listener: (graphReading: unknown) => void) => (listener({ kind: "read", graph: GRAPH }), () => undefined),
    watchLivePerformance: (_projectFolder: string, listener: (given: unknown) => void) => {
      watched.push("watch live");
      tellTheSeconds = (given) => listener({ kind: "measured", measured: measured(given) });
      tellTheSeconds(seconds);
      return () => watched.push("stop live");
    },
    watchFinishedPictures: (_projectFolder: string, node: string, listener: (given: FinishedPicturesReading) => void) => {
      watched.push(`watch ${node}`);
      if (reading !== null) listener(reading);
      return () => watched.push(`stop ${node}`);
    },
    readAProjectTick: async (_projectFolder: string, tick: ProjectTickAsked) => {
      asked.push(tick);
      const did = (node: string, took_ms: number) => ({ node_id: `id of ${node}`, node: `main/${node}`, runs: 1, began_at_us: 0, took_ms, processor_ms: 1 });
      return { kind: "read", read: { nodes: [did("Mix", 1.2), { ...did("Render", 44), graphics_ms: 9.8 }] } };
    },
    select: async (chosen: unknown) => (selected.push(chosen), { kind: "done" }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  await act(async () => void render(<PerformanceView connection={connection} />));
  return { watched, asked, selected, tellTheSeconds: (given: LivePerformanceMeasured["seconds"]) => act(async () => tellTheSeconds(given)) };
}

const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const figures = () => [...document.querySelectorAll("[data-frames-figures] dd")].map((figure) => figure.textContent);
const chart = () => screen.getByRole("slider");
const nodesOfTheTickShown = () => [...document.querySelectorAll("[data-windowed-record-row]")].map((row) => [...row.querySelectorAll('[role="gridcell"]')].map((cell) => cell.textContent?.trim()));

test("the tab opens on the node whose picture no other reads, with the figures of its last minute", async () => {
  const { watched } = await framesTabDrawn();
  expect(watched).toEqual(["watch live", "watch id of Mix"]);
  expect(figures()).toEqual(["48", "20.0 ms", "40.0 ms", "2 of 145", "6"]);
});

test("the tab opens on the node selected in Studio, and offers each node that finishes pictures in runs of its own", async () => {
  const { watched } = await framesTabDrawn(undefined, { selection: { kind: "node", comp: "set-main", node: "Render" } });
  expect(watched).toEqual(["watch live", "watch id of Render"]);
  await press("Pictures of: Render");
  expect(screen.getAllByRole("menuitemradio").map((choice) => choice.textContent)).toEqual(["Render", "Mix"]);
  await act(async () => fireEvent.click(screen.getByRole("menuitemradio", { name: "Mix" })));
  expect(watched.slice(2)).toEqual(["stop id of Render", "watch id of Mix"]);
});

test("a step to a long gap pauses and shows its tick's nodes, the one furthest over its median first, and that one's steps", async () => {
  const { watched, asked } = await framesTabDrawn();
  await press("Previous long gap");
  expect(asked).toEqual([{ tick: 1_103, beat_epoch: 3 }]);
  expect(chart().getAttribute("aria-valuetext")).toBe("0.9 s ago: 80.0 ms, 4.0 ticks, tick 1,103");
  expect(watched.slice(2).sort()).toEqual(["stop id of Mix", "stop live"]);
  expect(nodesOfTheTickShown().map((cells) => cells.filter((cell) => cell !== ""))).toEqual([
    ["Render", "44.0", "4.0", "+40.0", "1.0", "9.8"],
    ["Mix", "1.2", "1.0", "+0.2", "1.0", "–"],
  ]);
  const steps = () => [...document.querySelectorAll("[data-tick-steps] tbody tr")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));
  expect(steps()).toEqual([
    ["draw", "38.0", "3.0"],
    ["sort", "0.5", "0.5"],
  ]);
  await act(async () => fireEvent.click(screen.getByText("Mix", { selector: "[role=gridcell] *" })));
  expect(screen.getByText("It timed no step in that second.")).toBeTruthy();

  await press("Previous long gap");
  expect(asked.at(-1)).toEqual({ tick: 1_041, beat_epoch: 3 });
  expect(screen.getByRole("button", { name: "Previous long gap: No earlier gap was long" })).toBeTruthy();
  await press("Carry on");
  expect(document.querySelector("[data-tick-nodes]")).toBeNull();
});

test("the keyboard steps from picture to picture and from one long gap to the next", async () => {
  const { asked } = await framesTabDrawn();
  for (const key of ["PageDown", "PageDown", "PageUp", "ArrowRight", "End", "PageUp"]) await act(async () => fireEvent.keyDown(chart(), { key }));
  expect(asked.map(({ tick }) => tick)).toEqual([1_103, 1_041, 1_103, 1_104, 1_150]);
});

test("a picture whose second is still being measured is waited for before the project's figures pause", async () => {
  const { watched, tellTheSeconds } = await framesTabDrawn(undefined, { seconds: [secondAt(21, 3), secondAt(22, 3)] });
  await press("Previous long gap");
  expect(screen.getByText("Measuring that second")).toBeTruthy();
  expect(watched.slice(2)).toEqual(["stop id of Mix"]);
  await tellTheSeconds([secondAt(21, 3), secondAt(22, 3), secondAt(23, 38)]);
  expect(watched.slice(3)).toEqual(["stop live"]);
  expect(document.querySelector("[data-tick-steps]")?.textContent).toContain("38.0");
});

test("the node of a tick chosen is selected in Studio, and the pictures shown stay those of the same node", async () => {
  const { watched, selected } = await framesTabDrawn();
  await press("Previous long gap");
  await act(async () => fireEvent.click(screen.getByText("Render", { selector: "[role=gridcell] *" })));
  expect(selected).toEqual([{ kind: "node", comp: "set-main", node: "Render" }]);
  await press("Carry on");
  expect(watched.at(-1)).toBe("watch id of Mix");
});

test.each([
  ["with nothing playing", finished([]), "No pictures in the last minute"],
  ["on a graphics card that gives no times", finished([], { untimed: 300 }), "This graphics card gives no times"],
  ["with a runtime too old to tell", { kind: "not_told", because: "Update it." } satisfies FinishedPicturesReading, "Pictures can't be followed"],
  ["before the first pictures", null, "Following the pictures of Mix"],
])("%s the tab says so", async (_when, reading, words) => {
  await framesTabDrawn(reading);
  expect(screen.getByText(words)).toBeTruthy();
});

test("a project that stops playing is no longer shown as if it went on", async () => {
  vi.useFakeTimers();
  await framesTabDrawn();
  await act(async () => void vi.advanceTimersByTime(3_100));
  expect(screen.getByText("No pictures are coming")).toBeTruthy();
  expect(figures()).toEqual([]);
});

test("pictures another window took over can be followed again", async () => {
  const { watched } = await framesTabDrawn({ kind: "not_told", because: "Another window." });
  await press("Follow them again");
  expect(watched).toEqual(["watch live", "watch id of Mix", "stop id of Mix", "watch id of Mix"]);
});

test("a pause made on another tab shows no old pictures, and one made here keeps them", async () => {
  await framesTabDrawn();
  await press("Nodes");
  await press("Pause");
  await press("Frames");
  expect(screen.getByText("Carry on to follow the pictures.")).toBeTruthy();
  await press("Carry on");
  await press("Pause");
  await press("Nodes");
  await press("Frames");
  expect(figures()[3]).toBe("2 of 145");
});

test("a picture of no tick of the project's clock says so in place of what ran", async () => {
  const { asked } = await framesTabDrawn(finished(TICKS, { hasTicks: false, untimed: 12 }));
  await press("Previous long gap");
  expect(screen.getByText("This picture is of no tick")).toBeTruthy();
  expect(document.body.textContent).toContain("The graphics card gave no times for 12 more pictures");
  expect(asked).toEqual([]);
});
