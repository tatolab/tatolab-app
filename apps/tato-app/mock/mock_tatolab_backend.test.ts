// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTatolabBackend } from "./mock_tatolab_backend";
import { readMockTatolabOptions } from "./mock_tatolab_options";
import type { ListedComp, ProjectLogNarrowing, ProjectLogRecord, ProjectActionFollowed, CompGraph } from "../src/shared/tatolab_backend_contract";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import { inputValueReadOfThePort } from "@tatolab/tato-app-view-sdk/studio_readings";
import { suggestedGraphEditOf } from "@tatolab/tato-app-view-sdk/suggested_graph_edit_of_a_refusal";

afterEach(() => {
  vi.useRealTimers();
});

/** The mock comps' ids, which the runtime would compute from their locations. */
const MAIN = "pulse-stage-main-111b09";
const CAMERA = "camera-main-21791c";
const RECORDER = "pulse-stage-recorder-03092a";
const REHEARSAL = "pulse-stage-rehearsal-a48f15";
const LOBBY_RECORDER = "lobby-recorder-main-c181be";
const HEAT_MAP = "heat-map-heat-map-68aac7";

function listingWithTheId(comps: ListedComp[] | null, compId: string): ListedComp | undefined {
  return comps?.find((listing) => listing.comp === compId);
}

async function runningMockBackend(pageQuery = "") {
  vi.useFakeTimers();
  const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams(pageQuery)));
  const compsAfterEachChange = async (act: () => Promise<void>, millisecondsToWait = 100) => {
    const settledAnswer = act().then(
      () => ({ queued: true }),
      (refusal: unknown) => ({ refusal }),
    );
    await vi.advanceTimersByTimeAsync(millisecondsToWait);
    const status = backend.getTatolabStatus();
    await vi.advanceTimersByTimeAsync(100);
    return { answer: await settledAnswer, streams: (await status).projects };
  };
  return { backend, compsAfterEachChange };
}

/** Reads every record of `projectDirectory`'s log narrowed as asked, page after page. */
async function everyProjectLogRecord(backend: TatolabBackend, projectDirectory: string, narrowing: ProjectLogNarrowing): Promise<ProjectLogRecord[]> {
  const page = backend.readProjectLogRecords(projectDirectory, narrowing, null, null);
  await vi.advanceTimersByTimeAsync(100);
  return (await page).records;
}

const PULSE_STAGE_FOLDER = "/Users/jonathanf/projects/pulse-stage";
const LOBBY_RECORDER_FOLDER = "/Users/jonathanf/projects/lobby-recorder";

