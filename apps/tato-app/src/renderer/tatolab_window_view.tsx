import { StrictMode, useEffect } from "react";
import type { Root } from "react-dom/client";
import type { TatolabPlatform, TatolabStatus, ProjectFolderChosenFor } from "../shared/tatolab_backend_contract";
import { describeBackendRejection, type TatolabBackend } from "./backend/tatolab_backend";
import { ControlTooltipProvider } from "@tatolab/tato-app-view-sdk/design_system/control_tooltip";
import { afterTheFirstContentfulPaintIsPresented } from "./first_contentful_paint_presented";
import { holdsWindowShortcutModifier, isTheViewHistoryKey } from "./presentation/platform_presentation";
import { RuntimeDescriptionReadings } from "./runtime_description_reading";
import {
  TatolabWindowEnvironmentContext,
  TatolabWindowStatusStore,
  type TatolabWindowEnvironment,
} from "./setup_and_settings/tatolab_window_context";
import { studioMenusSentToTheSystemMenuBar, type StudioMenuBarCommands } from "./studio_shell/studio_menu_bar_model";
import { ModuleManagerWindowView, type ModuleManagerSources } from "./studio_shell/module_manager_window_view";
import { PoppedOutViewWindowView } from "./studio_shell/popped_out_view_window_view";
import { THE_ASSET_PICKER_CLOSED } from "./studio_shell/project_asset_picker_dialog_view";
import { poppedOutViewOfTheArea } from "./studio_shell/popped_out_view_pin";
import { StudioWindow, type StudioWindowSources } from "./studio_shell/studio_window";
import { projectTimeHoldReadingOf, StudioWindowModel } from "./studio_shell/studio_window_model";
import { PROJECT_TIME_HOLD_KEY, pausingIsTheClocksAction } from "./presentation/project_time_hold_presentation";
import { STUDIO_LAYOUT_PRESETS_ON_A_DIGIT, StudioLayoutKeptInStorage } from "./studio_shell/studio_layout";
import type { StudioViewHistoryDirection } from "./studio_shell/studio_view_history";

import { studioViewHostServicesOf } from "./view_host/studio_view_host_services";
import { useWatchedStudioValue } from "./view_host/watched_studio_value";
import { CompGraphReadings } from "./view_host/comp_graph_readings";
import { ProjectNodeTypesDescribedReadings } from "./view_host/project_node_types_described_readings";
import { StudioViewTypeRegistry, studioViewTypeTitlesOf } from "./view_host/studio_view_type_registry";
import { tatolabFrameViewType } from "./view_host/tatolab_frame_view_type";
import { compPreviewViewType } from "./view_host/comp_preview_view_type";
import { coreViewTypesOf, servedCoreViewFolderUrl } from "./view_host/core_view_types";
import { CORE_VIEWS } from "@tatolab/tato-app-core-views";
import { watchTheStudioViewsOfTheRegistry } from "./view_host/studio_views_listed_for_views";
import { NodeUiElementsListedForViews } from "./view_host/node_ui_elements_listed_for_views";
import { liveInputValuesOfTheWindow } from "./view_host/live_input_values_ending_with_views";
import { listForEachOpenProject } from "./view_host/list_for_each_open_project";
import { FinishedPicturesReadings } from "./view_host/finished_pictures_readings";
import { LivePerformanceReadings } from "./view_host/live_performance_readings";
import { PerformanceRecordingsReadings } from "./view_host/performance_recordings_readings";
import { ProjectLogReadings } from "./view_host/project_log_readings";
import { ProjectTransactionsReadings } from "./view_host/project_transactions_readings";
import { ProjectListingReadingsWhileWatched } from "./view_host/project_listing_readings_while_watched";
import { PythonLanguageServerConnections } from "./view_host/python_language_server_connections";
import { PortViewerConnections } from "./view_host/port_viewer_connections";
import { REFRESHES_OF_THIS_DOCUMENTS_DISPLAY } from "./view_host/pictures_shown_reported_as_presentations";
import { isTatolabWindowVisible, onTatolabWindowVisibilityChanged } from "./window_visibility";
import { ProjectsHomeChoicesKeptInStorage } from "./studio_shell/projects_home_choices_kept_in_storage";
import { tatolabWindowLocalStorage } from "./tatolab_window_local_storage";

/** The `<input>` types a person types text into, each with an undo of its own. */
const TEXT_ENTRY_INPUT_TYPES = new Set(["text", "search", "email", "url", "tel", "password", "number"]);

