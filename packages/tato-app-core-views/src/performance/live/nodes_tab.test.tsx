// @vitest-environment happy-dom
import type { TatoAppViewConnection, ViewSettings } from "@tatolab/tato-app-view-sdk";
import type { LivePerformanceMeasured, LivePerformanceReading, StudioSelection, MeasuredNode, ViewOpenedOn } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PerformanceView } from "../performance_view";

afterEach(cleanup);

const node = (name: string, comp: string, runs: MeasuredNode["runs"] = "on_each_tick_or_message"): MeasuredNode => ({ node_id: `id of ${name}`, node: name, comp, runs });

const secondAt = (at: number, longestOfRender: number): LivePerformanceMeasured["seconds"][number] => ({
  measured_at_us: at * 1e6,
  wires: { wire_list: 1, sent: [], read: [], passed_over: [], dropped: [] },
  nodes: {
    node_list: 1,
    runs: [60, null, null, 60],
    median_ms: [2, null, null, 5],
    ninety_ninth_percentile_ms: [3, null, null, 6],
    longest_ms: [longestOfRender, null, null, 6],
    processor_ms: [120, null, null, 6],
    ticks_skipped: [1, null, null, 0],
    graphics_ms: [588, null, null, null],
  },
  steps_and_values: { step_and_value_list: 1, times: [60, 120, 0], median_ms: [1.5, 0.25, null], longest_ms: [longestOfRender - 1, 0.5, null], total_ms: [90, 30, 0], own_ms: [60, 30, 0], last_value: [4_100_000 + at, 0.0625] },
  ticks_skipped_for_the_graphics_card: 2,
});

const measured: LivePerformanceMeasured = {
  project_id: "p",
  starts_over: true,
  wire_lists: [
    {
      wire_list: 1,
      counted: [],
      worked_out_at_each_read: [{ link: "l", made: 1, source: { node_id: "id of Follow", node: "Follow", port: "value" }, target: { node_id: "id of Render", node: "Render", port: "mix" } }],
    },
  ],
  node_lists: [{ node_list: 1, nodes: [node("Render", "main"), node("Camera 1", "main", "on_its_own"), node("Follow", "main", "inside_the_runs_of_others"), node("Level", "sound")] }],
  step_and_value_lists: [
    {
      step_and_value_list: 1,
      steps: ["frame passes", "sort", "load"].map((name) => ({ node_id: "id of Render", name })),
      values: [
        { node_id: "id of Render", name: "triangles" },
        { node_id: "id of Level", name: "loudness" },
      ],
    },
  ],
  seconds: [secondAt(1, 4), secondAt(2, 28), secondAt(3, 4)],
};

/** Who watches the graph of the comp `set-main`. */
const watchingTheCompGraph = new Set<(reading: unknown) => void>();

const watchedCompGraph = {
  tellTheCompGraph: (reading: unknown) => watchingTheCompGraph.forEach((listener) => listener(reading)),
  howManyWatchIt: () => watchingTheCompGraph.size,
};

/** What views were opened on, by their view types. */
const opened: unknown[] = [];
/** The settings the view had its area keep. */
const remembered: unknown[] = [];
let tellTheSelection: (selection: StudioSelection) => void = () => undefined;
let tellWhatItIsOpenedOn: (openedOn: ViewOpenedOn) => void = () => undefined;

