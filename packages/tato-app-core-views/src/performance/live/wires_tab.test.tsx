// @vitest-environment happy-dom
import { aCompGraph, aGraphLink, aGraphNode } from "@tatolab/tato-app-view-sdk/comp_graph_builders";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { LivePerformanceMeasured, LivePerformanceReading, MeasuredWire, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PerformanceView } from "../performance_view";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const wire = (from: string, to: string, carries: MeasuredWire["carries"] = { type: "texture" }): MeasuredWire => ({ link: `${from}-${to}`, made: 1, carries, source: { node_id: from, node: from, port: "picture" }, target: { node_id: to, node: to, port: "in" } });

/** Two seconds in the second of which Camera 3 dropped 12 of 60 and Camera 1's reader passed 38 over. */
const measured: LivePerformanceMeasured = {
  project_id: "p",
  starts_over: true,
  wire_lists: [{ wire_list: 1, counted: [wire("Camera 1", "Segment"), wire("Camera 3", "Write Frames")], worked_out_at_each_read: [wire("Level", "Follow", { type: "float" })] }],
  node_lists: [],
  step_and_value_lists: [],
  seconds: [
    { sent: [0, 0], read: [0, 0], passed_over: [0, 0], dropped: [0, 0] },
    { sent: [60, 60], read: [22, 48], passed_over: [38, 0], dropped: [0, 12], age_of_the_last_read_ms: [null, 31.2] },
  ].map((wires, at) => ({
    measured_at_us: at * 1e6,
    wires: { wire_list: 1, ...wires },
    nodes: { node_list: 1, runs: [], median_ms: [], ninety_ninth_percentile_ms: [], longest_ms: [], processor_ms: [], ticks_skipped: [], graphics_ms: [] },
    steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
    ticks_skipped_for_the_graphics_card: 0,
  })),
};

const GRAPH = aCompGraph(["Camera 1", "Segment", "Camera 3", "Write Frames", "Level", "Follow"].map((name) => aGraphNode(name)), [aGraphLink("1", ["Camera 1", "picture"], ["Segment", "in"]), aGraphLink("3", ["Camera 3", "picture"], ["Write Frames", "in"])]);

/** What was selected, and what views were opened on. */
const asked: unknown[] = [];
let tellTheSelection: (selection: StudioSelection) => void = () => undefined;

/** The Wires tab of a project given `reading`, with what it watched and stopped watching. */
async function wiresTabDrawn(reading: LivePerformanceReading | null) {
  const watched: string[] = [];
  asked.length = 0;
  const answers: Record<string, unknown> = {
    watchListedComps: (listener: (listed: unknown) => void) => (listener({ kind: "listed", comps: [{ comp: "main", location: { project_directory: "/projects/set" } }] }), () => undefined),
    watchCompGraph: (_comp: string, listener: (graphReading: unknown) => void) => (listener({ kind: "read", graph: GRAPH }), () => undefined),
    watchSelection: (listener: (selection: StudioSelection) => void) => ((tellTheSelection = listener), () => undefined),
    select: async (selection: unknown) => (asked.push(selection), { kind: "done" }),
    openView: async (viewTypeId: string, on: unknown) => (asked.push([viewTypeId, on]), { kind: "done" }),
    watchOpenProject: (listener: (openProject: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/projects/set" } } }), () => undefined),
    watchPerformanceRecordings: (listener: (recordings: unknown) => void) => (listener({ kind: "listed", listing: { recordings: [], limits: { most_bytes_in_all: 1, longest_seconds: 300, least_free_bytes: 1 } } }), () => undefined),
    watchLivePerformance: (projectFolder: string, listener: (given: LivePerformanceReading) => void) => {
      watched.push(`watch ${projectFolder}`);
      if (reading !== null) listener(reading);
      return () => watched.push("stop");
    },
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  render(<PerformanceView connection={connection} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recordings" })));
  expect(watched).toEqual(["watch /projects/set", "stop"]);
  watched.length = 0;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  return watched;
}

const cellsOfTheRows = () => [...document.querySelectorAll("[data-windowed-record-row]")].map((row) => [...row.querySelectorAll('[role="gridcell"]')].map((cell) => cell.textContent));

test("every wire is listed, the ones that dropped first, and one worked out at each read says so and shows no zeros", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  expect(cellsOfTheRows()).toEqual([
    ["Camera 3, picture", "Write Frames, in", "Texture", "60", "48", "0", "12", "12", ""],
    ["Camera 1, picture", "Segment, in", "Texture", "60", "22", "38", "0", "0", ""],
    ["Level, picture", "Follow, in", "Float", "", "", "", "", "", "Worked out at each read"],
  ]);
  expect([...document.querySelectorAll(".text-warn-text")].map((cell) => cell.textContent)).toEqual(["12", "12"]);
});

test("a filter, a search and a heading change what is listed", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  const from = () => cellsOfTheRows().map(([first]) => first);
  fireEvent.click(screen.getByRole("button", { name: "Dropping 1" }));
  expect(from()).toEqual(["Camera 3, picture"]);
  fireEvent.click(screen.getByRole("button", { name: "All 3" }));
  fireEvent.click(screen.getByRole("button", { name: "From" }));
  expect(from()).toEqual(["Camera 1, picture", "Camera 3, picture", "Level, picture"]);
  fireEvent.change(screen.getByRole("textbox", { name: "Find a wire or node" }), { target: { value: "follow" } });
  expect(from()).toEqual(["Level, picture"]);
  fireEvent.change(screen.getByRole("textbox", { name: "Find a wire or node" }), { target: { value: "nothing" } });
  expect(screen.getByText("No wire matches")).toBeTruthy();
});

test("the wire chosen shows its minute larger, each second in words by the arrow keys", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  fireEvent.click(screen.getByText("Camera 3, picture"));
  const minute = screen.getByRole("slider", { name: "Camera 3 to Write Frames, each second of the last minute" });
  expect(minute.getAttribute("aria-valuetext")).toBe("now: 48 read, 0 passed over, 12 dropped");
  fireEvent.keyDown(minute, { key: "ArrowLeft" });
  expect(minute.getAttribute("aria-valuetext")).toBe("1 s ago: not measured");
  expect(screen.getByText("12 dropped of 60 sent")).toBeTruthy();
  expect(screen.getByText("31 ms")).toBeTruthy();
});

test("Pause stops following and keeps what is shown, and so does leaving the tab", async () => {
  const watched = await wiresTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pause" })));
  expect([watched, cellsOfTheRows().length]).toEqual([["watch /projects/set", "stop"], 3]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Carry on" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recordings" })));
  expect(watched).toEqual(["watch /projects/set", "stop", "watch /projects/set", "stop"]);
});