/** Whether `keyTarget` is a field taking typed text, whose own undo ⌘Z keeps; checked by shape, since a key in a view's frame comes from that frame's document. */
function isTextBeingEditedIn(keyTarget: EventTarget | null): boolean {
  if (keyTarget === null || !("tagName" in keyTarget) || typeof keyTarget.tagName !== "string") return false;
  if ("isContentEditable" in keyTarget && keyTarget.isContentEditable === true) return true;
  if (keyTarget.tagName === "TEXTAREA") return true;
  return keyTarget.tagName === "INPUT" && "type" in keyTarget && typeof keyTarget.type === "string" && TEXT_ENTRY_INPUT_TYPES.has(keyTarget.type);
}

/** The `MouseEvent.button` of the mouse's back and forward buttons, the ones under the thumb, as Chromium numbers them on macOS and Linux. */
const VIEW_HISTORY_MOUSE_BUTTONS = new Map<number, StudioViewHistoryDirection>([
  [3, "back"],
  [4, "forward"],
]);

/** The view types every studio area can show, in the view-type menu's order, the Preview first, Transactions only in Developer mode. */
function studioViewTypeRegistry(): StudioViewTypeRegistry {
  const coreViewTypes = coreViewTypesOf(CORE_VIEWS, (folder) => servedCoreViewFolderUrl(folder, document.baseURI));
  const coreViewTypeIn = (folder: string) => {
    const coreViewType = coreViewTypes.view_types_by_folder.get(folder);
    return coreViewType === undefined ? [] : [coreViewType];
  };
  const registry: StudioViewTypeRegistry = new StudioViewTypeRegistry(
    [
      compPreviewViewType(() => registry),
      ...coreViewTypeIn("comp_graph"),
      ...coreViewTypeIn("outliner"),
      ...coreViewTypeIn("library"),
      ...coreViewTypeIn("properties"),
      ...coreViewTypeIn("history"),
      ...coreViewTypeIn("viewer"),
      ...coreViewTypeIn("scene"),
      ...coreViewTypeIn("code"),
      ...coreViewTypeIn("files"),
      ...coreViewTypeIn("controls"),
      ...coreViewTypeIn("performance"),
    ],
    (listed, manifest) => tatolabFrameViewType(listed, manifest, { kind: "project", project_name: listed.project_name }),
    coreViewTypes.not_opened,
    coreViewTypeIn("transactions"),
  );
  return registry;
}

/**
 * Keeps `viewTypeRegistry` listing the views of the project `studioWindowModel` has open, listed again each time another is read and each
 * time its files change, so a view checked again after an edit opens or is blocked, and the layout's areas under the id each view goes by.
 */
function listTheOpenProjectsStudioViews(backend: TatolabBackend, studioWindowModel: StudioWindowModel, viewTypeRegistry: StudioViewTypeRegistry): void {
  listForEachOpenProject(
    studioWindowModel.openProject.watch,
    {
      list: () => backend.listStudioViewsOfTheOpenProject(),
      listed: (studioViews) => {
        viewTypeRegistry.projectStudioViews.publish({ kind: "listed", studio_views: studioViews });
        studioWindowModel.keepEachAreaUnderTheIdOfItsView((viewTypeId) => viewTypeRegistry.viewTypeIdOf(viewTypeId));
      },
      notListed: (rejection) => viewTypeRegistry.projectStudioViews.publish({ kind: "not_listed", because: describeBackendRejection(rejection) }),
      noneOpen: () => viewTypeRegistry.projectStudioViews.publish({ kind: "none_open" }),
    },
    (listener) => backend.onProjectFilesChanged(listener),
  );
}

/** Focus the frame of the view area `areaId` shows, so a field the view focuses inside it takes the keys; again once the menu that asked has closed, which puts the focus back on its trigger. */
function focusTheViewFrameOfTheArea(areaId: string): void {
  const focusTheFrame = () => document.querySelector<HTMLIFrameElement>(`[data-studio-area="${CSS.escape(areaId)}"] iframe`)?.focus();
  focusTheFrame();
  requestAnimationFrame(focusTheFrame);
}

/** The studio, one view alone in a window popped out of one, or a studio window's Module manager window: the window's one screen from the first status on. */
function TatolabWindowRoot({
  studioWindowSources,
  moduleManagerSources,
  noticeTheFirstStatusCommitted,
}: {
  studioWindowSources: StudioWindowSources;
  moduleManagerSources: ModuleManagerSources;
  noticeTheFirstStatusCommitted: () => void;
}) {
  useEffect(noticeTheFirstStatusCommitted, [noticeTheFirstStatusCommitted]);
  const poppedOutView = useWatchedStudioValue(studioWindowSources.model.poppedOutView);
  const projectOpeningRefusal = useWatchedStudioValue(studioWindowSources.model.projectOpeningRefusal);
  const moduleManagerWorkspace = useWatchedStudioValue(studioWindowSources.model.moduleManagerWorkspace);
  const moduleManagerSectionAsked = useWatchedStudioValue(studioWindowSources.model.moduleManagerSectionAsked);
  if (moduleManagerWorkspace !== null) {
    return <ModuleManagerWindowView workspace={moduleManagerWorkspace} sectionAsked={moduleManagerSectionAsked} sources={moduleManagerSources} platform={studioWindowSources.platform} />;
  }
  if (poppedOutView !== null) {
    return (
      <PoppedOutViewWindowView
        target={poppedOutView}
        viewTypeRegistry={studioWindowSources.viewTypeRegistry}
        viewHostServices={studioWindowSources.viewHostServices}
        projectAssetPickHeld={studioWindowSources.model.projectAssetPickHeld}
        projectReadingRefusal={projectOpeningRefusal}
        platform={studioWindowSources.platform}
      />
    );
  }
  return <StudioWindow sources={studioWindowSources} />;
}

