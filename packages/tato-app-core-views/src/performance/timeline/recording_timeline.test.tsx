// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { PerformanceRecordingBlockAsked, PerformanceRecordingPart, PerformanceRecordingSearch, PerformanceRecordingStretchAsked, SavedRecordingOnTheWire, TotalOfARecordedMesh, TotalOfRecordedBlocks, WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ShaderNumbersTable } from "./counted_tables";
import { blockMadeUp, COMPUTING_MADE_UP, drawingMadeUp, foundInTheOneMadeUp, LASTED_NS, latePicturesMadeUp, logLinesMadeUp, MS, picturesMadeUp, recordingMadeUp, totalsMadeUp } from "./recording_made_up_test_support";
import { SavedRecording } from "./saved_recording";
import { PIXELS_OF_THE_WHOLE_RECORDING } from "./stretch_reading";

const CANVAS_WIDTH = 800;

beforeEach(() => {
  // The page has no layout here, so each canvas is measured as one of this size as soon as it is watched.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(CANVAS_WIDTH);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly measure: (entries: never[]) => void) {}
      observe(): void {
        this.measure([]);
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

/** The recording made up as the runtime lists it. */
const LISTED: SavedRecordingOnTheWire = { recording_id: "r1", name: "Made up", is_kept: false, project_id: "p", project_name: "Virtual set", comp_name: "main", runtime_version: "0.68.2", began_at_unix_ms: 1_000, path: "/r1.pftrace", bytes: 9 };
const DRAWN_BY = { pass: "Opaque", node: "Scene Render", counted_in_passes: 2 };
/** Three meshes: one no pixel ran for, one most ran for, and one without a name. */
const MESHES_MADE_UP: readonly TotalOfARecordedMesh[] = [
  { ...DRAWN_BY, mesh: "/Sign", instances: 1, triangles: 900, triangles_after_clipping: 0, pixel_shader_runs: 0 },
  { ...DRAWN_BY, mesh: "/Road", instances: 1, triangles: 256, triangles_after_clipping: 200, pixel_shader_runs: 90_000 },
  { ...DRAWN_BY, mesh: null, instances: 4, triangles: 1_200, triangles_after_clipping: 1_100, pixel_shader_runs: 4_800 },
];

/** The recording made up, opened, with the stretches and the rows of pictures it was read for. */
async function opened(refusalOfAStretch: string | null = null, refusalOfABlock: string | null = null, runsStandFor = 1, totals = totalsMadeUp(), workOfTheBlock: WorkOfAGraphicsPass | null = null, listed: Partial<SavedRecordingOnTheWire> = {}) {
  const blocksAsked: PerformanceRecordingBlockAsked[] = [];
  const stretches: PerformanceRecordingStretchAsked[] = [];
  const picturesOf: (number | null)[] = [];
  const partsTotaled: PerformanceRecordingPart[] = [];
  const partsWhoseLogWasRead: PerformanceRecordingPart[] = [];
  const latePicturesOf: (number | null)[] = [];
  const searches: PerformanceRecordingSearch[] = [];
  const countsRead: string[] = [];
  const answers: Record<string, unknown> = {
    readAStretchOfAPerformanceRecording: async (_recording: string, stretch: PerformanceRecordingStretchAsked) => {
      stretches.push(stretch);
      if (refusalOfAStretch !== null && stretch.to_ns !== null) return { kind: "not_read", because: refusalOfAStretch };
      return { kind: "read", read: recordingMadeUp(stretch.from_ns, stretch.to_ns ?? LASTED_NS, runsStandFor) };
    },
    readThePicturesOfAPerformanceRecording: async (_recording: string, row: number | null) => (picturesOf.push(row), { kind: "read", read: { ...picturesMadeUp(), row: row ?? 1 } }),
    readABlockOfAPerformanceRecording: async (_recording: string, block: PerformanceRecordingBlockAsked) => (blocksAsked.push(block), refusalOfABlock === null ? { kind: "read", read: { ...blockMadeUp(block), graphics_work: workOfTheBlock } } : { kind: "not_read", because: refusalOfABlock }),
    readTheTotalsOfAPerformanceRecording: async (_recording: string, part: PerformanceRecordingPart) => (partsTotaled.push(part), { kind: "read", read: totals }),
    readTheLogLinesOfAPerformanceRecording: async (_recording: string, part: PerformanceRecordingPart) => (partsWhoseLogWasRead.push(part), { kind: "read", read: logLinesMadeUp() }),
    readTheLatePicturesOfAPerformanceRecording: async (_recording: string, row: number | null) => (latePicturesOf.push(row), { kind: "read", read: row === 1 ? latePicturesMadeUp() : { ...latePicturesMadeUp(), node: "Compositor", late_picture_count: 0, late_pictures: [] } }),
    readTheMeshesOfAPerformanceRecording: async (recording: string) => (countsRead.push(`meshes of ${recording}`), { kind: "read", read: { meshes: MESHES_MADE_UP, more: true } }),
    readTheShaderNumbersOfAPerformanceRecording: async (recording: string) => (countsRead.push(`numbers of ${recording}`), { kind: "read", read: { numbers: [{ ...DRAWN_BY, number: "lights", told: 9_000, average: 19.107, most: 41 }, { ...DRAWN_BY, number: "mirrored", told: 9_000, average: 0.002, most: 114 }], more: false } }),
    findABlockOfAPerformanceRecording: async (_recording: string, search: PerformanceRecordingSearch) => (searches.push(search), search.words === "refuse" || search.number === 11 ? { kind: "not_read", because: "the recording was deleted" } : { kind: "read", read: foundInTheOneMadeUp(search) }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) });
  await act(async () => render(<SavedRecording connection={connection} recording="r1" listed={{ ...LISTED, ...listed }} />));
  return { stretches, picturesOf, blocksAsked, partsTotaled, partsWhoseLogWasRead, latePicturesOf, searches, countsRead };
}

const press = (key: string) => act(async () => fireEvent.keyDown(screen.getByRole("application", { name: "Timeline" }), { key }));
const chosen = () => document.querySelector("[data-recording-chosen-block]")?.textContent;
const rowsShown = () => [...document.querySelectorAll("[data-recording-row], [data-recording-group]")].map((row) => row.getAttribute("data-recording-row") ?? row.getAttribute("data-recording-group"));

test("the rows are grouped by node, the newest picture first, and one that holds nothing is left out", async () => {
  await opened();
  expect(rowsShown()).toEqual(["Scene Render, picture", "Newest picture", "Scene Render", "Runs", "Steps", "instances", "Project", "Markers", "Events lost", "Processor cores", "Scene Render", "Process: runtime, every project", "Memory", "Graphics card", "Clock"]);
  expect(document.querySelector('[data-recording-row="instances"]')?.textContent).toBe("instances2 to 7");
  expect(document.querySelector('[data-recording-row="Clock"]')?.textContent).toBe("Clock1,905 MHz");
});

test("a group folds and unfolds", async () => {
  await opened();
  fireEvent.click(screen.getByRole("button", { name: "Scene Render", expanded: true }));
  expect(rowsShown()).toEqual(["Scene Render, picture", "Newest picture", "Scene Render", "Project", "Markers", "Events lost", "Processor cores", "Scene Render", "Process: runtime, every project", "Memory", "Graphics card", "Clock"]);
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
  expect(document.querySelector("[data-recording-block-facts]")?.textContent).toBe("Time10 msMedian time2 ms, of 3NodeScene RenderTick503Start1 ms after its tickProcessor0.5 msCore5, then 7");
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

const chooseTheTab = (name: string) => act(async () => fireEvent.click(screen.getByRole("tab", { name })));
const partShown = () => document.querySelector("[data-recording-stretch-chosen]")?.textContent;

/** Drag across the timeline from one share of its width through others to the last, pressing `keyOnTheWay` before letting go. */
async function dragAcross(from: number, through: number | number[], keys: { shiftKey?: boolean } = {}, keyOnTheWay?: string, down = 0) {
  const shares = [through].flat();
  const canvas = screen.getByRole("application", { name: "Timeline" }).querySelector("canvas");
  if (canvas === null) throw new Error("the timeline has no canvas");
  canvas.setPointerCapture = () => undefined;
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, CANVAS_WIDTH, 300));
  await act(async () => fireEvent.pointerDown(canvas, { button: 0, clientX: from * CANVAS_WIDTH, clientY: down, ...keys }));
  for (const share of shares) await act(async () => fireEvent.pointerMove(canvas, { clientX: share * CANVAS_WIDTH, clientY: down }));
  if (keyOnTheWay !== undefined) await press(keyOnTheWay);
  await act(async () => fireEvent.pointerUp(canvas, { clientX: (shares.at(-1) ?? from) * CANVAS_WIDTH, clientY: down }));
}

test("a drag that comes back to where it began, or is escaped, leaves the stretch chosen before", async () => {
  const { partsTotaled } = await opened();
  await dragAcross(0.2, 0.5);
  await dragAcross(0.6, [0.8, 0.6]);
  await dragAcross(0.6, 0.8, {}, "Escape");
  expect(partShown()).toBe("30 ms from 0.0200 s");
  expect(partsTotaled).toHaveLength(1);
});

test("a timeline zoomed during a drag chooses what is under the pointer when it is let go", async () => {
  const { partsTotaled } = await opened();
  await dragAcross(0.5, 0.9, {}, "+");
  // Zoomed by 1.6 around its middle, 62.5 ms are shown from 18.75 ms.
  expect(partsTotaled).toEqual([{ from_ns: 50 * MS, to_ns: 75 * MS }]);
});

test("dragging across the timeline chooses a stretch and totals it, either way, and Escape goes back to the whole recording", async () => {
  const { partsTotaled } = await opened();
  expect(partShown()).toBe("Whole recording, 100 ms");
  expect(partsTotaled).toEqual([]);
  await dragAcross(0.5, 0.2);
  expect(partsTotaled).toEqual([{ from_ns: 20 * MS, to_ns: 50 * MS }]);
  expect(partShown()).toBe("30 ms from 0.0200 s");
  expect(screen.getByRole("tab", { name: "Totals" }).getAttribute("aria-selected")).toBe("true");
  await chooseTheTab("Flame graph");
  expect(partsTotaled).toHaveLength(1);
  await press("Escape");
  expect(partShown()).toBe("Whole recording, 100 ms");
  expect(partsTotaled.at(-1)).toEqual({ from_ns: 0, to_ns: LASTED_NS });
});

test("dragging with Shift held moves the timeline and chooses no stretch", async () => {
  await opened();
  await press("+");
  await dragAcross(0.5, 0.4, { shiftKey: true });
  expect(partShown()).toBe("Whole recording, 100 ms");
  expect(document.querySelector("[data-recording-shown]")?.textContent).toBe("62.5 ms from 0.0250 s");
});

test("S makes the time of the block chosen the stretch", async () => {
  const { partsTotaled } = await opened();
  await press("ArrowRight");
  await press("ArrowDown");
  await press("ArrowRight");
  await press("s");
  expect(partsTotaled).toEqual([{ from_ns: 10 * MS, to_ns: 14 * MS }]);
});

test("the totals state each step's own time apart from the steps inside of it, by the figure whose heading is pressed", async () => {
  await opened();
  await chooseTheTab("Totals");
  const rows = () => [...document.querySelectorAll("[data-recording-total]")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));
  expect(rows()).toEqual([
    ["run Scene Render", "Scene Render", "Runs", "10", "40 ms", "30 ms", "4 ms", "4 ms"],
    ["Bloom Scene Render", "Scene Render", "Graphics passes", "5", "12 ms", "12 ms", "2 ms", "6 ms"],
    ["render Scene Render", "Scene Render", "Steps", "2", "10 ms", "8 ms", "2 ms", "8 ms"],
    ["upload in render Scene Render", "Scene Render", "Steps", "1", "2 ms", "2 ms", "2 ms", "2 ms"],
  ]);
  fireEvent.click(screen.getByRole("button", { name: "Longest" }));
  expect(rows().map(([name]) => name?.split(" ")[0])).toEqual(["render", "Bloom", "run", "upload"]);
  expect(screen.getByRole("columnheader", { name: "Longest" }).getAttribute("aria-sort")).toBe("descending");
});

test("the totals of a recording that counts have what the graphics card did in each pass, the most of the count pressed first", async () => {
  const made = totalsMadeUp();
  const totals = made.totals.flatMap((total): TotalOfRecordedBlocks[] =>
    total.name === "Bloom"
      ? [{ ...total, median_graphics_work: COMPUTING_MADE_UP, graphics_work_in_all: { ...COMPUTING_MADE_UP, bytes_uploaded: 15_000_000 } }, { ...total, name: "Opaque", inside_of: null, lasted_ns_in_all: 1, median_graphics_work: drawingMadeUp(9_000) }]
      : [{ ...total, inside_of: null }],
  );
  await opened(null, null, 1, { ...made, totals });
  await chooseTheTab("Totals");
  expect(document.querySelectorAll("[data-recording-total]").length).toBe(5);
  fireEvent.click(screen.getByRole("button", { name: "Graphics work" }));
  const passesShown = () => [...document.querySelectorAll("[data-recording-total]")].map((row) => row.getAttribute("data-recording-total"));
  const cellsUnder = (heading: string) => {
    const place = [...document.querySelectorAll("[data-recording-totals] th")].findIndex((cell) => cell.textContent === heading);
    return [...document.querySelectorAll("[data-recording-total]")].map((row) => row.children[place]?.textContent);
  };
  expect(passesShown()).toEqual(["Bloom", "Opaque"]);
  expect(cellsUnder("Picture")).toEqual(["", "1920 × 1080"]);
  expect(cellsUnder("Runs per pixel")).toEqual(["", "2.00"]);
  expect(cellsUnder("Workgroups")).toEqual(["32,400", ""]);
  expect(cellsUnder("Uploaded in all")).toEqual(["15 MB", ""]);
  expect(screen.getByText("The median of one pass, the longest in all first")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Triangles" }));
  expect(screen.queryByText("The median of one pass, the longest in all first")).toBeNull();
  expect(passesShown()).toEqual(["Opaque", "Bloom"]);
  await chooseTheTab("Logs");
  await chooseTheTab("Totals");
  expect(passesShown().length, "still what the graphics card did").toBe(2);
});

test("choosing a pass shows what the graphics card did in it", async () => {
  await opened(null, null, 1, totalsMadeUp(), drawingMadeUp(9_000));
  await chooseTheSlowStep();
  expect(document.querySelector("[data-recording-block-facts]")?.textContent).toContain("Core5, then 7Picture1920 × 1080Draws24Instances120Vertices27,000Vertex runs18,000Triangles9,000After clipping8,000Pixel runs4,147,200Runs per pixel2.00");
});

test("a bar of the flame graph says its share, fills the width when pressed, and lets go when pressed again", async () => {
  await opened();
  await chooseTheTab("Flame graph");
  const render = () => screen.getByRole("button", { name: "render: 10 ms, 25% of Scene Render, 8 ms its own, 2 times" });
  expect(render().style.width).toBe("calc(25% - 1px)");
  fireEvent.click(render());
  expect(render().style.width).toBe("calc(100% - 1px)");
  fireEvent.click(render());
  expect(render().style.width).toBe("calc(25% - 1px)");
  fireEvent.keyDown(render(), { key: "ArrowDown" });
  expect(document.activeElement?.textContent).toBe("upload 2 ms");
});

test("choosing a log line moves the timeline to it and opens its group", async () => {
  const { partsWhoseLogWasRead } = await opened();
  await chooseTheTab("Logs");
  expect(partsWhoseLogWasRead).toEqual([{ from_ns: 0, to_ns: LASTED_NS }]);
  for (let presses = 0; presses < 4; presses += 1) await press("+");
  await press("ArrowRight");
  await press("Home");
  fireEvent.click(screen.getByRole("button", { name: "Scene Render", expanded: true }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "late by 3 ms" })));
  expect(chosen()).toBe("late by 3 ms warn, Scene Render, at 0.07000 s");
  expect(rowsShown()).toContain("Steps");
  const shown = document.querySelector("[data-recording-shown]")?.textContent ?? "";
  const [, length = "0", from = "0"] = /^([\d.]+) ms from ([\d.]+) s$/.exec(shown) ?? [];
  expect(Number(from) * 1_000).toBeLessThanOrEqual(70);
  expect(Number(from) * 1_000 + Number(length)).toBeGreaterThanOrEqual(70);
  const line = screen.getByRole("button", { name: "late by 3 ms", current: true });
  fireEvent.keyDown(line, { key: "ArrowUp" });
  expect(document.activeElement?.textContent).toBe("Before the cue");
  expect(line.tabIndex).toBe(-1);
});

