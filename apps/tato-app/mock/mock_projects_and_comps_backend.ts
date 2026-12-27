import { mockParentFolderOf } from "./mock_machines";
import { lastNameOfThePath, pathInsideTheFolder } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { mockCompIdOf } from "./mock_comp_fixtures";
import { mockReplayedLinkCandidatesOf } from "./mock_replayed_link_candidates";
import {
  mockNewProjectDefaults,
  mockFirstNameNothingHolds,
  mockNewProjectLocationTheDialogAnswers,
  mockProjectArchiveTheDialogAnswers,
  mockNewProjectReading,
  mockOpenProjectReading,
  mockRecentProjectReading,
  mockProjectCoverImageUrl,
  MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS,
} from "./mock_open_project";
import { MOCK_PERSON_EDITING_IN_STUDIO } from "./mock_project_transactions";
import { mockNodeTypesDescribed, mockNodeTypesListed, mockSetTheNodeTypeGroup } from "./mock_node_types";
import { mockDeleteTheAsset, mockImportTheFilesChosen, mockReadTheAssetPreview, mockProjectAssetListing, mockRelocateTheAsset } from "./mock_project_assets";
import { newProjectFolderNameRefusal } from "../src/shared/new_project_folder_name";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { ProjectGraphTransaction } from "../src/shared/tatolab_backend_contract";
import { applyMockGraphTransaction } from "./mock_graph_transactions";
import { MockReplayedRefusals } from "./mock_replayed_refusals";
import { PROJECT_LOG_FOLDER_IN_THE_PROJECT, type ProjectActionCancelAnswer, type ProjectActionFollowed } from "../src/shared/tatolab_backend_contract";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";
import { inputValuesChangedBy } from "./mock_input_value_changes";
import { mockMessagesPublishedBy } from "./mock_value_sources";
import { PULSE_STAGE_FOLDER_NAME } from "./mock_pulse_stage_sample";
import { aProjectOfTheProjectIsLoaded, loadedProjectsWhoseTimeIsNot, projectAsListed, compsOfTheProjectIn } from "../src/shared/project_as_listed";

