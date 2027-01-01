import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import { fakeRuntimeOfConnections } from "./control_connection_test_support.js";
import { controlOperationResultResponse, FakeLocalApiServer, httpResponse } from "./fake_local_api_server.js";
import { exportedFileNameOf } from "./performance_recording_exporting.js";
import { listedCompOfTheProject, recordedResponseBody, STUDIO_WINDOW_UNDER_TEST, studioServicesLayerForTest, type StudioServicesOfATest } from "./tatolab_commands_test_support.js";
import { performanceRecordingCommandHandlersOf, THE_RUNTIME_IS_TOO_OLD_TO_RECORD } from "./tatolab_performance_recording_commands.js";

const FROM_A_STUDIO_WINDOW = { windowContentsId: STUDIO_WINDOW_UNDER_TEST.windowContentsId };

const cleanUps: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanUp of cleanUps.splice(0).reverse()) await cleanUp();
});

function commandsOver(services: StudioServicesOfATest) {
  const studioRuntime = ManagedRuntime.make(studioServicesLayerForTest(services));
  cleanUps.push(() => studioRuntime.dispose());
  return performanceRecordingCommandHandlersOf(studioRuntime);
}

/** The recordings' commands over a runtime whose recording is `contents`, exported to a new file only, as the runtime does, with every call it got. */
async function commandsOverARuntimeExporting(contents: string, services: StudioServicesOfATest) {
  const callsMade: [string, unknown][] = [];
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    if (method !== "export_recording") return controlOperationResultResponse({});
    const toFile = String(params["to"]);
    await writeFile(toFile, contents, { flag: "wx" });
    return controlOperationResultResponse({ recording_id: "r1", bytes: contents.length, path: toFile, notice: "It names the project's nodes." });
  });
  cleanUps.push(() => localApi.close());
  return { callsMade, commands: commandsOver({ ...services, localApiSocketPath: localApi.localApiSocketPath }) };
}

test("Record records the project the window holds, by the id the runtime lists it with, and is refused while the runtime does not have it open", async () => {
  const listed = listedCompOfTheProject(STUDIO_WINDOW_UNDER_TEST.projectFolder, "running");
  const notOpen = commandsOver({ compsOfTheProject: () => [] });
  expect(await notOpen.start_a_performance_recording_of_the_open_project({ counts_graphics_work: false }, FROM_A_STUDIO_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not have this project open, so there is nothing to record.",
  });

  const { callsMade, commands } = await commandsOverARuntimeExporting("", { compsOfTheProject: (projectFolder) => (projectFolder === STUDIO_WINDOW_UNDER_TEST.projectFolder ? [listed] : []) });
  await commands.start_a_performance_recording_of_the_open_project({}, FROM_A_STUDIO_WINDOW);
  await commands.start_a_performance_recording_of_the_open_project({ counts_graphics_work: true }, FROM_A_STUDIO_WINDOW);
  await commands.start_a_performance_recording_of_the_open_project({ counts_each_mesh: true, counts_shader_numbers: true }, FROM_A_STUDIO_WINDOW);
  expect(callsMade).toEqual([
    ["start_recording", { project_id: listed.project_id }],
    ["start_recording", { project_id: listed.project_id, count_graphics_work: true }],
    ["start_recording", { project_id: listed.project_id, count_each_mesh: true, count_shader_numbers: true }],
  ]);
});

test("a runtime from before it recorded performance is named as too old in plain words", async () => {
  const refusal = httpResponse("200 OK", "application/json", await recordedResponseBody("local-api-control-refusal-for-an-operation-this-runtime-does-not-serve.json"));
  const localApi = await FakeLocalApiServer.answering([refusal]);
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  expect(await commands.list_performance_recordings(undefined, FROM_A_STUDIO_WINDOW)).toEqual({ ok: false, refusal: THE_RUNTIME_IS_TOO_OLD_TO_RECORD });
});

