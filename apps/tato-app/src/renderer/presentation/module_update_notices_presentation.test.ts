import { expect, test } from "vitest";
import type { MarketplaceReleaseOfAnImport, WorkspaceDependency } from "../../shared/tatolab_backend_contract";
import { moduleUpdateNoticeRefusalLeadOf, moduleUpdateNoticesButtonWordsOf, moduleUpdateNoticesOf, moduleUpdateNoticeWordsOf, type ModuleUpdateNotice } from "./module_update_notices_presentation";

const DOWNLOADS = "/Users/jo/Library/Application Support/Tato Studio/module-downloads";

const VIRTUAL_CAMERA_RELEASE: MarketplaceReleaseOfAnImport = { catalog_entry_name: "tatolab-virtualcamera", title: "Virtual Camera", version_downloaded: "0.71.28", version_listed: "0.72.0" };

function anImport(project: string, source: string, newerVersionExists: boolean | null, release: MarketplaceReleaseOfAnImport | null): WorkspaceDependency {
  return { project, folder: project, source, version: "v", folder_path: `/p/imports/${project}`, name: project, edited_files: [], newer_version_exists: newerVersionExists, check_refused_because: null, marketplace_release_to_update_to: release, views: { kind: "listed", views: [] } };
}

test("a Marketplace import carrying the release its Update takes is named with the version imported and the version listed, and no other import is", () => {
  const notices = moduleUpdateNoticesOf([
    anImport("virtual-camera", `${DOWNLOADS}/tatolab-virtualcamera-0.71.28.zip`, true, VIRTUAL_CAMERA_RELEASE),
    anImport("camera", `${DOWNLOADS}/tatolab-camera-0.72.0.zip`, false, null),
    anImport("lobby-wall", "/projects/lobby-wall", true, null),
    anImport("needs-a-newer-runtime", `${DOWNLOADS}/tatolab-camera-0.70.0.zip`, null, null),
  ]);
  expect(notices).toEqual([{ project: "virtual-camera", release: VIRTUAL_CAMERA_RELEASE }]);
  const notice = notices[0] ?? expect.unreachable("no notice");
  expect(moduleUpdateNoticeWordsOf(notice)).toEqual({ title: "Virtual Camera 0.72.0 is out", detail: "This project imports 0.71.28." });
  expect(moduleUpdateNoticeRefusalLeadOf(notice, "update")).toBe("Virtual Camera was not updated:");
  expect(moduleUpdateNoticeRefusalLeadOf(notice, "whats_new")).toBe("The Marketplace page did not open:");
});

test("the button counts the notices", () => {
  const notice: ModuleUpdateNotice = { project: "a", release: VIRTUAL_CAMERA_RELEASE };
  expect(moduleUpdateNoticesButtonWordsOf([notice])).toBe("Module update available");
  expect(moduleUpdateNoticesButtonWordsOf([notice, { ...notice, project: "b" }])).toBe("2 module updates available");
});
