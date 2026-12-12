import { Exit } from "effect";
import { expect, test } from "vitest";
import type { ProjectLogRecordsPushed } from "../shared/tatolab_backend_contract.js";
import { pushesFollowedOverALiveRuntime } from "./control_connection_test_support.js";
import { projectLogRecordsPushedIn } from "./project_log_records_followed_for_the_windows.js";
import { ProjectLogsFollowed } from "./studio_runtime.js";
import { RuntimeControl } from "./tatolab_runtime_control_operation_call.js";

/** Against a real runtime holding a stream of the project: `TATOLAB_APP_LIVE_LOCAL_API_SOCKET=<socket> TATOLAB_APP_LIVE_PROJECT_DIRECTORY=<project directory> npx vitest run src/main/project_log_records_followed_for_the_windows.test.ts`. */
const liveLocalApiSocket = process.env["TATOLAB_APP_LIVE_LOCAL_API_SOCKET"] ?? "";
const liveProjectDirectory = process.env["TATOLAB_APP_LIVE_PROJECT_DIRECTORY"] ?? "";
test.skipIf(liveLocalApiSocket === "" || liveProjectDirectory === "")("a_real_runtime_pushes_the_records_written_to_a_followed_projects_log_to_its_window_each_push_following_the_last", async () => {
  const liveRuntime = pushesFollowedOverALiveRuntime(liveLocalApiSocket);
  const projectDirectoriesToldWritten: string[] = [];
  const recordsPushed: ProjectLogRecordsPushed[] = [];
  const studioWindow = {
    sendTheWindowTheProjectLogRecordsWritten: (projectDirectory: string, pushed: ProjectLogRecordsPushed | null) => {
      projectDirectoriesToldWritten.push(projectDirectory);
      if (pushed !== null) recordsPushed.push(pushed);
    },
  };
  try {
    await liveRuntime.runPromise(ProjectLogsFollowed.use((followed) => followed.follow(liveProjectDirectory, studioWindow)));
    await expect.poll(() => projectDirectoriesToldWritten.length, { timeout: 5_000 }).toBe(1);

    const reloaded = await liveRuntime.runPromiseExit(RuntimeControl.use((runtimeControl) => runtimeControl.call("reload_project", { project_directory: liveProjectDirectory })));

    expect(Exit.isSuccess(reloaded)).toBe(true);
    await expect.poll(() => projectDirectoriesToldWritten.length, { timeout: 10_000 }).toBeGreaterThan(1);
    expect(new Set(projectDirectoriesToldWritten)).toEqual(new Set([liveProjectDirectory]));
    await expect.poll(() => recordsPushed.flatMap((pushed) => pushed.records).length, { timeout: 10_000 }).toBeGreaterThan(0);
    for (const [pushIndex, pushed] of recordsPushed.entries()) {
      if (pushIndex > 0) expect(pushed.after).toBe(recordsPushed[pushIndex - 1]?.next_after);
    }
  } finally {
    await liveRuntime.dispose();
  }
});

test("a_pushed_records_host_timestamp_keeps_the_digits_the_runtime_wrote_and_the_push_keeps_its_cursors", () => {
  const pushed = projectLogRecordsPushedIn({
    project_directory: "/tmp/tatolab-proof-projects/pattern",
    records: [{ host_ts: 1763049600123456789n, level: "info", message: "[start] Starting the project `pattern-main-d76f70`", project_id: "pattern-main-d76f70" }],
    after: "1:7830",
    next_after: "1:7951",
    records_no_longer_held: false,
  });

  expect(pushed?.after).toBe("1:7830");
  expect(pushed?.next_after).toBe("1:7951");
  expect(pushed?.records_no_longer_held).toBe(false);
  expect(pushed?.records.map((record) => [record.project_id, record.message])).toEqual([["pattern-main-d76f70", "[start] Starting the project `pattern-main-d76f70`"]]);
  expect(pushed?.records[0]?.jsonl_line).toContain("1763049600123456789");
});