test("an export goes to the file the person chose, in place of one they agreed to replace, and to none when they cancel", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "tl-app-export-"));
  cleanUps.push(() => rm(folder, { recursive: true, force: true }));
  const chosen = path.join(folder, "bloom.pftrace");
  const suggestedFiles: string[] = [];
  let answersOfTheDialog: (string | null)[] = [chosen, chosen, path.join(folder, "bloom"), path.join(folder, "after"), null];
  const chooseAPerformanceRecordingExportFile = (suggestedFile: string) =>
    Effect.sync(() => {
      suggestedFiles.push(suggestedFile);
      const [answer = null, ...left] = answersOfTheDialog;
      answersOfTheDialog = left;
      return answer;
    });
  const first = await commandsOverARuntimeExporting("first", { chooseAPerformanceRecordingExportFile });
  const asked = { recording: "r1", suggested_name: "Virtual set, 16:10" };
  const exportedTo = (file: string) => ({ ok: true, value: { path: file, notice: "It names the project's nodes." } });

  expect(await first.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual(exportedTo(chosen));
  const second = await commandsOverARuntimeExporting("second", { chooseAPerformanceRecordingExportFile });
  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual(exportedTo(chosen));
  expect([await readFile(chosen, "utf8"), await readdir(folder)]).toEqual(["second", ["bloom.pftrace"]]);

  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: false, refusal: `${chosen} is there already. Choose another name, or choose that file to replace it.` });
  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual(exportedTo(path.join(folder, "after.pftrace")));
  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  expect(new Set(suggestedFiles)).toEqual(new Set([path.join("/home/sam/Documents", "Virtual set, 16-10.pftrace")]));
});

test("a table comparing two recordings is written whole to the file the person chose, in place of one they agreed to replace, and to none when they cancel", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "tl-app-export-"));
  cleanUps.push(() => rm(folder, { recursive: true, force: true }));
  const asked: string[][] = [];
  let answersOfTheDialog: string[] = [path.join(folder, "bloom"), path.join(folder, "bloom.csv")];
  const commands = commandsOver({
    chooseAPerformanceRecordingExportFile: (suggestedFile: string, exported: string) =>
      Effect.sync(() => {
        asked.push([suggestedFile, exported]);
        const [answer = null, ...left] = answersOfTheDialog;
        answersOfTheDialog = left;
        return answer;
      }),
  });
  const exporting = (table: string) => commands.export_a_table_comparing_performance_recordings({ table, suggested_name: "Before and after" }, FROM_A_STUDIO_WINDOW);
  expect(await exporting("Node,A,B")).toMatchObject({ ok: true, value: { path: path.join(folder, "bloom.csv") } });
  expect(await exporting("Node,A,B\nBloom,1,2")).toMatchObject({ ok: true, value: { path: path.join(folder, "bloom.csv") } });
  expect(await exporting("Node")).toEqual({ ok: true, value: null });
  expect([await readFile(path.join(folder, "bloom.csv"), "utf8"), await readdir(folder)]).toEqual(["Node,A,B\nBloom,1,2", ["bloom.csv"]]);
  expect(asked[0]).toEqual([path.join("/home/sam/Documents", "Before and after.csv"), "table_comparing_two"]);
});

/** What the runtime answers a pass that uploaded and drew twice did, and as the window reads it: what does not apply to it is left out of the one and null in the other. */
const TWO_DRAWS = { draws: 2, triangles: 9_000, bytes_uploaded: 4_096, triangles_refitted_for_rays: 12 };
const TWO_DRAWS_READ = { instances: null, picture_width: null, picture_height: null, vertices: null, vertex_shader_runs: null, triangles_after_clipping: null, pixel_shader_runs: null, pixel_shader_runs_for_each_pixel: null, dispatches: null, workgroups: null, compute_shader_runs: null, rays_traced: null, triangles_built_for_rays: null, instances_placed_for_rays: null, structure_triangles: null, structure_placings: null, structure_bytes: null, structure_boxes_around_a_point: null, structure_boxes_met_by_a_ray: null, ...TWO_DRAWS };

