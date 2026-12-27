import { pathInsideTheFolder, projectVenvPythonOf } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { MockWorkspaceDependencies } from "./mock_workspace_dependencies";
import {
  createMockCompFixtures,
  createMockCompRunFromAProjectFolder,
  MOCK_RUNTIME_ID,
  mockMainProjectAsTheRuntimeHoldsIt,
  mockCompIdOf,
  type MockCompGraph,
  type MockLogRecordDraft,
  type MockCompFixture,
  mockMainCompChosen,
  stampMockLogRecord,
} from "./mock_comp_fixtures";
import { mockCompGraphOf } from "./mock_comp_graph_document";
import { mockConditionOf } from "./mock_project_conditions";
import type { MockInputValueChanged } from "./mock_input_value_changes";
import { mockFoldersInDocumentsTatoStudio, mockOpenProjectReading, mockRecentProjects } from "./mock_open_project";
import { MockPythonLanguageServer } from "./mock_python_language_server";
import { nodeTypesDescribedWhileMainHolds, recordedNodeTypesOfTheMainGraph } from "./mock_main_graphs";
import { MockPortViewers } from "./mock_port_viewers";
import { mockFixtureViewListingThatDoesNotOpen, mockStudioViewListing, mockStudioViewListingThatDoesNotOpen } from "./mock_studio_view/mock_studio_view_listing";
import { MockProjectFiles } from "./mock_project_files";
import { MockProjectTransactions } from "./mock_project_transactions";
import { mockProjectAssetsUnchanged } from "./mock_project_assets";
import type { JsonValue, ProjectGraphTransaction, ProjectTransaction, CompAssetCreated, CompGraphAction } from "../src/shared/tatolab_backend_contract";
import { compDocumentNameNumberedPast, compDocumentNameOfTheDisplayName } from "../src/shared/comp_document_name";
import { MockNodeTypesTheProjectGains } from "./mock_node_types";
import { applyMockGraphTransaction, isAJsonObject, isAHistoryOperationTheMockMakesAgainFromTheEditInside, graphActionApplyingTheHistoryOperation, thePlacementsOfTheComp, type MockGraphEditGrounds, type MockCompGraphTarget } from "./mock_graph_transactions";
import {
  type ListedComp,
  type OpenProjectReading,
  type ProjectLogRecord,
  type ProjectLogRecordsPage,
  type ProjectLogRecordsPushed,
  type CompGraph,
  type CompGraphInputValueChange,
  type ProjectVenvSyncOfAProjectAction,
  type FailedProjectAction,
  type ProjectActionDescription,
  PROJECT_ACTION_STEP_MAKING_THE_VENV,
  type ProjectActionCancelAnswer,
  type CompProjectFolderChosenFor,
  type TatolabStatus,
  type PythonLanguageServerEvent,
  type SystemMenuBarEntry,
  type SystemMenuBarMenu,
} from "../src/shared/tatolab_backend_contract";
import { MOCK_NEWER_TATOLAB_VERSION, type MockTatolabOptions, initialMockStatus } from "./mock_tatolab_options";
import { MOCK_FAILING_COMP_NAME, MOCK_LIVE_TICK_MILLISECONDS, MOCK_MAIN_LOADING_MILLISECONDS, MOCK_NEW_PROJECT_FOLDER_NAMES, MOCK_PYTHON_ENVIRONMENT_MILLISECONDS, MOCK_RECORDS_PAGE_SIZE, MOCK_RUNTIME_STARTUP_MILLISECONDS, MOCK_RUNTIME_UP_FOR_AT_OPEN_MILLISECONDS, MOCK_PROJECT_ACTION_STEP_MILLISECONDS, MOCK_COMP_SETTLE_MILLISECONDS, MOCK_UPDATE_DOWNLOAD_STEP_MILLISECONDS, MOCK_UPDATE_DOWNLOAD_STEP_PERCENT, MOCK_UV_SYNC_REFUSAL, MOCK_VENV_SYNC_STAGES, type MockLoadedProject, mockOpenRefusedForAnEarlierRuntimesRecord, type MockProjectLoadKind, type MockProjectLog } from "./mock_tatolab_simulation_constants";

/** The mock page's address with every query parameter kept and `parameterName` set to `parameterValue`, so a new tab opens on the same scenario. */
export function mockPageUrlWith(pageUrl: string, parameterName: string, parameterValue: string): string {
  const pageUrlWithTheParameter = new URL(pageUrl);
  pageUrlWithTheParameter.searchParams.set(parameterName, parameterValue);
  return pageUrlWithTheParameter.toString();
}

/** Whether `menus` hold `entryId` as a command or a choice the person can choose. */
function isAnAvailableSystemMenuBarCommand(menus: readonly SystemMenuBarMenu[], entryId: string): boolean {
  const isAvailableAmong = (entries: readonly SystemMenuBarEntry[]): boolean =>
    entries.some((entry) => {
      if (entry.kind === "submenu") return isAvailableAmong(entry.entries);
      if (entry.kind === "command") return entry.entry_id === entryId && entry.unavailable_because === null;
      return entry.kind === "choice" && entry.entry_id === entryId;
    });
  return menus.some((menu) => isAvailableAmong(menu.entries));
}

/** Resolves after `milliseconds`, on the window's timer. */
export function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

