import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import type { ListedComp, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import { FakeSystemNotifications } from "./fake_system_notifications.js";
import { COMP_FAILURE_NOTIFICATIONS_PREFERENCE_FILE_NAME, RememberedSettingFile } from "./remembered_setting_file.js";
import { PROJECT_FAILURE_NOTIFICATION_TITLE, projectFailureNotificationBody, ProjectFailureNotifications } from "./project_failure_notifications.js";
import { createTatolabAppLog } from "./tatolab_app_log.js";

const quietTatolabAppLog = createTatolabAppLog("error", () => {});
const temporaryConfigDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryConfigDirectories.splice(0).map((configDirectory) => rm(configDirectory, { recursive: true, force: true })));
});

/** A comp from `/Users/u/projects/<displayName>` whose id is `<displayName>-main-<hash>`. */
function listedComp(displayName: string, state: string, failedBecause: string | null = null): ListedComp {
  return {
    comp: `${displayName}-main-0c4e2a`,
    project_id: `${displayName}-project-0c4e2a`,
    display_name: displayName,
    location: { project_directory: `/Users/u/projects/${displayName}`, project: "0d4c4e2a-6f1b-4a57-9d0e-3b2f8c1a7e55", comp_asset: "7a9e1c3b-2d4f-4e6a-8b1c-5f3e9d2a4c68" },
    state,
    node_count: state === "failed" ? null : 3,
    failed_because: failedBecause, capture_devices_whose_access_was_never_asked_for: [], time_held: false, condition: null, action: null, step: null,
  };
}

function statusListing(projects: ListedComp[] | null): TatolabStatus {
  return {
    app_version: "0.45.0",
    app_build: null,
    platform: "macos",
    runtime_state: projects === null ? "starting" : "running",
    runtime_not_running_because: null,
    runtime_of_another_age: null,
    machine_name: projects === null ? null : "jonathanf-macbook",
    projects,
    projects_not_listed_because: null,
    command_line_tool_link: { kind: "linked", path: "/Users/ada/.local/bin/tatolab" },
    project_venv_syncs_under_way: [],
    project_venv_syncs_just_ended: [],
    project_action_failures: [],
    app_update: { kind: "not_checked" },
    app_update_channel: "stable",
    app_update_announcement: null,
    local_api_socket: "/tmp/streamlib-501/local-api.sock",
    project_failure_notifications: { enabled: true, shown_by_this_desktop: true },
    developer_mode: false,
    open_at_login: { kind: "off" },
    command_line_tool_version: { kind: "read", version: "0.55.2" },
    studio_warnings: [],
  };
}

async function notificationsOverFakes() {
  const appConfigDirectory = await mkdtemp(path.join(os.tmpdir(), "tl-app-config-"));
  temporaryConfigDirectories.push(appConfigDirectory);
  const systemNotifications = new FakeSystemNotifications();
  const compPagesShown: string[] = [];
  const rememberedSwitch = RememberedSettingFile.projectFailureNotificationsInAppConfigDirectory(appConfigDirectory, quietTatolabAppLog);
  const projectFailureNotifications = await ProjectFailureNotifications.load(
    rememberedSwitch,
    systemNotifications,
    (failedProject) => compPagesShown.push(failedProject.comp),
    quietTatolabAppLog,
  );
  return { projectFailureNotifications, systemNotifications, compPagesShown, appConfigDirectory, rememberedSwitch };
}

test("a_comp_failing_while_the_app_runs_notifies_by_its_display_name_and_a_click_shows_its_page_by_its_id", async () => {
  const { projectFailureNotifications, systemNotifications, compPagesShown } = await notificationsOverFakes();

  projectFailureNotifications.noticeStatus(statusListing([listedComp("camera", "running")]));
  projectFailureNotifications.noticeStatus(statusListing([listedComp("camera", "failed", "camera access is denied for Tatolab")]));

  expect(systemNotifications.notificationsShown).toEqual([
    {
      title: "A project couldn't start",
      body: "The project named “camera” couldn't be started. An error occurred while launching it. Click to see why.",
    },
  ]);
  systemNotifications.clickTheLastNotification();
  expect(compPagesShown).toEqual(["camera-main-0c4e2a"]);
});

