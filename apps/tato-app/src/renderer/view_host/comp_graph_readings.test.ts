import { afterEach, expect, test, vi } from "vitest";
import type { ListedComp, CompGraphInputValueChange, CompGraph, ReadNodeContentsToolResult } from "../../shared/tatolab_backend_contract";
import { CompGraphReadings } from "./comp_graph_readings";
import type { ProjectTransactionsReading, CompGraphReading, CompInputValuesReading } from "./studio_view_contract";
import { aGraphNode, aGraphPort, aCompGraph } from "@tatolab/tato-app-view-sdk/comp_graph_builders";

afterEach(() => {
  vi.useRealTimers();
});

/** A graph of one node of each type, each with a `gain` input reading `gain`, saved, the graphics card taking 11 ms over the frame of the first. */
function graphOfTheTypes(comp: string, nodeTypes: string[], gain: number): CompGraph {
  const gainInput = aGraphPort("gain", { value: gain, value_comes_from: "saved" });
  const metrics = (index: number) =>
    index > 0
      ? {}
      : { metrics: { frames_dropped: 0, dropped_bags_by_link: {}, refused_bags_by_output_port: {}, written_bags_by_output_port: {}, timings: [], graphics_time: { each_frame: { average_ms: 11, median_ms: 11, ninety_ninth_percentile_ms: 11 }, passes: [] } } };
  return aCompGraph(
    nodeTypes.map((type, index) => aGraphNode(`n${index}`, { id: `P${index}`, type, kind: "process", inputs: [gainInput], components: { state: "Running", ...metrics(index) } })),
    [],
    { project_id: comp, asset: "STREAM-ASSET" },
  );
}

/** A backend whose graph names `served.graphTypes`, each node's gain reading `served.gain`, refusing each read while `served.refusal` is set, `served.msUntilRefused` after it was asked, counting each read, recording the comps followed, and pushing a graph change with `pushTheCompGraphChanged`. */
function countingBackend() {
  const served: { graphTypes: string[]; gain: number; refusal: string | null; msUntilRefused: number } = { graphTypes: ["A"], gain: 0.5, refusal: null, msUntilRefused: 0 };
  const reads = { graph: 0 };
  const compsFollowed = new Set<string>();
  const compGraphChangedListeners = new Set<(comp: string, inputValueChange: CompGraphInputValueChange | null) => void>();
  const pushTheCompGraphChanged = (comp: string, inputValueChange: CompGraphInputValueChange | null = null) => {
    for (const listener of compGraphChangedListeners) listener(comp, inputValueChange);
  };
  const projectTransactionsListeners = new Set<(reading: ProjectTransactionsReading) => void>();
  const announceAProjectTransaction = () => {
    for (const listener of projectTransactionsListeners) listener({ kind: "not_read", because: "a transaction was announced" });
  };
  const backend = {
    followCompGraphChanges: (comp: string): Promise<void> => {
      compsFollowed.add(comp);
      return Promise.resolve();
    },
    stopFollowingCompGraphChanges: (comp: string): Promise<void> => {
      compsFollowed.delete(comp);
      return Promise.resolve();
    },
    onCompGraphChanged: (listener: (comp: string, inputValueChange: CompGraphInputValueChange | null) => void): (() => void) => {
      compGraphChangedListeners.add(listener);
      return () => compGraphChangedListeners.delete(listener);
    },
    onProjectTransactionsChanged: (listener: (reading: ProjectTransactionsReading) => void): (() => void) => {
      projectTransactionsListeners.add(listener);
      return () => projectTransactionsListeners.delete(listener);
    },
    describeCompGraph: (comp: string): Promise<CompGraph> => {
      reads.graph += 1;
      const { refusal, msUntilRefused } = served;
      if (refusal !== null && msUntilRefused > 0) return new Promise((_, reject) => setTimeout(() => reject(new Error(refusal)), msUntilRefused));
      if (refusal !== null) return Promise.reject(new Error(refusal));
      return Promise.resolve(graphOfTheTypes(comp, served.graphTypes, served.gain));
    },
    readNodeContents: (): Promise<ReadNodeContentsToolResult> => Promise.reject(new Error("no node of these graphs holds anything")),
  };
  return { backend, served, reads, compsFollowed, pushTheCompGraphChanged, announceAProjectTransaction };
}

test("two_views_watching_one_comp_share_one_read_and_nothing_is_read_again_until_a_change_is_pushed", async () => {
  vi.useFakeTimers();
  const { backend, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const firstView: CompGraphReading[] = [];
  const secondView: CompGraphReading[] = [];
  const stopFirst = readings.watchCompGraph("main", (reading) => firstView.push(reading));
  const stopSecond = readings.watchCompGraph("main", (reading) => secondView.push(reading));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reads.graph).toBe(1);
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(2);
  expect(firstView.map((reading) => reading.kind)).toEqual(["read"]);
  expect(secondView.map((reading) => reading.kind)).toEqual(["read"]);
  stopFirst();
  stopSecond();
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(2);
});