/** The runtime, projects and app the mock backend's areas share: their state, and the helpers more than one area calls. */
export function createMockTatolabSimulation(mockTatolabOptions: MockTatolabOptions) {
  const {
    scenario,
    platform,
    appUpdateScenario,
    isTheTerminalMissing,
    isTheLogFolderMissing,
    mostProjectLogRecordsKept,
    chosenProjectFolder,
    isTheNewProjectFolderChosenAnExistingProject,
    isNoProjectLoadHeld,
    doesTheRuntimeKeepNoOwnLog,
    isTheRuntimeRestartRefused,
    compPageRequestedByANotification,
    isMakingThePythonEnvironmentRefused,
    doesTheRuntimeListAnEarlierRuntimesRecord,
    isTheOpenProjectsOpenRefused,
    openProjectScenario,
    projectHistoryScenario,
    recentProjectsInTheQuery,
  } = mockTatolabOptions;
  const fixtures = createMockCompFixtures(platform);
  const assetsChangedWhileTheMockRuns = mockProjectAssetsUnchanged();
  const mainCompAsChosen = mockMainCompChosen(fixtures, scenario, mockTatolabOptions);
  const mainComp = mockMainProjectAsTheRuntimeHoldsIt(mainCompAsChosen, scenario === "refused-at-start" ? "refused_at_start" : mockTatolabOptions.areTheMainProjectsNodesStopped ? "nodes_stopped" : "as_chosen");
  const statusListeners = new Set<(status: TatolabStatus) => void>();
  const openProjectListeners = new Set<(reading: OpenProjectReading) => void>();
  const menusKeptForTheSystemMenuBar: SystemMenuBarMenu[] = [];
  let systemMenuBarEntryStillToChoose = mockTatolabOptions.systemMenuBarEntryChosenByThePerson;
  let systemMenuBarEntryChosenListener: ((entryId: string) => void) | null = null;
  const chooseTheSystemMenuBarEntryOnceOffered = () => {
    const entryToChoose = systemMenuBarEntryStillToChoose;
    if (entryToChoose === null || systemMenuBarEntryChosenListener === null || !isAnAvailableSystemMenuBarCommand(menusKeptForTheSystemMenuBar, entryToChoose)) return;
    systemMenuBarEntryStillToChoose = null;
    const chooseTheEntry = systemMenuBarEntryChosenListener;
    window.setTimeout(() => chooseTheEntry(entryToChoose), 0);
  };
  let openProjectReading = mockOpenProjectReading(openProjectScenario, fixtures.machine.homeDirectory);
  const mockStudioViewsListedInTheProject = () => (mockTatolabOptions.isTheFixtureViewListed ? [mockTatolabOptions.studioViewsListing === "fixture_does_not_open" ? mockFixtureViewListingThatDoesNotOpen() : mockStudioViewListing(), mockStudioViewListingThatDoesNotOpen()] : []);
  const workspaceDependencies = new MockWorkspaceDependencies(
    openProjectReading.kind === "read" ? openProjectReading.open_project.project.folder : fixtures.pulseStageProjectDirectory,
    mockTatolabOptions.moduleManagerWorkspaceDependencies ?? mockTatolabOptions.studioWorkspaceDependencies,
    () => mockStudioViewsListedInTheProject(),
  );
  let recentProjects = mockRecentProjects(recentProjectsInTheQuery, fixtures.machine.homeDirectory, Date.now());
  const coverImageUrlsByFolder = new Map<string, string>();
  const mockFoldersOnDisk = () => [...mockFoldersInDocumentsTatoStudio(fixtures.machine.homeDirectory), ...recentProjects.map((recent) => recent.folder)];
  const rememberTheProjectAsOpenedLast = (folder: string, projectName: string | null) => {
    const recentBefore = recentProjects.find((recent) => recent.folder === folder);
    recentProjects = [
      {
        folder,
        is_not_read_yet: false,
        update_on_open: recentBefore?.update_on_open ?? null,
        project_name: projectName,
        project_description: recentBefore?.project_description ?? null,
        last_edited_at_wall_clock_ms: recentBefore?.last_edited_at_wall_clock_ms ?? null,
        has_a_chosen_cover: recentBefore?.has_a_chosen_cover ?? false,
        last_opened_at_wall_clock_ms: Date.now(),
      },
      ...recentProjects.filter((recent) => recent.folder !== folder),
    ];
  };
  const openTheProjectInTheMock = (reading: OpenProjectReading, folder: string, projectName: string | null) => {
    openProjectReading = reading;
    rememberTheProjectAsOpenedLast(folder, projectName);
    for (const openProjectListener of openProjectListeners) openProjectListener(structuredClone(openProjectReading));
  };
  const mockProjectFiles = new MockProjectFiles(pathInsideTheFolder(fixtures.machine.homeDirectory, "projects"));
  const languageServerEventListeners = new Set<(event: PythonLanguageServerEvent) => void>();
  const mockLanguageServersBySession = new Map<string, MockPythonLanguageServer>();
  const mockPortViewers = new MockPortViewers();
  let languageServerSessionCount = 0;
  /** Each committed graph transaction by its gesture's key; a live edit's key is never kept, as the runtime keeps none. */
  const graphTransactionsCommittedByIdempotencyKey = new Map<string, ProjectGraphTransaction>();
  const mockProjectTransactions =
    openProjectReading.kind === "read" ? new MockProjectTransactions(openProjectReading.open_project.project.project, openProjectReading.open_project.project.folder, projectHistoryScenario) : null;
  const refuseWithoutAnOpenProject = (): void => {
    if (openProjectReading.kind !== "read") throw "No project is open, so its files cannot be read.";
  };
  const loadedProjects = new Map<string, MockLoadedProject>();
  /** The graph of each loaded project of the open project, by its comp asset, which a graph action names it by. */
  const graphTargetsOfTheOpenProject = (): Map<string, MockCompGraphTarget> => {
    const openProjectFolder = openProjectReading.kind === "read" ? openProjectReading.open_project.project.folder : null;
    return new Map(
      [...loadedProjects.values()].flatMap((loadedProject) => {
        const location = loadedProject.fixture.listing.location;
        return location === null || location.project_directory !== openProjectFolder ? [] : [[location.comp_asset, { comp_id: loadedProject.fixture.listing.comp, graph: loadedProject.fixture.graph }] as const];
      }),
    );
  };
  /** Each graph as last committed, by comp asset, which a commit's `from` reads as the runtime's does; a live edit changes only the running graph. */
  const savedGraphsByCompAsset = new Map<string, MockCompGraph>();
  const savedGraphTargetsOfTheOpenProject = (): Map<string, MockCompGraphTarget> =>
    new Map(
      [...graphTargetsOfTheOpenProject()].map(([compAsset, runningTarget]) => {
        const savedGraph = savedGraphsByCompAsset.get(compAsset) ?? structuredClone(runningTarget.graph);
        savedGraphsByCompAsset.set(compAsset, savedGraph);
        return [compAsset, { comp_id: runningTarget.comp_id, graph: savedGraph }] as const;
      }),
    );
  /** Commit `operations`: applied to the saved graphs, which answer, then to the running ones. */
  const recordedNodeTypes = recordedNodeTypesOfTheMainGraph(mockTatolabOptions.mainGraph);
  const graphEditGrounds: MockGraphEditGrounds = { nodeTypesDescribed: nodeTypesDescribedWhileMainHolds(mockTatolabOptions.mainGraph), whatTheNodesRemovedHeld: new Map() };
  const nodeTypesTheProjectGains = new MockNodeTypesTheProjectGains(graphEditGrounds);
  const commitGraphActions = (operations: readonly CompGraphAction[], applying: "a_transaction" | "undo_or_redo", historyOperationsReplayed: readonly JsonValue[] = []) => {
    const applied = applyMockGraphTransaction(savedGraphTargetsOfTheOpenProject(), graphEditGrounds, operations, applying, historyOperationsReplayed);
    applyMockGraphTransaction(graphTargetsOfTheOpenProject(), graphEditGrounds, operations, applying, applied.history_operations);
    return applied;
  };
  /** Why undoing `undone` is refused, in the runtime's words: the project it saved is edited since, or placed by another node still; `null` when nothing refuses it. */
  const whyTheUndoIsRefused = (undone: ProjectTransaction): string | null => {
    for (const inverseOperation of undone.inverse_operations) {
      if (!isAJsonObject(inverseOperation) || inverseOperation["operation"] !== "delete_comp_document") continue;
      const { comp: placedComp, path, document } = inverseOperation;
      if (typeof placedComp !== "string" || typeof path !== "string") continue;
      const placements = thePlacementsOfTheComp(placedComp, savedGraphTargetsOfTheOpenProject());
      if (placements === null) continue;
      if (JSON.stringify(placements.document) !== JSON.stringify(document)) return `the graph document ${path} was edited after the transaction being reversed wrote it; taking it out would lose those edits`;
      const compsStillPlacingIt = placements.holdingComps.slice(1);
      if (compsStillPlacingIt.length === 0) continue;
      const documentPathOf = (compAsset: string) => {
        const holdingComp = [...loadedProjects.values()].find((loadedProject) => loadedProject.fixture.listing.location?.comp_asset === compAsset);
        return `comps/${holdingComp?.fixture.listing.display_name ?? compAsset}.comp.json`;
      };
      return `the asset ${placedComp} cannot be deleted while [${[...new Set(compsStillPlacingIt.map(documentPathOf))].map((documentPath) => JSON.stringify(documentPath)).join(", ")}] reference it`;
    }
    return null;
  };
  /** `undoOrRedo`, its graph operations applied to the mock graphs as the runtime applies them; a transaction naming no graph changes none. */
  const applyingItsGraphOperations = (undoOrRedo: ProjectTransaction): ProjectTransaction => {
    const graphActions = nodeTypesTheProjectGains.fileTheGroupsOf(undoOrRedo.operations).filter((operation) => !isAHistoryOperationTheMockMakesAgainFromTheEditInside(operation)).map(graphActionApplyingTheHistoryOperation);
    const everyOneNamesAGraph = graphActions.every((graphAction): graphAction is CompGraphAction => graphAction !== null);
    if (everyOneNamesAGraph && graphActions.length > 0) commitGraphActions(graphActions, "undo_or_redo", undoOrRedo.operations);
    pushEveryFollowedCompGraphChanged();
    return undoOrRedo;
  };
  const listedProjectsNotLoaded = new Map<string, ListedComp>([
    [fixtures.failedLobbyRecorder.comp, fixtures.failedLobbyRecorder],
    ...(doesTheRuntimeListAnEarlierRuntimesRecord ? [[fixtures.earlierRuntimesRecord.comp, fixtures.earlierRuntimesRecord] as const] : []),
  ]);
  /** The display names `set_comp_display_name` gave, by project id, over the ones the fixtures load with. */
  const displayNamesRenamedTo = new Map<string, string>();
  const forgottenCompIds = new Set<string>();
  /** The id of each project whose time `set_project_time_held` holds, kept while it is not loaded as the runtime keeps it on its record. */
  const projectIdsWhoseTimeIsHeld = new Set<string>();
  /** The project action queued or under way on each project, by id; a step of an action that is no longer its project's does nothing. */
  const projectActionOfEachProject = new Map<string, string>();
  const projectLogs = new Map<string, MockProjectLog>();
  let projectActionCount = 0;
  const nextProjectActionId = (): string => {
    projectActionCount += 1;
    return `${MOCK_RUNTIME_ID}-${projectActionCount}`;
  };
  let mockStatus = initialMockStatus(scenario, platform, fixtures.machine, mockTatolabOptions);
  let runtimeUpSinceMilliseconds: number | null = null;
  /** When the mock runtime's engine started, which its uptime counts from: long before the page opened, until a restart. */
  let runtimeEngineStartedAtMilliseconds = Date.now() - MOCK_RUNTIME_UP_FOR_AT_OPEN_MILLISECONDS;
  let liveTickTimer: number | undefined;

  /** The projects the window follows the graphs of, and who is told when one changes. */
  const compsWhoseGraphsAreFollowed = new Set<string>();
  const compGraphChangedListeners = new Set<(compId: string, inputValueChange: CompGraphInputValueChange | null) => void>();
  /** Tell the window each followed project's graph changed after the command that changed it answers, as the runtime pushes `graph_changed`. */
  const pushEveryFollowedCompGraphChanged = (): void => {
    window.setTimeout(() => {
      for (const compId of compsWhoseGraphsAreFollowed) for (const listener of compGraphChangedListeners) listener(compId, null);
    }, 0);
  };
  /** Tell the window each of `changes` after the command that made it answers, as the runtime pushes `input_value_changed` to a connection subscribed to both graph and value changes. */
  const pushEachInputValueChanged = (changes: readonly MockInputValueChanged[]): void => {
    window.setTimeout(() => {
      for (const { comp_id, change } of changes) for (const listener of compGraphChangedListeners) listener(comp_id, change);
    }, 0);
  };

  /** The projects the window follows the logs of, and who is told when one is written. */
  const projectsWhoseLogsAreFollowed = new Set<string>();
  const projectLogRecordsWrittenListeners = new Set<(projectDirectory: string, pushed: ProjectLogRecordsPushed | null) => void>();

  const publishStatus = (statusChanges: Partial<TatolabStatus>): void => {
    mockStatus = { ...mockStatus, project_venv_syncs_just_ended: [], ...statusChanges };
    for (const statusListener of statusListeners) statusListener(structuredClone(mockStatus));
    pushEveryFollowedCompGraphChanged();
  };

  /** The ids of the projects run from the window's Add project, listed after the fixtures', in the order they were run. */
  const compIdsRunFromTheWindow: string[] = [];
  const listComps = (): ListedComp[] | null => {
    if (scenario === "not-listed") return null;
    const listingOrder = [...(scenario === "empty" ? [] : fixtures.listingOrder), ...(doesTheRuntimeListAnEarlierRuntimesRecord ? [fixtures.earlierRuntimesRecord.comp] : [])];
    return [...listingOrder, ...compIdsRunFromTheWindow]
      .map((compId) => loadedProjects.get(compId)?.fixture.listing ?? listedProjectsNotLoaded.get(compId) ?? null)
      .filter((listing): listing is ListedComp => listing !== null)
      .map((listing) => ({ ...listing, display_name: displayNamesRenamedTo.get(listing.comp) ?? listing.display_name, time_held: projectIdsWhoseTimeIsHeld.has(listing.comp), condition: listing.state === "running" && listing.condition !== null ? listing.condition : mockConditionOf(listing, loadedProjects.has(listing.comp)) }));
  };

  /** Each project folder the mock knows, by path: its comp assets' names, none for a folder that is no project, and whether it has a `.venv`; a folder not here does not exist. */
  const projectFolders = new Map<string, { compNames: readonly string[]; hasAPythonEnvironment: boolean }>([
    [pathInsideTheFolder(fixtures.machine.homeDirectory, "code/heat-map"), { compNames: ["heat_map"], hasAPythonEnvironment: chosenProjectFolder !== "no-venv" }],
    [pathInsideTheFolder(fixtures.machine.homeDirectory, "code/doorways"), { compNames: ["front_door", MOCK_FAILING_COMP_NAME], hasAPythonEnvironment: true }],
    [fixtures.pulseStageProjectDirectory, { compNames: ["main", "recorder", "rehearsal"], hasAPythonEnvironment: true }],
    [pathInsideTheFolder(fixtures.machine.homeDirectory, "code/notes"), { compNames: [], hasAPythonEnvironment: true }],
  ]);
  const foldersHandedToTheWindow = new Set<string>();
  const projectFolderTheDialogChooses = (chosenFor: CompProjectFolderChosenFor): string | null => {
    const projectsFolder = pathInsideTheFolder(fixtures.machine.homeDirectory, "code");
    if (chosenProjectFolder === "cancel") return null;
    if (chosenFor === "new_project_directory") return isTheNewProjectFolderChosenAnExistingProject ? pathInsideTheFolder(projectsFolder, "heat-map") : pathInsideTheFolder(fixtures.machine.homeDirectory, "projects/lobby");
    switch (chosenProjectFolder) {
      case "ready":
      case "no-venv":
        return pathInsideTheFolder(projectsFolder, "heat-map");
      case "several":
        return pathInsideTheFolder(projectsFolder, "doorways");
      case "recorded":
        return fixtures.pulseStageProjectDirectory;
      case "no-project-file":
        return pathInsideTheFolder(projectsFolder, "notes");
    }
  };
  const refuseAFolderNotHandedToTheWindow = (folder: string): void => {
    if (!foldersHandedToTheWindow.has(folder)) throw `Tato Studio acts only on a folder chosen in its window. Choose ${folder} again.`;
  };
  const newProjectFolderTheRuntimeDraws = (): string => {
    const newProjectsFolder = pathInsideTheFolder(fixtures.machine.homeDirectory, "projects");
    const freeName = MOCK_NEW_PROJECT_FOLDER_NAMES.find((name) => !projectFolders.has(pathInsideTheFolder(newProjectsFolder, name)));
    return pathInsideTheFolder(newProjectsFolder, freeName ?? `project-${projectFolders.size}`);
  };

  /** Each load `create_project`, `open_project` or `reload_project` queued, by action, as `describe_project_action` reads it. */
  const projectLoadsQueued = new Map<string, ProjectActionDescription>();
  /** Each project whose latest queued load failed, as the main process holds it from the actions it follows. */
  const projectActionFailures = (): FailedProjectAction[] => {
    const latestLoadOfEachProject = new Map<string, ProjectActionDescription>();
    for (const description of projectLoadsQueued.values()) latestLoadOfEachProject.set(description.project_directory, description);
    return [...latestLoadOfEachProject.values()].flatMap(({ action, project_directory, kind, state, failed_because }) =>
      state === "failed" && failed_because !== null ? [{ action, project_directory, kind, failed_because }] : [],
    );
  };
  const notHeldWords = (action: string): string =>
    `the project action \`${action}\` is not held: this runtime never queued it, or it is older than the last 64 finished actions of its project; its records stay in the project's log`;

  /** Each running action `cancel_project_action` asked to stop, which the work on it ends at its next step. */
  const projectActionsAskedToCancel = new Set<string>();
  /** Each removal under way, which is past canceling once it runs. */
  const unloadingProjectActions = new Map<string, "remove">();
  /** How each start and removal ended, which a cancel of it is refused with. */
  const endedProjectActions = new Map<string, "done" | "canceled">();
  const projectNotLoadedForTheCancelWords = (compId: string): string => `Runtime error: the project \`${compId}\` was not loaded: its project action was canceled`;

  /** `cancel_project_action` as the runtime does it: a queued load dropped, a running load or start stopped at its next step; refused for a running removal, an ended action and one never queued. */
  const cancelMockProjectAction = (action: string): ProjectActionCancelAnswer => {
    const projectLoad = projectLoadsQueued.get(action);
    if (projectLoad !== undefined) {
      if (projectLoad.state === "queued") {
        writeProjectRecord(projectLoad.project_directory, action, "info", `the project action ${action} was canceled before it began`);
        Object.assign(projectLoad, { state: "canceled", step: null });
        return { action, state: "canceled" };
      }
      if (projectLoad.state !== "in_progress") throw `Invalid configuration: the project action \`${action}\` is already ${projectLoad.state}, so there is nothing to cancel`;
      projectActionsAskedToCancel.add(action);
      return { action, state: "in_progress" };
    }
    const ending = endedProjectActions.get(action);
    if (ending !== undefined) throw `Invalid configuration: the project action \`${action}\` is already ${ending}, so there is nothing to cancel`;
    const unloadingKind = unloadingProjectActions.get(action);
    if (unloadingKind !== undefined) {
      throw `Invalid configuration: the project action \`${action}\` is a running ${unloadingKind}, which has begun unloading its projects and cannot be cut short; it ends done`;
    }
    if (![...projectActionOfEachProject.values()].includes(action)) throw `Invalid configuration: ${notHeldWords(action)}`;
    projectActionsAskedToCancel.add(action);
    return { action, state: "in_progress" };
  };

  /** Lists each project `action` was loading failed for its cancel, and ends it; `false` when no cancel was asked. */
  const endTheLoadAtItsCancel = (description: ProjectActionDescription): boolean => {
    if (!projectActionsAskedToCancel.delete(description.action)) return false;
    for (const [compId, projectAction] of projectActionOfEachProject) {
      if (projectAction !== description.action) continue;
      projectActionOfEachProject.delete(compId);
      const listing = listedProjectsNotLoaded.get(compId);
      if (listing !== undefined) listedProjectsNotLoaded.set(compId, { ...listing, state: "failed", failed_because: projectNotLoadedForTheCancelWords(compId), action: null, step: null });
    }
    writeProjectRecord(description.project_directory, description.action, "info", `the project action ${description.action} was canceled at the step it was on`);
    Object.assign(description, { state: "canceled", step: null });
    publishStatus({ projects: listComps(), project_venv_syncs_under_way: projectVenvSyncsUnderWay() });
    return true;
  };

  /** Queues a load of `projectDirectory` that fails after a beat with `failedBecause`, as the runtime fails a load it cannot begin. */
  const queueAMockProjectLoadThatFails = (projectDirectory: string, kind: MockProjectLoadKind, failedBecause: string): string => {
    const action = nextProjectActionId();
    const description: ProjectActionDescription = { action, project_directory: projectDirectory, kind, state: "queued", step: null, projects: [], failed_because: null, venv_sync: null };
    projectLoadsQueued.set(action, description);
    publishStatus({ project_action_failures: projectActionFailures() });
    window.setTimeout(() => {
      Object.assign(description, { state: "failed", failed_because: failedBecause });
      publishStatus({ project_action_failures: projectActionFailures() });
    }, MOCK_PROJECT_ACTION_STEP_MILLISECONDS);
    return action;
  };

  /**
   * `create_project`'s, `open_project`'s and `reload_project`'s load as the runtime does it: queued, then every comp asset's graph document
   * read, the `.venv` made where it has none, and every project starting, each listed `preparing` under the action, then
   * running, or failed for the doorways project's `back_door`, as the runtime runs every project it loads.
   */
  const queueAMockProjectLoad = (projectDirectory: string, kind: MockProjectLoadKind): string => {
    const action = nextProjectActionId();
    const description: ProjectActionDescription = { action, project_directory: projectDirectory, kind, state: "queued", step: null, projects: [], failed_because: null, venv_sync: null };
    projectLoadsQueued.set(action, description);
    publishStatus({ project_action_failures: projectActionFailures() });
    void workOnTheMockProjectLoad(description);
    return action;
  };

  /** Every project of the project listed failed in uv's words, as the runtime lists each of its comp assets when its `.venv` is not made. */
  const listEveryProjectOfTheProjectFailedOnItsSync = (projectDirectory: string, compFixtures: readonly MockCompFixture[]): ListedComp[] => {
    const recordedComps = (listComps() ?? []).filter((listing) => listing.location?.project_directory === projectDirectory);
    const failedProjects: ListedComp[] = compFixtures.map((fixture) => ({
      ...fixture.listing,
      display_name: displayNamesRenamedTo.get(fixture.listing.comp) ?? fixture.listing.display_name,
      state: "failed",
      node_count: null,
      failed_because: MOCK_UV_SYNC_REFUSAL,
      action: null,
      step: null,
    }));
    for (const listing of failedProjects) {
      loadedProjects.delete(listing.comp);
      projectActionOfEachProject.delete(listing.comp);
      if (!compIdsRunFromTheWindow.includes(listing.comp) && !recordedComps.some((recorded) => recorded.comp === listing.comp)) compIdsRunFromTheWindow.push(listing.comp);
      listedProjectsNotLoaded.set(listing.comp, listing);
    }
    return failedProjects;
  };

  /** Each load's sync under way, as the main process reads it from the actions its listed projects name on `making_the_venv`. */
  const projectVenvSyncsUnderWay = (): ProjectVenvSyncOfAProjectAction[] =>
    [...projectLoadsQueued.values()].flatMap((description) =>
      description.state === "in_progress" && description.step === PROJECT_ACTION_STEP_MAKING_THE_VENV && description.venv_sync !== null
        ? [{ action: description.action, project_directory: description.project_directory, venv_sync: structuredClone(description.venv_sync) }]
        : [],
    );

  const workOnTheMockProjectLoad = async (description: ProjectActionDescription): Promise<void> => {
    const projectDirectory = description.project_directory;
    const project = projectFolders.get(projectDirectory);
    if (project === undefined) return;
    const isTheRuntimeStillUp = (): boolean => runtimeUpSinceMilliseconds !== null;
    const compFixtures = project.compNames.map((compName) => createMockCompRunFromAProjectFolder(fixtures.machine, projectDirectory, compName, compName));
    const listEveryCompPreparingAt = (step: string | null, projectVenvSyncsJustEnded: ProjectVenvSyncOfAProjectAction[] = []): void => {
      for (const fixture of compFixtures) {
        const compId = fixture.listing.comp;
        if (!(listComps() ?? []).some((listing) => listing.comp === compId)) compIdsRunFromTheWindow.push(compId);
        loadedProjects.delete(compId);
        forgottenCompIds.delete(compId);
        projectActionOfEachProject.set(compId, description.action);
        listedProjectsNotLoaded.set(compId, { ...fixture.listing, display_name: displayNamesRenamedTo.get(compId) ?? fixture.listing.display_name, state: "preparing", node_count: null, action: description.action, step });
      }
      publishStatus({ projects: listComps(), project_venv_syncs_under_way: projectVenvSyncsUnderWay(), project_venv_syncs_just_ended: projectVenvSyncsJustEnded });
    };
    // An open's projects are listed preparing, with no step yet, as soon as it is queued, as the runtime lists an action waiting its turn.
    if (description.kind === "open") listEveryCompPreparingAt(null);
    await sleep(MOCK_PROJECT_ACTION_STEP_MILLISECONDS);
    if (description.state === "canceled") return;
    Object.assign(description, { state: "in_progress", step: "reading_the_graph_documents" });
    listEveryCompPreparingAt("reading_the_graph_documents");
    await sleep(MOCK_PROJECT_ACTION_STEP_MILLISECONDS);
    if (endTheLoadAtItsCancel(description)) return;
    if (!project.hasAPythonEnvironment) {
      Object.assign(description, { state: "in_progress", step: "making_the_venv" });
      listEveryCompPreparingAt("making_the_venv");
      writeProjectRecord(projectDirectory, description.action, "info", `${projectVenvPythonOf(projectDirectory)} does not start, so ${pathInsideTheFolder(projectDirectory, ".venv")} is made again`);
      for (const venvSyncStage of MOCK_VENV_SYNC_STAGES) {
        description.venv_sync = structuredClone(venvSyncStage);
        publishStatus({ project_venv_syncs_under_way: projectVenvSyncsUnderWay() });
        await sleep(MOCK_PYTHON_ENVIRONMENT_MILLISECONDS / MOCK_VENV_SYNC_STAGES.length);
        if (description.state === "canceled" || projectActionsAskedToCancel.has(description.action)) break;
      }
      if (endTheLoadAtItsCancel(description)) return;
      if (isMakingThePythonEnvironmentRefused) {
        writeProjectRecord(projectDirectory, description.action, "error", MOCK_UV_SYNC_REFUSAL);
        description.projects = listEveryProjectOfTheProjectFailedOnItsSync(projectDirectory, compFixtures).map((listing) => ({ project_id: listing.project_id, display_name: listing.display_name, state: "failed" }));
        Object.assign(description, { state: "failed", step: null, failed_because: MOCK_UV_SYNC_REFUSAL });
        publishStatus({ projects: listComps(), project_venv_syncs_under_way: projectVenvSyncsUnderWay() });
        return;
      }
      writeProjectRecord(projectDirectory, description.action, "info", `\`uv sync\` made ${pathInsideTheFolder(projectDirectory, ".venv")}`);
      project.hasAPythonEnvironment = true;
    }
    const venvSyncJustEnded = description.venv_sync;
    for (const step of ["starting"]) {
      if (!isTheRuntimeStillUp()) {
        projectActionsAskedToCancel.delete(description.action);
        Object.assign(description, { state: "canceled", step: null });
        return;
      }
      if (endTheLoadAtItsCancel(description)) return;
      Object.assign(description, { state: "in_progress", step });
      listEveryCompPreparingAt(
        step,
        venvSyncJustEnded === null ? [] : [{ action: description.action, project_directory: projectDirectory, venv_sync: structuredClone(venvSyncJustEnded) }],
      );
      if (step === "starting") {
        description.projects = compFixtures.map((fixture) => ({ project_id: fixture.listing.project_id, display_name: fixture.listing.display_name, state: null }));
      }
      await sleep(MOCK_PROJECT_ACTION_STEP_MILLISECONDS);
    }
    if (endTheLoadAtItsCancel(description)) return;
    const now = Date.now();
    description.projects = compFixtures.map((fixture) => {
      const listing = fixture.listing;
      projectActionOfEachProject.delete(listing.comp);
      writeRuntimeRecord(listing, description.action, "info", `Loading the project \`${listing.comp}\` from ${projectDirectory}`);
      if (listing.comp === mockCompIdOf({ project_directory: projectDirectory, comp_name: MOCK_FAILING_COMP_NAME })) {
        writeRuntimeRecord(listing, description.action, "error", fixtures.machine.cameraFailure);
        listedProjectsNotLoaded.set(listing.comp, { ...listing, state: "failed", node_count: null, failed_because: fixtures.machine.cameraFailure, action: null, step: null });
        return { project_id: listing.project_id, display_name: listing.display_name, state: "failed" };
      }
      loadComp(fixture, now, description.action);
      return { project_id: listing.project_id, display_name: listing.display_name, state: "running" };
    });
    Object.assign(description, { state: "done", step: null });
    publishStatus({ projects: listComps(), project_venv_syncs_under_way: projectVenvSyncsUnderWay() });
  };

  /** Writes `records` to the log of the project `projectDirectory`, its retention deleting the oldest past what it keeps, and pushes them to a follower. */
  const writeToTheProjectLog = (projectDirectory: string | null, records: ProjectLogRecord[]): void => {
    if (projectDirectory === null || records.length === 0) return;
    const projectLog = projectLogs.get(projectDirectory) ?? { records: [], recordsDeletedCount: 0 };
    const indexTheRecordsFollow = projectLog.recordsDeletedCount + projectLog.records.length;
    projectLog.records.push(...records);
    const recordsPastWhatItKeeps = projectLog.records.length - mostProjectLogRecordsKept;
    if (recordsPastWhatItKeeps > 0) {
      projectLog.records.splice(0, recordsPastWhatItKeeps);
      projectLog.recordsDeletedCount += recordsPastWhatItKeeps;
    }
    projectLogs.set(projectDirectory, projectLog);
    if (!projectsWhoseLogsAreFollowed.has(projectDirectory)) return;
    const pushed: ProjectLogRecordsPushed = {
      records: structuredClone(records),
      after: `1:${indexTheRecordsFollow}`,
      next_after: `1:${indexTheRecordsFollow + records.length}`,
      records_no_longer_held: false,
    };
    window.setTimeout(() => {
      for (const listener of projectLogRecordsWrittenListeners) listener(projectDirectory, pushed);
    }, 0);
  };

  /** Writes one record the runtime writes for `listing` outside any step, now, under `action`. */
  const writeRuntimeRecord = (listing: ListedComp, action: string, level: MockLogRecordDraft["level"], message: string): void => {
    const draft: MockLogRecordDraft = { millisecondsAfterLoad: 0, source: "rust", level, target: "streamlib_engine::core::runtime::project_actions", message };
    writeToTheProjectLog(listing.location?.project_directory ?? null, [stampMockLogRecord(draft, action, Date.now(), listing.comp)]);
  };

  /** Writes one record of the project's own, such as the `.venv`'s making, now, under `action`. */
  const writeProjectRecord = (projectDirectory: string, action: string, level: MockLogRecordDraft["level"], message: string): void => {
    const draft: MockLogRecordDraft = { millisecondsAfterLoad: 0, source: "rust", level, target: "streamlib_engine::core::runtime::project_venv_made_with_the_runtime_unit_uv", message };
    writeToTheProjectLog(projectDirectory, [stampMockLogRecord(draft, action, Date.now(), null)]);
  };

  const holdRecords = (loadedProject: MockLoadedProject, drafts: MockLogRecordDraft[]): void => {
    const { listing } = loadedProject.fixture;
    writeToTheProjectLog(
      listing.location?.project_directory ?? null,
      drafts.map((draft) => stampMockLogRecord(draft, loadedProject.loadAction, loadedProject.loadedAtMilliseconds, listing.comp)),
    );
  };

  const advanceProjectLog = (loadedProject: MockLoadedProject, millisecondsSinceLoad: number): void => {
    const dueStartupDraftCount = loadedProject.unreleasedStartupDrafts.findIndex(
      (draft) => draft.millisecondsAfterLoad > millisecondsSinceLoad,
    );
    const releasedStartupDrafts = loadedProject.unreleasedStartupDrafts.splice(
      0,
      dueStartupDraftCount === -1 ? loadedProject.unreleasedStartupDrafts.length : dueStartupDraftCount,
    );
    const dueDrafts = [...releasedStartupDrafts, ...loadedProject.writeLiveLog(millisecondsSinceLoad)];
    holdRecords(
      loadedProject,
      dueDrafts.sort((first, second) => first.millisecondsAfterLoad - second.millisecondsAfterLoad),
    );
  };

  const loadComp = (fixture: MockCompFixture, loadedAtMilliseconds: number, loadAction: string = nextProjectActionId()): void => {
    projectActionOfEachProject.delete(fixture.listing.comp);
    const loadedProject: MockLoadedProject = {
      fixture,
      loadAction,
      loadedAtMilliseconds,
      unreleasedStartupDrafts: [...fixture.startupLog],
      writeLiveLog: fixture.createLiveLogWriter(),
    };
    loadedProjects.set(fixture.listing.comp, loadedProject);
    listedProjectsNotLoaded.delete(fixture.listing.comp);
    const alreadyRunningMilliseconds = Date.now() - loadedAtMilliseconds;
    for (let replayedMilliseconds = 0; replayedMilliseconds <= alreadyRunningMilliseconds; replayedMilliseconds += MOCK_LIVE_TICK_MILLISECONDS) {
      advanceProjectLog(loadedProject, replayedMilliseconds);
    }
    advanceProjectLog(loadedProject, alreadyRunningMilliseconds);
  };

  const runLiveTick = (): void => {
    if (runtimeUpSinceMilliseconds === null) return;
    const now = Date.now();
    let listingChanged = false;
    if (scenario === "loading" && !loadedProjects.has(mainComp.listing.comp) && now - runtimeUpSinceMilliseconds >= MOCK_MAIN_LOADING_MILLISECONDS) {
      loadComp(mainComp, now, listedProjectsNotLoaded.get(mainComp.listing.comp)?.action ?? undefined);
      listingChanged = true;
    }
    for (const loadedProject of loadedProjects.values()) advanceProjectLog(loadedProject, now - loadedProject.loadedAtMilliseconds);
    if (listingChanged) publishStatus({ projects: listComps() });
  };

  const bringRuntimeUp = (): void => {
    const now = Date.now();
    runtimeUpSinceMilliseconds = now;
    loadedProjects.clear();
    if (scenario !== "empty" && scenario !== "not-listed") {
      const loadsAtTheRuntimesStart = (fixture: MockCompFixture): boolean =>
        !forgottenCompIds.has(fixture.listing.comp);
      const failedLobbyRecorder = listedProjectsNotLoaded.get(fixtures.failedLobbyRecorder.comp);
      if (failedLobbyRecorder?.state === "failed") {
        const loadAction = nextProjectActionId();
        writeRuntimeRecord(failedLobbyRecorder, loadAction, "info", `Loading the project \`${failedLobbyRecorder.comp}\` from ${failedLobbyRecorder.location?.project_directory ?? ""}`);
        writeRuntimeRecord(failedLobbyRecorder, loadAction, "error", failedLobbyRecorder.failed_because ?? "");
      }
      if (scenario === "loading") {
        listedProjectsNotLoaded.set(mainComp.listing.comp, { ...mainComp.listing, state: "preparing", node_count: null, action: nextProjectActionId(), step: "reading_the_graph_documents" });
      } else if (loadsAtTheRuntimesStart(mainComp)) {
        loadComp(mainComp, now - mainComp.loadedForMillisecondsAtOpen);
      }
      const cameraProjectAtTheRuntimesStart = scenario === "camera-access" ? fixtures.cameraCompWaitingForCameraAccess : fixtures.cameraComp;
      for (const fixture of [cameraProjectAtTheRuntimesStart, fixtures.recorderOfMainComp, fixtures.rehearsalComp]) {
        if (loadsAtTheRuntimesStart(fixture)) loadComp(fixture, now - fixture.loadedForMillisecondsAtOpen);
      }
    }
    window.clearInterval(liveTickTimer);
    liveTickTimer = window.setInterval(runLiveTick, MOCK_LIVE_TICK_MILLISECONDS);
    publishStatus({ runtime_state: "running", runtime_of_another_age: mockTatolabOptions.runtimeOfAnotherAge, machine_name: fixtures.machine.name, projects: listComps() });
  };

  const takeRuntimeDown = (statusChanges: Partial<TatolabStatus>): void => {
    runtimeUpSinceMilliseconds = null;
    loadedProjects.clear();
    window.clearInterval(liveTickTimer);
    publishStatus({ ...statusChanges, runtime_of_another_age: null, machine_name: null, projects: null });
  };

  const startRuntime = (): void => {
    publishStatus({ runtime_state: "starting", runtime_not_running_because: null, machine_name: null, projects: null });
    window.setTimeout(() => {
      if (mockStatus.runtime_state !== "starting") return;
      runtimeEngineStartedAtMilliseconds = Date.now();
      bringRuntimeUp();
    }, MOCK_RUNTIME_STARTUP_MILLISECONDS);
  };

  const noRuntimeAnswersRefusal = (): string => `no runtime answers at ${mockStatus.local_api_socket}: connect ENOENT ${mockStatus.local_api_socket}`;

  const loadedProjectOfTheId = (compId: string): MockLoadedProject => {
    const loadedProject = loadedProjects.get(compId);
    if (!loadedProject || mockStatus.runtime_state !== "running") {
      throw `no comp with the id \`${compId}\` is loaded in this runtime. Loaded: ${compIdsListedForARefusal(loadedProjects.keys())}`;
    }
    return loadedProject;
  };

  const compIdsListedForARefusal = (compIds: Iterable<string>): string => [...compIds].sort().join(", ") || "none";

  const recordedCompIds = (): string[] => (listComps() ?? []).map((listing) => listing.comp);

  const aProjectThisRuntimeDoesNotHoldRefusal = (compId: string): string =>
    `Resource not found: no project with the id \`${compId}\` is loaded or recorded in this runtime. Loaded: ${compIdsListedForARefusal(loadedProjects.keys())}. Recorded: ${compIdsListedForARefusal(recordedCompIds())}`;

  /**
   * Shows `listing` under `state` at each of `steps` in turn, a beat each, as the runtime works on a queued project
   * action, then calls `finish`; it stops at any step once another action is its project's.
   */
  const workOnTheProjectAction = (listing: ListedComp, state: "preparing" | "closing", action: string, steps: readonly string[], finish: () => void): void => {
    projectActionOfEachProject.set(listing.comp, action);
    const isStillTheProjectsAction = () => projectActionOfEachProject.get(listing.comp) === action && runtimeUpSinceMilliseconds !== null;
    const endTheStartAtItsCancel = (): boolean => {
      if (!projectActionsAskedToCancel.delete(action)) return false;
      projectActionOfEachProject.delete(listing.comp);
      endedProjectActions.set(action, "canceled");
      writeRuntimeRecord(listing, action, "error", projectNotLoadedForTheCancelWords(listing.comp));
      listedProjectsNotLoaded.set(listing.comp, { ...listing, state: "failed", node_count: null, failed_because: projectNotLoadedForTheCancelWords(listing.comp), action: null, step: null });
      publishStatus({ projects: listComps() });
      return true;
    };
    steps.forEach((step, stepIndex) =>
      window.setTimeout(() => {
        if (!isStillTheProjectsAction() || endTheStartAtItsCancel()) return;
        listedProjectsNotLoaded.set(listing.comp, { ...listing, state, node_count: null, failed_because: null, action, step });
        publishStatus({ projects: listComps() });
      }, stepIndex * MOCK_PROJECT_ACTION_STEP_MILLISECONDS),
    );
    window.setTimeout(() => {
      if (!isStillTheProjectsAction() || endTheStartAtItsCancel()) return;
      projectActionOfEachProject.delete(listing.comp);
      if (![...projectActionOfEachProject.values()].includes(action)) {
        unloadingProjectActions.delete(action);
        endedProjectActions.set(action, "done");
      }
      finish();
      publishStatus({ projects: listComps() });
    }, steps.length * MOCK_PROJECT_ACTION_STEP_MILLISECONDS);
  };

  /** Lists `listing` under `state` with `action` queued and no step yet, as the runtime lists an action waiting its turn. */
  const queueTheProjectAction = (listing: ListedComp, state: "preparing" | "closing", action: string): void => {
    listedProjectsNotLoaded.set(listing.comp, { ...listing, state, node_count: null, failed_because: null, action, step: null });
    publishStatus({ projects: listComps() });
  };

  /** `remove_project` as the runtime does it: every project of the project unloads if loaded and is forgotten; refused for a folder the runtime holds no project of. */
  const removeMockProject = (projectDirectory: string): void => {
    const compsOfTheProject = (listComps() ?? []).filter((listing) => listing.location?.project_directory === projectDirectory);
    if (compsOfTheProject.length === 0) {
      throw `Resource not found: this runtime does not hold the project in ${projectDirectory}, so there is nothing to remove. Loaded: ${compIdsListedForARefusal(loadedProjects.keys())}. Recorded: ${compIdsListedForARefusal(recordedCompIds())}`;
    }
    const action = nextProjectActionId();
    unloadingProjectActions.set(action, "remove");
    for (const listing of compsOfTheProject) {
      loadedProjects.delete(listing.comp);
      queueTheProjectAction(listing, "closing", action);
      workOnTheProjectAction(listing, "closing", action, ["unloading"], () => {
        writeRuntimeRecord(listing, action, "info", `Removed the project \`${listing.comp}\``);
        listedProjectsNotLoaded.delete(listing.comp);
        forgottenCompIds.add(listing.comp);
      });
    }
  };

  /** `logs` as the runtime answers it: the project's records after the cursor `after`, from its first record kept when `null`, and before the cursor `until`, narrowed as asked. */
  const readMockProjectLog = (projectDirectory: string, narrowing: { project_id: string | null; action: string | null }, after: string | null, until: string | null): ProjectLogRecordsPage => {
    const projectLog = projectLogs.get(projectDirectory);
    if (projectLog === undefined && !(listComps() ?? []).some((listing) => listing.location?.project_directory === projectDirectory)) {
      throw `Resource not found: this runtime does not hold the project in ${projectDirectory}, so there is nothing to remove.`;
    }
    const { records, recordsDeletedCount } = projectLog ?? { records: [], recordsDeletedCount: 0 };
    const askedAfterIndex = after === null ? 0 : Number(after.split(":")[1] ?? "0");
    const firstIndexRead = Math.max(askedAfterIndex, recordsDeletedCount);
    const indexReadUntil = until === null ? Infinity : Number(until.split(":")[1] ?? "0");
    const recordsOfThePage: ProjectLogRecord[] = [];
    let nextIndex = firstIndexRead;
    for (; nextIndex < recordsDeletedCount + records.length && nextIndex < indexReadUntil && recordsOfThePage.length < MOCK_RECORDS_PAGE_SIZE; nextIndex++) {
      const record = records[nextIndex - recordsDeletedCount];
      if (record === undefined) continue;
      if ((narrowing.project_id === null || record.project_id === narrowing.project_id) && (narrowing.action === null || record.action === narrowing.action)) recordsOfThePage.push(record);
    }
    return {
      project_directory: projectDirectory,
      records: structuredClone(recordsOfThePage),
      next_after: `1:${nextIndex}`,
      records_no_longer_held: askedAfterIndex < recordsDeletedCount,
    };
  };

  /** `set_project_time_held` as the runtime does it: refused for a project it does not hold loaded, else its time held or released while it keeps running. */
  const setMockProjectTimeHeld = (compId: string, held: boolean): void => {
    if (!loadedProjects.has(compId)) throw `set_project_time_held failed: no project \`${compId}\` is loaded; loaded: ${[...loadedProjects.keys()].join(", ") || "none"}`;
    if (held) projectIdsWhoseTimeIsHeld.add(compId);
    else projectIdsWhoseTimeIsHeld.delete(compId);
    publishStatus({ projects: listComps() });
  };

  /** `set_comp_display_name` as the runtime does it: refused for a name that shows nothing or a project it does not hold, else shown under the new name. */
  const renameMockComp = (compId: string, displayName: string): void => {
    if (displayName.trim() === "") {
      throw `set_comp_display_name failed: ${JSON.stringify(displayName)} cannot be a comp's display name: it shows nothing`;
    }
    if (!(listComps() ?? []).some((listing) => listing.comp === compId)) throw aProjectThisRuntimeDoesNotHoldRefusal(compId);
    displayNamesRenamedTo.set(compId, displayName);
    publishStatus({ projects: listComps() });
  };

  /** `create_comp` as the runtime does it in the open project: refused for a name that shows nothing, else a new comp asset loaded as a project of the project, answered by its UUID. */
  const createMockCompInTheOpenProject = (displayName: string): CompAssetCreated => {
    if (openProjectReading.kind !== "read") throw "No project is open in this window.";
    if (displayName.trim() === "") throw `create_comp failed: ${JSON.stringify(displayName)} cannot be a comp's display name: it shows nothing`;
    const projectDirectory = openProjectReading.open_project.project.folder;
    const compNamesHeld = projectFolders.get(projectDirectory)?.compNames ?? [];
    const compName = compDocumentNameNumberedPast(compDocumentNameOfTheDisplayName(displayName), (candidateName) => compNamesHeld.includes(candidateName));
    const fixture = createMockCompRunFromAProjectFolder(fixtures.machine, projectDirectory, compName, displayName);
    projectFolders.set(projectDirectory, { ...(projectFolders.get(projectDirectory) ?? { hasAPythonEnvironment: true }), compNames: [...(projectFolders.get(projectDirectory)?.compNames ?? []), compName] });
    compIdsRunFromTheWindow.push(fixture.listing.comp);
    forgottenCompIds.delete(fixture.listing.comp);
    loadComp(fixture, Date.now());
    publishStatus({ projects: listComps() });
    if (fixture.listing.location === null) throw `create_comp failed: the mock lists ${displayName} under no project`;
    return { comp_asset: fixture.listing.location.comp_asset };
  };

  /** `delete_comp` as the runtime does it: refused for a project it does not hold, else the project unloaded and forgotten. */
  const deleteMockComp = (compId: string): void => {
    const listing = (listComps() ?? []).find((candidate) => candidate.comp === compId);
    if (listing === undefined) throw aProjectThisRuntimeDoesNotHoldRefusal(compId);
    const projectDirectory = listing.location?.project_directory;
    const project = projectDirectory === undefined ? undefined : projectFolders.get(projectDirectory);
    if (projectDirectory !== undefined && project !== undefined) {
      projectFolders.set(projectDirectory, { ...project, compNames: project.compNames.filter((compName) => mockCompIdOf({ project_directory: projectDirectory, comp_name: compName }) !== compId) });
    }
    loadedProjects.delete(compId);
    listedProjectsNotLoaded.delete(compId);
    forgottenCompIds.add(compId);
    publishStatus({ projects: listComps() });
  };

  /** `loadedProject`'s graph as the runtime renders it, its nodes settled once it has run past its settling. */
  const graphOfLoadedComp = (loadedProject: MockLoadedProject): CompGraph => {
    const millisecondsSinceSettled = Date.now() - loadedProject.loadedAtMilliseconds - MOCK_COMP_SETTLE_MILLISECONDS;
    return mockCompGraphOf(loadedProject.fixture.listing, fixtures.machine.name, loadedProject.fixture.graph, { hasSettled: millisecondsSinceSettled >= 0, secondsSinceSettled: Math.max(0, millisecondsSinceSettled) / 1000 });
  };
  /** The graph of the loaded project `compId` as the runtime answers it. */
  const graphOfTheComp = (compId: string): CompGraph => graphOfLoadedComp(loadedProjectOfTheId(compId));

  /** The project folder the mock runtime lists for the project `compId`, as the main process looks it up before opening it. */
  const listedProjectFolderOf = (compId: string): string => {
    const listedComp = listComps()?.find((listing) => listing.comp === compId) ?? null;
    if (listedComp === null) throw `The runtime does not list ${compId}, so Tato Studio has no project folder to open.`;
    if (listedComp.location === null) throw `The runtime lists no project folder for ${listedComp.display_name}.`;
    return listedComp.location.project_directory;
  };

  const downloadTheNewerVersion = (percent: number): void => {
    if (percent >= 100) {
      publishStatus({ app_update: { kind: "ready_to_restart", version: MOCK_NEWER_TATOLAB_VERSION }, app_update_announcement: { kind: "update_ready", version: MOCK_NEWER_TATOLAB_VERSION } });
      return;
    }
    publishStatus({ app_update: { kind: "downloading", version: MOCK_NEWER_TATOLAB_VERSION, percent } });
    window.setTimeout(() => downloadTheNewerVersion(Math.min(100, percent + MOCK_UPDATE_DOWNLOAD_STEP_PERCENT)), MOCK_UPDATE_DOWNLOAD_STEP_MILLISECONDS);
  };

  const finishTheUpdateCheck = (): void => {
    switch (appUpdateScenario) {
      case "up-to-date":
        publishStatus({ app_update: { kind: "up_to_date" } });
        return;
      case "failed":
        publishStatus({ app_update: { kind: "failed", refusal: "net::ERR_NAME_NOT_RESOLVED" } });
        return;
      case "download":
        publishStatus({ app_update: { kind: "available", version: MOCK_NEWER_TATOLAB_VERSION, delivery: "open_the_download" } });
        return;
      case "available":
      case "ready":
        downloadTheNewerVersion(0);
        return;
    }
  };

  if (mockStatus.runtime_state === "running") bringRuntimeUp();
  // The app starts its runtime as it opens, so a starting runtime comes up as the real one does.
  if (scenario === "starting") startRuntime();
  if (isTheOpenProjectsOpenRefused && openProjectReading.kind === "read") {
    const projectDirectory = openProjectReading.open_project.project.folder;
    queueAMockProjectLoadThatFails(projectDirectory, "open", mockOpenRefusedForAnEarlierRuntimesRecord(projectDirectory));
  }

  return {
    fixtures,
    assetsChangedWhileTheMockRuns,
    statusListeners,
    openProjectListeners,
    menusKeptForTheSystemMenuBar,
    chooseTheSystemMenuBarEntryOnceOffered,
    mockStudioViewsListedInTheProject,
    workspaceDependencies,
    coverImageUrlsByFolder,
    mockFoldersOnDisk,
    rememberTheProjectAsOpenedLast,
    openTheProjectInTheMock,
    mockProjectFiles,
    languageServerEventListeners,
    mockLanguageServersBySession,
    mockPortViewers,
    graphTransactionsCommittedByIdempotencyKey,
    mockProjectTransactions,
    refuseWithoutAnOpenProject,
    loadedProjects,
    graphTargetsOfTheOpenProject,
    savedGraphTargetsOfTheOpenProject,
    commitGraphActions,
    graphEditGrounds,
    nodeTypesTheProjectGains,
    recordedNodeTypes,
    whyTheUndoIsRefused,
    applyingItsGraphOperations,
    compsWhoseGraphsAreFollowed,
    compGraphChangedListeners,
    pushEveryFollowedCompGraphChanged,
    pushEachInputValueChanged,
    projectsWhoseLogsAreFollowed,
    projectLogRecordsWrittenListeners,
    publishStatus,
    listComps,
    projectFolders,
    foldersHandedToTheWindow,
    projectFolderTheDialogChooses,
    refuseAFolderNotHandedToTheWindow,
    newProjectFolderTheRuntimeDraws,
    projectLoadsQueued,
    notHeldWords,
    cancelMockProjectAction,
    queueAMockProjectLoadThatFails,
    queueAMockProjectLoad,
    takeRuntimeDown,
    startRuntime,
    noRuntimeAnswersRefusal,
    loadedProjectOfTheId,
    compIdsListedForARefusal,
    removeMockProject,
    readMockProjectLog,
    renameMockComp,
    setMockProjectTimeHeld,
    createMockCompInTheOpenProject,
    deleteMockComp,
    graphOfLoadedComp,
    graphOfTheComp,
    listedProjectFolderOf,
    downloadTheNewerVersion,
    finishTheUpdateCheck,
    isTheTerminalMissing,
    isTheLogFolderMissing,
    isNoProjectLoadHeld,
    doesTheRuntimeKeepNoOwnLog,
    isTheRuntimeRestartRefused,
    compPageRequestedByANotification,
    mockTatolabOptions,
    get systemMenuBarEntryChosenListener() {
      return systemMenuBarEntryChosenListener;
    },
    set systemMenuBarEntryChosenListener(systemMenuBarEntryChosenListenerNow) {
      systemMenuBarEntryChosenListener = systemMenuBarEntryChosenListenerNow;
    },
    get openProjectReading() {
      return openProjectReading;
    },
    set openProjectReading(openProjectReadingNow) {
      openProjectReading = openProjectReadingNow;
    },
    get recentProjects() {
      return recentProjects;
    },
    set recentProjects(recentProjectsNow) {
      recentProjects = recentProjectsNow;
    },
    get languageServerSessionCount() {
      return languageServerSessionCount;
    },
    set languageServerSessionCount(languageServerSessionCountNow) {
      languageServerSessionCount = languageServerSessionCountNow;
    },
    get mockStatus() {
      return mockStatus;
    },
    set mockStatus(mockStatusNow) {
      mockStatus = mockStatusNow;
    },
    get runtimeEngineStartedAtMilliseconds() {
      return runtimeEngineStartedAtMilliseconds;
    },
    set runtimeEngineStartedAtMilliseconds(runtimeEngineStartedAtMillisecondsNow) {
      runtimeEngineStartedAtMilliseconds = runtimeEngineStartedAtMillisecondsNow;
    },
  };
}

/** What each area of the mock backend reads and changes; a field that was a variable of the mock is read and written live. */
export type MockTatolabSimulation = ReturnType<typeof createMockTatolabSimulation>;