test("the late pictures say what counts as late, and choosing one shows its gap on the timeline and what ran the longest in it", async () => {
  const { latePicturesOf, partsTotaled } = await opened();
  await chooseTheTab("Late pictures");
  expect(latePicturesOf).toEqual([1]);
  expect(document.querySelector("[data-recording-what-is-late]")?.textContent).toBe("3 of the 9 pictures of Scene Render in the whole recording finished more than 15 ms after the one before. The median is 10 ms. Processor time is that of the runs that ended in the gap, each run whole.");
  const cells = () => [...document.querySelectorAll("[data-recording-late-picture]")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));
  expect(cells()).toEqual([
    ["Tick 504", "0.0460 s", "20 ms", "8 ms", "7 ms", "12 ms", "3 ms", "0 ns"],
    ["On no tick", "0.0960 s", "16 ms", "8 ms", "", "12 ms", "3 ms", "0 ns"],
  ]);
  expect(screen.getByText("The 2 with the longest gaps are shown.")).toBeTruthy();
  expect(screen.queryByRole("list", { name: "Ran the longest in this gap" })).toBeNull();
  const late = screen.getByRole("button", { name: "Tick 504" });
  await act(async () => fireEvent.click(late));
  expect([...screen.getByRole("list", { name: "Ran the longest in this gap" }).children].map((ran) => ran.textContent)).toEqual(["12 msBloom Scene Render, graphics passes, 2 times", "8 msScene Render runs"]);
  expect(late.getAttribute("aria-current")).toBe("true");
  expect(document.querySelector("[data-recording-stretch-chosen]")?.textContent).toBe("20 ms from 0.0260 s");
  expect(document.querySelector("[data-recording-shown]")?.textContent).toBe("33.3 ms from 0.0193 s");
  fireEvent.keyDown(late, { key: "ArrowDown" });
  expect(document.activeElement?.textContent).toBe("On no tick");
  await chooseTheTab("Totals");
  expect(partsTotaled).toEqual([{ from_ns: 26 * MS, to_ns: 46 * MS }]);
  await chooseTheTab("Late pictures");
  expect(latePicturesOf).toEqual([1]);
});