function listedProjectLoaded(compId: string, load: "loaded" | "not_loaded"): ListedComp {
  return {
    comp: compId,
    project_id: compId,
    display_name: compId,
    location: null,
    state: load === "loaded" ? "running" : "closed",
    node_count: null,
    failed_because: null,
    capture_devices_whose_access_was_never_asked_for: [],
    time_held: false,
    condition: { load, health: "healthy", diagnostics: [] },
    action: null,
    step: null,
  };
}

test("each_transaction_the_projects_feed_announces_reads_again_the_graph_of_each_watched_comp_the_runtime_does_not_list_loaded_and_a_load_or_unload_reads_it_again", async () => {
  vi.useFakeTimers();
  const { backend, served, reads, announceAProjectTransaction } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const closedView: CompGraphReading[] = [];
  readings.watchCompGraph("closed", (reading) => closedView.push(reading));
  readings.watchCompGraph("lobby", () => undefined);
  await vi.advanceTimersByTimeAsync(10);
  readings.takeTheCompsListed([listedProjectLoaded("closed", "not_loaded"), listedProjectLoaded("lobby", "loaded")]);
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(3);
  served.graphTypes = ["A", "B"];
  announceAProjectTransaction();
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(4);
  readings.takeTheCompsListed([listedProjectLoaded("closed", "not_loaded"), listedProjectLoaded("lobby", "not_loaded")]);
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(5);
  expect(closedView.map((reading) => (reading.kind === "read" ? reading.graph.nodes.length : reading.because))).toEqual([1, 2]);
});

test("a_loaded_graph_whose_nodes_take_time_on_the_graphics_card_is_not_read_again_until_a_change_is_pushed", async () => {
  vi.useFakeTimers();
  const { backend, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  readings.takeTheCompsListed([listedProjectLoaded("main", "loaded")]);
  readings.watchCompGraph("main", () => undefined);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reads.graph).toBe(1);
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(2);
});