test("projects_already_failed_at_launch_or_still_failed_notify_nothing_and_a_project_failing_again_notifies_again", async () => {
  const { projectFailureNotifications, systemNotifications } = await notificationsOverFakes();

  projectFailureNotifications.noticeStatus(statusListing(null));
  projectFailureNotifications.noticeStatus(statusListing([listedComp("lobby-recorder", "failed", "no camera"), listedComp("main", "running")]));
  projectFailureNotifications.noticeStatus(statusListing([listedComp("lobby-recorder", "failed", "no camera"), listedComp("main", "running")]));
  expect(systemNotifications.notificationsShown).toEqual([]);

  projectFailureNotifications.noticeStatus(statusListing([listedComp("lobby-recorder", "running"), listedComp("main", "running")]));
  projectFailureNotifications.noticeStatus(statusListing(null));
  projectFailureNotifications.noticeStatus(statusListing([listedComp("lobby-recorder", "failed"), listedComp("main", "running")]));
  expect(systemNotifications.notificationsShown).toEqual([{ title: PROJECT_FAILURE_NOTIFICATION_TITLE, body: projectFailureNotificationBody("lobby-recorder") }]);
});

test("two_comps_shown_under_one_display_name_are_told_apart_by_id_so_the_second_failing_notifies_and_opens_its_own_page", async () => {
  const { projectFailureNotifications, systemNotifications, compPagesShown } = await notificationsOverFakes();
  const helloMain = { ...listedComp("main", "running"), comp: "hello-main-8d60ef" };
  const warnedMain = { ...listedComp("main", "running"), comp: "warned-main-6c2608" };

  projectFailureNotifications.noticeStatus(statusListing([{ ...helloMain, state: "failed", node_count: null }, warnedMain]));
  projectFailureNotifications.noticeStatus(statusListing([{ ...helloMain, state: "failed", node_count: null }, { ...warnedMain, state: "failed", node_count: null }]));

  expect(systemNotifications.notificationsShown).toEqual([{ title: PROJECT_FAILURE_NOTIFICATION_TITLE, body: projectFailureNotificationBody("main") }]);
  systemNotifications.clickTheLastNotification();
  expect(compPagesShown).toEqual(["warned-main-6c2608"]);
});

test("with_the_switch_off_nothing_notifies_and_the_switch_is_remembered_across_launches", async () => {
  const { projectFailureNotifications, systemNotifications, rememberedSwitch } = await notificationsOverFakes();

  expect(await projectFailureNotifications.setNotifyWhenACompFails(false)).toEqual({ ok: true, value: undefined });
  projectFailureNotifications.noticeStatus(statusListing([listedComp("camera", "running")]));
  projectFailureNotifications.noticeStatus(statusListing([listedComp("camera", "failed", "no camera")]));

  expect(systemNotifications.notificationsShown).toEqual([]);
  expect(projectFailureNotifications.stateNow()).toEqual({ enabled: false, shown_by_this_desktop: true });
  const nextLaunch = await ProjectFailureNotifications.load(rememberedSwitch, systemNotifications, () => {}, quietTatolabAppLog);
  expect(nextLaunch.stateNow().enabled).toBe(false);
});

test("a_desktop_that_shows_no_notifications_says_so_in_the_state", async () => {
  const { projectFailureNotifications, systemNotifications } = await notificationsOverFakes();
  systemNotifications.desktopShowsNotifications = false;

  expect(projectFailureNotifications.stateNow()).toEqual({ enabled: true, shown_by_this_desktop: false });
});

test("a_switch_that_cannot_be_remembered_holds_until_the_app_quits_and_says_why", async () => {
  const { projectFailureNotifications, appConfigDirectory } = await notificationsOverFakes();
  await mkdir(path.join(appConfigDirectory, COMP_FAILURE_NOTIFICATIONS_PREFERENCE_FILE_NAME, "a folder where the file goes"), { recursive: true });

  const set = await projectFailureNotifications.setNotifyWhenACompFails(false);

  expect(!set.ok && set.failure.startsWith("Tato Studio couldn't remember this, so it holds only until Tato Studio quits: ")).toBe(true);
  expect(projectFailureNotifications.stateNow().enabled).toBe(false);
});
