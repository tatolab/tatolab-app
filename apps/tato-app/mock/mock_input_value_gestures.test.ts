// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import type { InputAddress } from "@tatolab/tato-app-view-sdk/pin_model/node_inputs";
import { createInputValues } from "@tatolab/tato-app-view-sdk/pin_services/input_values";
import { CompGraphReadings } from "../src/renderer/view_host/comp_graph_readings";
import { createMockTatolabBackend } from "./mock_tatolab_backend";
import { readMockTatolabOptions } from "./mock_tatolab_options";

afterEach(() => {
  vi.useRealTimers();
});

const MAIN = "pulse-stage-main-111b09";
const PULSE_STAGE_FOLDER = "/Users/jonathanf/projects/pulse-stage";

it("a drag on an input's value is live while it moves, reads no graph, and is one commit and one history entry on release, and the value shown follows the graph through an undo", async () => {
  vi.useFakeTimers();
  const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("")));
  let graphReads = 0;
  const host = new CompGraphReadings({
    ...backend,
    describeCompGraph: (compId) => {
      graphReads += 1;
      return backend.describeCompGraph(compId);
    },
  });
  const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
    await vi.advanceTimersByTimeAsync(100);
    return answering;
  };
  const inputValues = createInputValues({
    transactInTheProject: (_projectFolder, operations, sending) => backend.transactInTheOpenProject([...operations], sending.mode, sending.idempotencyKey),
    newGestureIdempotencyKey: () => "drag-of-the-spin",
  });
  const historyLength = async () => {
    const reading = await settled(backend.readOpenProjectTransactions());
    return reading.kind === "read" ? reading.project_transactions.transactions.length : -1;
  };
  host.takeTheCompsListed((await settled(backend.getTatolabStatus())).projects);
  host.watchCompInputValues(MAIN, (reading) => inputValues.takeTheInputValues(PULSE_STAGE_FOLDER, reading));
  const graph = await settled(backend.describeCompGraph(MAIN));
  const kaleidoscope = graph.nodes.find((node) => node.name === "kaleidoscope");
  if (kaleidoscope === undefined || typeof graph.asset !== "string") return expect.unreachable("the main stream holds the kaleidoscope");
  const spin: InputAddress = { graph: { project_folder: PULSE_STAGE_FOLDER, comp_asset: graph.asset, level: [] }, node_id: kaleidoscope.id, input: "spin", member: null };
  expect(inputValues.shownValue(spin)).toEqual({ value: 0, comes_from: "default" });
  const entriesBefore = await historyLength();
  const readsBeforeTheDrag = graphReads;

  const drag = inputValues.beginGesture(spin, "commit");
  drag.move(0.8);
  await vi.advanceTimersByTimeAsync(10);
  drag.move(0.6);
  drag.move(0.4);
  await settled(Promise.resolve());
  expect(inputValues.shownValue(spin)).toEqual({ value: 0.4, comes_from: "live" });
  expect(graphReads).toBe(readsBeforeTheDrag);
  expect(await historyLength()).toBe(entriesBefore);
  drag.release(0.25);
  await settled(Promise.resolve());
  expect(inputValues.shownValue(spin)).toEqual({ value: 0.25, comes_from: "saved" });
  expect(graphReads).toBe(readsBeforeTheDrag + 1);
  expect(await historyLength()).toBe(entriesBefore + 1);

  await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
  expect(inputValues.shownValue(spin)).toEqual({ value: 0, comes_from: "default" });
});