test("the late pictures are those of the node chosen for the time between pictures", async () => {
  const { latePicturesOf } = await opened();
  await chooseTheTab("Late pictures");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pictures of: Scene Render" })));
  await act(async () => fireEvent.click(screen.getByRole("menuitemradio", { name: "Compositor" })));
  expect(latePicturesOf).toEqual([1, 15]);
  expect(document.querySelector("[data-recording-what-is-late]")?.textContent).toBe("None of the 9 pictures of Compositor in the whole recording finished more than 15 ms after the one before. The median is 10 ms.");
  expect(document.querySelector("[data-recording-late-pictures]")).toBeNull();
});

const find = async (words: string) => {
  vi.useFakeTimers();
  try {
    fireEvent.change(screen.getByRole("textbox", { name: "Find in the recording" }), { target: { value: words } });
    await act(async () => vi.advanceTimersByTimeAsync(200));
  } finally {
    vi.useRealTimers();
  }
};
const findProgress = () => document.querySelector("[data-find-progress]")?.textContent;
const pressInTheFindBar = (key: string, more: { shiftKey?: boolean } = {}) => act(async () => fireEvent.keyDown(screen.getByRole("textbox", { name: "Find in the recording" }), { key, ...more }));

test("a search counts the blocks its words are in, steps through them round to the first, and closes to the timeline", async () => {
  const { searches } = await opened();
  await press("/");
  await find("RENDER");
  expect(searches).toEqual([{ words: "RENDER", number: null, from_ns: 0 }]);
  expect(findProgress()).toBe("1 of 12");
  expect(chosen()).toBe("Scene Render 4 ms, Scene Render, runs, tick 500, at 0.00000 s");
  await pressInTheFindBar("Enter");
  expect(findProgress()).toBe("2 of 12");
  expect(chosen()).toContain("render 2 ms");
  await pressInTheFindBar("Enter", { shiftKey: true });
  await pressInTheFindBar("ArrowUp");
  expect(findProgress()).toBe("12 of 12");
  expect(chosen()).toContain("tick 509");
  await pressInTheFindBar("ArrowDown");
  expect(findProgress()).toBe("1 of 12");
  screen.getByRole("application", { name: "Timeline" }).focus();
  await press("/");
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Find in the recording" }));
  await pressInTheFindBar("Escape");
  expect(document.querySelector("[data-recording-find-bar]")).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("application", { name: "Timeline" }));
});