describe("the mock backend's comp actions", () => {
  it("lists every comp by its id and display name, running or failed, and none attached", async () => {
    const { backend } = await runningMockBackend();
    const status = backend.getTatolabStatus();
    await vi.advanceTimersByTimeAsync(100);

    expect((await status).projects?.map((listed) => [listed.comp, listed.display_name, listed.state])).toEqual([
      [MAIN, "main", "running"],
      [CAMERA, "camera", "running"],
      [RECORDER, "recorder", "running"],
      [REHEARSAL, "rehearsal", "running"],
      [LOBBY_RECORDER, "lobby-recorder", "failed"],
    ]);
  });

  it("refuses what the runtime refuses, in words shaped as the runtime's", async () => {
    const { backend, compsAfterEachChange } = await runningMockBackend();

    const removedAFolderOfNoComp = await compsAfterEachChange(() => backend.removeProject("/Users/jonathanf/projects/nothing-here"));
    expect(removedAFolderOfNoComp.answer).toEqual({
      refusal: expect.stringMatching(/^Resource not found: this runtime does not hold the project in \/Users\/jonathanf\/projects\/nothing-here, so there is nothing to remove\. Loaded: /),
    });
  });

  it("renames a comp under the same id, and refuses a name that shows nothing or an id it does not hold, in the runtime's words", async () => {
    const { backend } = await runningMockBackend();
    const settledRename = async (compId: string, displayName: string) => {
      const answer = backend.renameComp(compId, displayName).then(
        () => ({ renamed: true }),
        (refusal: unknown) => ({ refusal }),
      );
      await vi.advanceTimersByTimeAsync(100);
      return answer;
    };

    expect(await settledRename(CAMERA, "Desk camera")).toEqual({ renamed: true });
    const status = backend.getTatolabStatus();
    await vi.advanceTimersByTimeAsync(100);
    expect(listingWithTheId((await status).projects, CAMERA)).toMatchObject({ display_name: "Desk camera", state: "running" });
    expect(await settledRename(CAMERA, "   ")).toEqual({
      refusal: `set_comp_display_name failed: "   " cannot be a comp's display name: it shows nothing`,
    });
    expect(await settledRename("camera", "Desk")).toEqual({ refusal: expect.stringMatching(/^Resource not found: no project with the id \`camera\` is loaded or recorded in this runtime\./) });
  });

  it("holds the open project's time on each of its loaded comps, still running, and releases it, leaving every other project's comp as it was", async () => {
    const { backend, compsAfterEachChange } = await runningMockBackend();
    const timeOf = (comps: ListedComp[] | null | undefined) => (comps ?? []).map((listed) => [listed.comp, listed.state, listed.time_held]);

    const held = await compsAfterEachChange(() => backend.setOpenProjectTimeHeld(true));
    expect(held.answer).toEqual({ queued: true });
    expect(timeOf(held.streams)).toEqual([
      [MAIN, "running", true],
      [CAMERA, "running", false],
      [RECORDER, "running", true],
      [REHEARSAL, "running", true],
      [LOBBY_RECORDER, "failed", false],
    ]);
    const released = await compsAfterEachChange(() => backend.setOpenProjectTimeHeld(false));
    expect(timeOf(released.streams).every(([, , timeHeld]) => timeHeld === false)).toBe(true);
  });

  it("keeps a slider's live edits apart from its one commit under the gesture's key, records the commit as the person editing, and an undo puts the graph back", async () => {
    const { backend } = await runningMockBackend();
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const mainListed = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN);
    const compAsset = mainListed?.location?.comp_asset ?? "";
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    const firstNode = graphBefore.nodes[0];
    if (firstNode === undefined) return expect.unreachable("the main stream holds a node");
    const setReset = (reset: boolean) => ({ operation: "set_node_input_value" as const, comp: compAsset, node: firstNode.id, input: "reset", value: reset });
    const resetRead = async () => inputValueReadOfThePort((await settled(backend.describeCompGraph(MAIN))).nodes[0]?.ports.inputs.find((port) => port.name === "reset") ?? {});
    const gesture = "drag-1";

    await settled(backend.transactInTheOpenProject([setReset(true)], "live", gesture));
    const secondLiveEdit = await settled(backend.transactInTheOpenProject([setReset(false)], "live", gesture));
    expect(secondLiveEdit).toMatchObject({ kind: "applied", transaction: { mode: "live", transaction: null } });
    expect(await resetRead()).toEqual({ value: false, comes_from: "live" });
    const committed = await settled(backend.transactInTheOpenProject([setReset(true)], "commit", gesture));
    const retried = await settled(backend.transactInTheOpenProject([setReset(true)], "commit", gesture));
    if (committed.kind !== "applied" || retried.kind !== "applied") return expect.unreachable("the commit applied");
    expect(committed.transaction.operations).toMatchObject([{ operation: "set_node_input_value", input: "reset", to: true }]);
    expect(retried.transaction.transaction).toBe(committed.transaction.transaction);
    expect(await settled(backend.readThePersonEditingInStudio())).toEqual({ kind: "person", name: "Sam" });

    const undone = await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    expect(undone).toMatchObject({ author_kind: "person", author_name: "Sam", undoes: committed.transaction.transaction });
    expect(await resetRead()).toEqual({ value: false, comes_from: "default" });
  });

  it("gives a committed group the same id in the running graph as in the saved one, so a later edit of it applies", async () => {
    const { backend } = await runningMockBackend();
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const firstNode = (await settled(backend.describeCompGraph(MAIN))).nodes[0];
    if (firstNode === undefined) return expect.unreachable("the main stream holds a node");

    const grouped = await settled(backend.transactInTheOpenProject([{ operation: "add_group", comp: compAsset, title: "Frame", nodes: [firstNode.id] }], "commit", null));
    if (grouped.kind !== "applied") return expect.unreachable("the group was added");
    const group = (await settled(backend.describeCompGraph(MAIN))).groups?.at(-1);
    expect(group?.id).toBe(grouped.transaction.added_groups[0]?.group);
    const colored = await settled(backend.transactInTheOpenProject([{ operation: "set_group_fields", comp: compAsset, group: group?.id ?? "", color: "#3fcf8e", description: "The source" }], "commit", null));
    expect(colored.kind).toBe("applied");
    expect((await settled(backend.describeCompGraph(MAIN))).groups?.at(-1)).toMatchObject({ color: "#3fcf8e", description: "The source" });
  });

  it("answers a wire drag's question about the sample's pins with the runtime's recorded answer, unchanged, and refuses one it holds no recording of, judging none", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const graph = await settled(backend.describeCompGraph(MAIN));
    const idOf = (name: string) => graph.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the sample`);

    const answered = await settled(backend.checkLinkCandidatesInTheOpenProject({ comp: compAsset, from: { output: { node: idOf("beat"), port: "count" } }, among: "placed_ports", include_refused: true }));
    const nameOfEnd = (end: (typeof answered.candidates)[number]["end"]) => (end.kind === "placed_port" ? `${graph.nodes.find((node) => node.id === end.node)?.name}.${end.port}` : end.node_type);
    expect(answered.candidates.filter(({ end }) => end.kind === "placed_port" && [idOf("warmth"), idOf("glow"), idOf("tally")].includes(end.node)).map(({ end, check }) => [nameOfEnd(end), check.outcome])).toEqual([
      ["warmth.count", "refused"],
      ["warmth.accented", "refused"],
      ["warmth.beats_per_bar", "connects"],
      ["warmth.base", "refused"],
      ["glow.image", "refused"],
      ["glow.glow", "refused"],
      ["glow.warmth", "refused"],
      ["tally.report_every_frames", "connects"],
      ["tally.picture", "refused"],
    ]);
    expect(answered.not_checked?.map(({ end }) => end.port)).toEqual(["level", "beats_per_minute", "accent_every", "accent"]);

    const unrecorded = backend.checkLinkCandidatesInTheOpenProject({ comp: compAsset, from: { output: { node: idOf("glow"), port: "result" } }, among: "placed_ports", include_refused: true });
    const rejection = expect(unrecorded).rejects.toBe("The mock holds no recorded answer of check_link_candidates for this pin.");
    await vi.advanceTimersByTimeAsync(100);
    await rejection;
  });

  it("replays the runtime's recorded refusal of a link of another type on the sample's first connect, then makes the link it is next asked for, judging none", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind&refusal=link_of_another_type");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    const idOf = (name: string) => graphBefore.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the sample`);
    const tallyIntoBase = { operation: "connect" as const, comp: compAsset, source: { node: idOf("tally"), port: "tally" }, target: { node: idOf("warmth"), port: "base" } };

    const refused = await settled(backend.transactInTheOpenProject([{ operation: "rename_node", comp: compAsset, node: idOf("glow"), name: "shine" }, tallyIntoBase], "commit", null));
    expect(refused).toEqual({
      kind: "refused",
      refusal: {
        refusal_code: "link_pin_types_do_not_connect",
        action: "transact",
        refused_operation_index: 1,
        refused_node: null,
        refused_link: { source: { node: idOf("tally"), port: "tally" }, target: { node: idOf("warmth"), port: "base" } },
        refused_input: null,
        refused_params_pointer: null,
        refused_file: null,
        suggested_call: null,
        runtime_words:
          "cannot link `tally.tally` (Bundle `Tally` (frames_seen: Integer, width: Integer, height: Integer)) to `warmth.base` (Float): a Bundle `Tally` (frames_seen: Integer, width: Integer, height: Integer) output does not connect to a Float input; no node type converts between them",
      },
    });
    expect(await settled(backend.describeCompGraph(MAIN))).toEqual(graphBefore);

    expect((await settled(backend.transactInTheOpenProject([tallyIntoBase], "commit", null))).kind).toBe("applied");
    expect((await settled(backend.describeCompGraph(MAIN))).links.filter((link) => link.target.node === "warmth" && link.target.port === "base").map((link) => link.source.node)).toEqual(["warmth_base", "tally"]);
  });

  it("answers the recorded check and refusal of a Sweep into a Float with the transact placing SweepPosition, makes that edit as given, by the comp's id, and one undo takes it back", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind&refusal=link_needs_a_module_conversion");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    const idOf = (name: string) => graphBefore.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the sample`);
    const sweepIntoTheBeat = { operation: "connect" as const, comp: compAsset, source: { node: idOf("sweep"), port: "result" }, target: { node: idOf("beat"), port: "beats_per_minute" } };
    const checked = await settled(backend.checkLinkCandidatesInTheOpenProject({ comp: compAsset, from: { output: { node: idOf("sweep"), port: "result" } }, among: "placed_ports", include_refused: true }));
    const checkOf = (port: string) => checked.candidates.find(({ end }) => end.kind === "placed_port" && end.node === idOf("beat") && end.port === port)?.check;
    expect(checkOf("beats_per_minute")).toMatchObject({ outcome: "refused", refusal: { refusal_code: "link_needs_a_module_conversion", suggested_call: { operation: "transact" } } });

    const refused = await settled(backend.transactInTheOpenProject([sweepIntoTheBeat], "commit", null));
    if (refused.kind !== "refused") return expect.unreachable("the link is refused");
    expect(refused.refusal).toMatchObject({ refusal_code: "link_needs_a_module_conversion", suggested_call: { operation: "transact" } });
    const suggestedEdit = suggestedGraphEditOf(refused.refusal.suggested_call);
    if (suggestedEdit === null) return expect.unreachable("the refusal suggests an edit");
    expect(suggestedEdit.operations.map((operation) => operation.comp)).toEqual([MAIN, MAIN, MAIN]);
    expect(await settled(backend.describeCompGraph(MAIN))).toEqual(graphBefore);

    const placed = await settled(backend.transactInTheOpenProject(suggestedEdit.operations, suggestedEdit.mode, "take-the-fix"));
    if (placed.kind !== "applied") return expect.unreachable("the suggested edit applied");
    expect(placed.transaction.added_nodes).toMatchObject([{ name: "sweepposition", as: "conversion" }]);
    const graphPlaced = await settled(backend.describeCompGraph(MAIN));
    const linksOf = (node: string) => graphPlaced.links.filter((link) => link.source.node === node || link.target.node === node).map((link) => `${link.source.node}.${link.source.port} -> ${link.target.node}.${link.target.port}`);
    expect(linksOf("sweepposition")).toEqual(["sweep.result -> sweepposition.sweep", "sweepposition.result -> beat.beats_per_minute"]);

    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    expect((await settled(backend.describeCompGraph(MAIN))).nodes.map((node) => node.name)).toEqual(graphBefore.nodes.map((node) => node.name));
    expect((await settled(backend.describeCompGraph(MAIN))).links).toHaveLength(graphBefore.links.length);
  });

  it("serves the marks the runtime recorded on the sample's links, gives a link it connects the marks its recorded check gave, and serves the stand-in warning when asked", async () => {
    const marksOf = (graph: CompGraph) => graph.links.flatMap((link) => (link.free_conversion === undefined && link.warnings === undefined ? [] : [[`${link.source.node}.${link.source.port} → ${link.target.node}.${link.target.port}`, link.free_conversion ?? null, link.warnings ?? null]]));
    const { backend } = await runningMockBackend("main_graph=every_pin_kind");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    expect(marksOf(graphBefore)).toEqual([]);
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const idOf = (name: string) => graphBefore.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the sample`);
    const connect = (sourceNode: string, sourcePort: string, targetNode: string, targetPort: string) => ({ operation: "connect" as const, comp: compAsset, source: { node: idOf(sourceNode), port: sourcePort }, target: { node: idOf(targetNode), port: targetPort } });
    expect((await settled(backend.transactInTheOpenProject([connect("beat", "count", "warmth", "beats_per_bar"), connect("beat", "count", "tally", "report_every_frames")], "commit", null))).kind).toBe("applied");
    expect(marksOf(await settled(backend.describeCompGraph(MAIN)))).toEqual([]);

    const { backend: backendWithAWarnedLink } = await runningMockBackend("main_graph=every_pin_kind_with_a_warned_link");
    const warned = backendWithAWarnedLink.describeCompGraph(MAIN);
    await vi.advanceTimersByTimeAsync(100);
    expect(marksOf(await warned)).toEqual([
      ["beat.count → warmth.count", null, [{ warning: "meanings_differ", output_meaning: "seconds", input_meaning: "frames", words: "the output carries `seconds` and the input takes `frames`" }]],
    ]);
  });

  it("serves the recorded Graph Input whose `pin_type` input chose Float, the sample's `warmth_base`, as the runtime served it, its choice set and undone", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const choosingOf = (graph: CompGraph) => graph.nodes.find((node) => node.name === "warmth_base");
    const pinTypeOf = (graph: CompGraph) => choosingOf(graph)?.ports.inputs.find((port) => port.name === "pin_type");
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    expect(choosingOf(graphBefore)?.type).toBe("tatolab.sdk:GraphInput");
    expect(choosingOf(graphBefore)?.ports.inputs.map((port) => [port.name, port.pin_type?.type ?? null, port.value_comes_from ?? null])).toEqual([
      ["port", "string", "saved"],
      ["pin_type", "pin_type_choice", "saved"],
      ["range", "list_of", "saved"],
      ["step", "float", null],
      ["unit", "string", null],
      ["meaning", "string", null],
      ["control", "string", null],
      ["lifetime", "menu", "default"],
      ["value", "float", "saved"],
    ]);
    expect(pinTypeOf(graphBefore)?.value).toEqual({ type: "float" });
    expect(choosingOf(graphBefore)?.ports.inputs.find((port) => port.name === "range")?.value).toEqual([0, 1]);
    expect(choosingOf(graphBefore)?.ports.inputs.find((port) => port.name === "value")?.annotations).toEqual({ range: { minimum: 0, maximum: 1 } });
    // Recorded while the comp played, so the running Input carries its current value.
    expect(choosingOf(graphBefore)?.components.graph_interface).toEqual({ direction: "input", port: "warmth_base", pin_type: { type: "float" }, current_value: 0.1 });
    expect(graphBefore.links.filter((link) => link.target.node === "warmth" && link.target.port === "base").map((link) => `${link.source.node}.${link.source.port}`)).toEqual(["warmth_base.value"]);

    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const choosingId = choosingOf(graphBefore)?.id ?? expect.unreachable("the graph holds warmth_base");
    expect((await settled(backend.transactInTheOpenProject([{ operation: "set_node_input_value", comp: compAsset, node: choosingId, input: "pin_type", value: { type: "integer" } }], "commit", null))).kind).toBe("applied");
    expect(pinTypeOf(await settled(backend.describeCompGraph(MAIN)))?.value).toEqual({ type: "integer" });
    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    expect(pinTypeOf(await settled(backend.describeCompGraph(MAIN)))?.value).toEqual({ type: "float" });
  });

  it("serves each input's mark as the runtime recorded it, and replays its refusal of a link into a Graph Input's input", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind_with_a_wired_config_input&refusal=input_takes_no_wire");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(200);
      return answering;
    };
    const graph = await settled(backend.describeCompGraph(MAIN));
    const marksOf = (nodeName: string) => graph.nodes.find((node) => node.name === nodeName)?.ports.inputs.map((port) => [port.name, port.takes_a_wire]);
    expect(marksOf("warmth_base")?.every(([, takesAWire]) => takesAWire === false)).toBe(true);
    expect(marksOf("caption")?.every(([, takesAWire]) => takesAWire === true)).toBe(true);
    expect(marksOf("tensortoaudio")).toEqual([
      ["array", true],
      ["attribute", true],
      ["channel_names", true],
      ["sample_rate", true],
    ]);
    expect(graph.links.filter((link) => link.target.node === "tensortoaudio").map((link) => `${link.source.node}.${link.source.port} → ${link.target.port}`)).toEqual(["beat.count → sample_rate"]);
    expect(graph.nodes.find((node) => node.name === "tensortoaudio")?.ports.inputs.find((port) => port.name === "sample_rate")?.value_comes_from).toBe("wire");

    const described = await settled(backend.describeNodeTypes(PULSE_STAGE_FOLDER, ["tatolab.sdk:TensorToAudio", "tatolab.sdk:TensorToTexture"]));
    expect(described.node_types.flatMap((nodeType) => ("not_described_because" in nodeType ? [] : nodeType.inputs.map((input) => [input.name, input.takes_a_wire])))).toEqual([
      ["array", true],
      ["attribute", true],
      ["channel_names", true],
      ["sample_rate", true],
      ["array", true],
      ["attribute", true],
      ["format", true],
    ]);

    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const idOf = (name: string) => graph.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the graph`);
    const intoTheGraphInputsPort = { operation: "connect", comp: compAsset, source: { node: idOf("caption"), port: "result" }, target: { node: idOf("warmth_base"), port: "port" } } as const;
    expect(await settled(backend.transactInTheOpenProject([intoTheGraphInputsPort], "commit", null))).toMatchObject({
      kind: "refused",
      refusal: { refusal_code: "input_takes_no_wire", refused_operation_index: 0, refused_input: "port", refused_link: { source: intoTheGraphInputsPort.source, target: intoTheGraphInputsPort.target } },
    });
  });

  it("serves the stand-in bundle node's members each on its own row, sets and undoes one member alone, and links and unlinks a member", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind_with_a_bundle");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const levelsOf = (graph: CompGraph) => graph.nodes.find((node) => node.name === "mixer")?.ports.inputs.find((port) => port.name === "levels");
    const memberLinksOf = (graph: CompGraph) => graph.links.flatMap((link) => (link.target.member === undefined ? [] : [`${link.source.node}.${link.source.port} → ${link.target.node}.${link.target.port}.${link.target.member}`]));
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    expect(levelsOf(graphBefore)?.member_values).toEqual([
      { member: "left", value: 0.25, value_comes_from: "saved" },
      { member: "right", value_comes_from: "wire" },
    ]);
    expect(levelsOf(graphBefore)?.value_comes_from).toBeUndefined();
    expect(memberLinksOf(graphBefore)).toEqual(["warmth.result → mixer.levels.right"]);

    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const idOf = (name: string) => graphBefore.nodes.find((node) => node.name === name)?.id ?? expect.unreachable(`no ${name} in the graph`);
    const memberLink = { comp: compAsset, source: { node: idOf("warmth"), port: "result" }, target: { node: idOf("mixer"), port: "levels", member: "right" } };
    expect((await settled(backend.transactInTheOpenProject([{ operation: "set_node_input_value", comp: compAsset, node: idOf("mixer"), input: "levels", member: "left", value: 0.75 }], "commit", null))).kind).toBe("applied");
    expect((await settled(backend.transactInTheOpenProject([{ operation: "disconnect", ...memberLink }], "commit", null))).kind).toBe("applied");
    const graphAfter = await settled(backend.describeCompGraph(MAIN));
    expect(levelsOf(graphAfter)?.member_values).toEqual([
      { member: "left", value: 0.75, value_comes_from: "saved" },
      { member: "right", value: 0.5, value_comes_from: "default" },
    ]);
    expect(memberLinksOf(graphAfter)).toEqual([]);

    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    const graphUndone = await settled(backend.describeCompGraph(MAIN));
    expect(levelsOf(graphUndone)?.member_values).toEqual(levelsOf(graphBefore)?.member_values);
    expect(memberLinksOf(graphUndone)).toEqual(memberLinksOf(graphBefore));
    const refused = expect(backend.transactInTheOpenProject([{ operation: "set_node_input_value", comp: compAsset, node: idOf("mixer"), input: "levels", member: "middle", value: 1 }], "commit", null)).rejects.toThrow("has no member `middle`");
    await vi.advanceTimersByTimeAsync(100);
    await refused;
  });

  it("saves a collapse as a placed comp, commits an edit inside it, and undoes both in turn", async () => {
    const { backend } = await runningMockBackend();
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(100);
      return answering;
    };
    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    const graphBefore = await settled(backend.describeCompGraph(MAIN));
    const firstNode = graphBefore.nodes[0];
    if (firstNode === undefined) return expect.unreachable("the main stream holds a node");

    const collapsed = await settled(backend.transactInTheOpenProject([{ operation: "collapse_selection_into_subgraph", comp: compAsset, nodes: [firstNode.id], name: "look", as: "look" }], "commit", null));
    if (collapsed.kind !== "applied") return expect.unreachable("the collapse applied");
    const look = collapsed.transaction.added_nodes[0]?.node ?? "";
    const lookNode = (await settled(backend.describeCompGraph(MAIN))).nodes.find((node) => node.id === look);
    expect(lookNode).toMatchObject({ type: "tatolab.project:Comp" });

    const addInside = { operation: "add_node" as const, comp: compAsset, level: [look], type: "nodes.looks:GlowBlur", name: "preview" };
    expect((await settled(backend.transactInTheOpenProject([addInside], "commit", null))).kind).toBe("applied");
    const insideNames = async () => (await settled(backend.describeCompGraph(MAIN))).nodes.find((node) => node.id === look)?.fragment?.nodes.map((node) => node.name);
    expect(await insideNames()).toContain("preview");

    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    expect(await insideNames()).not.toContain("preview");
    await settled(backend.undoInTheOpenProject({ kind: "person", name: "Sam" }));
    expect((await settled(backend.describeCompGraph(MAIN))).nodes.map((node) => node.id).sort()).toEqual(graphBefore.nodes.map((node) => node.id).sort());
  });

  it("lists a record an earlier runtime wrote, failed with no location, with ?projects=earlier_record", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("projects=earlier_record")));
    const status = backend.getTatolabStatus();
    await vi.advanceTimersByTimeAsync(100);

    expect(listingWithTheId((await status).projects, "doorbell")).toMatchObject({ location: null, state: "failed", failed_because: expect.stringMatching(/^an earlier runtime recorded it/) });
  });

  it("holds the open project's open failed in the runtime's words, with ?project_open=refused", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("project_open=refused")));
    await vi.advanceTimersByTimeAsync(1000);

    const status = backend.getTatolabStatus();
    await vi.advanceTimersByTimeAsync(100);

    expect((await status).project_action_failures).toEqual([
      expect.objectContaining({ project_directory: PULSE_STAGE_FOLDER, kind: "open", failed_because: expect.stringContaining("held by a record an earlier runtime wrote") }),
    ]);
  });

  it("removes a project: each of its comps closing, then forgotten, and no other", async () => {
    const { backend, compsAfterEachChange } = await runningMockBackend();

    const removing = await compsAfterEachChange(() => backend.removeProject(PULSE_STAGE_FOLDER));
    expect(removing.answer).toEqual({ queued: true });
    expect([MAIN, RECORDER, REHEARSAL].map((compId) => listingWithTheId(removing.streams, compId)?.state)).toEqual(["closing", "closing", "closing"]);
    const removed = await compsAfterEachChange(() => Promise.resolve(), 1000);
    expect(removed.streams?.map((listed) => listed.comp)).toEqual([CAMERA, LOBBY_RECORDER]);
  });
});

