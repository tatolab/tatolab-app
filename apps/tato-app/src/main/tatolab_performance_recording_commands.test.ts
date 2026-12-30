import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Effect, ManagedRuntime } from "effect";
import { afterEach, expect, test } from "vitest";
import { fakeRuntimeOfConnections } from "./control_connection_test_support.js";
import { A_REFUSAL_NAMING_NOTHING_MORE, controlOperationRefusedResponse, controlOperationResultResponse, FakeLocalApiServer, httpResponse } from "./fake_local_api_server.js";
import { exportedFileNameOf } from "./performance_recording_exporting.js";
import { listedCompOfTheProject, recordedResponseBody, STUDIO_WINDOW_UNDER_TEST, studioServicesLayerForTest, type StudioServicesOfATest } from "./tatolab_commands_test_support.js";
import { performanceRecordingCommandHandlersOf, THE_RUNTIME_IS_TOO_OLD_TO_RECORD } from "./tatolab_performance_recording_commands.js";

const FROM_A_STUDIO_WINDOW = { windowContentsId: STUDIO_WINDOW_UNDER_TEST.windowContentsId };

const A_REFUSAL_OF_THE_EXPORT = { ...A_REFUSAL_NAMING_NOTHING_MORE, refusal_code: "not_done", action: "export_recording", refused_operation_index: null, runtime_words: "it is there already" };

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
    if ((await readdir(path.dirname(toFile))).includes(path.basename(toFile))) return controlOperationRefusedResponse(`${toFile} is there already`, A_REFUSAL_OF_THE_EXPORT);
    await writeFile(toFile, contents);
    return controlOperationResultResponse({ recording_id: "r1", bytes: contents.length, path: toFile, notice: "It names the project's nodes." });
  });
  cleanUps.push(() => localApi.close());
  return { callsMade, commands: commandsOver({ ...services, localApiSocketPath: localApi.localApiSocketPath }) };
}

test("Record records the project the window holds, by the id the runtime lists it with, and is refused while the runtime does not have it open", async () => {
  const listed = listedCompOfTheProject(STUDIO_WINDOW_UNDER_TEST.projectFolder, "running");
  const notOpen = commandsOver({ compsOfTheProject: () => [] });
  expect(await notOpen.start_a_performance_recording_of_the_open_project(undefined, FROM_A_STUDIO_WINDOW)).toEqual({
    ok: false,
    refusal: "The runtime does not have this project open, so there is nothing to record.",
  });

  const { callsMade, commands } = await commandsOverARuntimeExporting("", { compsOfTheProject: (projectFolder) => (projectFolder === STUDIO_WINDOW_UNDER_TEST.projectFolder ? [listed] : []) });
  await commands.start_a_performance_recording_of_the_open_project(undefined, FROM_A_STUDIO_WINDOW);
  expect(callsMade).toEqual([["start_recording", { project_id: listed.project_id }]]);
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

  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: false, refusal: `${chosen} is there already` });
  expect(second.callsMade.at(-1)).toEqual(["export_recording", { recording_id: "r1", to: chosen }]);
  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual(exportedTo(path.join(folder, "after.pftrace")));
  expect(await second.commands.export_a_performance_recording(asked, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  expect(new Set(suggestedFiles)).toEqual(new Set(["/home/sam/Documents/Virtual set, 16-10.pftrace"]));
});

test("a recording's name becomes a file name every platform takes", () => {
  expect(["Virtual set, 16:10", "a/b\\c", " ..", "x".repeat(200)].map(exportedFileNameOf)).toEqual(["Virtual set, 16-10.pftrace", "a-b-c.pftrace", "Recording.pftrace", `${"x".repeat(60)}.pftrace`]);
});

test("a studio window following the recordings is told once subscribed and of each change", async () => {
  let timesTold = 0;
  const runtime = fakeRuntimeOfConnections({ subscribe_recording_changes: () => Effect.succeed({}) });
  const commands = commandsOver({
    runtimeControlOfThePushes: runtime.layer,
    windowFollowingTheRuntime: { sendTheWindowTheCompGraphChanged: () => {}, sendTheWindowTheProjectLogRecordsWritten: () => {}, sendTheWindowThePerformanceRecordingsChanged: () => void (timesTold += 1) },
  });
  expect(await commands.follow_performance_recordings(undefined, FROM_A_STUDIO_WINDOW)).toEqual({ ok: true, value: null });
  await expect.poll(() => timesTold).toBe(1);

  runtime.connectionsOpened[0]?.push("recordings_changed", { change: "changed", recording_id: "r1" });
  await expect.poll(() => timesTold).toBe(2);

  await commands.stop_following_performance_recordings(undefined, FROM_A_STUDIO_WINDOW);
  await expect.poll(() => runtime.connectionsOpened[0]?.closedByTheApp).toBe(true);
});