test("two steps pressed before the first is answered go two on, and the first found is the next after the block chosen", async () => {
  const { searches } = await opened();
  await press("ArrowRight");
  await press("End");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Find in the recording" })));
  await find("scene");
  expect(searches.at(-1)).toEqual({ words: "scene", number: null, from_ns: 96 * MS });
  await find("render");
  const field = screen.getByRole("textbox", { name: "Find in the recording" });
  await act(async () => {
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyDown(field, { key: "Enter" });
  });
  expect(findProgress()).toBe("3 of 12");
});

test("a step refused says why and can be pressed again", async () => {
  await opened();
  await press("/");
  await find("render");
  await pressInTheFindBar("ArrowUp");
  await pressInTheFindBar("ArrowUp");
  expect(screen.getByRole("alert").textContent).toContain("the recording was deleted");
  expect(findProgress()).toBe("12 of 12");
  await pressInTheFindBar("ArrowDown");
  expect(findProgress()).toBe("1 of 12");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a marker found is one there is nothing more to read of, words in no name say so, and a refusal says why", async () => {
  const { blocksAsked } = await opened();
  await press("/");
  await find("the cue");
  expect(chosen()).toBe("Before the cue Project, markers, at 0.04500 s");
  expect(blocksAsked).toEqual([]);
  await find("glow");
  expect(findProgress()).toBe("No results");
  await find("refuse");
  expect(screen.getByRole("alert").textContent).toContain("The recording wasn't searched: the recording was deleted");
});