test("two recordings are compared, a side the runtime leaves out as null", async () => {
  const callsMade: [string, unknown][] = [];
  const listed = { recording_id: "r1", name: "Before", is_kept: false, project_id: "p", project_name: "Virtual set", comp_name: "Virtual set", runtime_version: "0.45.0", began_at_unix_ms: 1, path: "/r1.pftrace", bytes: 9 };
  const pictures = { node: "Scene Render", row: 1, picture_count: 3, per_second: 60, median_gap_ns: 16, ninety_ninth_gap_ns: 17, longest_gap_ns: 18 };
  const times = { block_count: 2, lasted_ns_in_all: 40, median_lasted_ns: 15, ninety_ninth_lasted_ns: 25, longest_lasted_ns: 25 };
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    return controlOperationResultResponse({
      a: listed,
      b: { ...listed, recording_id: "r2" },
      pictures: { a: pictures },
      times: [{ name: "Scene Render", kind: "node", node: "Scene Render", a: times, b: times, median_lasted_ns_difference: 0, ninety_ninth_lasted_ns_difference: 0 }, { name: "Bloom", kind: "graphics_passes", inside_of: 0, b: { ...times, median_graphics_work: TWO_DRAWS, median_pixel_shader_runs_for_each_million_pixels: 965, graphics_work_in_all: TWO_DRAWS } }],
      more_times: false,
      input_values: { that_differ: [{ node: "Scene Render", input: "draw_scale", b: "0.67" }], nodes_only_in_a: [], nodes_only_in_b: ["Bloom"], more: false },
      packages_that_differ: [{ name: "grain", b: { name: "grain", version: "1.0.0" } }],
    });
  });
  cleanUps.push(() => localApi.close());
  const compared = await commandsOver({ localApiSocketPath: localApi.localApiSocketPath }).compare_two_performance_recordings({ a: "r1", b: "r2" }, FROM_A_STUDIO_WINDOW);
  expect(callsMade).toEqual([["compare_recordings", { recording_id_a: "r1", recording_id_b: "r2", at_most: 1_000 }]]);
  expect(compared).toEqual({
    ok: true,
    value: {
      pictures: { a: pictures, b: null },
      times: [
        { name: "Scene Render", kind: "node", node: "Scene Render", inside_of: null, a: { ...times, median_graphics_work: null, graphics_work_in_all: null }, b: { ...times, median_graphics_work: null, graphics_work_in_all: null } },
        { name: "Bloom", kind: "graphics_passes", node: null, inside_of: 0, a: null, b: { ...times, median_graphics_work: { ...TWO_DRAWS_READ, pixel_shader_runs_for_each_pixel: 0.000965 }, graphics_work_in_all: TWO_DRAWS_READ } },
      ],
      more_times: false,
      input_values: { that_differ: [{ node: "Scene Render", input: "draw_scale", a: null, b: "0.67" }], nodes_only_in_a: [], nodes_only_in_b: ["Bloom"], more: false },
      packages_that_differ: [{ name: "grain", b: { name: "grain", version: "1.0.0" } }],
    },
  });
});

test("a recording's name becomes a file name every platform takes", () => {
  expect(["Virtual set, 16:10", "a/b\\c", " ..", "x".repeat(200)].map((name) => exportedFileNameOf(name, "recording"))).toEqual(["Virtual set, 16-10.pftrace", "a-b-c.pftrace", "Recording.pftrace", `${"x".repeat(60)}.pftrace`]);
});

