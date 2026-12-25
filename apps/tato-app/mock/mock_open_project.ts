// The mock's open project: Pulse Stage, the project the mock runtime lists projects from, importing the
// camera and lobby-recorder projects, and one import whose copy the runtime cannot read.
// `?project=none|unreadable` opens none, or one that cannot be read.
// The Projects window lists the recent projects: Pulse Stage, the camera and lobby-recorder projects and three more,
// one gone from disk, four described and four with a last edit; `?recent=none` lists none, as on first run. Documents/Tato Studio already
// holds an `Untitled project`, so New project suggests `Untitled project 2`, and Browse… answers ~/Shows.

import { pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { projectNameNumbered, untitledProjectNameNumbered } from "../src/shared/new_project_folder_name";
import { PULSE_STAGE_FOLDER_NAME, PULSE_STAGE_PROJECT, PULSE_STAGE_PROJECT_DESCRIPTION, PULSE_STAGE_PROJECT_NAME } from "./mock_pulse_stage_sample";
import type { NewProjectDefaults, OpenProjectReading, ProjectArchiveChosenToImport, ProjectTheRuntimeNames, RecentProject } from "../src/shared/tatolab_backend_contract";

/** The UUID the mock's camera import is listed by. */
const MOCK_CAMERA_IMPORT_PROJECT = "3a9d6e21-5b7c-4f08-a1e4-6c2b9f0d8e15";
/** The asset UUID of the comp the mock's camera import brings. */
const MOCK_CAMERA_IMPORT_COMP = "8c1f7a40-92d6-4e3b-b58a-0d7e6f4c2a19";
/** The UUID the mock's lobby-recorder import is listed by. */
const MOCK_LOBBY_RECORDER_IMPORT_PROJECT = "8e1f4c37-0d2a-4b96-b5c8-7f3e2a1d9c64";

/** What `?project=` names. */
export type MockOpenProjectScenario = "read" | "none" | "unreadable";

/** The scenario `?project=` names: `read` unless it names `none` or `unreadable`. */
export function mockOpenProjectScenarioNamed(projectInTheQuery: string | null): MockOpenProjectScenario {
  return projectInTheQuery === "none" || projectInTheQuery === "unreadable" ? projectInTheQuery : "read";
}

const MOCK_STAGE_LIGHTS_IMPORT_PROJECT = "c05e2b9a-4f61-4d3e-9a7b-1e8d6c2f4a07";

function mockProject(folder: string, project: string, name: string): ProjectTheRuntimeNames {
  return { folder, project, name };
}

/** The mock's project, Pulse Stage, in `homeDirectory`'s `projects/pulse-stage`, as `scenario` has it. */
export function mockOpenProjectReading(scenario: MockOpenProjectScenario, homeDirectory: string): OpenProjectReading {
  const compsFolder = pathInsideTheFolder(homeDirectory, "projects");
  const projectFolder = pathInsideTheFolder(compsFolder, PULSE_STAGE_FOLDER_NAME);
  switch (scenario) {
    case "none":
      return { kind: "none_open" };
    case "unreadable":
      return {
        kind: "unreadable",
        folder: projectFolder,
        refusal: `list_assets failed: ${projectFolder} holds no project: it has no tatolab-project.json`,
      };
    case "read":
      return {
        kind: "read",
        open_project: {
          project: mockProject(projectFolder, PULSE_STAGE_PROJECT, PULSE_STAGE_PROJECT_NAME),
          imports: [
            {
              project: MOCK_CAMERA_IMPORT_PROJECT,
              name: "camera",
              folder: "camera",
              copied_from: "/home/sam/sources/camera",
              comps: [{ comp_asset: MOCK_CAMERA_IMPORT_COMP, name: "camera_with_grade", display_name: "Camera with grade" }],
              source: { kind: "folder", project: mockProject(pathInsideTheFolder(compsFolder, "camera"), MOCK_CAMERA_IMPORT_PROJECT, "camera") },
            },
            {
              project: MOCK_LOBBY_RECORDER_IMPORT_PROJECT,
              name: "lobby-recorder",
              folder: "lobby-recorder",
              copied_from: "/home/sam/sources/lobby-recorder",
              comps: [],
              source: { kind: "folder", project: mockProject(pathInsideTheFolder(compsFolder, "lobby-recorder"), MOCK_LOBBY_RECORDER_IMPORT_PROJECT, "lobby-recorder") },
            },
            {
              project: MOCK_STAGE_LIGHTS_IMPORT_PROJECT,
              name: "stage-lights",
              folder: "stage-lights",
              copied_from: "/home/sam/sources/stage-lights",
              comps: [],
              source: {
                kind: "folder_unreadable",
                folder: pathInsideTheFolder(projectFolder, "imports/stage-lights"),
                refusal: `list_assets failed: ${pathInsideTheFolder(projectFolder, "imports/stage-lights")} holds no project: it has no tatolab-project.json`,
              },
            },
          ],
          imports_not_listed_because: null,
        },
      };
  }
}

const MILLISECONDS_IN_AN_HOUR = 60 * 60 * 1000;

/** The runtime version the mock's outdated projects were last updated with. */
const MOCK_EARLIER_RUNTIME_VERSION = "0.68.60";

/** The runtime version "Update and open" brings the mock's outdated projects to. */
const MOCK_RUNTIME_VERSION_PROJECTS_UPDATE_TO = "0.68.82";

/** The folder name of the mock's recent project whose update fails, so its dialog shows why and offers Open anyway. */
export const MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS = "gallery-wall";

export function mockRecentProjects(recentInTheQuery: string | null, homeDirectory: string, wallClockNowMs: number): RecentProject[] {
  if (recentInTheQuery === "none") return [];
  const compsFolder = pathInsideTheFolder(homeDirectory, "projects");
  const openedHoursAgo = (hours: number) => wallClockNowMs - hours * MILLISECONDS_IN_AN_HOUR;
  const recentProject = (
    folder: string,
    projectName: string | null,
    projectDescription: string | null,
    editedHoursAgo: number | null,
    openedHours: number,
    hasAChosenCover = false,
    updateOnOpen: RecentProject["update_on_open"] = null,
  ): RecentProject => ({
    folder,
    is_not_read_yet: false,
    update_on_open: updateOnOpen,
    project_name: projectName,
    project_description: projectDescription,
    last_edited_at_wall_clock_ms: editedHoursAgo === null ? null : openedHoursAgo(editedHoursAgo),
    has_a_chosen_cover: hasAChosenCover,
    last_opened_at_wall_clock_ms: openedHoursAgo(openedHours),
  });
  return [
    recentProject(pathInsideTheFolder(compsFolder, PULSE_STAGE_FOLDER_NAME), PULSE_STAGE_PROJECT_NAME, PULSE_STAGE_PROJECT_DESCRIPTION, 0.1, 2, true),
    recentProject(pathInsideTheFolder(compsFolder, "night-market-visuals"), "night-market-visuals", "Projection loops for the night market's north wall.", 20, 26, true),
    recentProject(pathInsideTheFolder(compsFolder, "camera"), "camera", "Camera test bench for the new capture cards.", 75, 75, false, {
      last_updated_with_runtime_version: MOCK_EARLIER_RUNTIME_VERSION,
      runtime_version: MOCK_RUNTIME_VERSION_PROJECTS_UPDATE_TO,
      unrecorded_import_folders: [],
    }),
    recentProject(pathInsideTheFolder(compsFolder, "lobby-recorder"), "lobby-recorder", null, 170, 170, false, {
      last_updated_with_runtime_version: MOCK_EARLIER_RUNTIME_VERSION,
      runtime_version: MOCK_RUNTIME_VERSION_PROJECTS_UPDATE_TO,
      unrecorded_import_folders: ["halftone-lens"],
    }),
    recentProject(pathInsideTheFolder(compsFolder, MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS), "gallery-wall", null, null, 400, false, {
      last_updated_with_runtime_version: null,
      runtime_version: MOCK_RUNTIME_VERSION_PROJECTS_UPDATE_TO,
      unrecorded_import_folders: [],
    }),
    recentProject(pathInsideTheFolder(homeDirectory, "Desktop/old-sketch"), null, null, null, 900),
  ];
}

/** The project a recent `folder` reads as when it opens: Pulse Stage for its folder, one importing nothing for another that reads, unreadable for one gone from disk. */
export function mockRecentProjectReading(recentProject: RecentProject, homeDirectory: string): OpenProjectReading {
  const pulseStageReading = mockOpenProjectReading("read", homeDirectory);
  if (pulseStageReading.kind === "read" && pulseStageReading.open_project.project.folder === recentProject.folder) return pulseStageReading;
  if (recentProject.project_name === null) return { kind: "unreadable", folder: recentProject.folder, refusal: `list_assets failed: ${recentProject.folder} holds no project: it has no tatolab-project.json` };
  return {
    kind: "read",
    open_project: {
      project: mockProject(recentProject.folder, crypto.randomUUID(), recentProject.project_name),
      imports: [],
      imports_not_listed_because: null,
    },
  };
}

/** The mock's `Documents/Tato Studio` under `homeDirectory`, where New project suggests a project goes. */
export function mockNewProjectsFolder(homeDirectory: string): string {
  return pathInsideTheFolder(homeDirectory, "Documents/Tato Studio");
}

/** The folders the mock's `Documents/Tato Studio` already holds. */
export function mockFoldersInDocumentsTatoStudio(homeDirectory: string): string[] {
  return [pathInsideTheFolder(mockNewProjectsFolder(homeDirectory), untitledProjectNameNumbered(1))];
}

/** `Documents/Tato Studio` and the first untitled name no folder in `foldersOnDisk` holds there. */
export function mockNewProjectDefaults(homeDirectory: string, foldersOnDisk: readonly string[]): NewProjectDefaults {
  const location = mockNewProjectsFolder(homeDirectory);
  for (let number = 1; ; number += 1) {
    const name = untitledProjectNameNumbered(number);
    if (!foldersOnDisk.includes(pathInsideTheFolder(location, name))) return { location, name };
  }
}

/** The `.zip` the mock's import dialog answers, in Downloads, and where the Import project sheet starts for it among `foldersOnDisk`. */
export function mockProjectArchiveTheDialogAnswers(homeDirectory: string, foldersOnDisk: readonly string[]): ProjectArchiveChosenToImport {
  const location = mockNewProjectsFolder(homeDirectory);
  return { archive: pathInsideTheFolder(homeDirectory, "Downloads/halftone-webcam-main.zip"), location, name: mockFirstNameNothingHolds(location, "halftone-webcam-main", foldersOnDisk) };
}

/** The first of `name`, `name 2`, … that no folder in `foldersOnDisk` holds in `location`. */
export function mockFirstNameNothingHolds(location: string, name: string, foldersOnDisk: readonly string[]): string {
  for (let number = 1; ; number += 1) {
    const numberedName = projectNameNumbered(name, number);
    if (!foldersOnDisk.includes(pathInsideTheFolder(location, numberedName))) return numberedName;
  }
}

/** The folder the mock's location dialog answers. */
export function mockNewProjectLocationTheDialogAnswers(homeDirectory: string): string {
  return pathInsideTheFolder(homeDirectory, "Shows");
}

/** A project just made in `folder` as `name`, named after its folder as the runtime names a new project, and importing nothing. */
export function mockNewProjectReading(folder: string, name: string): OpenProjectReading {
  return {
    kind: "read",
    open_project: {
      project: mockProject(folder, crypto.randomUUID(), name.trim()),
      imports: [],
      imports_not_listed_because: null,
    },
  };
}

/** A cover image the mock serves for a project shown by a chosen image: sweeping arcs on a dark ground, in one of two colorings. */
export function mockProjectCoverImageUrl(coloring: "arcs" | "stripes"): string {
  const coverPicture =
    coloring === "arcs"
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270"><rect width="480" height="270" fill="#10131c"/><path d="M-40 150 Q240 60 520 120" stroke="#6f9bff" stroke-width="5" fill="none" opacity=".85"/><path d="M-20 190 Q240 120 500 200" stroke="#3fcf8e" stroke-width="5" fill="none" opacity=".7"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270"><defs><pattern id="s" width="22" height="270" patternUnits="userSpaceOnUse"><rect width="2" height="270" fill="#e07a5f" opacity=".3"/></pattern></defs><rect width="480" height="270" fill="#2a1b17"/><rect width="480" height="270" fill="url(#s)"/><text x="28" y="240" font-family="sans-serif" font-size="34" font-weight="700" fill="#f2b9a6">NIGHT MARKET</text></svg>`;
  return `data:image/svg+xml;base64,${btoa(coverPicture)}`;
}