test("the block at the other end of the messages a block read is listed, and choosing it moves there", async () => {
  const { blocksAsked } = await opened();
  await chooseTheSlowStep();
  const ends = [...document.querySelectorAll("[data-recording-messages]")].map((row) => [row.getAttribute("data-recording-messages"), ...[...row.querySelectorAll("td")].map((cell) => cell.textContent)]);
  expect(ends).toEqual([
    ["Read from", "Scene Render", "2", "4 ms"],
    ["Sent to", "upload", "1", "1 ms"],
  ]);
  await act(async () => fireEvent.click(document.querySelector('[data-recording-messages="Read from"] button') ?? expect.unreachable("nothing it read from is listed")));
  expect(blocksAsked.at(-1)).toEqual({ row: 1, depth: 0, from_ns: 20 * MS, to_ns: 20 * MS });
});

test("a stretch dragged from near one block's end to near another's beginning measures exactly between them", async () => {
  const { partsTotaled } = await opened();
  // The runs' lane is under the newest picture's group and the heading of its own.
  await dragAcross(0.143, 0.497, {}, undefined, 26 + 26 + 26 + 10);
  expect(partsTotaled).toEqual([{ from_ns: 14 * MS, to_ns: 50 * MS }]);
  expect(partShown()).toBe("36 ms from 0.0140 s");
});