/** The Nodes tab of a project given `reading`, whose comp `set-main` holds Render inside a subgraph, with what it selected. */
async function nodesTabDrawn(reading: LivePerformanceReading, settings: ViewSettings = null) {
  const selected: unknown[] = [];
  opened.length = 0;
  remembered.length = 0;
  const NO_PORTS = { inputs: [], outputs: [] };
  const graph = { links: [], nodes: [{ id: "id of the look", name: "look", kind: "fragment", components: {}, ports: NO_PORTS, fragment: { links: [], nodes: [{ id: "id of Render", name: "Render", kind: "node", ports: NO_PORTS, fragment: null, components: { metrics: { graphics_time: { passes: [{ name: "Wall panels", times: { average_ms: 2 } }, { name: "tone map", times: { average_ms: 0.4 } }] } } } }] } }] };
  const answers: Record<string, unknown> = {
    watchOpenProject: (listener: (openProject: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/projects/set" } } }), () => undefined),
    watchListedComps: (listener: (listed: unknown) => void) => (listener({ kind: "listed", comps: [{ comp: "other-main", location: { project_directory: "/projects/other" } }, { comp: "set-main", location: { project_directory: "/projects/set" } }] }), () => undefined),
    watchCompGraph: (comp: string, listener: (graphReading: unknown) => void) => {
      if (comp === "set-main") watchingTheCompGraph.add(listener);
      listener({ kind: "read", graph: comp === "set-main" ? graph : { links: [], nodes: [] } });
      return () => watchingTheCompGraph.delete(listener);
    },
    watchPerformanceRecordings: (listener: (recordings: unknown) => void) => (listener({ kind: "listed", listing: { recordings: [], limits: { most_bytes_in_all: 1, longest_seconds: 300, least_free_bytes: 1 } } }), () => undefined),
    watchLivePerformance: (_projectFolder: string, listener: (given: LivePerformanceReading) => void) => (listener(reading), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => ((tellTheSelection = listener), () => undefined),
    watchOpenedOn: (listener: (openedOn: ViewOpenedOn) => void) => ((tellWhatItIsOpenedOn = listener), () => undefined),
    watchSettings: (listener: (given: ViewSettings) => void) => (listener(settings), () => undefined),
    rememberSettings: async (kept: unknown) => (remembered.push(kept), { kind: "done" }),
    openView: async (viewTypeId: string, on: unknown) => (opened.push([viewTypeId, on]), { kind: "done" }),
    select: async (selection: unknown) => (selected.push(selection), { kind: "done" }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  render(<PerformanceView connection={connection} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Nodes" })));
  return selected;
}

const rows = () => [...document.querySelectorAll("[data-windowed-record-row]")].map((row) => [...row.querySelectorAll('[role="gridcell"]')].map((cell) => cell.textContent?.trim()));
const names = () => rows().map(([name]) => name);

test("each comp says how many nodes it holds and no figures, and a node shows a dash for what nothing measures", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  expect(rows()).toEqual([
    ["main, 3 nodes", "", "", "", "", "", "", ""],
    ["Render", "2.0", "28.0", "2.0", "9.8", "60", "3", ""],
    ["Camera 1", "–", "–", "–", "–", "–", "–", "–"],
    ["Follow in Render", "–", "–", "–", "–", "–", "–", "–"],
    ["sound, 1 node", "", "", "", "", "", "", ""],
    ["Level", "5.0", "6.0", "0.1", "–", "60", "0", ""],
  ]);
  expect(screen.getByRole("columnheader", { name: "Longest each second, 0 to 30 ms" })).toBeTruthy();
  expect(document.querySelector("[data-live-nodes-count]")?.textContent).toContain("The project skipped 6 ticks in it for the graphics card to catch up.");
});

test("a heading sorts the tree inside each comp and the flat list as one, a node with one slow run first by its longest", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  fireEvent.click(screen.getByRole("button", { name: "Node" }));
  expect(names()).toEqual(["main, 3 nodes", "Camera 1", "Follow in Render", "Render", "sound, 1 node", "Level"]);
  fireEvent.click(screen.getByRole("button", { name: "Flat list" }));
  fireEvent.click(screen.getByRole("button", { name: "Time ms" }));
  expect(names()).toEqual(["Level sound", "Render main", "Camera 1 main", "Follow main, in Render"]);
  fireEvent.click(screen.getByRole("button", { name: "Longest" }));
  expect(names()).toEqual(["Render main", "Level sound", "Camera 1 main", "Follow main, in Render"]);
});

test("a comp folds and stays folded over another tab, and a search finds nodes by name", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  const arrow = document.querySelector("[data-windowed-record-arrow]");
  if (arrow) fireEvent.click(arrow);
  expect(names()).toEqual(["main, 3 nodes", "sound, 1 node", "Level"]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Nodes" })));
  fireEvent.change(screen.getByRole("textbox", { name: "Find a node" }), { target: { value: "camera" } });
  expect(names()).toEqual(["main, 3 nodes", "Camera 1"]);
  fireEvent.change(screen.getByRole("textbox", { name: "Find a node" }), { target: { value: "" } });
  expect(names()).toEqual(["main, 3 nodes", "sound, 1 node", "Level"]);
  fireEvent.change(screen.getByRole("textbox", { name: "Find a node" }), { target: { value: "nothing" } });
  expect(screen.getByText("No node matches")).toBeTruthy();
});

test("the node chosen shows its minute larger and is selected in Studio, inside the subgraph that holds it", async () => {
  const selected = await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByText("Render")));
  expect(selected).toEqual([{ kind: "node", comp: "set-main", node: "Render", level: ["id of the look"] }]);
  const minute = screen.getByRole("slider", { name: "Render, time a run in each second of the last minute" });
  fireEvent.keyDown(minute, { key: "ArrowLeft" });
  expect(minute.getAttribute("aria-valuetext")).toBe("1 s ago: longest 28.0 ms, median 2.0 ms");
  expect(screen.getByRole("slider", { name: "Render, graphics card time a run in each second of the last minute" }).getAttribute("aria-valuetext")).toBe("now: graphics 9.8 ms");
});

test("a node that is not timed says why, and one no graph holds is said to be nowhere to select", async () => {
  const selected = await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByText("Camera 1")));
  expect(screen.getByText("It works on its own, not in runs, so there is nothing to time.")).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByText("Follow")));
  expect(screen.getByText("It runs inside the runs of Render, whose time holds its own.")).toBeTruthy();
  expect(selected).toEqual([]);
  expect(document.querySelector("[data-performance-notice]")?.textContent).toContain("no comp graph shows Follow.");
});

