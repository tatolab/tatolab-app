// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { OpenProjectReading, PerformanceRecordingReading, PerformanceRecordingsCompared, PerformanceRecordingsReading, SavedRecordingOnTheWire, TimesOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PerformanceView } from "./performance_view";
import { COMPUTING_MADE_UP, drawingMadeUp, MS, picturesMadeUp, recordingMadeUp } from "./timeline/recording_made_up_test_support";

afterEach(cleanup);

const SAVED: SavedRecordingOnTheWire = {
  recording_id: "r1",
  name: "Virtual set, 16:10",
  is_kept: false,
  project_id: "virtual-set",
  project_name: "Virtual set",
  comp_name: "Virtual set",
  runtime_version: "0.45.0",
  began_at_unix_ms: 1_000,
  path: "/recordings/r1.pftrace",
  bytes: 19_000_000,
  ended: { recorded_for_ms: 10_000, events: { recorded: 30_000, lost: 0 }, because: "stopped" },
};

const { ended: _ended, ...BEGUN } = SAVED;
const UNDER_WAY: SavedRecordingOnTheWire = { ...BEGUN, recording_id: "r2", name: "Virtual set, 16:20", bytes: 13_000_000, so_far: { recorded_for_ms: 7_200, events: { recorded: 21_000, lost: 0 } } };

const took = (milliseconds: number): TimesOfRecordedBlocks => ({ block_count: 1, lasted_ns_in_all: milliseconds * MS, median_lasted_ns: milliseconds * MS, ninety_ninth_lasted_ns: milliseconds * MS, longest_lasted_ns: 2 * milliseconds * MS, median_graphics_work: null, graphics_work_in_all: null });
const COMPARED: PerformanceRecordingsCompared = {
  pictures: { a: null, b: { node: "Scene Render", row: 1, picture_count: 9, per_second: 60, median_gap_ns: 16 * MS, ninety_ninth_gap_ns: 17 * MS, longest_gap_ns: 20 * MS } },
  times: [
    { name: "Titles", kind: "node", node: "Titles", inside_of: null, a: took(3), b: took(3) },
    { name: "Scene Render", kind: "node", node: "Scene Render", inside_of: null, a: took(5), b: took(4) },
    { name: "Bloom", kind: "graphics_passes", node: "Scene Render", inside_of: null, a: took(4), b: took(1) },
    { name: "layout", kind: "blocks", node: "Titles", inside_of: 0, a: null, b: took(1) },
  ],
  more_times: false,
  input_values: { that_differ: [{ node: "Scene Render", input: "draw_scale", a: "1", b: "0.67" }], nodes_only_in_a: [], nodes_only_in_b: [], more: false },
  packages_that_differ: [],
};

function listed(...recordings: SavedRecordingOnTheWire[]): PerformanceRecordingsReading {
  return { kind: "listed", listing: { recordings, limits: { most_bytes_in_all: 10_000_000_000, longest_seconds: 300, least_free_bytes: 1_000_000_000 } } };
}