test("a studio window following the recordings is told once subscribed and of each change", async () => {
  let timesTold = 0;
  const runtime = fakeRuntimeOfConnections({ subscribe_recording_changes: () => Effect.succeed({}) });
  const commands = commandsOver({
    runtimeControlOfThePushes: runtime.layer,
    windowFollowingTheRuntime: { sendTheWindowTheCompGraphChanged: () => {}, sendTheWindowTheProjectLogRecordsWritten: () => {}, sendTheWindowThePerformanceRecordingsChanged: () => void (timesTold += 1), sendTheWindowTheLivePerformanceMeasured: () => {}, sendTheWindowThePicturesFinished: () => {} },
  });
  expect(await commands.follow_performance_recordings(undefined, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  await expect.poll(() => timesTold).toBe(1);

  runtime.connectionsOpened[0]?.push("recordings_changed", { change: "changed", recording_id: "r1" });
  await expect.poll(() => timesTold).toBe(2);

  await commands.stop_following_performance_recordings(undefined, FROM_A_STUDIO_WINDOW);
  await expect.poll(() => runtime.connectionsOpened[0]?.closedByTheApp).toBe(true);
});

/** `arrays` one after another, as the runtime's answers carry them. */
function base64Of(...arrays: (Float64Array | Uint32Array | Uint16Array | Uint8Array)[]): string {
  return Buffer.concat(arrays.map((array) => Buffer.from(array.buffer))).toString("base64");
}

test("a block is searched for by its number or from a moment, and a marker is added in the person's name", async () => {
  const callsMade: [string, unknown][] = [];
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    if (method === "add_recording_marker") return controlOperationResultResponse({ recording_id: "r1", name: "Marker 1", after_ns: 12 });
    return controlOperationResultResponse(callsMade.length === 1 ? { block_count: 0 } : { block_count: 3, block: { number: 2, row: 3, kind: "blocks", depth: 1, name: "render", node: "Scene Render", began_after_ns: 12, lasted_ns: 5 } });
  });
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  const search = (number: number | null) => commands.find_a_block_of_a_performance_recording({ recording: "r1", search: { words: "render", number, from_ns: 10 } }, FROM_A_STUDIO_WINDOW);
  expect(await search(null)).toEqual({ ok: true, value: { block_count: 0, block: null } });
  expect(await search(2)).toEqual({ ok: true, value: { block_count: 3, block: { number: 2, row: 3, depth: 1, name: "render", began_after_ns: 12, lasted_ns: 5 } } });
  expect(await commands.change_a_performance_recording({ recording: "r1", change: { kind: "add_marker", name: "Marker 1" } }, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  expect(callsMade).toEqual([
    ["find_recorded_block", { recording_id: "r1", words: "render", from_ns: 10 }],
    ["find_recorded_block", { recording_id: "r1", words: "render", number: 2 }],
    ["add_recording_marker", { recording_id: "r1", name: "Marker 1", author: { kind: "person" } }],
  ]);
});

const RUNS_TOTALED = { name: "render", kind: "blocks", row: 3, block_count: 2, lasted_ns_in_all: 40, lasted_ns_outside_of_those_inside: 30, median_lasted_ns: 15, longest_lasted_ns: 25 };

test("the totals and the log lines of a part of a recording are read, what the runtime leaves out as null", async () => {
  const callsMade: [string, unknown][] = [];
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    if (method === "total_recorded_blocks") return controlOperationResultResponse({ totals: [RUNS_TOTALED, { ...RUNS_TOTALED, node: "Scene Render", inside_of: 0, median_graphics_work: TWO_DRAWS, graphics_work_in_all: { ...TWO_DRAWS, bytes_uploaded: 8_192 }, bytes_uploaded_in_all: 8_192 }], more: true });
    return controlOperationResultResponse({ log_lines: [{ written_after_ns: 12, level: "warn", words: "late", row: 4 }, { written_after_ns: 13, words: "back on time", node: "Scene Render", row: 5 }], more: false });
  });
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  const asked = { recording: "r1", part: { from_ns: 10, to_ns: 50 } };
  const totals = await commands.read_the_totals_of_a_performance_recording(asked, FROM_A_STUDIO_WINDOW);
  expect(callsMade.at(-1)).toEqual(["total_recorded_blocks", { recording_id: "r1", from_ns: 10, to_ns: 50, at_most: 1_000 }]);
  expect(totals).toEqual({ ok: true, value: { totals: [{ ...RUNS_TOTALED, node: null, inside_of: null, median_graphics_work: null, graphics_work_in_all: null }, { ...RUNS_TOTALED, node: "Scene Render", inside_of: 0, median_graphics_work: TWO_DRAWS_READ, graphics_work_in_all: { ...TWO_DRAWS_READ, bytes_uploaded: 8_192 } }], more: true } });
  const lines = await commands.read_the_log_lines_of_a_performance_recording(asked, FROM_A_STUDIO_WINDOW);
  expect(callsMade.at(-1)).toEqual(["list_recorded_log_lines", { recording_id: "r1", from_ns: 10, to_ns: 50, at_most: 1_000 }]);
  expect(lines).toEqual({ ok: true, value: { log_lines: [{ written_after_ns: 12, level: "warn", words: "late", node: null, row: 4 }, { written_after_ns: 13, level: null, words: "back on time", node: "Scene Render", row: 5 }], more: false } });
});