describe("the mock backend's project logs", () => {
  it("holds a failed comp's error under the action that failed it", async () => {
    const { backend } = await runningMockBackend();

    const records = await everyProjectLogRecord(backend, LOBBY_RECORDER_FOLDER, { project_id: LOBBY_RECORDER, action: null });

    expect(records.map((record) => record.level)).toEqual(["info", "error"]);
    expect(new Set(records.map((record) => record.action)).size).toBe(1);
  });

  it("narrows a project's log to one comp, and pages on from each cursor", async () => {
    const { backend } = await runningMockBackend();

    const wholeProject = await everyProjectLogRecord(backend, PULSE_STAGE_FOLDER, { project_id: null, action: null });
    const mainOnly = await everyProjectLogRecord(backend, PULSE_STAGE_FOLDER, { project_id: MAIN, action: null });
    expect(new Set(wholeProject.map((record) => record.project_id))).toEqual(new Set([MAIN, RECORDER, REHEARSAL]));
    expect(mainOnly.length).toBeGreaterThan(0);
    expect(mainOnly.every((record) => record.project_id === MAIN)).toBe(true);

    const firstPage = backend.readProjectLogRecords(PULSE_STAGE_FOLDER, { project_id: null, action: null }, null, null);
    await vi.advanceTimersByTimeAsync(100);
    const pageAfterIt = backend.readProjectLogRecords(PULSE_STAGE_FOLDER, { project_id: null, action: null }, (await firstPage).next_after, null);
    await vi.advanceTimersByTimeAsync(100);
    expect((await pageAfterIt).records.length).toBeLessThan(wholeProject.length);
  });

  it("marks records no longer held once the log's retention deleted some, with ?held_records=", async () => {
    const { backend } = await runningMockBackend("held_records=5");

    const page = backend.readProjectLogRecords(PULSE_STAGE_FOLDER, { project_id: null, action: null }, null, null);
    await vi.advanceTimersByTimeAsync(100);

    expect(await page).toMatchObject({ records_no_longer_held: true });
    expect((await page).records).toHaveLength(5);
  });
});

