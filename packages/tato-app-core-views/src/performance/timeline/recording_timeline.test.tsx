// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PerformanceRecordingBlockAsked, PerformanceRecordingStretchAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { blockMadeUp, LASTED_NS, MS, picturesMadeUp, recordingMadeUp } from "./recording_made_up_test_support";
import { SavedRecording } from "./saved_recording";
import { PIXELS_OF_THE_WHOLE_RECORDING } from "./stretch_reading";

const CANVAS_WIDTH = 800;

beforeEach(() => {
  // The page has no layout here, so each canvas is measured as one of this size as soon as it is watched.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(CANVAS_WIDTH);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly measure: () => void) {}
      observe(): void {
        this.measure();
      }
      disconnect(): void {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The recording made up, opened, with the stretches and the rows of pictures it was read for. */
async function opened(refusalOfAStretch: string | null = null, refusalOfABlock: string | null = null, runsStandFor = 1) {
  const blocksAsked: PerformanceRecordingBlockAsked[] = [];
  const stretches: PerformanceRecordingStretchAsked[] = [];
  const picturesOf: (number | null)[] = [];
  const answers: Record<string, unknown> = {
    readAStretchOfAPerformanceRecording: async (_recording: string, stretch: PerformanceRecordingStretchAsked) => {
      stretches.push(stretch);
      if (refusalOfAStretch !== null && stretch.to_ns !== null) return { kind: "not_read", because: refusalOfAStretch };
      return { kind: "read", read: recordingMadeUp(stretch.from_ns, stretch.to_ns ?? LASTED_NS, runsStandFor) };
    },
    readThePicturesOfAPerformanceRecording: async (_recording: string, row: number | null) => (picturesOf.push(row), { kind: "read", read: picturesMadeUp() }),
    readABlockOfAPerformanceRecording: async (_recording: string, block: PerformanceRecordingBlockAsked) => (blocksAsked.push(block), refusalOfABlock === null ? { kind: "read", read: blockMadeUp(block) } : { kind: "not_read", because: refusalOfABlock }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) });
  await act(async () => render(<SavedRecording connection={connection} recording="r1" />));
  return { stretches, picturesOf, blocksAsked };
}

const press = (key: string) => act(async () => fireEvent.keyDown(screen.getByRole("application", { name: "Timeline" }), { key }));
const chosen = () => screen.getByRole("status").textContent;
const rowsShown = () => [...document.querySelectorAll("[data-recording-row], [data-recording-group]")].map((row) => row.getAttribute("data-recording-row") ?? row.getAttribute("data-recording-group"));

test("the rows are grouped by node, the newest picture first, and one that holds nothing is left out", async () => {
  await opened();
  expect(rowsShown()).toEqual(["Scene Render, picture", "Newest picture", "Scene Render", "Runs", "Steps", "instances", "Project", "Markers", "Events lost"]);
  expect(document.querySelector('[data-recording-row="instances"]')?.textContent).toBe("instances0 to 7");
});

test("a group folds and unfolds", async () => {
  await opened();
  fireEvent.click(screen.getByRole("button", { name: "Scene Render", expanded: true }));
  expect(rowsShown()).toEqual(["Scene Render, picture", "Newest picture", "Scene Render", "Project", "Markers", "Events lost"]);
  fireEvent.click(screen.getByRole("button", { name: "Scene Render", expanded: false }));
  expect(rowsShown()).toContain("Steps");
});

test("the arrow keys reach every kind of block and read it out", async () => {
  await opened();
  await press("ArrowRight");
  expect(chosen()).toBe("Picture of tick 500 newest for 10 ms, 1.0 ticks, Scene Render, at 0.00600 s");
  await press("ArrowRight");
  await press("ArrowRight");
  expect(chosen()).toBe("Picture of tick 502 newest for 20 ms, 2.0 ticks, Scene Render, at 0.02600 s");
  await press("ArrowDown");
  expect(chosen()).toBe("Scene Render 4 ms, Scene Render, runs, tick 502, at 0.02000 s");
  await press("ArrowRight");
  await press("ArrowDown");
  expect(chosen()).toBe("render 2 ms, Scene Render, steps, tick 503, at 0.03100 s, raised");
  await press("ArrowDown");
  expect(chosen()).toBe("upload 1 ms, Scene Render, steps, tick 503, at 0.03150 s");
  await press("ArrowDown");
  expect(chosen()).toBe("Before the cue Project, markers, at 0.04500 s");
  await press("ArrowDown");
  expect(chosen()).toBe("events lost 10 ms, Project, events lost, 1,200 lost, at 0.06000 s");
  await press("Escape");
  expect(chosen()).toBe("");
});

test("zooming to a block reads the stretch around it once, as fine as it is shown, and moving within it reads nothing", async () => {
  const { stretches } = await opened();
  expect(stretches).toEqual([{ from_ns: 0, to_ns: null, pixels: PIXELS_OF_THE_WHOLE_RECORDING }]);
  for (const key of ["ArrowRight", "ArrowDown", "End", "Home", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter"]) await press(key);
  expect(chosen()).toContain("tick 505");
  // 4 ms fills six tenths of what is shown, and as much is read on both sides.
  expect(stretches).toHaveLength(2);
  const read = stretches[1];
  expect(read?.from_ns).toBeCloseTo(52 * MS - 10 * MS, -2);
  expect(read?.to_ns).toBeCloseTo(52 * MS + 10 * MS, -2);
  expect(read?.pixels).toBe(CANVAS_WIDTH * 3);
  await press("ArrowLeft");
  await press("ArrowRight");
  expect(chosen()).toContain("tick 505");
  expect(stretches.length).toBeLessThanOrEqual(4);
});

test("a stretch the runtime refuses says why over what is still drawn, and is asked for once", async () => {
  const { stretches } = await opened("the recording was deleted");
  await press("+");
  await press("+");
  await press("+");
  expect(screen.getByRole("alert").textContent).toContain("This stretch wasn't read: the recording was deleted");
  const askedFor = stretches.length;
  await act(async () => undefined);
  expect(stretches).toHaveLength(askedFor);
  await press("0");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(rowsShown()).toContain("Runs");
});

const chooseTheSlowStep = async () => {
  for (const key of ["ArrowRight", "ArrowDown", "ArrowDown", "ArrowRight"]) await press(key);
};
const panel = () => document.querySelector("[data-recording-block-panel]");

test("choosing a step shows its time beside its median, and a row of what ran then chooses that", async () => {
  const { blocksAsked } = await opened();
  await press("ArrowRight");
  expect(panel()).toBeNull();
  await press("Escape");
  await chooseTheSlowStep();
  expect(blocksAsked.at(-1)).toEqual({ row: 3, depth: 0, from_ns: 31 * MS, to_ns: 31 * MS });
  expect(document.querySelector("[data-recording-block-facts]")?.textContent).toBe("Time10 msMedian time2 ms, of 3NodeScene RenderTick503Start1 ms after its tickProcessor0.5 ms");
  const ran = () => [...document.querySelectorAll("[data-recording-ran-at-the-same-time]")];
  expect(ran().map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent))).toEqual([
    ["2 runs", "Scene Render", "8 ms"],
    ["Bloom and 4 more", "Scene Render", "3 ms"],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Scene Render", expanded: true }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "2 runs" })));
  expect(blocksAsked.at(-1)).toEqual({ row: 1, depth: 0, from_ns: 40 * MS, to_ns: 40 * MS });
  expect(chosen()).toBe("Scene Render 4 ms, Scene Render, runs, tick 504, at 0.04000 s");
  expect(rowsShown()).toContain("Runs");
  expect(document.activeElement).toBe(screen.getByRole("application", { name: "Timeline" }));
});

test("of several drawn as one the longest is chosen, and stays so however the timeline is zoomed", async () => {
  const { blocksAsked } = await opened(null, null, 3);
  await press("ArrowRight");
  await press("ArrowDown");
  const askedFor = blocksAsked.length;
  // Three drawn as one from 0 to 4 ms, the longest of them beginning at 2 ms.
  expect(blocksAsked.at(-1)).toEqual({ row: 1, depth: 0, from_ns: 0, to_ns: 4 * MS - 1 });
  expect(chosen()).toBe("render 10 ms, Scene Render, at 0.00200 s");
  await press("Enter");
  expect(chosen()).toBe("render 10 ms, Scene Render, at 0.00200 s");
  expect(blocksAsked).toHaveLength(askedFor);
});

test("pressing a spike or a key on them chooses that block, on the lane it is on", async () => {
  const { blocksAsked } = await opened();
  await chooseTheSlowStep();
  const askedFor = blocksAsked.length;
  const spikes = screen.getByRole("slider", { name: "The time each render took" });
  vi.spyOn(spikes, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, CANVAS_WIDTH, 80));
  await act(async () => fireEvent.click(spikes, { clientX: 0.6 * CANVAS_WIDTH }));
  expect(blocksAsked).toHaveLength(askedFor);
  await act(async () => fireEvent.click(spikes, { clientX: 0.21 * CANVAS_WIDTH + 2 }));
  expect(blocksAsked.at(-1)).toEqual({ row: 3, depth: 1, from_ns: 21 * MS, to_ns: 21 * MS });
  await act(async () => fireEvent.keyDown(spikes, { key: "Home" }));
  expect(blocksAsked.at(-1)).toEqual({ row: 3, depth: 0, from_ns: 1 * MS, to_ns: 1 * MS });
});

test("a block the runtime refuses says why, and a point and lost events are asked nothing of", async () => {
  const { blocksAsked } = await opened(null, "the recording was deleted");
  await chooseTheSlowStep();
  expect(panel()?.textContent).toBe("This block wasn't read: the recording was deleted");
  const askedFor = blocksAsked.length;
  await press("ArrowDown");
  await press("ArrowDown");
  expect(chosen()).toContain("Before the cue");
  await press("ArrowDown");
  expect(chosen()).toContain("events lost");
  expect(panel()).toBeNull();
  expect(blocksAsked).toHaveLength(askedFor + 1);
});