it("a value set live from outside the window shows in every frame's store with no graph read", async () => {
  vi.useFakeTimers();
  const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("")));
  let graphReads = 0;
  const host = new CompGraphReadings({
    ...backend,
    describeCompGraph: (compId) => {
      graphReads += 1;
      return backend.describeCompGraph(compId);
    },
  });
  const storeOfAFrame = () => createInputValues({ transactInTheProject: (_projectFolder, operations, sending) => backend.transactInTheOpenProject([...operations], sending.mode, sending.idempotencyKey), newGestureIdempotencyKey: () => "never" });
  const canvas = storeOfAFrame();
  const properties = storeOfAFrame();
  host.watchCompInputValues(MAIN, (reading) => canvas.takeTheInputValues(PULSE_STAGE_FOLDER, reading));
  host.watchCompInputValues(MAIN, (reading) => properties.takeTheInputValues(PULSE_STAGE_FOLDER, reading));
  const reading = backend.describeCompGraph(MAIN);
  await vi.advanceTimersByTimeAsync(100);
  const graph = await reading;
  const kaleidoscope = graph.nodes.find((node) => node.name === "kaleidoscope");
  if (kaleidoscope === undefined || typeof graph.asset !== "string") return expect.unreachable("the main stream holds the kaleidoscope");
  const spin: InputAddress = { graph: { project_folder: PULSE_STAGE_FOLDER, comp_asset: graph.asset, level: [] }, node_id: kaleidoscope.id, input: "spin", member: null };
  const readsBeforeTheSet = graphReads;

  const setFromAShell = backend.transactInTheOpenProject([{ operation: "set_node_input_value", comp: graph.asset, node: kaleidoscope.id, input: "spin", value: 0.3 }], "live", null);
  await vi.advanceTimersByTimeAsync(100);
  await setFromAShell;
  expect(canvas.shownValue(spin)).toEqual({ value: 0.3, comes_from: "live" });
  expect(properties.shownValue(spin)).toEqual({ value: 0.3, comes_from: "live" });
  expect(graphReads).toBe(readsBeforeTheSet);
});

it("a drag on a Graph Input's value released live in Perform leaves no history entry, and Back to saved shows its saved value again", async () => {
  vi.useFakeTimers();
  const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("")));
  const host = new CompGraphReadings(backend);
  const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
    await vi.advanceTimersByTimeAsync(100);
    return answering;
  };
  const inputValues = createInputValues({
    transactInTheProject: (_projectFolder, operations, sending) => backend.transactInTheOpenProject([...operations], sending.mode, sending.idempotencyKey),
    newGestureIdempotencyKey: () => "never-committed",
  });
  const historyLength = async () => {
    const reading = await settled(backend.readOpenProjectTransactions());
    return reading.kind === "read" ? reading.project_transactions.transactions.length : -1;
  };
  host.watchCompInputValues(MAIN, (reading) => inputValues.takeTheInputValues(PULSE_STAGE_FOLDER, reading));
  const graph = await settled(backend.describeCompGraph(MAIN));
  const speedInput = graph.nodes.find((node) => node.components.graph_interface?.port === "speed");
  if (speedInput === undefined || typeof graph.asset !== "string") return expect.unreachable("the main stream declares speed");
  const speed: InputAddress = { graph: { project_folder: PULSE_STAGE_FOLDER, comp_asset: graph.asset, level: [] }, node_id: speedInput.id, input: "value", member: null };
  expect(inputValues.shownValue(speed)).toEqual({ value: 1, comes_from: "saved" });
  const entriesBefore = await historyLength();

  const drag = inputValues.beginGesture(speed, "live");
  drag.move(0.7);
  await settled(Promise.resolve());
  drag.release(0.9);
  await settled(Promise.resolve());
  expect(inputValues.shownValue(speed)).toEqual({ value: 0.9, comes_from: "live" });
  expect(await historyLength()).toBe(entriesBefore);
  expect((await settled(backend.describeCompGraph(MAIN))).nodes.find((node) => node.id === speedInput.id)?.components.graph_interface?.current_value).toBe(0.9);

  inputValues.clear(speed, "live");
  await settled(Promise.resolve());
  expect(inputValues.shownValue(speed)).toEqual({ value: 1, comes_from: "saved" });
  expect(await historyLength()).toBe(entriesBefore);
});