describe("the mock backend's New project and Import project", () => {
  async function settled<Answer>(act: () => Promise<Answer>, waitMilliseconds = 3000): Promise<{ answer: Answer } | { refusal: unknown }> {
    const settledAnswer = act().then(
      (answer) => ({ answer }),
      (refusal: unknown) => ({ refusal }),
    );
    await vi.advanceTimersByTimeAsync(waitMilliseconds);
    return settledAnswer;
  }

  /** Follows `action` until it ends, advancing the mock's clock a beat at a time, answering every description read along the way. */
  async function followedToItsEnd(backend: ReturnType<typeof createMockTatolabBackend>, action: string): Promise<ProjectActionFollowed[]> {
    const followed: ProjectActionFollowed[] = [];
    for (let beat = 0; beat < 20; beat += 1) {
      const description = await settled(() => backend.describeProjectAction(action), 500);
      if (!("answer" in description)) throw new Error("the mock refused to describe the action");
      followed.push(description.answer);
      if (description.answer.kind === "not_held" || ["done", "failed", "canceled"].includes(description.answer.description.state)) return followed;
    }
    return followed;
  }

  function statesOf(followed: readonly ProjectActionFollowed[]): string[] {
    return [...new Set(followed.map((answer) => (answer.kind === "described" ? `${answer.description.state}:${answer.description.step ?? ""}` : answer.kind)))];
  }

  it("imports the chosen folder as a queued open, lists its comp preparing then running, and refuses a folder it never handed the window", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams()));
    await settled(() => backend.getTatolabStatus());
    const chosen = await settled(() => backend.chooseCompProjectFolder("project_to_open"));
    expect(chosen).toEqual({ answer: "/Users/jonathanf/code/heat-map" });

    const queued = await settled(() => backend.openCompProject("/Users/jonathanf/code/heat-map"), 50);
    if (!("answer" in queued)) throw new Error("the open was refused");
    expect(queued.answer.project_directory).toBe("/Users/jonathanf/code/heat-map");
    const followed = await followedToItsEnd(backend, queued.answer.action);
    expect(statesOf(followed)).toEqual(["queued:", "in_progress:reading_the_graph_documents", "in_progress:starting", "done:"]);
    expect(followed.at(-1)).toEqual({
      kind: "described",
      description: expect.objectContaining({ kind: "open", state: "done", projects: [{ project_id: HEAT_MAP, display_name: "heat_map", state: "running" }] }),
    });
    const status = await settled(() => backend.getTatolabStatus());
    expect("answer" in status && listingWithTheId(status.answer.projects, HEAT_MAP)).toMatchObject({ state: "running" });

    expect(await settled(() => backend.openCompProject("/etc"))).toEqual({ refusal: "Tato Studio acts only on a folder chosen in its window. Choose /etc again." });
  });

  it("imports a folder with two comps, one running and one failing, and makes a .venv first for a folder with none", async () => {
    vi.useFakeTimers();
    const doorways = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("add_folder=several")));
    await settled(() => doorways.getTatolabStatus());
    await settled(() => doorways.chooseCompProjectFolder("project_to_open"));
    const queued = await settled(() => doorways.openCompProject("/Users/jonathanf/code/doorways"), 50);
    if (!("answer" in queued)) throw new Error("the open was refused");
    const ending = (await followedToItsEnd(doorways, queued.answer.action)).at(-1);
    expect(ending?.kind === "described" && ending.description.projects.map((comp) => [comp.display_name, comp.state])).toEqual([
      ["front_door", "running"],
      ["back_door", "failed"],
    ]);

    const noVenv = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("add_folder=no-venv")));
    await settled(() => noVenv.getTatolabStatus());
    await settled(() => noVenv.chooseCompProjectFolder("project_to_open"));
    const queuedWithNoVenv = await settled(() => noVenv.openCompProject("/Users/jonathanf/code/heat-map"), 50);
    if (!("answer" in queuedWithNoVenv)) throw new Error("the open was refused");
    expect(statesOf(await followedToItsEnd(noVenv, queuedWithNoVenv.answer.action))).toContain("in_progress:making_the_venv");
  });

  it("creates a project in a folder it draws under ~/projects, or the chosen one, making its .venv; a folder holding a project fails the load in the runtime's words", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams()));
    await settled(() => backend.getTatolabStatus());
    const drawn = await settled(() => backend.createCompProject(null), 50);
    expect(drawn).toEqual({ answer: { action: expect.any(String), project_id: expect.stringMatching(/^kind-butte-main-/), project_directory: "/Users/jonathanf/projects/kind-butte" } });
    if (!("answer" in drawn)) throw new Error("the creation was refused");
    expect(statesOf(await followedToItsEnd(backend, drawn.answer.action))).toEqual(["queued:", "in_progress:reading_the_graph_documents", "in_progress:making_the_venv", "in_progress:starting", "done:"]);
    expect(await settled(() => backend.chooseCompProjectFolder("new_project_directory"))).toEqual({ answer: "/Users/jonathanf/projects/lobby" });

    const existing = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("add_new_folder=existing")));
    await settled(() => existing.getTatolabStatus());
    await settled(() => existing.chooseCompProjectFolder("new_project_directory"));
    const intoAProject = await settled(() => existing.createCompProject("/Users/jonathanf/code/heat-map"), 50);
    if (!("answer" in intoAProject)) throw new Error("the creation was refused");
    expect((await followedToItsEnd(existing, intoAProject.answer.action)).at(-1)).toEqual({
      kind: "described",
      description: expect.objectContaining({ state: "failed", failed_because: expect.stringMatching(/already has pyproject.toml, and a new project's files would overwrite it/) }),
    });
  });

  it("fails the load when the runtime's uv cannot make the .venv with ?add_venv=refused, answers no load held with ?add_action=not_held, and a canceled dialog with null", async () => {
    vi.useFakeTimers();
    const refused = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("add_venv=refused&add_folder=no-venv")));
    await settled(() => refused.getTatolabStatus());
    await settled(() => refused.chooseCompProjectFolder("project_to_open"));
    const queued = await settled(() => refused.openCompProject("/Users/jonathanf/code/heat-map"), 50);
    if (!("answer" in queued)) throw new Error("the open was refused");
    expect((await followedToItsEnd(refused, queued.answer.action)).at(-1)).toEqual({
      kind: "described",
      description: expect.objectContaining({ state: "failed", failed_because: expect.stringMatching(/^error: Failed to fetch: `https:\/\/pypi.org\/simple\/tatolab-sdk\/`/) }),
    });

    const notHeld = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("add_action=not_held&add_folder=cancel")));
    await settled(() => notHeld.getTatolabStatus());
    expect(await settled(() => notHeld.describeProjectAction("R-1"))).toEqual({ answer: { kind: "not_held", words: expect.stringMatching(/^Invalid configuration: the project action `R-1` is not held/) } });
    expect(await settled(() => notHeld.chooseCompProjectFolder("project_to_open"))).toEqual({ answer: null });
  });

  it("suggests an untitled project in Documents/Tato Studio past the one there, makes and opens a new one, and refuses a taken folder or a name that is no folder name", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("project=none")));
    const tatoStudioFolder = "/Users/jonathanf/Documents/Tato Studio";
    expect(await settled(() => backend.readNewProjectDefaults())).toEqual({ answer: { location: tatoStudioFolder, name: "Untitled project 2" } });
    expect(await settled(() => backend.chooseNewProjectLocation(tatoStudioFolder))).toEqual({ answer: "/Users/jonathanf/Shows" });
    expect(await settled(() => backend.createNewProject("Untitled project", tatoStudioFolder))).toEqual({
      refusal: `${tatoStudioFolder}/Untitled project already exists. Choose another name or location.`,
    });
    expect(await settled(() => backend.createNewProject(".hidden", tatoStudioFolder))).toEqual({ refusal: "A project's name can't start with a dot, which hides its folder." });

    const created = await settled(() => backend.createNewProject("Night Show", tatoStudioFolder));
    expect(created).toMatchObject({ answer: { folder: `${tatoStudioFolder}/Night Show`, project_creation: { project_directory: `${tatoStudioFolder}/Night Show` } } });
    expect(await backend.readOpenProject()).toMatchObject({ kind: "read", open_project: { project: { folder: `${tatoStudioFolder}/Night Show`, name: "Night Show" } } });
    expect(await settled(() => backend.readNewProjectDefaults())).toEqual({ answer: { location: tatoStudioFolder, name: "Untitled project 2" } });
  });
});

