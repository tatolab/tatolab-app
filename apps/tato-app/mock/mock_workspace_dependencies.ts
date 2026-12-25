// The mock's workspace imports, as the runtime's dependency tools would answer them: one project
// copied from a folder beside the workspace. `?module_manager=newer` has its source hold a newer version;
// `?module_manager=edited_files` has that and a file of its copy edited since, so Update waits on the overwrite;
// `?module_manager=marketplace_newer` adds Camera, downloaded from the Marketplace at a version before the catalog's;
// `?module_manager=marketplace_newer_edited` has that Camera with a file of its copy edited since, so its Update waits on the overwrite.
// Each import's views are those the mock's own project-views listing lists under its folder.

import { mockParentFolderOf } from "./mock_machines";
import { lastNameOfThePath, pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import type { DependencySourceKind, ListedStudioView, ProjectDependency, ViewsOfAWorkspaceDependency, WorkspaceDependency, WorkspaceDependencyUpdate } from "../src/shared/tatolab_backend_contract";
import { isAMarketplaceDownloadOf, marketplaceDownloadFileNameOf, moduleFolderNameOf, MODULE_DOWNLOADS_FOLDER_NAME } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import { MOCK_PACKAGE_CATALOG_ENTRIES } from "./mock_package_catalog";

/** The state the mock workspace's imports start in. */
export type MockWorkspaceDependenciesScenario = "copied" | "edited_files" | "newer" | "marketplace_newer" | "marketplace_newer_edited";

/** The scenario `?module_manager=` names, or `null` where the page is no Module manager window. */
export function mockWorkspaceDependenciesScenarioNamed(moduleManagerQueryValue: string | null): MockWorkspaceDependenciesScenario | null {
  switch (moduleManagerQueryValue) {
    case "open":
      return "copied";
    case "edited_files":
    case "newer":
    case "marketplace_newer":
    case "marketplace_newer_edited":
      return moduleManagerQueryValue;
    default:
      return null;
  }
}

const MOCK_VERSION_COPIED = "9f2c4e1a7b3d5f60c8e2a4b6d8f0a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5";
const MOCK_VERSION_ON_THE_SOURCE = "1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d";
/** The catalog version the Marketplace's Camera was downloaded at in `marketplace_newer`, before the one the catalog lists now. */
const MOCK_CAMERA_VERSION_DOWNLOADED = "0.68.12";

/** Answers the mock window's dependency asks over the workspace in `workspaceFolder`, rejecting in the runtime's words. */
export class MockWorkspaceDependencies {
  private readonly dependencies: WorkspaceDependency[];

  constructor(
    private readonly workspaceFolder: string,
    scenario: MockWorkspaceDependenciesScenario,
    private readonly viewsListedInTheWorkspace: () => ListedStudioView[],
  ) {
    const sourceFolder = pathInsideTheFolder(mockParentFolderOf(workspaceFolder), "lobby-wall");
    this.dependencies = [
      {
        project: "5d0f7a52-8c1e-4b9a-9d3f-2e6b8a4c1f70",
        folder: "lobby-wall",
        source: sourceFolder,
        version: MOCK_VERSION_COPIED,
        folder_path: pathInsideTheFolder(workspaceFolder, "imports/lobby-wall"),
        name: "lobby-wall",
        edited_files: scenario === "edited_files" ? ["nodes/wall_mapping.py"] : [],
        newer_version_exists: scenario === "newer" || scenario === "edited_files" ? true : null,
        check_refused_because: null,
        marketplace_release_to_update_to: null,
        views: { kind: "listed", views: [] },
      },
      ...(scenario === "marketplace_newer" || scenario === "marketplace_newer_edited" ? [this.cameraDownloadedFromTheMarketplace(scenario === "marketplace_newer_edited" ? ["nodes/camera_source.py"] : [])] : []),
    ];
  }

  /** The folder the mock's Marketplace downloads are in, beside the workspace. */
  private get marketplaceDownloadsFolder(): string {
    return pathInsideTheFolder(mockParentFolderOf(this.workspaceFolder), MODULE_DOWNLOADS_FOLDER_NAME);
  }

  /** Camera as the runtime lists it once added from the Marketplace at a version the catalog has since replaced, with `editedFiles` of its copy edited since. */
  private cameraDownloadedFromTheMarketplace(editedFiles: string[]): WorkspaceDependency {
    const camera = MOCK_PACKAGE_CATALOG_ENTRIES.find((entry) => entry.name === "tatolab-camera");
    return {
      project: "a3c1e5b7-9d2f-4a6c-8e0b-1d3f5a7c9e2b",
      folder: "camera",
      source: pathInsideTheFolder(this.marketplaceDownloadsFolder, marketplaceDownloadFileNameOf("tatolab-camera", MOCK_CAMERA_VERSION_DOWNLOADED)),
      version: MOCK_VERSION_COPIED,
      folder_path: pathInsideTheFolder(this.workspaceFolder, "imports/camera"),
      name: "Camera",
      edited_files: editedFiles,
      newer_version_exists: true,
      check_refused_because: null,
      marketplace_release_to_update_to: camera === undefined ? null : { catalog_entry_name: camera.name, title: camera.title, version_downloaded: MOCK_CAMERA_VERSION_DOWNLOADED, version_listed: camera.version },
      views: { kind: "listed", views: [] },
    };
  }

  /** Each import, its newer-version mark and the Marketplace release it updates to kept only when `checkForNewer`. */
  list(checkForNewer: boolean): WorkspaceDependency[] {
    return structuredClone(this.dependencies).map((dependency) => ({
      ...dependency,
      newer_version_exists: checkForNewer ? (dependency.newer_version_exists ?? false) : null,
      marketplace_release_to_update_to: checkForNewer ? dependency.marketplace_release_to_update_to : null,
      views: this.viewsTheImportBrings(dependency.folder),
    }));
  }

  private viewsTheImportBrings(folder: string): ViewsOfAWorkspaceDependency {
    return {
      kind: "listed",
      views: this.viewsListedInTheWorkspace()
        .filter((listedView) => listedView.import_folder === folder)
        .map(({ view_type_id, manifest_json, ...opening }) => ({ view_type_id, manifest_json, ...(opening.opens ? { opens: true, not_opened_because: null } : { opens: false, not_opened_because: opening.not_opened_because }) })),
    };
  }

  /** What the dialog answers for `sourceKind`: a project beside the workspace. */
  sourceTheDialogAnswers(sourceKind: DependencySourceKind): string {
    const besideTheWorkspace = mockParentFolderOf(this.workspaceFolder);
    return sourceKind === "folder" ? pathInsideTheFolder(besideTheWorkspace, "doorways") : pathInsideTheFolder(besideTheWorkspace, "doorways.zip");
  }

  /** `source` copied into `imports/<name in its project file>`, the folder named as the runtime names it, refused where it is held already. */
  add(source: string, nameInItsProjectFile: string = lastNameOfThePath(source).replace(/\.zip$/, "")): ProjectDependency {
    const name = moduleFolderNameOf(nameInItsProjectFile);
    if (this.dependencies.some((dependency) => dependency.source === source || dependency.folder === name)) throw `the project already imports ${source} in imports/${name}`;
    const dependency: WorkspaceDependency = {
      project: crypto.randomUUID(),
      folder: name,
      source,
      version: MOCK_VERSION_COPIED,
      folder_path: pathInsideTheFolder(this.workspaceFolder, `imports/${name}`),
      name: nameInItsProjectFile,
      edited_files: [],
      newer_version_exists: null,
      check_refused_because: null,
      marketplace_release_to_update_to: null,
      views: { kind: "listed", views: [] },
    };
    this.dependencies.push(dependency);
    return { project: dependency.project, folder: dependency.folder, source: dependency.source, version: dependency.version };
  }

  /** The import `project` copied again, or the files it waits on the overwrite of. */
  update(project: string, overwriteEditedFiles: boolean): WorkspaceDependencyUpdate {
    const dependency = this.dependencies.find((listed) => listed.project === project);
    if (dependency === undefined) throw `the project imports no project ${project}`;
    if (dependency.edited_files.length > 0 && !overwriteEditedFiles) return { kind: "edited_since_its_copy", edited_files: [...dependency.edited_files] };
    dependency.edited_files = [];
    if (dependency.newer_version_exists === true) dependency.version = MOCK_VERSION_ON_THE_SOURCE;
    // A Marketplace download updates to the catalog's current download, which becomes its source.
    const downloadedEntry = MOCK_PACKAGE_CATALOG_ENTRIES.find((entry) => isAMarketplaceDownloadOf(entry.name, dependency.source));
    if (dependency.newer_version_exists === true && downloadedEntry !== undefined) {
      dependency.source = pathInsideTheFolder(this.marketplaceDownloadsFolder, marketplaceDownloadFileNameOf(downloadedEntry.name, downloadedEntry.version));
    }
    dependency.newer_version_exists = false;
    dependency.marketplace_release_to_update_to = null;
    return { kind: "updated", dependency: { project: dependency.project, folder: dependency.folder, source: dependency.source, version: dependency.version } };
  }

  /** The import `project` taken out, refused in the runtime's words where the project imports none. */
  remove(project: string): ProjectDependency {
    const index = this.dependencies.findIndex((listed) => listed.project === project);
    const dependency = this.dependencies[index];
    if (dependency === undefined) throw `remove_dependency failed: the project imports no project ${project}`;
    this.dependencies.splice(index, 1);
    return { project: dependency.project, folder: dependency.folder, source: dependency.source, version: dependency.version };
  }
}