/** Opens or closes the row that `name` begins, by its arrow. */
async function pressTheArrowOf(name: string) {
  const row = [...document.querySelectorAll("[data-windowed-record-row]")].find((drawn) => drawn.textContent?.startsWith(name));
  const arrow = row?.querySelector("[data-windowed-record-arrow]");
  if (arrow) await act(async () => fireEvent.click(arrow));
}

test("a node opens on its steps and graphics passes, sorted as the nodes are, and one with neither has nothing to open", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await pressTheArrowOf("Render");
  expect(rows().slice(1, 7)).toEqual([
    ["Render", "2.0", "28.0", "2.0", "9.8", "60", "3", ""],
    ["frame passes", "1.5", "27.0", "–", "–", "60", "–", ""],
    ["sort", "0.3", "0.5", "–", "–", "120", "–", ""],
    ["load", "–", "–", "–", "–", "0", "–", "–"],
    ["tone map graphics pass", "–", "–", "–", "0.4", "–", "–", "–"],
    ["Wall panels graphics pass", "–", "–", "–", "2.0", "–", "–", "–"],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Graphics" }));
  expect(names().slice(1, 7)).toEqual(["Render", "frame passes", "load", "sort", "Wall panels graphics pass", "tone map graphics pass"]);
  await pressTheArrowOf("Level");
  await pressTheArrowOf("Render");
  expect(names()).toEqual(["main, 3 nodes", "Render", "Camera 1", "Follow in Render", "sound, 1 node", "Level"]);
});

test("a step chosen shows its minute larger and how much of it is its own, and its node is selected once", async () => {
  const selected = await nodesTabDrawn({ kind: "measured", measured });
  await pressTheArrowOf("Render");
  await act(async () => fireEvent.click(screen.getByText("frame passes")));
  expect(screen.getByRole("slider", { name: "frame passes, time a run in each second of the last minute" }).getAttribute("aria-valuetext")).toBe("now: longest 3.0 ms, median 1.5 ms");
  expect(document.querySelector("[data-live-step-chosen]")?.textContent).toContain("67% of it");
  await act(async () => fireEvent.click(screen.getByText("load")));
  expect(screen.getByText("It didn't finish in the last minute.")).toBeTruthy();
  expect(selected).toHaveLength(1);
});

test("the node chosen lists the last of each value it reports", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  const values = () => document.querySelector("[data-live-node-values]")?.textContent;
  await act(async () => fireEvent.click(screen.getByText("Render")));
  expect(values()).toBe("triangles4,100,003");
  await act(async () => fireEvent.click(screen.getByText("Level")));
  expect(values()).toBe("loudness0.0625");
  await act(async () => fireEvent.click(screen.getByText("Camera 1")));
  expect(values()).toBeUndefined();
});

test("a node clicked again is selected in Studio again", async () => {
  const selected = await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByText("Render")));
  await act(async () => fireEvent.click(screen.getByText("Render")));
  expect(selected).toHaveLength(2);
});