describe("the mock backend's runtime", () => {
  it("describes itself while it runs, and a restart goes through starting and counts its uptime again from 0", async () => {
    vi.useFakeTimers();
    const backend = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams()));
    const settled = async <Answer>(answer: Promise<Answer>, milliseconds: number): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(milliseconds);
      return answer;
    };

    const described = await settled(backend.describeRuntime(), 100);
    expect(described).toMatchObject({ version: "0.55.2", runtime_log_directory: "/Users/jonathanf/Library/Application Support/Tatolab/logs" });
    expect(described.up_for_ms).toBeGreaterThan(3 * 24 * 60 * 60_000);

    await settled(backend.restartRuntime(), 1_000);
    expect((await settled(backend.getTatolabStatus(), 100)).runtime_state).toBe("starting");
    const describedWhileStarting = backend.describeRuntime().catch((refusal: unknown) => refusal);
    expect(await settled(describedWhileStarting, 100)).toBe("no runtime answers at /tmp/streamlib-501/local-api.sock: connect ENOENT /tmp/streamlib-501/local-api.sock");

    await vi.advanceTimersByTimeAsync(3_000);
    expect((await settled(backend.getTatolabStatus(), 100)).runtime_state).toBe("running");
    expect((await settled(backend.describeRuntime(), 100)).up_for_ms).toBeLessThan(5_000);
  });

  it("refuses a restart of a runtime Tato Studio did not start with ?restart=refused, and names no log folder for a runtime keeping none", async () => {
    vi.useFakeTimers();
    const notStartedByTheApp = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("restart=refused")));
    const restart = notStartedByTheApp.restartRuntime().catch((refusal: unknown) => refusal);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await restart).toBe("The runtime running now was not started by Tato Studio, so Tato Studio leaves it alone.");

    const withoutAnOwnLog = createMockTatolabBackend(readMockTatolabOptions(new URLSearchParams("runtime_log=none")));
    const described = withoutAnOwnLog.describeRuntime();
    await vi.advanceTimersByTimeAsync(100);
    expect((await described).runtime_log_directory).toBeNull();
  });
});

