// @vitest-environment happy-dom
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { LivePerformanceMeasured, MeasuredNode, PastHourAsked, PastHourMeasured, ProjectPastHourReading, ProjectTransaction } from "@tatolab/tato-app-view-sdk/studio_readings";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { PerformanceView } from "../performance_view";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const NAMES = ["Render", "Mix", "Blur", "Grade", "Level"];
const measuredNode = (node: string): MeasuredNode => ({ node_id: `id of ${node}`, node, comp: "main", runs: "on_each_tick_or_message" });
const wireBetween = (link: string, from: string, to: string) => ({ link, made: 1, source: { ...measuredNode(from), port: "picture" }, target: { ...measuredNode(to), port: "picture" } });
const WIRES = [wireBetween("into Mix", "Render", "Mix"), wireBetween("into Blur", "Render", "Blur")];
const EACH = NAMES.map(() => 1);

/** A second in which Grade's runs were the longest, then Blur's, then Render's, and the wire into Blur dropped `dropped` by its end. */
const secondAt = (at: number, dropped: number): LivePerformanceMeasured["seconds"][number] => ({
  measured_at_us: at * 1e6,
  wires: { wire_list: 1, sent: [at * 50, at * 50], read: [at * 50, at * 50 - dropped], passed_over: [0, 0], dropped: [0, dropped] },
  nodes: { node_list: 1, runs: EACH.map(() => 50), median_ms: [3, 1, 4, 5, 2], ninety_ninth_percentile_ms: [3, 1, 4, 5, 2], longest_ms: [3, 1, 4, 5, 2], processor_ms: [150, 50, 200, 250, 100], ticks_skipped: EACH.map(() => 0), graphics_ms: EACH.map(() => null) },
  steps_and_values: { step_and_value_list: 1, times: [], median_ms: [], longest_ms: [], total_ms: [], own_ms: [], last_value: [], graphics_pass_average_ms: [] },
  ticks_skipped_for_the_graphics_card: 0,
});

const LIVE: LivePerformanceMeasured = {
  project_id: "p",
  starts_over: true,
  wire_lists: [{ wire_list: 1, counted: WIRES, worked_out_at_each_read: [] }],
  node_lists: [{ node_list: 1, nodes: NAMES.map(measuredNode) }],
  step_and_value_lists: [{ step_and_value_list: 1, steps: [], values: [], graphics_passes: [] }],
  seconds: [secondAt(21, 0), secondAt(22, 3), secondAt(23, 6)],
};

const editAgo = (id: string, agoMinutes: number, node: string, to: number): ProjectTransaction => ({
  transaction: id,
  format_version: 1,
  commit: id,
  parent_commit: null,
  applied_at: new Date(Date.now() - agoMinutes * 60_000).toISOString(),
  author_kind: "person",
  author_name: "Sam",
  operations: [{ operation: "set_node_input_value", comp: "main", node: `id of ${node}`, input: "rate", from: 0, to }],
  inverse_operations: [],
  takes_back: [],
  undoes: null,
  redoes: null,
  accepts_change: null,
  idempotency_key: null,
  undo_state: "applied",
});

/** The past hour of what was asked for: two points, the runs of every node 4 ms and then 8. */
function hourOf({ nodes, wires }: PastHourAsked): ProjectPastHourReading {
  const points: PastHourMeasured["points"] = { ended_at_us: [10e6, 20e6], ended_at_unix_ms: [Date.now() - 10_000, Date.now()], seconds_measured: [10, 10], ticks_skipped_for_the_graphics_card: [0, 0] };
  const none = [null, null];
  return {
    kind: "read",
    read: {
      measured: {
        tick_ms: 20,
        points,
        nodes: NAMES.filter((name) => nodes.includes(`id of ${name}`)).map((name) => ({
          ...{ node_id: `id of ${name}`, node: name, runs: [500, 500], median_ms: [4, 8], ninety_ninth_percentile_ms: [5, 9], longest_ms: [6, 30], processor_ms_a_second: none, graphics_ms_a_second: none },
          ...{ ticks_skipped: [0, 0], pictures: [500, 400], median_gap_ms: [20, 25], ninety_ninth_percentile_gap_ms: [20, 40], longest_gap_ms: [20, 60], values: [] },
        })),
        wires: WIRES.filter(({ link }) => wires.includes(link)).map((wire) => ({ ...wire, sent: [500, 500], read: [500, 470], passed_over: [0, 0], dropped: [0, 30], median_age_ms: none, longest_age_ms: none })),
      },
      edits: [editAgo("third", 9.5, "Mix", 3), editAgo("second", 10, "Mix", 2), editAgo("first", 40, "Render", 1)],
    },
  };
}