/** The mock backend's projects and projects methods over `simulation`. */
export function mockProjectsAndCompsBackendOf(simulation: MockTatolabSimulation): Pick<TatolabBackend, "listNodeTypes" | "describeNodeTypes" | "listProjectAssets" | "importAssetsIntoTheOpenProject" | "relocateAssetInTheOpenProject" | "readAssetPreviewOfTheOpenProject" | "deleteAssetFromTheOpenProject" | "setNodeTypeGroupInTheOpenProject" | "setOpenProjectTimeHeld" | "removeProject" | "renameComp" | "createCompInTheOpenProject" | "deleteComp" | "openCompProjectFolder" | "openTerminalAtCompProject" | "openProjectLogFolder" | "chooseCompProjectFolder" | "createCompProject" | "openCompProject" | "reloadProject" | "describeProjectAction" | "cancelProjectAction" | "chooseProjectFolder" | "readNewProjectDefaults" | "chooseNewProjectLocation" | "createNewProject" | "readOpenProject" | "readRecentProjects" | "openRecentProject" | "updateAndOpenRecentProject" | "renameRecentProject" | "duplicateRecentProject" | "removeRecentProject" | "deleteRecentProject" | "readRecentProjectCover" | "setRecentProjectDescription" | "chooseProjectCoverImage" | "setRecentProjectCover" | "chooseProjectArchiveToImport" | "importProjectArchive" | "onOpenProjectChanged" | "readOpenProjectTransactions" | "onProjectTransactionsChanged" | "onProjectFilesChanged" | "onProjectNodeTypesChanged" | "undoInTheOpenProject" | "settleThePendingChangeOfTheOpenProject" | "showTheOpenProjectBeforeAChange" | "stopShowingTheOpenProjectBeforeAChange" | "transactInTheOpenProject" | "checkLinkCandidatesInTheOpenProject" | "readThePersonEditingInStudio" | "redoInTheOpenProject" | "readProjectFile" | "saveProjectFile" | "createNodeFile" | "checkProjectFile" | "listProjectFiles" | "listStudioViewsOfTheOpenProject"> {
  const { fixtures, assetsChangedWhileTheMockRuns, openProjectListeners, mockStudioViewsListedInTheProject, coverImageUrlsByFolder, mockFoldersOnDisk, rememberTheProjectAsOpenedLast, openTheProjectInTheMock, mockProjectFiles, graphTransactionsCommittedByIdempotencyKey, mockProjectTransactions, refuseWithoutAnOpenProject, loadedProjects, graphTargetsOfTheOpenProject, savedGraphTargetsOfTheOpenProject, commitGraphActions, graphEditGrounds, nodeTypesTheProjectGains, recordedNodeTypes, whyTheUndoIsRefused, applyingItsGraphOperations, pushEveryFollowedCompGraphChanged, pushEachInputValueChanged, compsWhoseGraphsAreFollowed, graphOfLoadedComp, listComps, projectFolders, foldersHandedToTheWindow, projectFolderTheDialogChooses, refuseAFolderNotHandedToTheWindow, newProjectFolderTheRuntimeDraws, projectLoadsQueued, notHeldWords, cancelMockProjectAction, queueAMockProjectLoadThatFails, queueAMockProjectLoad, noRuntimeAnswersRefusal, removeMockProject, renameMockComp, setMockProjectTimeHeld, createMockCompInTheOpenProject, deleteMockComp, listedProjectFolderOf, isTheTerminalMissing, isTheLogFolderMissing, isNoProjectLoadHeld, mockTatolabOptions, mockPortViewers } = simulation;
  const replayedRefusals = new MockReplayedRefusals(mockTatolabOptions.replayedRefusal);
  /**
   * A project opened from the Projects window queued on the mock runtime first, as the main process does before its window shows: opened
   * while the mock lists none of its projects open, reloaded while a project of it has failed, and left as it is while it runs.
   */
  const openTheMockProjectFromDiskOnTheRuntime = (folder: string): void => {
    if (!projectFolders.has(folder)) return;
    const project = projectAsListed(listComps() ?? [], folder);
    if (project.running === "closed") queueAMockProjectLoad(folder, "open");
    else if (project.a_project_has_failed) queueAMockProjectLoad(folder, "load");
  };
  return {
    listNodeTypes: async (projectDirectory) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const listed = mockNodeTypesListed(projectDirectory, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), recordedNodeTypes, nodeTypesTheProjectGains);
      if (listed === null) throw `list_node_types failed: ${projectDirectory} holds no project: it has no tatolab-project.json`;
      return listed;
    },
    describeNodeTypes: async (projectDirectory, nodeTypes) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const described = mockNodeTypesDescribed(projectDirectory, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), nodeTypes, mockTatolabOptions, recordedNodeTypes, nodeTypesTheProjectGains);
      if (described === null) throw `describe_node_types failed: ${projectDirectory} holds no project: it has no tatolab-project.json`;
      return described;
    },
    listProjectAssets: async (projectDirectory) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const listing = mockProjectAssetListing(projectDirectory, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), assetsChangedWhileTheMockRuns);
      if (listing === null) throw `list_assets failed: ${projectDirectory} holds no project: it has no tatolab-project.json`;
      return listing;
    },
    importAssetsIntoTheOpenProject: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const assetsImported = mockImportTheFilesChosen(
        simulation.openProjectReading.open_project.project.folder,
        pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"),
        assetsChangedWhileTheMockRuns,
        mockTatolabOptions.assetImportScenario,
      );
      if (typeof assetsImported === "string") throw assetsImported;
      return assetsImported;
    },
    relocateAssetInTheOpenProject: async (asset, toPath) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const refusal = mockRelocateTheAsset(simulation.openProjectReading.open_project.project.folder, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), assetsChangedWhileTheMockRuns, asset, toPath);
      if (refusal !== null) throw refusal;
    },
    readAssetPreviewOfTheOpenProject: async (asset) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const picture = mockReadTheAssetPreview(simulation.openProjectReading.open_project.project.folder, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), assetsChangedWhileTheMockRuns, asset);
      if (typeof picture === "string") throw picture;
      return picture;
    },
    deleteAssetFromTheOpenProject: async (asset) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const refusal = mockDeleteTheAsset(simulation.openProjectReading.open_project.project.folder, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), assetsChangedWhileTheMockRuns, asset);
      if (refusal !== null) throw refusal;
    },
    setNodeTypeGroupInTheOpenProject: async (nodeType, group) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const refusal = mockSetTheNodeTypeGroup(simulation.openProjectReading.open_project.project.folder, pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"), recordedNodeTypes, nodeTypesTheProjectGains, nodeType, group, (operations, inverseOperations) =>
        mockProjectTransactions?.record(MOCK_PERSON_EDITING_IN_STUDIO, operations, inverseOperations),
      );
      if (refusal !== null) throw refusal;
    },
    setOpenProjectTimeHeld: async (held) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const compsOfTheProject = compsOfTheProjectIn(listComps() ?? [], simulation.openProjectReading.open_project.project.folder);
      if (!aProjectOfTheProjectIsLoaded(compsOfTheProject)) throw `No comp of the project is loaded yet, so there is no time to ${held ? "hold" : "release"}.`;
      for (const listedComp of loadedProjectsWhoseTimeIsNot(compsOfTheProject, held)) setMockProjectTimeHeld(listedComp.comp, held);
    },
    removeProject: async (projectDirectory) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw `the runtime is ${simulation.mockStatus.runtime_state}, so it did not answer remove_project`;
      removeMockProject(projectDirectory);
    },
    renameComp: async (compId, displayName) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw `the runtime is ${simulation.mockStatus.runtime_state}, so it did not answer set_comp_display_name`;
      renameMockComp(compId, displayName);
    },
    createCompInTheOpenProject: async (displayName) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw `the runtime is ${simulation.mockStatus.runtime_state}, so it did not answer create_comp`;
      return createMockCompInTheOpenProject(displayName);
    },
    deleteComp: async (compId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw `the runtime is ${simulation.mockStatus.runtime_state}, so it did not answer delete_comp`;
      deleteMockComp(compId);
    },
    openCompProjectFolder: async (compId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      listedProjectFolderOf(compId);
    },
    openTerminalAtCompProject: async (compId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      listedProjectFolderOf(compId);
      if (isTheTerminalMissing) {
        throw "No terminal opened: x-terminal-emulator is not on the PATH. Install a terminal, or choose one with sudo update-alternatives --config x-terminal-emulator.";
      }
    },
    openProjectLogFolder: async (compId) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const projectFolder = listedProjectFolderOf(compId);
      const displayName = listComps()?.find((listing) => listing.comp === compId)?.display_name ?? compId;
      if (isTheLogFolderMissing) throw `${displayName} has no log folder yet: ${pathInsideTheFolder(projectFolder, PROJECT_LOG_FOLDER_IN_THE_PROJECT)} is not on this machine.`;
    },
    chooseCompProjectFolder: async (chosenFor) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const chosen = projectFolderTheDialogChooses(chosenFor);
      if (chosen !== null) foldersHandedToTheWindow.add(chosen);
      return chosen;
    },
    createCompProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (folder !== null) refuseAFolderNotHandedToTheWindow(folder);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const projectDirectory = folder ?? newProjectFolderTheRuntimeDraws();
      const comp = mockCompIdOf({ project_directory: projectDirectory, comp_name: "main" });
      if (projectFolders.has(projectDirectory)) {
        const failedBecause = `Invalid configuration: \`${projectDirectory}\` already has pyproject.toml, and a new project's files would overwrite it; create the project in an empty directory`;
        return { action: queueAMockProjectLoadThatFails(projectDirectory, "open", failedBecause), project_id: comp, project_directory: projectDirectory };
      }
      projectFolders.set(projectDirectory, { compNames: ["main"], hasAPythonEnvironment: false });
      return { action: queueAMockProjectLoad(projectDirectory, "open"), project_id: comp, project_directory: projectDirectory };
    },
    openCompProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseAFolderNotHandedToTheWindow(folder);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const project = projectFolders.get(folder);
      if (project === undefined) return { action: queueAMockProjectLoadThatFails(folder, "open", `the project directory ${folder} does not exist`), project_directory: folder };
      if (project.compNames.length === 0) {
        return { action: queueAMockProjectLoadThatFails(folder, "open", `${folder} is not a project: it holds no tatolab-project.json`), project_directory: folder };
      }
      return { action: queueAMockProjectLoad(folder, "open"), project_directory: folder };
    },
    reloadProject: async (projectDirectory) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      if (!(listComps() ?? []).some((listing) => listing.location?.project_directory === projectDirectory)) throw `The runtime lists no project from ${projectDirectory}.`;
      if (!projectFolders.has(projectDirectory)) {
        return { action: queueAMockProjectLoadThatFails(projectDirectory, "load", `the project directory ${projectDirectory} does not exist`), project_directory: projectDirectory };
      }
      return { action: queueAMockProjectLoad(projectDirectory, "load"), project_directory: projectDirectory };
    },
    describeProjectAction: async (action): Promise<ProjectActionFollowed> => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const description = projectLoadsQueued.get(action);
      if (description === undefined || isNoProjectLoadHeld) return { kind: "not_held", words: `Invalid configuration: ${notHeldWords(action)}` };
      return { kind: "described", description: structuredClone(description) };
    },
    cancelProjectAction: async (action): Promise<ProjectActionCancelAnswer> => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return cancelMockProjectAction(action);
    },
    chooseProjectFolder: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const chosenReading = mockOpenProjectReading("read", fixtures.machine.homeDirectory);
      const folder = chosenReading.kind === "read" ? chosenReading.open_project.project.folder : fixtures.machine.homeDirectory;
      openTheMockProjectFromDiskOnTheRuntime(folder);
      openTheProjectInTheMock(chosenReading, folder, chosenReading.kind === "read" ? chosenReading.open_project.project.name : null);
      return { folder, project_creation: null };
    },
    readNewProjectDefaults: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return mockNewProjectDefaults(fixtures.machine.homeDirectory, mockFoldersOnDisk());
    },
    chooseNewProjectLocation: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return mockNewProjectLocationTheDialogAnswers(fixtures.machine.homeDirectory);
    },
    createNewProject: async (name, location) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const nameRefusal = newProjectFolderNameRefusal(name);
      if (nameRefusal !== null) throw nameRefusal;
      const folder = pathInsideTheFolder(location, name.trim());
      if (mockFoldersOnDisk().includes(folder)) throw `${folder} already exists. Choose another name or location.`;
      projectFolders.set(folder, { compNames: ["main"], hasAPythonEnvironment: false });
      const action = queueAMockProjectLoad(folder, "open");
      const newReading = mockNewProjectReading(folder, name.trim());
      openTheProjectInTheMock(newReading, folder, newReading.kind === "read" ? newReading.open_project.project.name : null);
      return { folder, project_creation: { action, project_id: mockCompIdOf({ project_directory: folder, comp_name: "main" }), project_directory: folder } };
    },
    readOpenProject: async () => structuredClone(simulation.openProjectReading),
    readRecentProjects: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return structuredClone(simulation.recentProjects);
    },
    openRecentProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      // A Module manager window keeps its workspace: the project opens, or comes forward, in a studio window of its own, which this one page cannot show.
      if (mockTatolabOptions.moduleManagerWorkspaceDependencies !== null) {
        rememberTheProjectAsOpenedLast(folder, recentProject.project_name);
        return;
      }
      openTheMockProjectFromDiskOnTheRuntime(folder);
      openTheProjectInTheMock(mockRecentProjectReading(recentProject, fixtures.machine.homeDirectory), folder, recentProject.project_name);
    },
    updateAndOpenRecentProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 6);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (lastNameOfThePath(folder) === MOCK_PROJECT_FOLDER_NAME_WHOSE_UPDATE_FAILS) {
        throw `the first-party packages of ${folder} were not moved to 0.68.82: \`uv lock\` exited with exit status: 1. Its standard error ended with:\nerror: No solution found when resolving dependencies:\n  Because tatolab-sdk==0.68.82 was not found in the package registry and your project depends on tatolab-sdk==0.68.82, we can conclude that your project's requirements are unsatisfiable.`;
      }
      simulation.recentProjects = simulation.recentProjects.map((recent) => (recent.folder === folder ? { ...recent, update_on_open: null } : recent));
      const updatedProject = { ...recentProject, update_on_open: null };
      if (mockTatolabOptions.moduleManagerWorkspaceDependencies !== null) {
        rememberTheProjectAsOpenedLast(folder, updatedProject.project_name);
        return;
      }
      openTheMockProjectFromDiskOnTheRuntime(folder);
      openTheProjectInTheMock(mockRecentProjectReading(updatedProject, fixtures.machine.homeDirectory), folder, updatedProject.project_name);
    },
    renameRecentProject: async (folder, name) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (name.trim() === "") throw "Give the project a name.";
      if (recentProject.project_name === null) throw `rename_project failed: ${folder} holds no project: it has no tatolab-project.json`;
      simulation.recentProjects = simulation.recentProjects.map((recent) => (recent.folder === folder ? { ...recent, project_name: name.trim(), last_edited_at_wall_clock_ms: Date.now() } : recent));
    },
    duplicateRecentProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 3);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (recentProject.project_name === null) throw `duplicate_project failed: ${folder} holds no project: it has no tatolab-project.json`;
      const parentFolder = mockParentFolderOf(folder);
      const duplicateFolder = pathInsideTheFolder(parentFolder, mockFirstNameNothingHolds(parentFolder, `${lastNameOfThePath(folder)} copy`, mockFoldersOnDisk()));
      simulation.recentProjects = [{ ...recentProject, folder: duplicateFolder, project_name: `${recentProject.project_name} copy`, last_opened_at_wall_clock_ms: Date.now(), last_edited_at_wall_clock_ms: Date.now() }, ...simulation.recentProjects];
      return duplicateFolder;
    },
    removeRecentProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 2);
      if (!simulation.recentProjects.some((recent) => recent.folder === folder)) throw `${folder} is not one of the recent projects.`;
      simulation.recentProjects = simulation.recentProjects.filter((recent) => recent.folder !== folder);
    },
    deleteRecentProject: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 4);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (recentProject.project_name === null) throw `delete_project failed: ${folder} holds no project: it has no tatolab-project.json`;
      simulation.recentProjects = simulation.recentProjects.filter((recent) => recent.folder !== folder);
    },
    readRecentProjectCover: async (folder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      return recentProject.has_a_chosen_cover ? (coverImageUrlsByFolder.get(folder) ?? mockProjectCoverImageUrl(lastNameOfThePath(folder) === PULSE_STAGE_FOLDER_NAME ? "arcs" : "stripes")) : null;
    },
    setRecentProjectDescription: async (folder, description) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (recentProject.project_name === null) throw `set_project_description failed: ${folder} holds no project: it has no tatolab-project.json`;
      const trimmedDescription = description.trim();
      simulation.recentProjects = simulation.recentProjects.map((recent) =>
        recent.folder === folder ? { ...recent, project_description: trimmedDescription === "" ? null : trimmedDescription, last_edited_at_wall_clock_ms: Date.now() } : recent,
      );
    },
    chooseProjectCoverImage: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return pathInsideTheFolder(fixtures.machine.homeDirectory, "Pictures/night-market-poster.png");
    },
    setRecentProjectCover: async (folder, image) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 2);
      const recentProject = simulation.recentProjects.find((recent) => recent.folder === folder);
      if (recentProject === undefined) throw `${folder} is not one of the recent projects.`;
      if (recentProject.project_name === null) throw `import_asset failed: ${folder} holds no project: it has no tatolab-project.json`;
      if (image !== null) coverImageUrlsByFolder.set(folder, mockProjectCoverImageUrl("stripes"));
      simulation.recentProjects = simulation.recentProjects.map((recent) => (recent.folder === folder ? { ...recent, has_a_chosen_cover: image !== null, last_edited_at_wall_clock_ms: Date.now() } : recent));
    },
    chooseProjectArchiveToImport: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return mockProjectArchiveTheDialogAnswers(fixtures.machine.homeDirectory, mockFoldersOnDisk());
    },
    importProjectArchive: async (archive, name, location) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS * 4);
      const nameRefusal = newProjectFolderNameRefusal(name);
      if (nameRefusal !== null) throw nameRefusal;
      const folder = pathInsideTheFolder(location, name.trim());
      if (mockFoldersOnDisk().includes(folder)) throw `${folder} already exists. Choose another name or location.`;
      if (!archive.endsWith(".zip")) throw `import_project failed: ${archive} is not a .zip`;
      projectFolders.set(folder, { compNames: ["main"], hasAPythonEnvironment: false });
      openTheMockProjectFromDiskOnTheRuntime(folder);
      const importedReading = mockNewProjectReading(folder, name.trim());
      openTheProjectInTheMock(importedReading, folder, importedReading.kind === "read" ? importedReading.open_project.project.name : null);
      return { folder, project_creation: null };
    },
    onOpenProjectChanged: (openProjectListener) => {
      openProjectListeners.add(openProjectListener);
      return () => openProjectListeners.delete(openProjectListener);
    },
    readOpenProjectTransactions: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (mockProjectTransactions === null) throw "No project is open in this window.";
      return simulation.mockStatus.runtime_state === "running" ? mockProjectTransactions.read() : { kind: "not_read", because: noRuntimeAnswersRefusal() };
    },
    onProjectTransactionsChanged: (listener) => mockProjectTransactions?.onChanged(listener) ?? (() => undefined),
    onProjectFilesChanged: () => () => undefined,
    onProjectNodeTypesChanged: (listener) => nodeTypesTheProjectGains.onChanged(listener),
    undoInTheOpenProject: async (author) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (mockProjectTransactions === null) throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return applyingItsGraphOperations(mockProjectTransactions.undo(author, whyTheUndoIsRefused));
    },
    settleThePendingChangeOfTheOpenProject: async (change, settling) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (mockProjectTransactions === null) throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return applyingItsGraphOperations(mockProjectTransactions.settleThePendingChange(MOCK_PERSON_EDITING_IN_STUDIO, change, settling));
    },
    showTheOpenProjectBeforeAChange: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      // The mock window runs one project, so each comp stands in for itself before the change.
      const projectFolder = simulation.openProjectReading.open_project.project.folder;
      const comps = (simulation.mockStatus.projects ?? []).filter((listed) => listed.location?.project_directory === projectFolder);
      return { comps: comps.map(({ comp }) => ({ comp, before: comp })) };
    },
    stopShowingTheOpenProjectBeforeAChange: async () => undefined,
    transactInTheOpenProject: async (operations, mode, idempotencyKey) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (mockProjectTransactions === null || simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      const committedBefore = idempotencyKey === null || mode !== "commit" ? undefined : graphTransactionsCommittedByIdempotencyKey.get(idempotencyKey);
      if (committedBefore !== undefined) {
        return { kind: "applied", transaction: { ...structuredClone(committedBefore), added_nodes: committedBefore.added_nodes.map((addedNode) => ({ ...addedNode, as: null })) } };
      }
      savedGraphTargetsOfTheOpenProject();
      const replayedRefusal = replayedRefusals.refusalOf(operations, mode, (comp) => graphTargetsOfTheOpenProject().get(comp)?.comp_id ?? comp);
      if (replayedRefusal !== null) return { kind: "refused", refusal: replayedRefusal };
      const outcome = mode === "commit" ? commitGraphActions(operations, "a_transaction") : applyMockGraphTransaction(graphTargetsOfTheOpenProject(), graphEditGrounds, operations, "a_live_transaction");
      // A live transaction of values alone changes no graph, so only each value's change is pushed; a commit edits the graph too.
      pushEachInputValueChanged(
        inputValuesChangedBy(operations, graphTargetsOfTheOpenProject(), (compId) => {
          const loadedProject = loadedProjects.get(compId);
          return loadedProject === undefined || !compsWhoseGraphsAreFollowed.has(compId) ? null : graphOfLoadedComp(loadedProject);
        }),
      );
      for (const { target, reading } of mockMessagesPublishedBy(operations, graphTargetsOfTheOpenProject())) mockPortViewers.publish(target, reading);
      if (mode === "commit" || operations.some((operation) => operation.operation !== "set_node_input_value")) pushEveryFollowedCompGraphChanged();
      const recorded = mode === "commit" ? mockProjectTransactions.record(MOCK_PERSON_EDITING_IN_STUDIO, outcome.history_operations, outcome.inverse_operations) : null;
      const transaction: ProjectGraphTransaction = { mode, transaction: recorded?.transaction ?? null, commit: recorded?.commit ?? null, ...outcome.transaction };
      if (idempotencyKey !== null && mode === "commit") graphTransactionsCommittedByIdempotencyKey.set(idempotencyKey, structuredClone(transaction));
      return { kind: "applied", transaction };
    },
    checkLinkCandidatesInTheOpenProject: async (request) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return mockReplayedLinkCandidatesOf(request);
    },
    readThePersonEditingInStudio: async () => structuredClone(MOCK_PERSON_EDITING_IN_STUDIO),
    redoInTheOpenProject: async (author) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (mockProjectTransactions === null) throw "No project is open in this window.";
      if (simulation.mockStatus.runtime_state !== "running") throw noRuntimeAnswersRefusal();
      return applyingItsGraphOperations(mockProjectTransactions.redo(author));
    },
    readProjectFile: async (file) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      return mockProjectFiles.read(file);
    },
    saveProjectFile: async (file, text, basedOnVersion) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      return mockProjectFiles.save(file, text, basedOnVersion);
    },
    createNodeFile: async (file, startingPoint) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      const created = mockProjectFiles.createNodeFile(file, startingPoint);
      const pathInTheProject = mockProjectFiles.pathInTheOpenProjectOf(file);
      nodeTypesTheProjectGains.take(created.node_type, pathInTheProject, startingPoint);
      mockProjectTransactions?.record(
        MOCK_PERSON_EDITING_IN_STUDIO,
        [{ operation: "write_project_file", path: pathInTheProject, content: { staged_copy: { staged_at: `.tatolab/staged-file-writes/${crypto.randomUUID()}` } }, replaced_a_file: false }],
        [{ operation: "remove_project_file", path: pathInTheProject }],
      );
      return created;
    },
    checkProjectFile: async (file) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      mockProjectFiles.pathInTheOpenProjectOf(file);
      return { findings: [] };
    },
    listProjectFiles: async (projectFolder) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseWithoutAnOpenProject();
      return mockProjectFiles.list(projectFolder);
    },
    listStudioViewsOfTheOpenProject: async () => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      if (simulation.openProjectReading.kind !== "read") throw "No project is open in this window.";
      if (mockTatolabOptions.studioViewsListing === "refused") throw "the runtime refused list_project_views: the project's folder could not be read";
      if (mockTatolabOptions.studioViewsListing === "never_ends") return new Promise(() => undefined);
      return mockStudioViewsListedInTheProject();
    },
  };
}