test("a drag that ends by the same edge it began at measures from it to the pointer", async () => {
  const { partsTotaled } = await opened();
  await dragAcross(0.137, 0.1425, {}, undefined, 26 + 26 + 26 + 10);
  expect(partsTotaled).toEqual([{ from_ns: 14 * MS, to_ns: 14.25 * MS }]);
});

test("pressing a marker along the top chooses it and opens its group", async () => {
  await opened();
  fireEvent.click(screen.getByRole("button", { name: "Project", expanded: true }));
  const strip = document.querySelector<HTMLCanvasElement>("[data-recording-moments]") ?? expect.unreachable("there is no strip of moments");
  vi.spyOn(strip, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, CANVAS_WIDTH, 22));
  await act(async () => fireEvent.click(strip, { clientX: 0.3 * CANVAS_WIDTH }));
  expect(chosen()).toBe("");
  await act(async () => fireEvent.click(strip, { clientX: 0.45 * CANVAS_WIDTH + 3 }));
  expect(chosen()).toBe("Before the cue Project, markers, at 0.04500 s");
  expect(rowsShown()).toContain("Markers");
  expect(document.activeElement).toBe(screen.getByRole("application", { name: "Timeline" }));
});

const countedCells = () => [...document.querySelectorAll("[data-recording-counted] tbody tr")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));