/** The view on the tab `tab` of a project that plays as `live` says, `null` for one that does not, with what was asked of the past hour. */
async function hourShown(tab: string, answer: (asked: PastHourAsked) => ProjectPastHourReading = hourOf, live: LivePerformanceMeasured | null = LIVE) {
  const asked: PastHourAsked[] = [];
  let tellLive: (reading: unknown) => void = () => undefined;
  const answers: Record<string, unknown> = {
    watchOpenProject: (listener: (openProject: unknown) => void) => (listener({ kind: "read", open_project: { project: { folder: "/projects/set" } } }), () => undefined),
    watchListedComps: (listener: (listed: unknown) => void) => (listener({ kind: "listed", comps: [{ comp: "set-main", location: { project_directory: "/projects/set" } }] }), () => undefined),
    watchSelection: (listener: (selection: unknown) => void) => (listener({ kind: "nothing" }), () => undefined),
    watchCompGraph: (_comp: string, listener: (graphReading: unknown) => void) => {
      const nodes = NAMES.map((name) => ({ id: `id of ${name}`, name, kind: "node", ports: { inputs: [], outputs: [{ name: "picture", pin_type: { type: "texture" } }] }, fragment: null, components: {} }));
      return (listener({ kind: "read", graph: { nodes, links: [] } }), () => undefined);
    },
    watchLivePerformance: (_projectFolder: string, listener: (given: unknown) => void) => {
      tellLive = listener;
      listener(live === null ? { kind: "not_measured", because: "It is not playing." } : { kind: "measured", measured: live });
      return () => undefined;
    },
    readThePastHour: async (_projectFolder: string, askedNow: PastHourAsked) => (asked.push(askedNow), answer(askedNow)),
  };
  const connection: TatoAppViewConnection = new Proxy(Object.create(null), { get: (_target, property) => Reflect.get(answers, property) ?? (() => () => undefined) });
  await act(async () => void render(<PerformanceView connection={connection} />));
  await choose(tab);
  await choose("1 hour");
  return { asked, tellLive: (measured: LivePerformanceMeasured) => act(async () => tellLive({ kind: "measured", measured })) };
}

const choose = (words: string) => act(async () => fireEvent.click(screen.getByText(words, { selector: "button, button *" })));
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const title = () => document.querySelector("[data-hour-title]")?.textContent;
const drawn = () => [...document.querySelectorAll("[data-hour-drawn]")].map((chip) => chip.textContent);
const tracks = () => within(screen.getByRole("grid", { name: "Tracks" }));
const editsChosen = () => [...document.querySelectorAll('[data-hour-edit][aria-pressed="true"]')].map((edit) => edit.getAttribute("data-hour-edit"));

test("an hour of the nodes begins with the three whose runs take the longest, and draws the track chosen", async () => {
  const { asked } = await hourShown("Nodes");
  expect(drawn()).toEqual(["Grade", "Blur", "Render"]);
  expect(asked).toEqual([{ nodes: ["id of Grade", "id of Blur", "id of Render"], wires: [] }]);
  expect(title()).toBe("Grade, ms a run");
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toMatch(/: median 8\.0 ms, longest 30\.0 ms$/);
  expect(screen.getByText("1 tick")).toBeTruthy();
  expect(screen.getByText(/Dashed: one tick, 20\.0 ms\./)).toBeTruthy();
  await act(async () => fireEvent.keyDown(screen.getByRole("slider"), { key: "Home" }));
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toMatch(/: not measured$/);
  await act(async () => fireEvent.click(tracks().getByTitle("Blur, pictures a second")));
  expect(title()).toBe("Blur, pictures a second");
  expect(screen.queryByText("1 tick")).toBeNull();
});

test("a node taken off is asked for no more, one added is, and the picks outlive a look at another tab", async () => {
  const { asked } = await hourShown("Nodes");
  await press("Stop drawing Grade");
  expect(document.activeElement?.getAttribute("data-hour-drawn")).toBe("id of Blur");
  expect(title()).toBe("Blur, ms a run");
  await press("Add a node");
  await act(async () => fireEvent.click(screen.getByText("Level")));
  expect(drawn()).toEqual(["Blur", "Render", "Level"]);
  expect(asked.at(-1)).toEqual({ nodes: ["id of Blur", "id of Render", "id of Level"], wires: [] });
  await choose("Recordings");
  await choose("Nodes");
  expect(drawn()).toEqual(["Blur", "Render", "Level"]);
  await choose("1 min");
  expect(document.querySelector("[data-past-hour]")).toBeNull();
});

test("a mark chooses the edits it groups in the list, and an edit chosen in the list marks the chart", async () => {
  await hourShown("Nodes");
  expect([...document.querySelectorAll("[data-hour-mark]")].map((mark) => mark.textContent)).toEqual(["1", "2–3"]);
  expect([...document.querySelectorAll("[data-hour-edit]")].map((edit) => edit.textContent)).toEqual([expect.stringMatching(/^1.*Set Render\.rate to 1Sam$/), expect.stringMatching(/^2.*Set Mix\.rate to 2Sam$/), expect.stringMatching(/^3.*Set Mix\.rate to 3Sam$/)]);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Edits 2 to 3, from / })));
  expect(editsChosen()).toEqual(["second", "third"]);
  await act(async () => fireEvent.click(screen.getByText("Set Render.rate to 1")));
  expect(editsChosen()).toEqual(["first"]);
  expect(screen.getByRole("button", { name: /^Edit 1, .*: Set Render\.rate to 1$/ }).getAttribute("aria-pressed")).toBe("true");
});

