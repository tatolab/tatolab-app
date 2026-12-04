import { ArrowLeftRight, ArrowUpDown, Columns2, PictureInPicture2, Rows2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { OpenProjectReading, TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { AreaSplit } from "@tatolab/tato-app-view-sdk/design_system/area_split";
import { DocumentTabs } from "@tatolab/tato-app-view-sdk/design_system/document_tabs";
import { StudioMenuBar } from "@tatolab/tato-app-view-sdk/design_system/menu_bar";
import { MenuGroup, MenuItem, MenuItemThatCannotBeChosen, MenuNote, MenuSeparator, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { StudioAreaFrame, StudioAreaNameTab, StudioAreaOverAViewsOwnFrame, StudioViewIconMark, type StudioAreaFocus, type StudioAreaHeaderMenuIcon } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { ToolbarDivider } from "@tatolab/tato-app-view-sdk/design_system/toolbar";
import { WindowNotice } from "@tatolab/tato-app-view-sdk/design_system/window_notice";
import { presentPlatform, windowDragRegionAttribute } from "../presentation/platform_presentation";
import { globalClockRefusalTitle, presentGlobalClock, type ProjectTimeHold } from "../presentation/project_time_hold_presentation";
import { streamTabsDrawnInTheTitleRow } from "../presentation/stream_tabs_presentation";
import { streamFailureWords } from "../presentation/stream_failure_presentation";
import { presentProjectStreamActionFailureTitle, presentRecentProjectChangeRefusalTitle } from "../presentation/projects_presentation";
import { AppUpdateAnnouncementDialogView } from "./app_update_announcement_dialog_view";
import { StudioWarningDialogView } from "./studio_warning_dialog_view";
import { ProjectClosingView } from "./project_closing_view";
import { SettingsDialogView } from "../setup_and_settings/settings_dialog_view";
import { useTatolabStatus } from "../setup_and_settings/tatolab_window_context";
import { StudioViewFailureBoundary } from "../view_host/studio_view_failure_boundary";
import { useWatchedStudioValue, WatchedStudioValue } from "../view_host/watched_studio_value";
import type { ViewHeaderRow } from "../view_host/studio_view_contract";
import type { StudioViewHostServices, StudioViewTypeSource } from "../view_host/studio_view_contract";
import { A_VIEW_NOT_FOUND_TITLE, type RegisteredStudioViewType, type StudioAreaOfTheView, type StudioViewNotOpened, type StudioViewTypeRegistry } from "../view_host/studio_view_type_registry";
import { NewProjectSheetView, type NewProjectSources } from "./new_project_sheet_view";
import { GlobalClockDialogView } from "./global_clock_dialog_view";
import { StudioStatusBar } from "./studio_status_bar";
import { ProjectsView, type ProjectsSources } from "./projects_view";
import { NO_LAYOUT_WHILE_NO_PROJECT_IS_OPEN } from "./studio_view_type_areas";
import { areasOfTheLayout, layoutShowsTheViewType, neighbourOfTheArea, studioAreaLayoutNodeId, type StudioArea, type StudioAreaLayoutNode, type StudioAreaNeighbour } from "./studio_area_layout";
import { studioMenuBarMenus, studioMenusInTheSystemMenuBar, type WhatTheProjectMenuActsOn, type StudioLayoutInTheMenus, type StudioMenuBarCommands, type StudioMenuInTheSystemMenuBar } from "./studio_menu_bar_model";
import { NameFormDialog } from "./name_form_dialog_view";
import { ProjectAssetPickerDialogView } from "./project_asset_picker_dialog_view";
import { studioLayoutWithEdgesHidden } from "./studio_layout_shapes";
import { StudioTitleRowLayoutButtons } from "./studio_title_row_layout_buttons";
import { StreamMenuDialogsView, type StreamEditsOfTheStreamMenu } from "./stream_menu_dialogs_view";
import { NodeMenuDialogsView, type NodeMenuSources } from "./node_menu_dialogs_view";
import { openProjectFolderOf, projectTimeHoldReadingOf, selectedNodeNameOf, selectedStreamDisplayNameOf, type StudioWindowModel } from "./studio_window_model";
import { STREAM_GRAPH_VIEW_TYPE_ID } from "./studio_layout";
import { NODE_NOT_CHANGED_TITLE } from "../presentation/stream_menu_presentation";

/** Who the view-type menu says brings the views the app ships with itself. */
const TATO_STUDIO_AS_A_VIEW_SOURCE = "Tato Studio";

/** Where the studio window's menus go on macOS: the system menu bar, while this window is in focus. */
export interface StudioWindowSystemMenuBar {
  showTheMenus(menus: readonly StudioMenuInTheSystemMenuBar[]): void;
}

/** What the studio window is drawn from: its model, the view types areas can show, what views are served, what its menus do, where they show on macOS, and its platform. */
export interface StudioWindowSources {
  model: StudioWindowModel;
  viewTypeRegistry: StudioViewTypeRegistry;
  viewHostServices: StudioViewHostServices;
  commands: StudioMenuBarCommands;
  /** What the Stream menu's dialogs make, rename and delete streams through. */
  streamEdits: StreamEditsOfTheStreamMenu;
  /** Pop the view `area` shows out into a window of its own, pinned to the stream tab shown and the selection, with the area's settings. */
  popOutTheViewOfTheArea(area: StudioArea): void;
  systemMenuBar: StudioWindowSystemMenuBar;
  /** What the Projects window reads its projects from and opens them through. */
  projects: ProjectsSources;
  /** What the New project sheet chooses a location through and makes the project with. */
  newProject: NewProjectSources;
  platform: TatolabPlatform;
}

/** Who brought a view, in the words its menu row ends with. */
function wordsOfWhoBroughtTheView(broughtBy: StudioViewTypeSource): string {
  return broughtBy.kind === "project" ? broughtBy.project_name : TATO_STUDIO_AS_A_VIEW_SOURCE;
}

/** A view-type menu's row: the view's icon and title, and who brought it. */
function ViewTypeMenuRowIconTitleAndWhoBroughtIt({ icon, title, broughtBy }: { icon: StudioAreaHeaderMenuIcon; title: string; broughtBy: StudioViewTypeSource }) {
  return (
    <span className="flex w-full items-center gap-2">
      <StudioViewIconMark icon={icon} />
      <span className="flex-1">{title}</span>
      <span className="text-2xs text-fg-3">{wordsOfWhoBroughtTheView(broughtBy)}</span>
    </span>
  );
}

/** Views that do not open, each a row that cannot be chosen, described by why it does not open. */
function ViewTypesNotOpenedInTheMenu({ viewTypesNotOpened }: { viewTypesNotOpened: readonly StudioViewNotOpened[] }) {
  return viewTypesNotOpened.map((notOpened) => (
    <MenuItemThatCannotBeChosen
      key={notOpened.view_type_id}
      whyItCannotBeChosen={`${notOpened.title} doesn't open: ${notOpened.because}`}
      data-view-type-not-opened={notOpened.view_type_id}
    >
      <ViewTypeMenuRowIconTitleAndWhoBroughtIt icon="project_view" title={notOpened.title} broughtBy={notOpened.brought_by} />
    </MenuItemThatCannotBeChosen>
  ));
}

/** An area's name tab and its menu: what the view itself offers, as which node it shows, then the studio's views, each ticked when the area shows it, then the views the open project and its imports bring, then the area's arrangement. */
function AreaViewTypeMenu({ area, sources, words, itemsOfTheView }: { area: StudioArea; sources: StudioWindowSources; words: string; itemsOfTheView?: ReactNode }) {
  const projectStudioViews = useWatchedStudioValue(sources.viewTypeRegistry.projectStudioViews);
  useWatchedStudioValue(sources.viewTypeRegistry.developerMode);
  const projectViewTypes = sources.viewTypeRegistry.projectViewTypes();
  const projectViewTypesNotOpened = sources.viewTypeRegistry.projectViewTypesNotOpened();
  const viewTypeChoice = (viewType: RegisteredStudioViewType) => ({
    choice: viewType.view_type_id,
    label: <ViewTypeMenuRowIconTitleAndWhoBroughtIt icon={viewType.icon} title={viewType.title} broughtBy={viewType.brought_by} />,
  });
  const onChosen = (viewTypeId: string) => sources.model.showViewTypeInArea(area.area_id, viewTypeId);
  const chosenViewTypeId = area.view_type_id === null ? "" : sources.viewTypeRegistry.viewTypeIdOf(area.view_type_id);
  return (
    <StudioAreaNameTab words={words} label={`${words}: change this area's view`} data-area-view-type-menu={area.area_id}>
      {itemsOfTheView}
      <MenuGroup label="Studio views">
        <MenuSingleChoiceGroup closesTheMenuOnChoice
          choices={sources.viewTypeRegistry.studioViewTypes().map(viewTypeChoice)}
          chosen={chosenViewTypeId}
          onChosen={onChosen}
          dataAttributeOfEachChoice="data-view-type-choice"
        />
        <ViewTypesNotOpenedInTheMenu viewTypesNotOpened={sources.viewTypeRegistry.studioViewTypesNotOpened()} />
      </MenuGroup>
      <MenuGroup label="Project views">
        {projectStudioViews.kind === "not_listed" && <MenuNote>{projectStudioViews.because}</MenuNote>}
        {projectStudioViews.kind === "listed" && projectViewTypes.length === 0 && projectViewTypesNotOpened.length === 0 && (
          <MenuNote>This project and its imports bring no views.</MenuNote>
        )}
        {projectViewTypes.length > 0 && (
          <MenuSingleChoiceGroup closesTheMenuOnChoice choices={projectViewTypes.map(viewTypeChoice)} chosen={chosenViewTypeId} onChosen={onChosen} dataAttributeOfEachChoice="data-view-type-choice" />
        )}
        <ViewTypesNotOpenedInTheMenu viewTypesNotOpened={projectViewTypesNotOpened} />
      </MenuGroup>
      <MenuSeparator />
      <AreaArrangementItems area={area} sources={sources} />
      {area.view_type_id !== null && sources.viewTypeRegistry.viewTypeWithId(area.view_type_id) !== null && (
        <>
          <MenuSeparator />
          <MenuItem icon={PictureInPicture2} onChosen={() => sources.popOutTheViewOfTheArea(area)} data-area-pop-out={area.area_id}>
            Pop out into a window
          </MenuItem>
        </>
      )}
    </StudioAreaNameTab>
  );
}

/** The words of Swap for an area whose neighbour lies as `neighbour` says. */
function swapWordsOf(neighbour: Exclude<StudioAreaNeighbour, null>): string {
  if (neighbour.direction === "row") return neighbour.lies === "after" ? "Swap with the area on the right" : "Swap with the area on the left";
  return neighbour.lies === "after" ? "Swap with the area below" : "Swap with the area above";
}

/** An area's arrangement in the layout: split it either way, swap it with its neighbour, or close it; a popped-out view's window has no layout to arrange. */
function AreaArrangementItems({ area, sources }: { area: StudioArea; sources: StudioWindowSources }) {
  const studioLayout = useWatchedStudioValue(sources.model.studioLayout);
  if (studioLayout === null) return null;
  const neighbour = neighbourOfTheArea(studioLayout.layout, area.area_id);
  const isTheOnlyArea = areasOfTheLayout(studioLayout.layout).length === 1;
  return (
    <>
      <MenuItem icon={Columns2} onChosen={() => sources.model.splitArea(area.area_id, "row")} data-area-split={`${area.area_id}:row`}>
        Split left and right
      </MenuItem>
      <MenuItem icon={Rows2} onChosen={() => sources.model.splitArea(area.area_id, "column")} data-area-split={`${area.area_id}:column`}>
        Split top and bottom
      </MenuItem>
      {neighbour !== null && (
        <MenuItem icon={neighbour.direction === "row" ? ArrowLeftRight : ArrowUpDown} onChosen={() => sources.model.swapAreaWithItsNeighbour(area.area_id)} data-area-swap={area.area_id}>
          {swapWordsOf(neighbour)}
        </MenuItem>
      )}
      <MenuItem icon={X} isDisabled={isTheOnlyArea} onChosen={() => sources.model.closeArea(area.area_id)} data-area-close={area.area_id}>
        Close this area
      </MenuItem>
    </>
  );
}

/** Where a frame's header row starts before the name tab is measured: an area header's height, with no inset. */
const HEADER_ROW_BEFORE_IT_IS_MEASURED: ViewHeaderRow = { leading_inset_px: 0, height_px: 30 };

/** One area: the view's own frame under the name tab, or why it shows none; a view that fails to draw says why there and nowhere else. */
function StudioAreaView({ area, sources }: { area: StudioArea; sources: StudioWindowSources }) {
  const projectStudioViews = useWatchedStudioValue(sources.viewTypeRegistry.projectStudioViews);
  useWatchedStudioValue(sources.viewTypeRegistry.developerMode);
  const [headerRowInTheFrame] = useState(() => new WatchedStudioValue<ViewHeaderRow>(HEADER_ROW_BEFORE_IT_IS_MEASURED));
  const isExpanded = useWatchedStudioValue(sources.model.expandedAreaId) === area.area_id;
  const focus: StudioAreaFocus = { isFocused: useWatchedStudioValue(sources.model.focusedAreaId) === area.area_id, onFocusedWithin: () => sources.model.focusArea(area.area_id) };
  if (area.view_type_id === null) {
    return (
      <StudioAreaFrame label="Project view" focus={focus} nameTab={<AreaViewTypeMenu area={area} sources={sources} words="Project view" />} data-studio-area={area.area_id}>
        <WaitingState
          title="A project's view shows here"
          explanation={
            projectStudioViews.kind === "not_listed"
              ? projectStudioViews.because
              : "Choose a view the project or its imports bring, such as a 3D scene, from the menu above."
          }
        />
      </StudioAreaFrame>
    );
  }
  const viewType = sources.viewTypeRegistry.viewTypeWithId(area.view_type_id);
  const viewTypeHeldForDeveloperMode = viewType === null ? sources.viewTypeRegistry.viewTypeHeldForDeveloperMode(area.view_type_id) : null;
  if (viewTypeHeldForDeveloperMode !== null) {
    return (
      <StudioAreaFrame label={viewTypeHeldForDeveloperMode.title} focus={focus} nameTab={<AreaViewTypeMenu area={area} sources={sources} words={viewTypeHeldForDeveloperMode.title} />} data-studio-area={area.area_id}>
        <WaitingState
          title={`${viewTypeHeldForDeveloperMode.title} shows only in Developer mode`}
          explanation="Turn on Developer mode in Settings › Developer, or choose another view from the menu above."
          data-studio-area-held-for-developer-mode=""
        />
      </StudioAreaFrame>
    );
  }
  const registeredViewTypeId = sources.viewTypeRegistry.viewTypeIdOf(area.view_type_id);
  const viewTypeNotOpened = viewType === null ? [...sources.viewTypeRegistry.studioViewTypesNotOpened(), ...sources.viewTypeRegistry.projectViewTypesNotOpened()].find((notOpened) => notOpened.view_type_id === registeredViewTypeId) : undefined;
  if (viewTypeNotOpened !== undefined) {
    return (
      <StudioAreaFrame label={viewTypeNotOpened.title} focus={focus} nameTab={<AreaViewTypeMenu area={area} sources={sources} words={viewTypeNotOpened.title} />} data-studio-area={area.area_id}>
        <WaitingState isFailure title={`${viewTypeNotOpened.title} doesn't open`} explanation={viewTypeNotOpened.because} data-studio-area-view-not-opened={viewTypeNotOpened.view_type_id} />
      </StudioAreaFrame>
    );
  }
  if (viewType === null) {
    const areaLabel = projectStudioViews.kind === "listed" ? A_VIEW_NOT_FOUND_TITLE : "Project view";
    return (
      <StudioAreaFrame label={areaLabel} focus={focus} nameTab={<AreaViewTypeMenu area={area} sources={sources} words={areaLabel} />} data-studio-area={area.area_id}>
        {projectStudioViews.kind === "listed" ? (
          <WaitingState title="This area's view isn't in this build or the project" explanation="Choose another view from the menu above." data-studio-area-view-not-found="" />
        ) : (
          <WaitingState title="Waiting for the project's views" explanation={projectStudioViews.kind === "not_listed" ? projectStudioViews.because : NO_LAYOUT_WHILE_NO_PROJECT_IS_OPEN} data-studio-area-waiting-for-project-views="" />
        )}
      </StudioAreaFrame>
    );
  }
  const areaOfTheView: StudioAreaOfTheView = {
    area_id: area.area_id,
    saved_settings: area.settings,
    rememberSettings: (nextSettings) => sources.model.keepAreaSettings(area.area_id, nextSettings),
    header_row: headerRowInTheFrame,
    expansion: {
      watchIsExpanded: (listener) => sources.model.expandedAreaId.watch((expandedAreaId) => listener(expandedAreaId === area.area_id)),
      expand: (isExpandedNext) => {
        sources.model.expandArea(area.area_id, isExpandedNext);
        return { kind: "done" };
      },
    },
    node_shown: { node_id: area.shown_node_id ?? null, show: (nodeId) => sources.model.showNodeInArea(area.area_id, nodeId) },
  };
  return (
    <StudioAreaOverAViewsOwnFrame
      label={viewType.title}
      nameTab={<AreaViewTypeMenu area={area} sources={sources} words={viewType.title} itemsOfTheView={viewType.renderItemsInTheAreaMenu?.(areaOfTheView, sources.viewHostServices)} />}
      onHeaderRowMeasured={(headerRow) => headerRowInTheFrame.publish(headerRow)}
      isExpanded={isExpanded}
      focus={focus}
      data-studio-area={area.area_id}
      data-studio-area-expanded={isExpanded ? "" : undefined}
    >
      <StudioViewFailureBoundary key={viewType.view_type_id} viewTitle={viewType.title}>
        {viewType.renderInAnArea(areaOfTheView, sources.viewHostServices)}
      </StudioViewFailureBoundary>
    </StudioAreaOverAViewsOwnFrame>
  );
}

/** A node of the layout: a split of its parts, or an area. */
function StudioAreaLayoutNodeView({ node, sources }: { node: StudioAreaLayoutNode; sources: StudioWindowSources }) {
  if (node.kind === "area") return <StudioAreaView area={node} sources={sources} />;
  return (
    <AreaSplit
      key={node.split_id}
      label={node.direction === "row" ? "Areas side by side" : "Areas one above another"}
      direction={node.direction}
      parts={node.parts.map(({ size_percent, part }) => ({
        part_id: studioAreaLayoutNodeId(part),
        size_percent,
        content: <StudioAreaLayoutNodeView node={part} sources={sources} />,
      }))}
      onSizesChanged={(sizePercentByPartId) => sources.model.keepSplitSizes(node.split_id, sizePercentByPartId)}
    />
  );
}

/** The open project's name as the title row shows it, or its folder's when the project doesn't read. */
function openProjectTitleInTheTitleRow(openProject: OpenProjectReading): string {
  if (openProject.kind === "read") return openProject.open_project.project.name;
  if (openProject.kind === "unreadable") return openProject.folder.split("/").filter((part) => part !== "").at(-1) ?? openProject.folder;
  return "";
}

/** The studio: its menus in a row of their own on Linux (in the system menu bar on macOS), the open streams' tabs in the title row under them, which names the project on macOS, then the layout's areas; or the Projects window, with no menus of its own on Linux, while no project is open or File › Projects shows it. */
export function StudioWindow({ sources }: { sources: StudioWindowSources }) {
  const { model, platform, commands, systemMenuBar } = sources;
  const status = useTatolabStatus();
  const openProject = useWatchedStudioValue(model.openProject);
  const studioLayout = useWatchedStudioValue(model.studioLayout);
  const openStreamTabs = useWatchedStudioValue(model.openStreamTabs);
  const selection = useWatchedStudioValue(model.selection);
  const listedStreams = useWatchedStudioValue(model.listedStreams);
  const globalClockShown = useWatchedStudioValue(model.globalClockShown);
  const viewHistorySteps = useWatchedStudioValue(model.viewHistorySteps);
  const streamMenuQuestion = useWatchedStudioValue(model.streamMenuQuestion);
  const layoutPresetNameAsked = useWatchedStudioValue(model.layoutPresetNameAsked);
  const streamDeletionRefusal = useWatchedStudioValue(model.streamDeletionRefusal);
  const nodeMenuQuestion = useWatchedStudioValue(model.nodeMenuQuestion);
  const nodeMenuRefusal = useWatchedStudioValue(model.nodeMenuRefusal);
  const activeStreamTab = useWatchedStudioValue(model.activeStreamTab);
  const settingsSection = useWatchedStudioValue(model.settingsSection);
  const projectOpeningRefusal = useWatchedStudioValue(model.projectOpeningRefusal);
  const projectClosing = useWatchedStudioValue(model.projectClosing);
  const viewPopOutRefusal = useWatchedStudioValue(model.viewPopOutRefusal);
  const recentProjectChangeRefusal = useWatchedStudioValue(model.recentProjectChangeRefusal);
  const projectReloadRefusal = useWatchedStudioValue(model.projectReloadRefusal);
  const projectTimeHoldRefusal = useWatchedStudioValue(model.projectTimeHoldRefusal);
  const projectEditRefusal = useWatchedStudioValue(model.projectEditRefusal);
  const appUpdateChoiceRefusal = useWatchedStudioValue(model.appUpdateChoiceRefusal);
  const studioWarningDismissRefusal = useWatchedStudioValue(model.studioWarningDismissRefusal);
  const openProjectStreamFailureRaised = useWatchedStudioValue(model.openProjectStreamFailureRaised);
  const openProjectStreamActionFailureRaised = useWatchedStudioValue(model.openProjectStreamActionFailureRaised);
  const newProjectSheetOpenedWith = useWatchedStudioValue(model.newProjectSheetOpenedWith);
  const isAProjectShown = openProject.kind !== "none_open" && studioLayout !== null;
  const menusLiveInTheSystemMenuBar = presentPlatform(platform).menusLiveInTheSystemMenuBar;
  const presetTitlesSavedJoined = isAProjectShown ? studioLayout.presets_saved.map(({ title }) => title).join("\n") : null;
  const layoutInTheMenus = useMemo<StudioLayoutInTheMenus | null>(
    () => (presetTitlesSavedJoined === null ? null : { preset_titles_saved: presetTitlesSavedJoined === "" ? [] : presetTitlesSavedJoined.split("\n") }),
    [presetTitlesSavedJoined],
  );
  const selectedStreamDisplayName = isAProjectShown ? selectedStreamDisplayNameOf(selection, listedStreams, openStreamTabs) : null;
  const selectedNodeName = isAProjectShown ? selectedNodeNameOf(selection) : null;
  const shownStreamDisplayName = isAProjectShown ? (activeStreamTab?.display_name ?? null) : null;
  const viewTypeIdOf = (viewTypeId: string) => sources.viewTypeRegistry.viewTypeIdOf(viewTypeId);
  const isTheStreamGraphShown = isAProjectShown && layoutShowsTheViewType(studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden), viewTypeIdOf(STREAM_GRAPH_VIEW_TYPE_ID), viewTypeIdOf);
  const whatTheProjectMenuActsOn = useMemo<WhatTheProjectMenuActsOn>(
    () => ({ selected_stream: selectedStreamDisplayName, selected_node: selectedNodeName, shown_stream: shownStreamDisplayName, is_the_stream_graph_shown: isTheStreamGraphShown }),
    [selectedStreamDisplayName, selectedNodeName, shownStreamDisplayName, isTheStreamGraphShown],
  );
  const openProjectFolder = openProject.kind === "read" ? openProject.open_project.project.folder : null;
  const nodeMenuSources = useMemo<NodeMenuSources | null>(
    () =>
      openProjectFolder === null
        ? null
        : { projectFolder: openProjectFolder, hostServices: sources.viewHostServices, select: (selection) => model.select(selection), showTheRefusal: (refusal) => model.nodeMenuRefusal.publish(refusal) },
    [openProjectFolder, sources.viewHostServices, model],
  );
  const closeTheNodeMenuQuestion = useCallback(() => model.nodeMenuQuestion.publish(null), [model]);
  const timeHoldReading = projectTimeHoldReadingOf(status, openProject);
  const timeHeld = timeHoldReading.kind === "can_hold" ? timeHoldReading.held : null;
  const timeCannotBeHeldBecause = timeHoldReading.kind === "cannot_hold" ? timeHoldReading.because : "";
  const timeHold = useMemo<ProjectTimeHold>(() => (timeHeld === null ? { kind: "cannot_hold", because: timeCannotBeHeldBecause } : { kind: "can_hold", held: timeHeld }), [timeHeld, timeCannotBeHeldBecause]);
  useEffect(() => {
    if (menusLiveInTheSystemMenuBar) systemMenuBar.showTheMenus(studioMenusInTheSystemMenuBar(layoutInTheMenus, whatTheProjectMenuActsOn, viewHistorySteps, status.app_update, commands));
  }, [menusLiveInTheSystemMenuBar, systemMenuBar, layoutInTheMenus, whatTheProjectMenuActsOn, viewHistorySteps, status.app_update, commands]);
  return (
    <div className="relative flex h-full flex-col bg-studio-frame text-studio" data-studio-window="">
      {isAProjectShown ? (
        <header className="flex shrink-0 flex-col bg-studio-menu-bar">
          {!menusLiveInTheSystemMenuBar && (
            <div className="flex h-8 items-center pr-2.5 pl-(--studio-menu-bar-leading-inset)" data-studio-menu-row="">
              <StudioMenuBar label="Studio" menus={studioMenuBarMenus(platform, layoutInTheMenus, whatTheProjectMenuActsOn, viewHistorySteps, status.app_update, commands)} />
            </div>
          )}
          <div
            // The tabs reach down to the work under them, so the row is 36px with 4px of headroom and centres everything on the 32px band under it: 20px down, the midline the other windows' 40px bars and macOS's window buttons keep.
            className="flex h-9 items-stretch pt-1 pr-2.5 pl-(--studio-menu-bar-leading-inset)"
            data-window-drag-region={windowDragRegionAttribute(platform, "deep") ?? undefined}
            data-studio-title-row=""
          >
            {presentPlatform(platform).hasOverlayTitleBar && (
              // macOS's overlay title bar draws no title of its own, so the row names the project, set apart from the window buttons and the tabs; Linux's window title bar shows it.
              <>
                <p className="flex max-w-60 shrink-0 items-center px-3 text-xs font-medium text-fg-2" data-studio-window-title="">
                  <span className="truncate">{openProjectTitleInTheTitleRow(openProject)}</span>
                </p>
                <ToolbarDivider />
              </>
            )}
            <DocumentTabs
              label="Open streams"
              icon="stream"
              tabs={streamTabsDrawnInTheTitleRow(openStreamTabs)}
              activeTabId={openStreamTabs.active_stream}
              onTabChosen={(stream) => model.chooseStreamTab(stream)}
              onTabClosed={(stream) => model.closeStreamTab(stream)}
              whenNoneIsOpen="Open a stream from the outliner to see it here."
            />
            <div className="min-w-6 flex-1" />
            <div className="flex shrink-0 items-center gap-2">
              <StudioTitleRowLayoutButtons model={model} studioLayout={studioLayout} commands={commands} platform={platform} />
            </div>
          </div>
        </header>
      ) : (
        // macOS draws the window buttons over the content, so the Projects window keeps a bare strip for them to sit in and to drag the window by.
        presentPlatform(platform).hasOverlayTitleBar && (
          <div
            className="h-(--studio-menu-bar-height) shrink-0 border-b border-studio-frame bg-studio-menu-bar"
            data-window-drag-region={windowDragRegionAttribute(platform, "self") ?? undefined}
            data-projects-title-bar=""
          />
        )
      )}
      {!isAProjectShown ? (
        <ProjectsView model={model} projectsSources={sources.projects} commands={commands} platform={platform} />
      ) : (
        <>
          <main className="relative grid min-h-0 flex-1 p-(--studio-area-gap)" data-studio-layout="">
            <StudioAreaLayoutNodeView node={studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden)} sources={sources} />
          </main>
          <StudioStatusBar
            viewHostServices={sources.viewHostServices}
            projectFolder={openProjectFolderOf(openProject)}
            globalClock={{ words: presentGlobalClock(timeHold, platform).status_bar, onPressed: commands.openTheGlobalClock }}
          />
        </>
      )}
      {isAProjectShown && layoutPresetNameAsked && (
        <NameFormDialog
          dialogKind="save_layout_preset"
          words={{
            title: "Save layout as preset",
            description: "The areas shown now are saved under this name, in this project's layout menu.",
            actionWords: "Save",
            pendingWords: "Saving…",
            refusalLead: "The preset wasn't saved:",
          }}
          startingName=""
          nameRefusal={(typedName) => (typedName.trim() === "" ? "Name the preset" : null)}
          nameTheThing={(title) => {
            model.saveTheLayoutAsAPreset(title);
            return Promise.resolve();
          }}
          onClosed={() => model.layoutPresetNameAsked.publish(false)}
        />
      )}
      {isAProjectShown && <ProjectAssetPickerDialogView projectAssetPickHeld={model.projectAssetPickHeld} viewTypeRegistry={sources.viewTypeRegistry} viewHostServices={sources.viewHostServices} />}
      {isAProjectShown && (
        <GlobalClockDialogView
          isOpen={globalClockShown}
          onOpenChange={(isOpen) => {
            model.globalClockShown.publish(isOpen);
            // A refusal the dialog said is not said again over the window once it closes.
            if (!isOpen) model.projectTimeHoldRefusal.publish(null);
          }}
          platform={platform}
          timeHold={timeHold}
          refusal={projectTimeHoldRefusal}
          onPauseOrResumeChosen={commands.holdOrReleaseTheProjectsTime}
        />
      )}
      {isAProjectShown && <StreamMenuDialogsView question={streamMenuQuestion} streamEdits={sources.streamEdits} onClosed={() => model.streamMenuQuestion.publish(null)} />}
      {isAProjectShown && nodeMenuSources !== null && <NodeMenuDialogsView question={nodeMenuQuestion} sources={nodeMenuSources} onClosed={closeTheNodeMenuQuestion} />}
      <NewProjectSheetView openedWith={newProjectSheetOpenedWith} sources={sources.newProject} onClosed={() => model.newProjectSheetOpenedWith.publish(null)} />
      <SettingsDialogView
        shownSection={settingsSection}
        onSectionChosen={(section) => model.settingsSection.publish(section)}
        onClosed={() => model.settingsSection.publish(null)}
        openProjectInSettings={{
          openProjectFolder: isAProjectShown && openProject.kind === "read" ? openProject.open_project.project.folder : null,
          projectSettingsSources: sources.projects,
        }}
      />
      <AppUpdateAnnouncementDialogView
        onUpdateInstallChosen={() => {
          model.appUpdateChoiceRefusal.publish(null);
          model.settingsSection.publish("about");
        }}
        onAnswerRefused={(because) => model.appUpdateChoiceRefusal.publish(because)}
      />
      <StudioWarningDialogView onDismissRefused={(because) => model.studioWarningDismissRefusal.publish(because)} />
      <ProjectClosingView isClosing={projectClosing?.kind === "closing"} projectName={openProjectTitleInTheTitleRow(openProject)} />
      <div className="pointer-events-none absolute right-4 bottom-4 z-40 flex flex-col-reverse gap-2">
        <div aria-live="assertive" aria-atomic="true">
          {projectClosing?.kind === "refused" && (
            <WindowNotice
              tone="failure"
              title={`${openProjectTitleInTheTitleRow(openProject)} didn't close`}
              detail={projectClosing.because}
              onDismissed={() => model.projectClosing.publish(null)}
              data-project-close-refusal=""
            />
          )}
          {projectOpeningRefusal !== null && (
            <WindowNotice
              tone="failure"
              title="The project didn't open"
              detail={projectOpeningRefusal}
              onDismissed={() => model.projectOpeningRefusal.publish(null)}
              data-project-opening-refusal=""
            />
          )}
          {openProjectStreamActionFailureRaised !== null && (
            <WindowNotice
              tone="failure"
              title={presentProjectStreamActionFailureTitle(openProjectStreamActionFailureRaised.kind)}
              detail={openProjectStreamActionFailureRaised.failed_because}
              onDismissed={() => model.dismissTheOpenProjectStreamActionFailure()}
              data-open-project-stream-action-failure={openProjectStreamActionFailureRaised.kind}
            />
          )}
          {recentProjectChangeRefusal !== null && (
            <WindowNotice
              tone="failure"
              title={presentRecentProjectChangeRefusalTitle(recentProjectChangeRefusal.asked_to)}
              detail={recentProjectChangeRefusal.because}
              onDismissed={() => model.recentProjectChangeRefusal.publish(null)}
              data-recent-project-change-refusal={recentProjectChangeRefusal.asked_to}
            />
          )}
          {viewPopOutRefusal !== null && (
            <WindowNotice
              tone="failure"
              title="The view didn't pop out"
              detail={viewPopOutRefusal}
              onDismissed={() => model.viewPopOutRefusal.publish(null)}
              data-view-pop-out-refusal=""
            />
          )}
          {projectReloadRefusal !== null && (
            <WindowNotice
              tone="failure"
              title={presentProjectStreamActionFailureTitle("load")}
              detail={projectReloadRefusal}
              onDismissed={() => model.projectReloadRefusal.publish(null)}
              data-project-reload-refusal=""
            />
          )}
          {projectTimeHoldRefusal !== null && !globalClockShown && (
            <WindowNotice
              tone="failure"
              title={globalClockRefusalTitle(projectTimeHoldRefusal.asked_to_hold)}
              detail={projectTimeHoldRefusal.because}
              onDismissed={() => model.projectTimeHoldRefusal.publish(null)}
              data-project-time-hold-refusal=""
            />
          )}
          {projectEditRefusal !== null && (
            <WindowNotice
              tone="failure"
              title={projectEditRefusal.asked_to === "undo" ? "Nothing was undone" : "Nothing was redone"}
              detail={projectEditRefusal.because}
              onDismissed={() => model.projectEditRefusal.publish(null)}
              data-project-edit-refusal=""
            />
          )}
          {streamDeletionRefusal !== null && (
            <WindowNotice
              tone="failure"
              title="The stream wasn't deleted"
              detail={streamDeletionRefusal}
              onDismissed={() => model.streamDeletionRefusal.publish(null)}
              data-stream-deletion-refusal=""
            />
          )}
          {nodeMenuRefusal !== null && (
            <WindowNotice tone="failure" title={NODE_NOT_CHANGED_TITLE} detail={nodeMenuRefusal} onDismissed={() => model.nodeMenuRefusal.publish(null)} data-node-menu-refusal="" />
          )}
          {appUpdateChoiceRefusal !== null && (
            <WindowNotice
              tone="failure"
              title="Tato Studio couldn't update"
              detail={appUpdateChoiceRefusal}
              onDismissed={() => model.appUpdateChoiceRefusal.publish(null)}
              data-app-update-choice-refusal=""
            />
          )}
          {studioWarningDismissRefusal !== null && (
            <WindowNotice
              tone="failure"
              title="Tato Studio couldn't remember the warning was read"
              detail={studioWarningDismissRefusal}
              onDismissed={() => model.studioWarningDismissRefusal.publish(null)}
              data-studio-warning-dismiss-refusal=""
            />
          )}
          {openProjectStreamFailureRaised !== null && isAProjectShown && (
            <WindowNotice
              tone="failure"
              title={`${openProjectStreamFailureRaised.display_name} failed`}
              detail={streamFailureWords(openProjectStreamFailureRaised.failed_because)}
              actions={
                <ActionButton
                  size="small"
                  onPressed={() => {
                    model.openStreamTabOfAListedStream(openProjectStreamFailureRaised.stream);
                    model.openProjectStreamFailureRaised.publish(null);
                  }}
                  data-open-project-stream-failure-action="show_stream"
                >
                  Show stream
                </ActionButton>
              }
              onDismissed={() => model.openProjectStreamFailureRaised.publish(null)}
              data-open-project-stream-failure={openProjectStreamFailureRaised.stream}
            />
          )}
        </div>
      </div>
    </div>
  );
}