test("a step chosen whose node closes leaves its node chosen, and one out of sight shows its node until it is back", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  const minuteOf = (name: string) => screen.queryByRole("slider", { name: `${name}, time a run in each second of the last minute` });
  await pressTheArrowOf("Render");
  await act(async () => fireEvent.click(screen.getByText("sort")));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Flat list" })));
  expect(minuteOf("Render")).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Tree" })));
  expect(minuteOf("sort")).toBeTruthy();
  await pressTheArrowOf("Render");
  await pressTheArrowOf("Render");
  expect(minuteOf("Render")).toBeTruthy();
});

test("a comp graph that can no longer be read takes its graphics passes with it, and none are watched while paused", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await pressTheArrowOf("Render");
  expect(names()).toContain("tone map graphics pass");
  expect(watchedCompGraph.howManyWatchIt()).toBe(1);
  await act(async () => watchedCompGraph.tellTheCompGraph({ kind: "not_read" }));
  expect(names()).not.toContain("tone map graphics pass");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pause" })));
  expect(watchedCompGraph.howManyWatchIt()).toBe(0);
});

test("Show on the graph selects the node where it is, however deep, then opens the comp graph on it", async () => {
  const selected = await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByText("Render")));
  selected.length = 0;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show on the graph" })));
  const selection = { kind: "node", comp: "set-main", node: "Render", level: ["id of the look"] };
  expect(selected).toEqual([selection]);
  expect(opened).toEqual([["comp_graph", { kind: "selection", selection }]]);
});

test("a node no graph holds opens nothing", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByText("Follow")));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show on the graph" })));
  expect(opened).toEqual([]);
});

test("a node selected on the graph is the row chosen, its comp unfolded, and a step chosen in it stays", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  const chosen = () => document.querySelector('[data-windowed-record-row][aria-selected="true"] [role="gridcell"]')?.textContent?.trim();
  await pressTheArrowOf("main");
  await act(async () => tellTheSelection({ kind: "node", comp: "set-main", node: "Render", level: ["id of the look"] }));
  expect(chosen()).toBe("Render");
  await pressTheArrowOf("Render");
  await act(async () => fireEvent.click(screen.getByText("sort")));
  await act(async () => tellTheSelection({ kind: "node", comp: "set-main", node: "Render", level: ["id of the look"] }));
  expect(chosen()).toBe("sort");
});

const RENDER_SELECTED: StudioSelection = { kind: "node", comp: "set-main", node: "Render", level: ["id of the look"] };
const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed");
const chosenRow = () => document.querySelector('[data-windowed-record-row][aria-selected="true"]')?.textContent ?? null;

test("the view opened on the node selected brings up the Nodes tab with it chosen, whatever was looked for and chosen before", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => tellTheSelection(RENDER_SELECTED));
  await act(async () => fireEvent.click(screen.getByText("main, 3 nodes")));
  fireEvent.change(screen.getByRole("textbox", { name: "Find a node" }), { target: { value: "level" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  await act(async () => tellWhatItIsOpenedOn({ kind: "selection", selection: RENDER_SELECTED, opening_id: "first" }));
  expect(pressed("Nodes")).toBe("true");
  expect(chosenRow()).toContain("Render");
  expect(remembered).toEqual([{ opening_taken: "first" }]);
});

test("the view opened on a node already chosen, its comp folded since, shows it again", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => tellTheSelection(RENDER_SELECTED));
  await act(async () => fireEvent.click(document.querySelector("[data-windowed-record-arrow]") ?? expect.unreachable("no comp to fold")));
  expect(chosenRow()).toBeNull();
  await act(async () => tellWhatItIsOpenedOn({ kind: "selection", selection: RENDER_SELECTED, opening_id: "first" }));
  expect(chosenRow()).toContain("Render");
});

test("an opening from before, on something no longer selected, is let go of", async () => {
  await nodesTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  await act(async () => tellTheSelection({ kind: "nothing" }));
  await act(async () => tellWhatItIsOpenedOn({ kind: "selection", selection: RENDER_SELECTED, opening_id: "first" }));
  await act(async () => tellTheSelection(RENDER_SELECTED));
  expect(pressed("Wires")).toBe("true");
  expect(remembered).toEqual([{ opening_taken: "first" }]);
});

test("an opening shown before the view was drawn again leaves the tab as it is", async () => {
  await nodesTabDrawn({ kind: "measured", measured }, { opening_taken: "first" });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  await act(async () => tellWhatItIsOpenedOn({ kind: "selection", selection: RENDER_SELECTED, opening_id: "first" }));
  expect(pressed("Wires")).toBe("true");
  expect(remembered).toEqual([]);
});