test("the late pictures of a node are read, what the runtime leaves out as null", async () => {
  const callsMade: [string, unknown][] = [];
  const TIMES = { finished_after_ns: 90, gap_ns: 50, nodes_ran_for_ns: 20, graphics_card_ran_passes_for_ns: 45, waited_on_the_graphics_card_for_ns: 15, shaders_compiled_for_ns: 0 };
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    return controlOperationResultResponse({
      row: 3, node: "Scene Render", picture_count: 9, median_gap_ns: 16, late_after_ns: 24, late_picture_count: 2,
      late_pictures: [
        { ...TIMES, tick: 8_412, tick_counts: "beat", beat_epoch: 2, its_tick_began_after_ns: 40, processor_time_of_the_runs_that_ended_ns: 18, ran_the_longest: [{ name: "Bloom", kind: "graphics_passes", row: 4, node: "Scene Render", block_count: 2, lasted_ns_in_all: 30 }, { name: "load", kind: "blocks", row: 5, block_count: 1, lasted_ns_in_all: 3 }] },
        { ...TIMES, ran_the_longest: [] },
      ],
    });
  });
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  const read = await commands.read_the_late_pictures_of_a_performance_recording({ recording: "r1", row: 3 }, FROM_A_STUDIO_WINDOW);
  expect(callsMade).toEqual([["list_late_pictures", { recording_id: "r1", row: 3, at_most: 200 }]]);
  expect(read).toEqual({
    ok: true,
    value: {
      node: "Scene Render", picture_count: 9, median_gap_ns: 16, late_after_ns: 24, late_picture_count: 2,
      late_pictures: [
        { ...TIMES, tick: { index: 8_412, counts: "beat" }, processor_time_of_the_runs_that_ended_ns: 18, ran_the_longest: [{ name: "Bloom", kind: "graphics_passes", node: "Scene Render", block_count: 2, lasted_ns_in_all: 30 }, { name: "load", kind: "blocks", node: null, block_count: 1, lasted_ns_in_all: 3 }] },
        { ...TIMES, tick: null, processor_time_of_the_runs_that_ended_ns: null, ran_the_longest: [] },
      ],
    },
  });
});

test("the meshes and the shaders' numbers of a recording are read whole, a mesh without a name and an average in thousandths told as they are", async () => {
  const callsMade: [string, unknown][] = [];
  const COUNTED = { pass: "Opaque", node: "Scene Render", node_id: "n1", counted_in_passes: 2 };
  const DRAWN = { instances: 3, triangles: 90, triangles_after_clipping: 60, pixel_shader_runs: 7 };
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    return controlOperationResultResponse(method === "total_recorded_meshes" ? { meshes: [{ ...COUNTED, ...DRAWN, mesh: "/Road" }, { ...COUNTED, ...DRAWN }], more: true } : { numbers: [{ ...COUNTED, number: "lights", told: 8, average_in_thousandths: 1_500, most: 4 }], more: false });
  });
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  const { node_id: _itsId, ...read } = COUNTED;
  expect(await commands.read_the_meshes_of_a_performance_recording({ recording: "r1" }, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: { meshes: [{ ...read, ...DRAWN, mesh: "/Road" }, { ...read, ...DRAWN, mesh: null }], more: true } });
  expect(await commands.read_the_shader_numbers_of_a_performance_recording({ recording: "r1" }, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: { numbers: [{ ...read, number: "lights", told: 8, average: 1.5, most: 4 }], more: false } });
  expect(callsMade).toEqual([
    ["total_recorded_meshes", { recording_id: "r1", at_most: 1_000 }],
    ["total_recorded_shader_numbers", { recording_id: "r1", at_most: 1_000 }],
  ]);
});