test("changes_pushed_while_a_read_is_in_flight_read_the_graph_once_more_after_it", async () => {
  const { backend, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  readings.watchCompGraph("main", () => undefined);
  pushTheCompGraphChanged("main");
  pushTheCompGraphChanged("main");
  pushTheCompGraphChanged("main");
  await vi.waitFor(() => expect(reads.graph).toBe(2));
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(reads.graph).toBe(2);
});

test("a_hidden_window_reads_nothing_and_reads_again_once_shown", async () => {
  vi.useFakeTimers();
  const { backend, reads } = countingBackend();
  const readings = new CompGraphReadings(backend);
  readings.setReadingAllowed(false);
  readings.watchCompGraph("main", () => undefined);
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(0);
  readings.setReadingAllowed(true);
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(1);
});

test("a_pushed_change_reads_the_graph_at_once", async () => {
  vi.useFakeTimers();
  const { backend, served, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const graphReadings: CompGraphReading[] = [];
  readings.watchCompGraph("main", (reading) => graphReadings.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(1);
  served.graphTypes = ["A", "B"];
  pushTheCompGraphChanged("main");
  pushTheCompGraphChanged("another-comp");
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(2);
  expect(graphReadings.map((reading) => (reading.kind === "read" ? reading.graph.nodes.map((node) => node.type) : reading.because))).toEqual([["A"], ["A", "B"]]);
});

test("a_comp_is_followed_while_a_view_watches_it_and_the_window_is_shown", async () => {
  vi.useFakeTimers();
  const { backend, reads, compsFollowed, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const stopWatching = readings.watchCompGraph("main", () => undefined);
  expect([...compsFollowed]).toEqual(["main"]);
  readings.setReadingAllowed(false);
  expect([...compsFollowed]).toEqual([]);
  await vi.advanceTimersByTimeAsync(10);
  const readsWhileHidden = reads.graph;
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(readsWhileHidden);
  readings.setReadingAllowed(true);
  expect([...compsFollowed]).toEqual(["main"]);
  stopWatching();
  expect([...compsFollowed]).toEqual([]);
});

test("a_value_change_the_runtime_pushes_reaches_every_view_watching_the_comps_values_and_reads_no_graph", async () => {
  vi.useFakeTimers();
  const { backend, reads, compsFollowed, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const canvasValues: CompInputValuesReading[] = [];
  const propertiesValues: CompInputValuesReading[] = [];
  const stopTheCanvas = readings.watchCompInputValues("main", (reading) => canvasValues.push(reading));
  readings.watchCompInputValues("main", (reading) => propertiesValues.push(reading));
  expect([...compsFollowed]).toEqual(["main"]);
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(1);
  for (const value of [0.6, 0.7, 0.8]) pushTheCompGraphChanged("main", { node: "P0", input: "gain", member: null, value_read: { value, comes_from: "live" } });
  pushTheCompGraphChanged("another-comp", { node: "P0", input: "gain", member: null, value_read: { value: 0.1, comes_from: "live" } });
  await vi.advanceTimersByTimeAsync(10);
  expect(reads.graph).toBe(1);
  const changedTo = (told: CompInputValuesReading[]) => told.map((reading) => (reading.kind === "values" ? reading.values.map((value) => value.value_read.value) : reading.change.value_read.value));
  expect(changedTo(canvasValues)).toEqual([[0.5], 0.6, 0.7, 0.8]);
  expect(changedTo(propertiesValues)).toEqual([[0.5], 0.6, 0.7, 0.8]);
  stopTheCanvas();
  expect([...compsFollowed]).toEqual(["main"]);
});

test("a_value_change_pushed_while_the_graph_is_read_again_is_kept_over_what_that_read_answers", async () => {
  vi.useFakeTimers();
  const { backend, served, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const told: CompInputValuesReading[] = [];
  readings.watchCompInputValues("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  served.gain = 0.6;
  pushTheCompGraphChanged("main");
  pushTheCompGraphChanged("main", { node: "P0", input: "gain", member: null, value_read: { value: 0.9, comes_from: "live" } });
  await vi.advanceTimersByTimeAsync(10);
  const last = told.at(-1);
  expect(last?.kind === "values" && last.values[0]?.value_read).toEqual({ value: 0.9, comes_from: "live" });
});

test("a_node_a_commit_adds_has_its_values_told_before_the_graph_that_draws_it", async () => {
  vi.useFakeTimers();
  const { backend, served, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const told: string[] = [];
  readings.watchCompGraph("main", (reading) => told.push(reading.kind === "read" ? `graph ${reading.graph.nodes.length}` : reading.kind));
  readings.watchCompInputValues("main", (reading) => told.push(reading.kind === "values" ? `values ${reading.values.length}` : reading.kind));
  await vi.advanceTimersByTimeAsync(10);
  served.graphTypes = ["A", "B"];
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(told).toEqual(["values 1", "graph 1", "values 2", "graph 2"]);
});

const nodesOrWhyNot = (told: CompGraphReading[]) => told.map((reading) => (reading.kind === "read" ? reading.graph.nodes.length : reading.because));

test("a_read_that_fails_once_leaves_the_graph_shown_and_is_made_again_after_a_short_pause", async () => {
  vi.useFakeTimers();
  const { backend, served, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const told: CompGraphReading[] = [];
  readings.watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  served.graphTypes = ["A", "B"];
  served.refusal = "the runtime did not answer in time";
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(10);
  expect(nodesOrWhyNot(told)).toEqual([1]);
  served.refusal = null;
  await vi.advanceTimersByTimeAsync(1_000);
  expect(nodesOrWhyNot(told)).toEqual([1, 2]);
  expect(reads.graph).toBe(3);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reads.graph).toBe(3);
});

test("a_graph_stays_shown_while_a_busy_runtime_leaves_two_reads_in_a_row_unanswered", async () => {
  vi.useFakeTimers();
  const { backend, served, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const told: CompGraphReading[] = [];
  readings.watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  served.graphTypes = ["A", "B"];
  served.refusal = "the runtime did not answer in time";
  served.msUntilRefused = 3_000;
  pushTheCompGraphChanged("main");
  await vi.advanceTimersByTimeAsync(6_300);
  expect(reads.graph).toBe(3);
  served.refusal = null;
  await vi.advanceTimersByTimeAsync(8_000);
  expect(nodesOrWhyNot(told)).toEqual([1, 2]);
});

test("a_graph_that_keeps_failing_to_read_says_why_within_two_seconds_however_many_changes_are_pushed_and_shows_again_once_it_reads", async () => {
  vi.useFakeTimers();
  const { backend, served, reads, pushTheCompGraphChanged } = countingBackend();
  const readings = new CompGraphReadings(backend);
  const told: CompGraphReading[] = [];
  readings.watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  served.refusal = "no runtime answers";
  for (let pushed = 0; pushed < 20; pushed += 1) {
    pushTheCompGraphChanged("main");
    await vi.advanceTimersByTimeAsync(1);
  }
  expect(nodesOrWhyNot(told)).toEqual([1]);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(nodesOrWhyNot(told)).toEqual([1, "no runtime answers"]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reads.graph).toBeLessThan(40);
  served.refusal = null;
  await vi.advanceTimersByTimeAsync(8_000);
  expect(nodesOrWhyNot(told)).toEqual([1, "no runtime answers", 1]);
});

test("a_graph_never_read_says_why_at_once_and_is_read_again_only_while_it_is_watched", async () => {
  vi.useFakeTimers();
  const { backend, served, reads } = countingBackend();
  served.refusal = "no runtime answers";
  const readings = new CompGraphReadings(backend);
  const told: CompGraphReading[] = [];
  const stopWatching = readings.watchCompGraph("main", (reading) => told.push(reading));
  await vi.advanceTimersByTimeAsync(10);
  expect(nodesOrWhyNot(told)).toEqual(["no runtime answers"]);
  await vi.advanceTimersByTimeAsync(1_000);
  const readsWhileWatched = reads.graph;
  expect(readsWhileWatched).toBeGreaterThan(1);
  stopWatching();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reads.graph).toBe(readsWhileWatched);
});