/**
 * Mounts the main window, built for `platform`, into `root`; the answer shows each status the backend reports
 * to the React window, which renders on the first. `onTheFirstStatusDrawn`
 * runs once, after the frame holding the first status has been presented.
 */
export function mountTatolabWindow(
  root: Root,
  backend: TatolabBackend,
  platform: TatolabPlatform,
  onTheFirstStatusDrawn?: () => void,
): (status: TatolabStatus) => void {
  document.documentElement.dataset.platform = platform;
  const runtimeDescriptionReadings = new RuntimeDescriptionReadings(backend);
  runtimeDescriptionReadings.setPollingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => runtimeDescriptionReadings.setPollingAllowed(isVisible));
  const compGraphReadings = new CompGraphReadings(backend);
  compGraphReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => compGraphReadings.setReadingAllowed(isVisible));
  const projectLogReadings = new ProjectLogReadings(backend);
  projectLogReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => projectLogReadings.setReadingAllowed(isVisible));
  const performanceRecordingsReadings = new PerformanceRecordingsReadings(backend);
  performanceRecordingsReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => performanceRecordingsReadings.setReadingAllowed(isVisible));
  const livePerformanceReadings = new LivePerformanceReadings(backend);
  livePerformanceReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => livePerformanceReadings.setReadingAllowed(isVisible));
  const finishedPicturesReadings = new FinishedPicturesReadings(backend);
  finishedPicturesReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => finishedPicturesReadings.setReadingAllowed(isVisible));
  const projectNodeTypesDescribedReadings = new ProjectNodeTypesDescribedReadings(backend);
  projectNodeTypesDescribedReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => projectNodeTypesDescribedReadings.setReadingAllowed(isVisible));
  const projectAssetReadings = new ProjectListingReadingsWhileWatched((projectFolder) => backend.listProjectAssets(projectFolder));
  projectAssetReadings.setReadingAllowed(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => projectAssetReadings.setReadingAllowed(isVisible));
  const pythonLanguageServerConnections = new PythonLanguageServerConnections(backend);
  const portViewerConnections = new PortViewerConnections(backend, REFRESHES_OF_THIS_DOCUMENTS_DISPLAY);
  portViewerConnections.tellTheAppTheWindowIsOnScreen(isTatolabWindowVisible());
  onTatolabWindowVisibilityChanged((isVisible) => portViewerConnections.tellTheAppTheWindowIsOnScreen(isVisible));
  const studioWindowModel = new StudioWindowModel(new StudioLayoutKeptInStorage(tatolabWindowLocalStorage()));
  const readTheOpenProjectFolder = () => {
    const openProject = studioWindowModel.openProject.readLatest();
    return openProject.kind === "read" ? openProject.open_project.project.folder : null;
  };
  const projectTransactionsReadings = new ProjectTransactionsReadings(backend, readTheOpenProjectFolder);
  const listTheOpenProjectsAssetsAgain = () => {
    const openProjectFolder = readTheOpenProjectFolder();
    if (openProjectFolder !== null) projectAssetReadings.listTheProjectAgainNow(openProjectFolder);
  };
  backend.onProjectTransactionsChanged(listTheOpenProjectsAssetsAgain);
  backend.onProjectFilesChanged(listTheOpenProjectsAssetsAgain);
  backend.onProjectNodeTypesChanged(() => {
    const openProjectFolder = readTheOpenProjectFolder();
    if (openProjectFolder !== null) projectNodeTypesDescribedReadings.listTheProjectAgainNow(openProjectFolder);
  });

  const chooseProjectFolder = (chosenFor: ProjectFolderChosenFor) => {
    studioWindowModel.projectOpeningRefusal.publish(null);
    backend.chooseProjectFolder(chosenFor).catch((rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)));
  };
  const undoOrRedoTheOpenProject = (askedTo: "undo" | "redo") => {
    studioWindowModel.projectEditRefusal.publish(null);
    const openProject = studioWindowModel.openProject.readLatest();
    if (openProject.kind !== "read") return;
    const openProjectFolder = openProject.open_project.project.folder;
    void projectTransactionsReadings.readThePersonEditing().then(async (thePersonEditing) => {
      if (thePersonEditing.kind === "not_read") return studioWindowModel.projectEditRefusal.publish({ asked_to: askedTo, because: thePersonEditing.because });
      const applying = await (askedTo === "undo" ? projectTransactionsReadings.undoInTheProject : projectTransactionsReadings.redoInTheProject)(openProjectFolder, thePersonEditing.author);
      if (applying.kind === "not_applied") studioWindowModel.projectEditRefusal.publish({ asked_to: askedTo, because: applying.because });
    });
  };
  const studioMenuBarCommands: StudioMenuBarCommands = {
    showProjects: () => {
      backend.showTheProjectsWindow().catch((rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)));
    },
    openAProject: () => chooseProjectFolder("project_to_open"),
    createAProject: () => {
      studioWindowModel.projectOpeningRefusal.publish(null);
      backend.readNewProjectDefaults().then(
        (newProjectDefaults) => studioWindowModel.newProjectSheetOpenedWith.publish({ kind: "new_project", defaults: newProjectDefaults }),
        (rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)),
      );
    },
    importAProjectArchive: () => {
      studioWindowModel.projectOpeningRefusal.publish(null);
      backend.chooseProjectArchiveToImport().then(
        (chosenArchive) => chosenArchive !== null && studioWindowModel.newProjectSheetOpenedWith.publish({ kind: "project_archive", chosen: chosenArchive }),
        (rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)),
      );
    },
    shapeTheLayout: (shape) => studioWindowModel.shapeTheLayout(shape),
    applyTheShippedLayout: (layoutId) => studioWindowModel.applyTheShippedLayout(layoutId),
    applyTheSavedLayoutPreset: (presetIndex) => studioWindowModel.applyTheSavedLayoutPreset(presetIndex),
    deleteTheSavedLayoutPreset: (presetIndex) => studioWindowModel.deleteTheSavedLayoutPreset(presetIndex),
    askToSaveTheLayoutAsAPreset: () => studioWindowModel.layoutPresetNameAsked.publish(true),
    openSettings: () => studioWindowModel.settingsSection.publish("project"),
    openAbout: () => studioWindowModel.settingsSection.publish("about"),
    checkForAppUpdates: () => {
      studioWindowModel.appUpdateChoiceRefusal.publish(null);
      studioWindowModel.settingsSection.publish("about");
      backend.checkForTatolabAppUpdates().catch((rejection: unknown) => studioWindowModel.appUpdateChoiceRefusal.publish(describeBackendRejection(rejection)));
    },
    takeTheNewerAppVersion: () => {
      studioWindowModel.appUpdateChoiceRefusal.publish(null);
      studioWindowModel.settingsSection.publish("about");
      backend.takeTheNewerTatolabAppVersion().catch((rejection: unknown) => studioWindowModel.appUpdateChoiceRefusal.publish(describeBackendRejection(rejection)));
    },
    reloadTheProjectFromScratch: () => {
      const openProject = studioWindowModel.openProject.readLatest();
      if (openProject.kind !== "read") return;
      studioWindowModel.projectReloadRefusal.publish(null);
      backend.reloadProject(openProject.open_project.project.folder, "from_scratch").catch((rejection: unknown) => studioWindowModel.projectReloadRefusal.publish(describeBackendRejection(rejection)));
    },
    openTheGlobalClock: () => studioWindowModel.globalClockShown.publish(true),
    holdOrReleaseTheProjectsTime: () => {
      if (statusStore === null) return;
      const timeHold = projectTimeHoldReadingOf(statusStore.readLatestStatus(), studioWindowModel.openProject.readLatest());
      if (timeHold.kind !== "can_hold") return;
      const toHold = pausingIsTheClocksAction(timeHold.held);
      studioWindowModel.projectTimeHoldRefusal.publish(null);
      backend.setOpenProjectTimeHeld(toHold).catch((rejection: unknown) => studioWindowModel.projectTimeHoldRefusal.publish({ asked_to_hold: toHold, because: describeBackendRejection(rejection) }));
    },
    undoYourLastEdit: () => undoOrRedoTheOpenProject("undo"),
    redoYourLastUndo: () => undoOrRedoTheOpenProject("redo"),
    createAComp: () => studioWindowModel.askForANewCompName(),
    renameTheSelectedComp: () => studioWindowModel.askAboutTheSelectedComp("rename_comp"),
    deleteTheSelectedComp: () => studioWindowModel.askAboutTheSelectedComp("delete_comp"),
    addANodeToTheShownComp: () => {
      const compGraphAreaId = studioWindowModel.askTheCompGraphToAddANode(studioViewTypeTitlesOf(viewTypeRegistry));
      if (compGraphAreaId !== null) focusTheViewFrameOfTheArea(compGraphAreaId);
    },
    renameTheSelectedNode: () => studioWindowModel.askAboutTheSelectedNode("rename_node"),
    deleteTheSelectedNode: () => studioWindowModel.askAboutTheSelectedNode("delete_node"),
    closeTheShownCompTab: () => {
      const shownCompTab = studioWindowModel.activeCompTab.readLatest();
      if (shownCompTab !== null) studioWindowModel.closeCompTab(shownCompTab.comp);
    },
    reopenTheLastClosedCompTab: () => studioWindowModel.reopenTheLastClosedCompTab(),
    showTheCompTabBeside: (direction) => studioWindowModel.showTheCompTabBeside(direction),
    stepThroughTheViewHistory: (direction) => {
      studioWindowModel.stepThroughTheViewHistory(direction);
    },
    openModuleManager: (shows) => {
      studioWindowModel.projectOpeningRefusal.publish(null);
      backend.openModuleManagerWindow({ shows, page: null }).catch((rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)));
    },
  };
  let onChosenByEntryIdOfTheMenusSent: ReadonlyMap<string, () => void> = new Map();
  backend.onSystemMenuBarEntryChosen((entryId) => onChosenByEntryIdOfTheMenusSent.get(entryId)?.());
  const viewTypeRegistry = studioViewTypeRegistry();
  listTheOpenProjectsStudioViews(backend, studioWindowModel, viewTypeRegistry);
  const nodeUiElementsListed = new NodeUiElementsListedForViews();
  const liveInputValuesEndingWithViews = liveInputValuesOfTheWindow(window, backend, readTheOpenProjectFolder, projectTransactionsReadings);
  nodeUiElementsListed.listForEachOpenProject(backend, studioWindowModel.openProject.watch);
  const studioWindowSources: StudioWindowSources = {
    model: studioWindowModel,
    viewTypeRegistry,
    viewHostServices: studioViewHostServicesOf(studioWindowModel.viewHostSources(studioViewTypeTitlesOf(viewTypeRegistry)), compGraphReadings, {
      backend,
      projectLogReadings,
      performanceRecordingsReadings,
      livePerformanceReadings,
      finishedPicturesReadings,
      projectNodeTypesDescribedReadings,
      projectAssetReadings,
      projectTransactionsReadings,
      pythonLanguageServerConnections,
      portViewerConnections,
      liveInputValuesEndingWithViews,
      watchStudioViews: (listener) => watchTheStudioViewsOfTheRegistry(viewTypeRegistry, listener),
      watchNodeUiElements: nodeUiElementsListed.watch,
    }),
    commands: studioMenuBarCommands,
    compEdits: {
      createComp: async (displayName) => {
        const created = await backend.createCompInTheOpenProject(displayName);
        studioWindowModel.openTheTabOfTheNewCompAsset(created.comp_asset);
      },
      renameComp: (comp, displayName) => backend.renameComp(comp, displayName),
      deleteComp: (comp) => {
        studioWindowModel.compDeletionRefusal.publish(null);
        backend.deleteComp(comp).then(
          () => studioWindowModel.forgetTheTabsOfADeletedComp(comp),
          (rejection: unknown) => studioWindowModel.compDeletionRefusal.publish(describeBackendRejection(rejection)),
        );
      },
    },
    popOutTheViewOfTheArea: (area) => {
      const viewType = area.view_type_id === null ? null : viewTypeRegistry.viewTypeWithId(area.view_type_id);
      if (viewType === null) return;
      const openProject = studioWindowModel.openProject.readLatest();
      studioWindowModel.viewPopOutRefusal.publish(null);
      const poppedOutView = poppedOutViewOfTheArea({
        view_type_id: viewType.view_type_id,
        view_title: viewType.title,
        settings: area.settings,
        comp_tab: studioWindowModel.activeCompTab.readLatest(),
        selection: studioWindowModel.selection.readLatest(),
        project_name: openProject.kind === "read" ? openProject.open_project.project.name : null,
      });
      backend.popOutView(poppedOutView).catch((rejection: unknown) => studioWindowModel.viewPopOutRefusal.publish(describeBackendRejection(rejection)));
    },
    systemMenuBar: {
      showTheMenus: (menus) => {
        const menusSent = studioMenusSentToTheSystemMenuBar(menus);
        onChosenByEntryIdOfTheMenusSent = menusSent.onChosenByEntryId;
        // The app refuses only menus out of the contract's shape, which this window never builds.
        backend.showTheMenusInTheSystemMenuBar(menusSent.menus).catch(() => {});
      },
    },
    projects: {
      projectsHomeChoices: new ProjectsHomeChoicesKeptInStorage(tatolabWindowLocalStorage()),
      readRecentProjects: () => backend.readRecentProjects(),
      openARecentProject: (folder) => {
        studioWindowModel.projectOpeningRefusal.publish(null);
        backend.openRecentProject(folder).catch((rejection: unknown) => studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection)));
      },
      updateAndOpenARecentProject: (folder, removeUnrecordedImportFolders) => backend.updateAndOpenRecentProject(folder, removeUnrecordedImportFolders),
      renameARecentProject: (folder, name) => backend.renameRecentProject(folder, name),
      readARecentProjectCover: (folder) => backend.readRecentProjectCover(folder),
      setARecentProjectDescription: (folder, description) => backend.setRecentProjectDescription(folder, description),
      chooseAProjectCoverImage: () => backend.chooseProjectCoverImage(),
      setARecentProjectCover: (folder, image) => backend.setRecentProjectCover(folder, image),
      duplicateARecentProject: async (folder) => {
        await backend.duplicateRecentProject(folder);
      },
      removeARecentProject: (folder) => backend.removeRecentProject(folder),
      deleteARecentProject: (folder) => backend.deleteRecentProject(folder),
      sayWhyTheChangeDidNotHappen: (refusal) => studioWindowModel.recentProjectChangeRefusal.publish(refusal),
    },
    newProject: {
      chooseNewProjectLocation: (startingAt) => backend.chooseNewProjectLocation(startingAt),
      createNewProject: async (name, location) => {
        const created = await backend.createNewProject(name, location);
        if (created.project_creation !== null) studioWindowModel.openTheNewProjectsComp(created.folder);
        return created;
      },
      importProjectArchive: (archive, name, location) => backend.importProjectArchive(archive, name, location),
    },
    platform,
  };
  backend.onOpenProjectChanged((reading) => {
    if (studioWindowModel.moduleManagerWorkspace.readLatest() !== null) studioWindowModel.moduleManagerWorkspace.publish(reading);
    else studioWindowModel.showOpenProject(reading);
  });
  const moduleManagerSources: ModuleManagerSources = {
    readPackageCatalog: () => backend.readPackageCatalog(),
    listWorkspaceDependencies: (checkForNewer) => backend.listWorkspaceDependencies(checkForNewer),
    chooseDependencySource: (sourceKind) => backend.chooseDependencySource(sourceKind),
    addDependencyToTheWorkspace: (source) => backend.addDependencyToTheWorkspace(source),
    updateWorkspaceDependency: (project, overwriteEditedFiles) => backend.updateWorkspaceDependency(project, overwriteEditedFiles),
    importFromTheMarketplace: (name) => backend.importFromTheMarketplace(name),
    cancelMarketplaceImport: (name) => backend.cancelMarketplaceImport(name),
    onMarketplaceImportProgressed: (listener) => backend.onMarketplaceImportProgressed(listener),
    removeWorkspaceDependency: (project) => backend.removeWorkspaceDependency(project),
    cloneMarketplaceSample: (name) => backend.cloneMarketplaceSample(name),
    showTheClonedProject: (folder) => backend.openRecentProject(folder),
    pathOfADroppedFile: (droppedFile) => backend.pathOfADroppedFile(droppedFile),
    describeRejection: describeBackendRejection,
  };
  const readTheOpenProject = (onceRead: () => void = () => undefined) =>
    void backend.readOpenProject().then(
      (reading) => {
        studioWindowModel.showOpenProject(reading);
        onceRead();
      },
      (rejection: unknown) => {
        studioWindowModel.projectOpeningRefusal.publish(describeBackendRejection(rejection));
        onceRead();
      },
    );
  backend.onModuleManagerSectionAsked((asked) => studioWindowModel.askTheModuleManagerToShow(asked));
  const whatTheWindowShowsIsRead = Promise.all([
    backend.readPoppedOutView().catch(() => null),
    backend.readModuleManagerWorkspace().catch(() => null),
    backend.readModuleManagerSectionLastAsked().catch(() => null),
  ]).then(([poppedOutView, moduleManagerWorkspace, moduleManagerSectionLastAsked]) => {
    if (poppedOutView !== null) {
      studioWindowModel.showAsPoppedOutView(poppedOutView);
      readTheOpenProject(() => studioWindowModel.pinThePoppedOutView());
    } else if (moduleManagerWorkspace !== null) {
      if (moduleManagerSectionLastAsked !== null && studioWindowModel.moduleManagerSectionAsked.readLatest() === null) studioWindowModel.askTheModuleManagerToShow(moduleManagerSectionLastAsked);
      studioWindowModel.moduleManagerWorkspace.publish(moduleManagerWorkspace);
    } else readTheOpenProject();
  });
  backend.onCompPageRequested((compId) => studioWindowModel.openCompTabOfAListedComp(compId));
  backend.onProjectClosing((closing) => studioWindowModel.projectClosing.publish(closing));

  let statusStore: TatolabWindowStatusStore | null = null;

  /** Runs the studio's shortcut for `key`, held with ⌘ on macOS and Ctrl on Linux; false when `key` has none. */
  function runStudioShortcut(key: string): boolean {
    const presetDigit = Number(key);
    if (/^[1-9]$/.test(key) && presetDigit <= STUDIO_LAYOUT_PRESETS_ON_A_DIGIT) return studioWindowModel.applyTheSavedLayoutPreset(presetDigit - 1);
    switch (key) {
      case "o":
        studioMenuBarCommands.openAProject();
        return true;
      case "n":
        if (studioWindowModel.newProjectSheetOpenedWith.readLatest() !== null) return false;
        studioMenuBarCommands.createAProject();
        return true;
      case ",":
        studioMenuBarCommands.openSettings();
        return true;
      default:
        return false;
    }
  }

  /** Whether the window is a studio window showing its project's layout, with no dialog of its own over it, where Back and Forward step through the views it showed. */
  const isTheViewHistoryAtHand = () =>
    statusStore !== null &&
    studioWindowModel.poppedOutView.readLatest() === null &&
    studioWindowModel.moduleManagerWorkspace.readLatest() === null &&
    studioWindowModel.studioLayout.readLatest() !== null &&
    !studioWindowModel.isADialogShownOverTheCompTabs();

  const stepThroughTheViewHistoryOnTheMouseButton = (mouseEvent: MouseEvent) => {
    const direction = VIEW_HISTORY_MOUSE_BUTTONS.get(mouseEvent.button);
    if (direction === undefined) return;
    // The press is the window's own, so no page or view frame takes it as its own Back or Forward.
    mouseEvent.preventDefault();
    if (mouseEvent.type === "mouseup" && isTheViewHistoryAtHand()) studioWindowModel.stepThroughTheViewHistory(direction);
  };

  const runTheStudioShortcutOfTheKey = (keyboardEvent: KeyboardEvent) => {
    // The asset picker's dialog hears Escape only in the window's document, never in the Library's frame it holds.
    if (keyboardEvent.key === "Escape" && !keyboardEvent.defaultPrevented && studioWindowModel.projectAssetPickHeld.projectAssetPick.readLatest() !== null) {
      keyboardEvent.preventDefault();
      studioWindowModel.projectAssetPickHeld.end(THE_ASSET_PICKER_CLOSED);
      return;
    }
    if (statusStore === null || studioWindowModel.poppedOutView.readLatest() !== null || studioWindowModel.moduleManagerWorkspace.readLatest() !== null) return;
    if (keyboardEvent.key === "Tab" && keyboardEvent.ctrlKey && !keyboardEvent.metaKey && !keyboardEvent.altKey) {
      if (studioWindowModel.studioLayout.readLatest() === null || studioWindowModel.isADialogShownOverTheCompTabs()) return;
      keyboardEvent.preventDefault();
      studioMenuBarCommands.showTheCompTabBeside(keyboardEvent.shiftKey ? "previous" : "next");
      return;
    }
    const expandedAreaId = studioWindowModel.expandedAreaId.readLatest();
    if (keyboardEvent.key === "Escape" && !keyboardEvent.defaultPrevented && expandedAreaId !== null && !studioWindowModel.isADialogShownOverTheCompTabs()) {
      keyboardEvent.preventDefault();
      studioWindowModel.expandArea(expandedAreaId, false);
      return;
    }
    const viewHistoryDirection = (["back", "forward"] as const).find((direction) => isTheViewHistoryKey(platform, keyboardEvent, direction));
    if (viewHistoryDirection !== undefined && !isTextBeingEditedIn(keyboardEvent.target) && isTheViewHistoryAtHand()) {
      keyboardEvent.preventDefault();
      studioWindowModel.stepThroughTheViewHistory(viewHistoryDirection);
      return;
    }
    if (!holdsWindowShortcutModifier(platform, keyboardEvent)) return;
    const key = keyboardEvent.key.length === 1 ? keyboardEvent.key.toLowerCase() : keyboardEvent.key;
    if ((key === "w" || key === "t") && !keyboardEvent.altKey && keyboardEvent.shiftKey === (key === "t")) {
      if (studioWindowModel.studioLayout.readLatest() === null || studioWindowModel.isADialogShownOverTheCompTabs()) return;
      keyboardEvent.preventDefault();
      if (key === "w") studioMenuBarCommands.closeTheShownCompTab();
      else studioMenuBarCommands.reopenTheLastClosedCompTab();
      return;
    }
    if (key === PROJECT_TIME_HOLD_KEY && keyboardEvent.shiftKey && !keyboardEvent.altKey) {
      // The global clock's own dialog leaves its shortcut working, so the person can try it there.
      if (studioWindowModel.studioLayout.readLatest() === null || (studioWindowModel.isADialogShownOverTheCompTabs() && !studioWindowModel.globalClockShown.readLatest())) return;
      keyboardEvent.preventDefault();
      studioMenuBarCommands.holdOrReleaseTheProjectsTime();
      return;
    }
    if (key === "z" && !keyboardEvent.altKey && !isTextBeingEditedIn(keyboardEvent.target)) {
      if (studioWindowModel.studioLayout.readLatest() === null) return;
      keyboardEvent.preventDefault();
      if (keyboardEvent.shiftKey) studioMenuBarCommands.redoYourLastUndo();
      else studioMenuBarCommands.undoYourLastEdit();
      return;
    }
    if (runStudioShortcut(key)) keyboardEvent.preventDefault();
  };
  document.addEventListener("keydown", runTheStudioShortcutOfTheKey);
  for (const mouseEventType of ["mousedown", "mouseup"] as const) document.addEventListener(mouseEventType, stepThroughTheViewHistoryOnTheMouseButton);
  // A key or button pressed while a view's frame holds the focus or the pointer, and the focus or a press going into the
  // frame, which marks its area, reach only the frame's own document; every view's frame is on the window's origin, so
  // Studio listens there too, as each page loads.
  document.addEventListener(
    "load",
    (loadEvent) => {
      const viewFrame = loadEvent.target;
      if (!(viewFrame instanceof HTMLIFrameElement) || viewFrame.dataset.tatolabView === undefined) return;
      viewFrame.contentWindow?.addEventListener("keydown", runTheStudioShortcutOfTheKey);
      for (const mouseEventType of ["mousedown", "mouseup"] as const) viewFrame.contentWindow?.addEventListener(mouseEventType, stepThroughTheViewHistoryOnTheMouseButton);
      const focusTheFramesArea = () => {
        const areaId = viewFrame.closest("[data-studio-area]")?.getAttribute("data-studio-area");
        if (areaId !== undefined && areaId !== null) studioWindowModel.focusArea(areaId);
      };
      for (const eventType of ["focusin", "pointerdown"] as const) viewFrame.contentWindow?.addEventListener(eventType, focusTheFramesArea, true);
    },
    true,
  );

  let runtimeStateLastShown: TatolabStatus["runtime_state"] | null = null;
  const showStatusOutsideReact = (status: TatolabStatus) => {
    studioWindowModel.showStatus(status);
    compGraphReadings.takeTheCompsListed(status.projects);
    projectNodeTypesDescribedReadings.takeTheCompsListed(status.projects);
    if (runtimeStateLastShown !== null && status.runtime_state !== runtimeStateLastShown) runtimeDescriptionReadings.forgetAndReadAgainAsTheRuntimesStateChanged();
    runtimeStateLastShown = status.runtime_state;
  };
  let firstStatusCommitNoticed = false;
  const noticeTheFirstStatusCommitted = () => {
    if (firstStatusCommitNoticed || onTheFirstStatusDrawn === undefined) return;
    firstStatusCommitNoticed = true;
    afterTheFirstContentfulPaintIsPresented(onTheFirstStatusDrawn);
  };
  const renderTheWindowOn = (firstStatusStore: TatolabWindowStatusStore) => {
    const environment: TatolabWindowEnvironment = {
      backend,
      platform,
      statusStore: firstStatusStore,
      runtimeDescriptionReadings,
    };
    root.render(
      <StrictMode>
        <TatolabWindowEnvironmentContext value={environment}>
          <ControlTooltipProvider>
            <TatolabWindowRoot studioWindowSources={studioWindowSources} moduleManagerSources={moduleManagerSources} noticeTheFirstStatusCommitted={noticeTheFirstStatusCommitted} />
          </ControlTooltipProvider>
        </TatolabWindowEnvironmentContext>
      </StrictMode>,
    );
  };

  return (status) => {
    showStatusOutsideReact(status);
    viewTypeRegistry.developerMode.publish(status.developer_mode);
    if (statusStore === null) {
      const firstStatusStore = new TatolabWindowStatusStore(status);
      statusStore = firstStatusStore;
      void whatTheWindowShowsIsRead.then(() => renderTheWindowOn(firstStatusStore));
    } else {
      statusStore.publishStatus(status);
    }
  };
}