describe("the mock backend's node types", () => {
  it("lists and describes the node types the runtime listed and described for the sample, every one the sample's graph names, and refuses a folder holding no project", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind");
    const graph = backend.describeCompGraph(MAIN);
    const listing = backend.listNodeTypes(PULSE_STAGE_FOLDER);
    const refusal = backend.listNodeTypes("/etc").catch((refused: unknown) => refused);
    await vi.advanceTimersByTimeAsync(200);
    const typesListed = (await listing).sources.flatMap((source) => source.node_types.map((listed) => listed.node_type));
    expect((await listing).project_directory).toBe(PULSE_STAGE_FOLDER);
    expect((await graph).nodes.filter((node) => !typesListed.includes(node.type)).map((node) => node.name)).toEqual([]);
    expect(await refusal).toBe("list_node_types failed: /etc holds no project: it has no tatolab-project.json");
    const described = backend.describeNodeTypes(PULSE_STAGE_FOLDER, typesListed);
    await vi.advanceTimersByTimeAsync(200);
    expect((await described).node_types.map((nodeType) => nodeType.node_type)).toEqual(typesListed);
  });

  it("lists, describes and places the node type a node file made from the runtime's template declares, and tells the window the node types changed", async () => {
    const { backend } = await runningMockBackend("main_graph=every_pin_kind");
    const settled = async <Answer>(answering: Promise<Answer>): Promise<Answer> => {
      await vi.advanceTimersByTimeAsync(200);
      return answering;
    };
    let nodeTypesChanged = 0;
    backend.onProjectNodeTypesChanged(() => {
      nodeTypesChanged += 1;
    });
    expect(await settled(backend.createNodeFile(`${PULSE_STAGE_FOLDER}/nodes/sparkle.py`, "python_node"))).toEqual({ file: `${PULSE_STAGE_FOLDER}/nodes/sparkle.py`, node_type: "nodes.sparkle:Sparkle" });
    expect(nodeTypesChanged).toBe(1);

    const listing = await settled(backend.listNodeTypes(PULSE_STAGE_FOLDER));
    expect(listing.sources.find((source) => source.source === "project")?.node_types.map((listed) => listed.node_type)).toContain("nodes.sparkle:Sparkle");
    const described = await settled(backend.describeNodeTypes(PULSE_STAGE_FOLDER, ["nodes.sparkle:Sparkle"]));
    expect(described.node_types).toMatchObject([{ node_type: "nodes.sparkle:Sparkle", declared_at: { path: "nodes/sparkle.py" }, inputs: [{ name: "video_in" }], outputs: [{ name: "video_out" }] }]);

    const compAsset = listingWithTheId((await settled(backend.getTatolabStatus())).projects, MAIN)?.location?.comp_asset ?? "";
    expect(await settled(backend.transactInTheOpenProject([{ operation: "add_node", comp: compAsset, type: "nodes.sparkle:Sparkle" }], "commit", "place-sparkle"))).toMatchObject({ kind: "applied" });
    expect((await settled(backend.describeCompGraph(MAIN))).nodes.find((node) => node.type === "nodes.sparkle:Sparkle")).toMatchObject({ name: "sparkle" });

    expect(await settled(backend.createNodeFile(`${PULSE_STAGE_FOLDER}/nodes/fade.py`, "picture_effect"))).toMatchObject({ node_type: "nodes.fade:Fade" });
    expect((await settled(backend.readProjectFile(`${PULSE_STAGE_FOLDER}/nodes/fade.py`))).text).toContain("float4 Fade(ImageInput image, float amount)");
    expect((await settled(backend.describeNodeTypes(PULSE_STAGE_FOLDER, ["nodes.fade:Fade"]))).node_types).toMatchObject([{ inputs: [{ name: "image" }, { name: "amount" }], outputs: [{ name: "result" }] }]);
  });
});