test("why nothing is measured is said in the runtime's words", async () => {
  await wiresTabDrawn({ kind: "not_measured", because: "The runtime does not have this project open." });
  expect(screen.getByText("The runtime does not have this project open.")).toBeTruthy();
});

test("a wire worked out at each read says so where the view is too narrow for its minute", async () => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(320);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly measured: () => void) {}
      observe() {
        this.measured();
      }
      disconnect() {}
    },
  );
  await wiresTabDrawn({ kind: "measured", measured });
  expect(cellsOfTheRows().at(-1)).toEqual(["Level, picture", "Follow, in", "At each read"]);
});

test("a project that stops playing is no longer shown as measured, and what was picked is kept until it plays again", async () => {
  vi.useFakeTimers();
  await wiresTabDrawn({ kind: "measured", measured });
  fireEvent.click(screen.getByRole("button", { name: "Dropping 1" }));
  act(() => void vi.advanceTimersByTime(2_900));
  expect(cellsOfTheRows()).toHaveLength(1);
  act(() => void vi.advanceTimersByTime(200));
  expect(screen.getByText("No figures are coming. The runtime measures a project while it plays.")).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recordings" })));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Wires" })));
  expect(screen.getByRole("button", { name: "Dropping 1" }).getAttribute("aria-pressed")).toBe("true");
  expect(cellsOfTheRows()).toHaveLength(1);
});

test("Pause before anything is measured says so", async () => {
  await wiresTabDrawn(null);
  expect(screen.getByText("Measuring the wires")).toBeTruthy();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pause" })));
  expect(screen.getByText("Carry on to measure the wires.")).toBeTruthy();
});

/** The row of the wire to or from `node`. */
function rowOf(node: string): Element {
  const row = [...document.querySelectorAll("[data-windowed-record-row]")].find(({ textContent }) => textContent?.includes(node));
  if (row === undefined) throw new Error(`No row names ${node}.`);
  return row;
}

const wireSelected = (from: string, to: string): StudioSelection => ({ kind: "wire", comp: "main", source: { node: from, port: "picture" }, target: { node: to, port: "in" } });

test("a wire chosen is selected on the graph, and Show on the graph opens the comp graph on it", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(rowOf("Segment")));
  const selection = wireSelected("Camera 1", "Segment");
  expect(asked).toEqual([selection]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show on the graph" })));
  expect(asked).toEqual([selection, selection, ["comp_graph", { kind: "selection", selection }]]);
});

test("a wire no graph draws says so and is neither selected nor shown", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  await act(async () => fireEvent.click(rowOf("Follow")));
  expect(document.querySelector("[data-performance-notice]")?.textContent).toContain("no comp graph shows the wire from Level to Follow.");
  expect(asked).toEqual([]);
});

test("a wire selected on the graph is the row chosen", async () => {
  await wiresTabDrawn({ kind: "measured", measured });
  await act(async () => tellTheSelection(wireSelected("Camera 1", "Segment")));
  expect(document.querySelector('[data-windowed-record-row][aria-selected="true"]')?.textContent).toContain("Camera 1");
  expect(asked).toEqual([]);
});