test("an hour of the wires begins with those that dropped the most", async () => {
  const { asked } = await hourShown("Wires");
  expect(asked).toEqual([{ nodes: [], wires: ["into Blur", "into Mix"] }]);
  expect(title()).toBe("Render, picture to Blur, picture, sent a second");
  expect(tracks().getByTitle("Render, picture to Blur, picture, dropped a second")).toBeTruthy();
});

test("an hour of the frames is the time between the pictures of the node shown", async () => {
  const { asked } = await hourShown("Frames");
  expect(asked).toEqual([{ nodes: ["id of Render"], wires: [] }]);
  expect(title()).toBe("Render, ms between pictures");
  expect(drawn()).toEqual([]);
});

test("an hour that can't be read says why, in place of a chart", async () => {
  await hourShown("Nodes", () => ({ kind: "not_read", because: "The runtime is too old." }));
  expect(screen.getByText("The runtime is too old.")).toBeTruthy();
  expect(screen.queryByRole("slider")).toBeNull();
});

test("a wire drawn is asked for by the id its link has once the project loads again", async () => {
  const { asked, tellLive } = await hourShown("Wires");
  const loadedAgain = WIRES.map((wire) => ({ ...wire, link: `${wire.link} again` }));
  await tellLive({ ...LIVE, wire_lists: [{ wire_list: 1, counted: loadedAgain, worked_out_at_each_read: [] }] });
  expect(asked.at(-1)).toEqual({ nodes: [], wires: ["into Blur again", "into Mix again"] });
  expect(drawn()).toHaveLength(2);
});

test("the hour of a project that does not play is there to choose, with every node of its graphs to add", async () => {
  const { asked } = await hourShown("Nodes", hourOf, null);
  expect(screen.getByText("Add a node to draw")).toBeTruthy();
  await press("Add a node");
  await act(async () => fireEvent.click(screen.getByText("Render")));
  expect(asked).toEqual([{ nodes: ["id of Render"], wires: [] }]);
  expect(title()).toBe("Render, ms a run");
  await choose("1 min");
  expect(screen.getByText("Nodes can't be measured")).toBeTruthy();
  await choose("1 hour");
  expect(drawn()).toEqual(["Render"]);
});

test("a node removed in the hour can still be added", async () => {
  await hourShown("Nodes", (asked) => {
    const reading = hourOf(asked);
    const removal = { ...editAgo("removal", 5, "Mix", 1), operations: [{ operation: "remove_node", comp: "main", node: { id: "id of Glow", name: "Glow" } }] };
    return reading.kind === "read" ? { kind: "read", read: { ...reading.read, edits: [removal, ...reading.read.edits] } } : reading;
  });
  await press("Add a node");
  await act(async () => fireEvent.click(screen.getByText("Glow")));
  expect(drawn()).toEqual(["Grade", "Blur", "Render", "Glow"]);
});

const tenSecondsPass = () => act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));

test("the hour is read again every ten seconds, but not while the view is paused or nobody can see it", async () => {
  vi.useFakeTimers();
  const { asked } = await hourShown("Nodes");
  await tenSecondsPass();
  expect(asked).toHaveLength(2);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await tenSecondsPass();
  expect(asked).toHaveLength(2);
  hidden.mockReturnValue(false);
  await tenSecondsPass();
  expect(asked).toHaveLength(3);
  await choose("Pause");
  await tenSecondsPass();
  expect(asked).toHaveLength(3);
  await press("Stop drawing Grade");
  await tenSecondsPass();
  expect(asked).toHaveLength(4);
  await choose("Carry on");
  expect(asked).toHaveLength(5);
});

test("a read that is refused leaves the last one shown, says why, and is tried again even while paused", async () => {
  vi.useFakeTimers();
  let isRefused = false;
  const { asked } = await hourShown("Nodes", (now) => (isRefused ? { kind: "not_read", because: "The project is loading." } : hourOf(now)));
  isRefused = true;
  await choose("Pause");
  await press("Stop drawing Grade");
  expect(document.querySelector("[data-hour-not-read-since]")?.textContent).toMatch(/^As it was at .*\. The project is loading\.$/);
  expect(title()).toBe("Blur, ms a run");
  isRefused = false;
  await tenSecondsPass();
  expect(document.querySelector("[data-hour-not-read-since]")).toBeNull();
  const readSoFar = asked.length;
  await tenSecondsPass();
  expect(asked).toHaveLength(readSoFar);
});