test("the meshes are in the runtime's order until a heading is pressed, and one drawn for no pixel says so", async () => {
  const { countsRead } = await opened(null, null, 1, totalsMadeUp(), null, { counts_graphics_work: true, counts_each_mesh: true });
  await chooseTheTab("Meshes");
  expect(countedCells()).toEqual([
    ["/Sign", "Opaque", "Scene Render", "no runs", "900", "0", "0", "1", "2"],
    ["/Road", "Opaque", "Scene Render", "under 0.01", "256", "200", "90,000", "1", "2"],
    ["All without a name", "Opaque", "Scene Render", "0.25", "1,200", "1,100", "4,800", "4", "2"],
  ]);
  expect(screen.getByText("The 3 with the most triangles for each run are shown.")).toBeTruthy();
  const order = () => countedCells().map(([mesh]) => mesh);
  fireEvent.click(screen.getByRole("button", { name: "Pixel runs" }));
  expect(order()).toEqual(["/Road", "All without a name", "/Sign"]);
  expect(screen.getByRole("columnheader", { name: "Pixel runs" }).getAttribute("aria-sort")).toBe("descending");
  fireEvent.click(screen.getByRole("button", { name: "Triangles per run" }));
  expect(order()).toEqual(["/Sign", "All without a name", "/Road"]);
  await chooseTheTab("Totals");
  await chooseTheTab("Meshes");
  expect(countsRead).toEqual(["meshes of r1"]);
});

test("the numbers the shaders told show their average and the most", async () => {
  const { countsRead } = await opened(null, null, 1, totalsMadeUp(), null, { counts_graphics_work: true, counts_shader_numbers: true });
  await chooseTheTab("Shader numbers");
  expect(countedCells()).toEqual([
    ["lights", "Opaque", "Scene Render", "19.11", "41", "9,000", "2"],
    ["mirrored", "Opaque", "Scene Render", "under 0.01", "114", "9,000", "2"],
  ]);
  expect(countsRead).toEqual(["numbers of r1"]);
});

test("a recording that did not count them says how the next one does, and is asked for nothing", async () => {
  const { countsRead } = await opened(null, null, 1, totalsMadeUp(), null, { counts_graphics_work: true });
  const notCounted = () => document.querySelector("[data-recording-not-counted]")?.textContent;
  await chooseTheTab("Meshes");
  expect(notCounted()).toBe("This recording did not count mesh by mesh. The next one does with “Mesh by mesh too” ticked beside Record.");
  await chooseTheTab("Shader numbers");
  expect(notCounted()).toBe("This recording did not count the numbers its shaders tell. The next one does with “Numbers its shaders tell too” ticked beside Record.");
  expect(countsRead).toEqual([]);
});

test("what a recording was made on lists its packages, and one that does not say them says so", async () => {
  const madeOn = () => document.querySelector("[data-recording-made-on]")?.textContent;
  await opened(null, null, 1, totalsMadeUp(), null, { counts_graphics_work: true, packages: [{ name: "tatolab-scene", version: "0.68.2", commit: "9c41e07b2f6d" }] });
  await chooseTheTab("Made on");
  expect(madeOn()).toBe("ProjectVirtual setCompmainRuntime0.68.2Recorded withcard's work countedInstalled packagestatolab-scene0.68.2, commit 9c41e07");
  cleanup();
  await opened();
  await chooseTheTab("Made on");
  expect(madeOn()).toBe("ProjectVirtual setCompmainRuntime0.68.2This recording doesn't say which installed packages it was made with.");
  cleanup();
  await opened(null, null, 1, totalsMadeUp(), null, { packages: [] });
  await chooseTheTab("Made on");
  expect(madeOn()).toContain("No node came from an installed package.");
});

test("a recording that asked for its shaders' numbers and has none says to record again", async () => {
  render(<ShaderNumbersTable numbers={{ numbers: [], more: false }} />);
  expect(document.body.textContent).toBe("No shader told a number. The first recording that counts them has shaders built for it as the project runs, which can take a minute or more: record again.");
});