/** The view on a connection listing `firstReading`, answering each ask with `answer`, with what it asked. */
function performanceDrawn(firstReading: PerformanceRecordingsReading, answer: unknown = { kind: "done" }, compared: PerformanceRecordingReading<PerformanceRecordingsCompared> = { kind: "read", read: COMPARED }) {
  const asked: unknown[][] = [];
  let publish: (reading: PerformanceRecordingsReading) => void = () => undefined;
  const openProject = new Proxy(Object.create(null), { get: (_target, property) => (property === "kind" ? "read" : { project: { folder: "/projects/virtual-set" } }) });
  const recordingTheAsk = (name: string) => async (...askedWith: unknown[]) => (asked.push([name, ...askedWith]), answer);
  const answers: Record<string, unknown> = {
    watchOpenProject: (listener: (reading: OpenProjectReading) => void) => (listener(openProject), () => undefined),
    watchListedComps: (listener: (reading: unknown) => void) => (
      listener({ kind: "listed", comps: [{ project_id: "virtual-set", location: { project_directory: "/projects/virtual-set" } }] }), () => undefined
    ),
    watchPerformanceRecordings: (listener: (reading: PerformanceRecordingsReading) => void) => {
      publish = listener;
      listener(firstReading);
      return () => undefined;
    },
    startAPerformanceRecordingOfTheProject: recordingTheAsk("start"),
    changeAPerformanceRecording: recordingTheAsk("change"),
    exportAPerformanceRecording: recordingTheAsk("export"),
    compareTwoPerformanceRecordings: async (...askedWith: unknown[]) => (asked.push(["compare", ...askedWith]), compared),
    exportATableComparingPerformanceRecordings: recordingTheAsk("export the table"),
    readAStretchOfAPerformanceRecording: async () => ({ kind: "read", read: recordingMadeUp() }),
    readThePicturesOfAPerformanceRecording: async () => ({ kind: "read", read: picturesMadeUp() }),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  render(<PerformanceView connection={connection} />);
  fireEvent.click(screen.getByRole("button", { name: "Recordings" }));
  return { asked, publish: (reading: PerformanceRecordingsReading) => act(() => publish(reading)) };
}

const wordsShown = () => document.body.textContent;

/** Open the menu of the recording `name` and choose `item` in it. */
async function chooseInTheMenuOf(name: string, item: string) {
  fireEvent.click(screen.getByRole("button", { name: `More for ${name}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
}

test("an empty list offers Record, which starts recording the open project, and a refusal says why in the runtime's words", async () => {
  const { asked } = performanceDrawn(listed(), { kind: "refused", because: "the disk has 640 MB free, and recordings leave 1 GB free" });
  expect(wordsShown()).toContain("No recordings yet");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record" })));
  expect(asked).toEqual([["start", "/projects/virtual-set", {}]]);
  expect(screen.getByRole("alert").textContent).toContain("Recording didn't start: the disk has 640 MB free, and recordings leave 1 GB free");
});

test("the menu beside Record has it count the graphics card's work, off until it is ticked, and a recording says it does", async () => {
  const { asked } = performanceDrawn(listed({ ...UNDER_WAY, project_id: "lobby-camera", counts_graphics_work: true }, { ...SAVED, counts_graphics_work: true }, { ...SAVED, recording_id: "r0" }));
  fireEvent.click(screen.getByRole("button", { name: "What to record" }));
  fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Count the graphics card's work", checked: false }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record and count", hidden: true })));
  expect(asked).toEqual([["start", "/projects/virtual-set", { counts_graphics_work: true }]]);
  expect(document.querySelector("[data-performance-recording-under-way]")?.textContent).toContain("0 events lost, counting the card's work");
  const whatTheRowSays = (id: string) => document.querySelector(`[data-record-table-row="${id}"]`)?.textContent;
  expect(whatTheRowSays("r1")).toContain("card's work counted");
  expect(whatTheRowSays("r0")).not.toContain("card's work counted");
});

test("counting mesh by mesh, or the numbers shaders tell, counts the card's work too, and unticking that counts nothing", async () => {
  const { asked, publish } = performanceDrawn(listed({ ...SAVED, counts_graphics_work: true, counts_each_mesh: true, counts_shader_numbers: true }));
  expect(document.querySelector('[data-record-table-row="r1"]')?.textContent).toContain("card's work counted mesh by mesh with its shaders' numbers");
  const tick = async (name: string) => fireEvent.click(await screen.findByRole("menuitemcheckbox", { name }));
  const record = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name, hidden: true })));
  fireEvent.click(screen.getByRole("button", { name: "What to record" }));
  await tick("Mesh by mesh too");
  expect(screen.getByRole("menuitemcheckbox", { name: "Count the graphics card's work", checked: true })).toBeTruthy();
  await tick("Numbers its shaders tell too");
  await record("Record and count");
  expect(asked).toEqual([["start", "/projects/virtual-set", { counts_graphics_work: true, counts_each_mesh: true, counts_shader_numbers: true }]]);
  publish(listed({ ...UNDER_WAY, counts_graphics_work: true, counts_each_mesh: true }, SAVED));
  expect(document.querySelector("[data-performance-notice]")?.textContent).toContain("It records without its shaders' numbers: the card's pixel shaders can't write them down.");
});

test("a recording asked to count that does not says so once it has begun", async () => {
  const { publish } = performanceDrawn(listed(SAVED));
  fireEvent.click(screen.getByRole("button", { name: "What to record" }));
  fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Count the graphics card's work" }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record and count", hidden: true })));
  publish(listed({ ...UNDER_WAY, counts_graphics_work: false }, SAVED));
  expect(document.querySelector("[data-performance-notice]")?.textContent).toContain("It records without counting the card's work: the card can't count it");
  publish(listed({ ...UNDER_WAY, recording_id: "r9" }, SAVED));
  expect(document.querySelectorAll("[data-performance-notice]").length).toBe(1);
});

test("a recording under way shows its time, size and events lost beside Stop, and Record is back once it has ended", async () => {
  const { asked, publish } = performanceDrawn(listed(UNDER_WAY, SAVED));
  expect(document.querySelector("[data-performance-recording-under-way]")?.textContent).toBe("0:0713 MB, 0 events lostMarkerStop");
  expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop recording Virtual set, 16:20" })));
  expect(asked).toEqual([["change", "r2", { kind: "stop" }]]);

  publish(listed({ ...UNDER_WAY, ended: { recorded_for_ms: 8_000, because: "stopped" } }, SAVED));
  expect(screen.getByRole("button", { name: "Record" })).toBeTruthy();
  expect(document.querySelector("[data-performance-notice]")).toBeNull();
  expect(document.querySelector("[data-record-table-row]")?.getAttribute("data-record-table-row")).toBe("r2");
});

test("Marker adds one to the recording under way, named by the time it shows", async () => {
  const { asked } = performanceDrawn(listed(UNDER_WAY, SAVED));
  const addAMarker = () => act(async () => fireEvent.click(screen.getByRole("button", { name: `Add a marker to ${UNDER_WAY.name}` })));
  await addAMarker();
  expect(asked).toEqual([["change", "r2", { kind: "add_marker", name: "Marker at 0:07" }]]);
  expect(document.querySelector("[data-performance-recording-under-way]")?.textContent).toContain("0 events lost, marker at 0:07");
});

test("another project's recording under way leaves Record for the open project", () => {
  performanceDrawn(listed({ ...UNDER_WAY, project_id: "lobby-camera" }));
  expect(screen.getByRole("button", { name: /^Stop recording/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Record" })).toBeTruthy();
});

test("a recording that reaches its limit while it is watched says so and what it is saved as", () => {
  const { publish } = performanceDrawn(listed(UNDER_WAY));
  publish(listed({ ...UNDER_WAY, bytes: 565_000_000, ended: { recorded_for_ms: 300_000, because: "reached_its_limit" } }));
  expect(screen.getByRole("status").textContent).toContain("Recording stopped at 5 min, the longest a recording lasts. It is saved as “Virtual set, 16:20”, 565 MB.");
});

test("a recording's menu keeps, renames, exports and deletes it, the last only once confirmed", async () => {
  const { asked } = performanceDrawn(listed(SAVED));
  await chooseInTheMenuOf(SAVED.name, "Keep");
  expect(asked).toEqual([["change", "r1", { kind: "keep", is_kept: true }]]);

  await chooseInTheMenuOf(SAVED.name, "Export for Perfetto…");
  expect(asked.at(-1)).toEqual(["export", "r1", SAVED.name]);

  await chooseInTheMenuOf(SAVED.name, "Rename…");
  fireEvent.change(await screen.findByRole("textbox", { name: "Name" }), { target: { value: " Before the bloom " } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Rename" })));
  expect(asked.at(-1)).toEqual(["change", "r1", { kind: "rename", name: "Before the bloom" }]);

  await chooseInTheMenuOf(SAVED.name, "Delete…");
  expect(asked).toHaveLength(3);
  await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Delete" })));
  expect(asked.at(-1)).toEqual(["change", "r1", { kind: "delete" }]);
});

test("a runtime that lists no recordings, as one too old to record, says why and offers no Record", () => {
  performanceDrawn({ kind: "not_listed", because: "The Tatolab runtime that is running is too old to record performance." });
  expect(wordsShown()).toContain("too old to record performance");
  expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
});

test("a recording opens from its name, goes back to the list, and leaves it once it is deleted", async () => {
  const { publish } = performanceDrawn(listed(SAVED));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  expect(document.activeElement).toBe(screen.getByRole("application", { name: "Timeline" }));
  expect(document.querySelector("[data-performance-open-recording]")?.textContent).toContain("0 events lost");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Back to the recordings" })));
  expect(screen.getByRole("grid", { name: "Performance recordings" })).toBeTruthy();
  expect(document.activeElement?.textContent).toBe(SAVED.name);

  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  publish(listed({ ...SAVED, recording_id: "r3", name: "Another" }));
  expect(screen.getByRole("grid", { name: "Performance recordings" })).toBeTruthy();
});

test("a recording under way does not open, and can be stopped while another is open", async () => {
  performanceDrawn(listed(UNDER_WAY, SAVED));
  expect(screen.queryByRole("button", { name: UNDER_WAY.name })).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: SAVED.name })));
  expect(screen.getByRole("button", { name: `Stop recording ${UNDER_WAY.name}` })).toBeTruthy();
});

const LATER: SavedRecordingOnTheWire = { ...SAVED, recording_id: "r3", name: "Virtual set, 16:30", began_at_unix_ms: 2_000 };
const tick = (recording: SavedRecordingOnTheWire) => fireEvent.click(screen.getByRole("checkbox", { name: `Compare ${recording.name}` }));
const compareButton = () => screen.getByRole("button", { name: /^(Compare|Tick two recordings to compare them)$/ });
const compareTheTwo = async () => {
  tick(LATER);
  tick(SAVED);
  await act(async () => fireEvent.click(compareButton()));
};
/** What each cell of the row holding `selector` says. */
const cellsOfTheRow = (selector: string) => Array.from(document.querySelector(selector)?.closest("tr")?.querySelectorAll("td, th") ?? [], (cell) => cell.textContent);

test("a comparison says when packages were not compared, and that one reading the same in both may differ", async () => {
  const GRADE = { name: "grade", version: "2.0.0", folder: "/home/sam/grade" };
  for (const [packages_that_differ, says] of [[null, "Installed packages are not compared"], [[{ name: "grade", a: GRADE, b: GRADE }], "its code may have changed"]] as const) {
    performanceDrawn(listed(LATER, SAVED), undefined, { kind: "read", read: { ...COMPARED, packages_that_differ: packages_that_differ === null ? null : [...packages_that_differ] } });
    await compareTheTwo();
    expect(wordsShown()).toContain(says);
    cleanup();
  }
});

test("Compare compares exactly two recordings ticked, the earlier as A, and one under way can't be ticked", async () => {
  const { asked } = performanceDrawn(listed(UNDER_WAY, LATER, { ...SAVED, recording_id: "r0", name: "Kept" }, SAVED));
  const press = () => act(async () => fireEvent.click(compareButton()));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: `Compare ${UNDER_WAY.name}` }).disabled).toBe(true);
  await press();
  tick(LATER);
  await press();
  tick(SAVED);
  tick({ ...SAVED, name: "Kept" });
  await press();
  expect(asked, "nothing with none, one or three ticked").toEqual([]);
  tick({ ...SAVED, name: "Kept" });
  await press();
  expect(asked).toEqual([["compare", "r1", "r3"]]);
  expect(document.querySelector("[data-recordings-compared]")).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back to the recordings" }));
  expect(screen.getByRole<HTMLInputElement>("checkbox", { name: `Compare ${SAVED.name}` }).checked, "still ticked").toBe(true);
  expect(document.activeElement?.textContent, "the keyboard is back on the list").toBe(LATER.name);
});

test("the node that differs most shows each step and pass in A and B, another once it is chosen, by the figure chosen", async () => {
  performanceDrawn(listed(LATER, SAVED));
  await compareTheTwo();
  expect(cellsOfTheRow('[data-compared-node="Scene Render"]')).toEqual(["Scene Render", "5 ms", "4 ms", "−1 ms"]);
  expect(cellsOfTheRow('[data-compared-part="Bloom"]').slice(1)).toEqual(["4 ms", "1 ms", "−3 ms"]);
  fireEvent.click(screen.getByRole("button", { name: "Longest" }));
  expect(cellsOfTheRow('[data-compared-part="Bloom"]').slice(1)).toEqual(["8 ms", "2 ms", "−6 ms"]);
  fireEvent.click(screen.getByRole("button", { name: "Titles" }));
  expect(cellsOfTheRow('[data-compared-part="layout"]').slice(1)).toEqual(["none", "2 ms", ""]);
  expect(document.querySelector("[data-compared-differences]")?.textContent).toContain("Scene Render, Draw scale10.67");
  expect(wordsShown()).toContain("No node finished two pictures.");
});

test("what the graphics card did in each pass of the node chosen is compared count by count, and one that counted nothing has none", async () => {
  const bloom = { name: "Bloom", kind: "graphics_passes", node: "Scene Render", inside_of: null } as const;
  const counted: PerformanceRecordingsCompared = {
    ...COMPARED,
    times: [
      { ...bloom, a: { ...took(4), median_graphics_work: drawingMadeUp(9_000) }, b: { ...took(1), median_graphics_work: { ...drawingMadeUp(6_500), picture_width: 960, picture_height: 540, pixel_shader_runs_for_each_pixel: 8 } } },
      { ...bloom, name: "Lighting", a: took(4), b: { ...took(4), median_graphics_work: { ...COMPUTING_MADE_UP, bytes_uploaded: 0 }, graphics_work_in_all: COMPUTING_MADE_UP } },
      { ...bloom, name: "Fog", a: took(4), b: took(4) },
    ],
  };
  performanceDrawn(listed({ ...LATER, counts_graphics_work: true }, SAVED), undefined, { kind: "read", read: counted });
  await compareTheTwo();
  const countsOf = (pass: string) => [...document.querySelectorAll(`[data-compared-graphics-work="${pass}"] tbody tr`)].map((row) => [...row.children].map((cell) => cell.textContent));
  expect(countsOf("Bloom")).toEqual([
    ["Picture", "1920 × 1080", "960 × 540", "−1,555,200 px"],
    ["Draws", "24", "24", "0"],
    ["Instances", "120", "120", "0"],
    ["Vertices", "27,000", "19,500", "−7,500"],
    ["Vertex runs", "18,000", "13,000", "−5,000"],
    ["Triangles", "9,000", "6,500", "−2,500"],
    ["After clipping", "8,000", "5,500", "−2,500"],
    ["Pixel runs", "4,147,200", "4,147,200", "0"],
    ["Runs per pixel", "2.00", "8.00", "+6.00"],
  ]);
  expect(countsOf("Lighting").slice(-3), "one upload in all is told from one on each tick").toEqual([
    ["Compute runs", "not counted", "2,073,600", ""],
    ["Uploaded", "none noted", "0 bytes", ""],
    ["Uploaded in all", "none noted", "3 MB", ""],
  ]);
  expect(countsOf("Fog")).toEqual([]);
});

test("Swap exchanges A and B without asking again, and the table is exported as it is shown", async () => {
  const { asked } = performanceDrawn(listed(LATER, SAVED), { kind: "exported", exported: { path: "/home/sam/both.csv", notice: "It names nodes." } });
  await compareTheTwo();
  fireEvent.click(screen.getByRole("button", { name: "Swap A and B" }));
  expect(cellsOfTheRow('[data-compared-node="Scene Render"]')).toEqual(["Scene Render", "4 ms", "5 ms", "+1 ms"]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Export the table…" })));
  expect(asked).toEqual([
    ["compare", "r1", "r3"],
    ["export the table", expect.stringContaining("Scene Render,Bloom,,Graphics passes,Median,ms,1,4,3"), `${LATER.name} and ${SAVED.name}`],
  ]);
  expect(screen.getByRole("status").textContent).toContain("Exported to /home/sam/both.csv.");
});

test("two that can't be compared say why, and one deleted while compared leaves the list", async () => {
  const { publish } = performanceDrawn(listed(LATER, SAVED), undefined, { kind: "not_read", because: "the recording is damaged" });
  await compareTheTwo();
  expect(wordsShown()).toContain("The recordings can't be compared");
  expect(wordsShown()).toContain("the recording is damaged");
  publish(listed(SAVED));
  expect(document.querySelector("[data-performance-recordings]")).not.toBeNull();
});
