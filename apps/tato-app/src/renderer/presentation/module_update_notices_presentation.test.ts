import { expect, test } from "vitest";
import type { PackageCatalogEntry, PackageCatalogReading, WorkspaceDependency } from "../../shared/tatolab_backend_contract";
import { moduleUpdateNoticesButtonWordsOf, moduleUpdateNoticesOf, moduleUpdateNoticeWordsOf } from "./module_update_notices_presentation";

const DOWNLOADS = "/Users/jo/Library/Application Support/Tato Studio/module-downloads";

function aPackage(name: string, title: string, version: string): PackageCatalogEntry {
  return { kind: "package", name, title, summary: "", version, download: null, nodes: [], streams: [], homepage_url: null, platforms: null, runs_on_this_machine: true, lowest_runtime_version: null, newer_runtime_it_needs: null };
}

function anImport(project: string, source: string, newerVersionExists: boolean | null): WorkspaceDependency {
  return { project, folder: project, source, version: "v", folder_path: `/p/imports/${project}`, name: project, edited_files: [], newer_version_exists: newerVersionExists, check_refused_because: null, views: { kind: "listed", views: [] } };
}

const CATALOG: PackageCatalogReading = {
  kind: "read",
  entries: [aPackage("tatolab-virtualcamera", "Virtual Camera", "0.72.0"), aPackage("tatolab-camera", "Camera", "0.72.0"), aPackage("tatolab-camera-2", "Camera 2", "0.1.0")],
  unreadable_entry_count: 0,
};

test("a Marketplace import the Marketplace has moved on from is named with the version imported and the version listed, and no other import is", () => {
  const notices = moduleUpdateNoticesOf(
    [
      anImport("virtual-camera", `${DOWNLOADS}/tatolab-virtualcamera-0.71.28.zip`, true),
      anImport("camera", `${DOWNLOADS}/tatolab-camera-0.72.0.zip`, false),
      anImport("lobby-wall", "/projects/lobby-wall", true),
      anImport("unchecked", `${DOWNLOADS}/tatolab-camera-0.70.0.zip`, null),
    ],
    CATALOG,
  );
  expect(notices).toEqual([{ project: "virtual-camera", catalog_entry_name: "tatolab-virtualcamera", title: "Virtual Camera", version_imported: "0.71.28", version_listed: "0.72.0" }]);
  expect(moduleUpdateNoticeWordsOf(notices[0] ?? expect.unreachable("no notice"))).toEqual({ title: "Virtual Camera 0.72.0 is out", detail: "This project imports 0.71.28." });
});

test("the longer of two names that could have made the download's file name is the one downloaded", () => {
  expect(moduleUpdateNoticesOf([anImport("camera-2", `${DOWNLOADS}/tatolab-camera-2-0.0.9.zip`, true)], CATALOG)).toMatchObject([{ catalog_entry_name: "tatolab-camera-2", version_imported: "0.0.9", version_listed: "0.1.0" }]);
});

test("nothing is said while the catalog did not read, and the button counts the notices", () => {
  expect(moduleUpdateNoticesOf([anImport("virtual-camera", `${DOWNLOADS}/tatolab-virtualcamera-0.71.28.zip`, true)], { kind: "not_read", because: "offline" })).toEqual([]);
  expect(moduleUpdateNoticesButtonWordsOf([{ project: "a", catalog_entry_name: "a", title: "A", version_imported: "1", version_listed: "2" }])).toBe("Module update available");
  expect(moduleUpdateNoticesButtonWordsOf([
    { project: "a", catalog_entry_name: "a", title: "A", version_imported: "1", version_listed: "2" },
    { project: "b", catalog_entry_name: "b", title: "B", version_imported: "1", version_listed: "2" },
  ])).toBe("2 module updates available");
});