/** The node types of a comp's variables, whose ports the runtime serves no family on. */

/** The mock's status, once its fake timers have run past its answer's delay. */
async function statusAfterTheMockAnswers(backend: TatolabBackend) {
  const status = backend.getTatolabStatus();
  await vi.advanceTimersByTimeAsync(100);
  return status;
}

/** `answering` settled, once the mock's fake timers have run past its delay. */
async function answeredAfterTheMockAnswers(answering: Promise<void>) {
  await vi.advanceTimersByTimeAsync(100);
  return answering;
}

describe("the mock backend's update dialog", () => {
  it("announces the staged version with ?update=ready, and Install Update takes it away and installs", async () => {
    const { backend } = await runningMockBackend("update=ready");
    expect((await statusAfterTheMockAnswers(backend)).app_update_announcement).toEqual({ kind: "update_ready", version: "0.46.0" });

    await answeredAfterTheMockAnswers(backend.answerTheAppUpdateAnnouncement("update_ready", "0.46.0", "take_its_action"));

    const status = await statusAfterTheMockAnswers(backend);
    expect(status.app_update_announcement).toBeNull();
    expect(status.app_update).toEqual({ kind: "installing", version: "0.46.0" });
  });

  it("announces the version the app is now with ?update=landed, and OK takes it away", async () => {
    const { backend } = await runningMockBackend("update=landed");
    expect((await statusAfterTheMockAnswers(backend)).app_update_announcement).toEqual({
      kind: "update_landed",
      version: "0.45.0",
      release_notes_url: "https://github.com/tatolab/tatolab-app/releases/tag/v0.45.0",
    });

    await answeredAfterTheMockAnswers(backend.answerTheAppUpdateAnnouncement("update_landed", "0.45.0", "dismiss"));

    expect((await statusAfterTheMockAnswers(backend)).app_update_announcement).toBeNull();
  });
});

describe("the mock's declared Graph Inputs", () => {
  it("serve each Graph Input's lifetime as its `lifetime` input, as the runtime renders it, so Perform reads `strobe` as reset at Stop", async () => {
    const { backend } = await runningMockBackend("state=running&graph_inputs=declared");
    const reading = backend.describeCompGraph(MAIN);
    await vi.advanceTimersByTimeAsync(100);
    const graph = await reading;
    const lifetimeOf = (name: string) => {
      const port = graph.nodes.find((node) => node.name === name)?.ports.inputs.find((input) => input.name === "lifetime");
      return port === undefined ? undefined : inputValueReadOfThePort(port);
    };
    expect(lifetimeOf("strobe_input")).toEqual({ value: "reset", comes_from: "saved" });
    expect(lifetimeOf("cue_input")).toEqual({ value: "kept", comes_from: "default" });
  });
});