test("a stretch, the pictures and a block of a recording are read into arrays, and one laid out another way is refused", async () => {
  const callsMade: [string, unknown][] = [];
  let blocksBase64 = base64Of(
    Float64Array.of(10, 40), Float64Array.of(5, 0), Float64Array.of(8_412, Number.NaN),
    Uint32Array.of(1, 1), Uint32Array.of(0, 1), Uint32Array.of(3, 1), Uint32Array.of(0, 4), Uint32Array.of(2, 0),
    Uint16Array.of(1, 0), Uint8Array.of(1, 0), Uint8Array.of(0, 4),
  );
  const localApi = await FakeLocalApiServer.answeringEachControlOperation(async (method, params) => {
    callsMade.push([method, params]);
    if (method === "read_recording_pictures") {
      return controlOperationResultResponse({
        row: 1, picture_count: 1, pictures_base64: base64Of(Float64Array.of(15), Float64Array.of(8_412), Uint32Array.of(2), Uint8Array.of(1)),
        tick_count: 2, ticks_base64: base64Of(Float64Array.of(0, 16), Float64Array.of(8_411, 8_412), Uint32Array.of(2, 2)),
      });
    }
    if (method === "read_recorded_block") {
      return controlOperationResultResponse({
        name: "render", began_after_ns: 40, lasted_ns: 9, tick: 8_412, tick_counts: "beat", beat_epoch: 2, core_it_began_on: 0, median_lasted_ns: 5, graphics_work: TWO_DRAWS, of_its_name_count: 2,
        of_its_name_base64: base64Of(Float64Array.of(10, 40), Float64Array.of(5, 9), Float64Array.of(8_411, 8_412), Uint32Array.of(2, 2), Uint16Array.of(0, 1)),
        running_at_the_same_time: [{ row: 3, overlap_ns: 4, block_count: 1, name: "find people", began_after_ns: 41, lasted_ns: 9 }],
        read_messages_of: [{ row: 1, depth: 0, name: "Camera", began_after_ns: 30, lasted_ns: 5, message_count: 2 }],
        sent_messages_to: [],
      });
    }
    return controlOperationResultResponse({
      recording_lasted_ns: 100, from_ns: 0, to_ns: 50, rows: [{ name: "Virtual set", kind: "project" }, { name: "Scene Render", kind: "node", under: 0 }],
      names: ["Scene Render", "messages lost"], block_count: 2, blocks_base64: blocksBase64,
      line_count: 1, lines_base64: base64Of(Float64Array.of(3), Float64Array.of(1), Float64Array.of(4), Float64Array.of(2), Uint32Array.of(1), Uint32Array.of(6)),
    });
  });
  cleanUps.push(() => localApi.close());
  const commands = commandsOver({ localApiSocketPath: localApi.localApiSocketPath });
  const asked = { recording: "r1", stretch: { from_ns: 0, to_ns: 50, pixels: 800 } };

  const read = await commands.read_a_stretch_of_a_performance_recording(asked, FROM_A_STUDIO_WINDOW);
  if (!read.ok) throw new Error(read.refusal);
  expect(callsMade).toEqual([["read_recording_stretch", { recording_id: "r1", from_ns: 0, to_ns: 50, pixels: 800 }]]);
  expect(read.value.blocks).toMatchObject({ count: 2, began_after_ns: Float64Array.of(10, 40), stands_for: Uint32Array.of(3, 1), depth: Uint16Array.of(1, 0), marks: Uint8Array.of(0, 4) });
  expect(read.value.lines).toMatchObject({ highest: Float64Array.of(4), last: Float64Array.of(2), stands_for: Uint32Array.of(6) });
  const pictures = await commands.read_the_pictures_of_a_performance_recording({ recording: "r1", row: null }, FROM_A_STUDIO_WINDOW);
  if (!pictures.ok) throw new Error(pictures.refusal);
  expect(pictures.value).toMatchObject({ row: 1, finished_after_ns: Float64Array.of(15), picture_tick_counts: Uint8Array.of(1), tick: Float64Array.of(8_411, 8_412) });

  const block = await commands.read_a_block_of_a_performance_recording({ recording: "r1", block: { row: 1, depth: 0, from_ns: 40, to_ns: 40 } }, FROM_A_STUDIO_WINDOW);
  expect(callsMade.at(-1)).toEqual(["read_recorded_block", { recording_id: "r1", row: 1, depth: 0, from_ns: 40, to_ns: 40 }]);
  expect(block).toMatchObject({ ok: true, value: { tick: { index: 8_412, counts: "beat" }, began_after_its_tick_ns: null, processor_time_ns: null, core_it_began_on: 0, core_it_ended_on: null, graphics_work: TWO_DRAWS_READ, of_its_name: { count: 2, lasted_ns: Float64Array.of(5, 9), depth: Uint16Array.of(0, 1) }, running_at_the_same_time: [{ row: 3, overlap_ns: 4 }], read_messages_of: [{ row: 1, depth: 0, name: "Camera", began_after_ns: 30, lasted_ns: 5, message_count: 2 }], sent_messages_to: [] } });

  blocksBase64 = base64Of(Float64Array.of(10));
  expect(await commands.read_a_stretch_of_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime answered with a recording this version of Tato Studio can't read.",
  });
});
