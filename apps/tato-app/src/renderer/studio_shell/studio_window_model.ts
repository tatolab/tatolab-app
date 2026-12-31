// What the studio window holds between renders: the open project and the runtime's projects it
// serves its views, the selection, the open comp tabs, the open project's layout, and the views it
// showed, which Back and Forward step through.

import { lastNameOfThePath } from "@tatolab/tato-app-view-sdk/paths_on_this_computer";
import { Option } from "effect";
import type { FailedProjectAction, ListedComp, NewProjectDefaults, OpenProjectReading, PoppedOutView, ProjectArchiveChosenToImport, TatolabStatus } from "../../shared/tatolab_backend_contract";
import type { ModuleManagerSectionAsked, ModulesShown, ProjectClosing } from "../../shared/tatolab_electron_bridge_contract";
import type { RecentProjectChangeRefusal } from "../presentation/projects_presentation";
import { presentRuntimeOfAnotherAge, runtimeOfAnotherAgeShownFor } from "../presentation/runtime_of_another_age_presentation";
import { presentRuntimeStatus } from "../presentation/runtime_presentation";
import { projectTimeHoldOf, type ProjectTimeHold } from "../presentation/project_time_hold_presentation";
import { projectAsListed } from "../../shared/project_as_listed";
import { NO_PROJECT_OPEN_REASON } from "./studio_menu_bar_model";
import type { SettingsSection } from "../presentation/settings_presentation";
import type { StudioWindowValuesServedToViews } from "../view_host/studio_view_host_services";
import { WatchedStudioValue } from "../view_host/watched_studio_value";
import { ProjectAssetPickHeldInTheWindow } from "../view_host/project_asset_pick_held_in_the_window";
import type { NodeTypeSearchAsk } from "@tatolab/tato-app-view-sdk";
import type { JsonValue, ListedCompsReading, StopWatching, CompTabAddress, StudioSelection, ViewOpenedOnAsked, ViewOpening, ViewOpeningTarget } from "../view_host/studio_view_contract";
import { areasOfTheLayout, layoutShowsTheViewType, layoutWithAreaClosed, layoutWithEachAreaUnderTheIdOfItsView, layoutWithAreaSettings, layoutWithAreaShowing, layoutWithAreaShowingNode, layoutWithAreaSplit, layoutWithAreaSwappedWithItsNeighbor, unusedStudioAreaLayoutNodeId, type StudioAreaLayoutNode, type StudioAreaSplitDirection } from "./studio_area_layout";
import { layoutWithAnAreaBesideTheCompGraph, shippedStudioLayoutHomeOf, COMP_GRAPH_VIEW_TYPE_ID, STUDIO_LAYOUTS_SHIPPED, type StudioLayoutKeptInStorage, type StudioLayoutOfAFolder, type StudioLayoutShipped } from "./studio_layout";
import { poppedOutViewPinOf } from "./popped_out_view_pin";
import {
  NO_STUDIO_LAYOUT_EDGE_HIDDEN,
  studioLayoutShapedAs,
  viewTypeForANewAreaOf,
  studioLayoutWithEdgesHidden,
  studioLayoutWithShownSplitSizes,
  type StudioLayoutEdge,
  type StudioLayoutEdgesHidden,
  type StudioLayoutShape,
} from "./studio_layout_shapes";
import { showViewTypeInAreaOf, watchAreasForTheViewType, type StudioViewTypeAreaSources } from "./studio_view_type_areas";
import {
  studioViewHistoryEachStepAs,
  studioViewHistoryStartingAt,
  studioViewHistoryStepped,
  studioViewHistoryStepsOf,
  studioViewHistoryWithAStepTo,
  studioViewHistoryWithTheShownStepAs,
  type StudioViewHistory,
  type StudioViewHistoryDirection,
  type StudioViewHistorySteps,
} from "./studio_view_history";

/** What the window's view types are named by, and when the ones it holds change. */
export interface StudioViewTypeTitles {
  viewTitleOf(viewTypeId: string): string | null;
  /** The id the view `viewTypeId` names is registered under, or `viewTypeId` when it names none. */
  viewTypeIdOf(viewTypeId: string): string;
  watchChanges(onChanged: () => void): StopWatching;
}

/** A section, and page, the Module manager window is asked to show, and which ask of the window it is. */
export interface ModuleManagerSectionAskNumbered {
  shows: ModulesShown;
  /** The catalog's name of the Marketplace entry whose page it opens on; `null` for the section's list. */
  page: string | null;
  ask_number: number;
}

/** The open project's time as the runtime lists its projects in `status`, held or not, or why it can be neither now. */
export function projectTimeHoldReadingOf(status: TatolabStatus, openProject: OpenProjectReading): ProjectTimeHold {
  const projectFolder = openProjectFolderOf(openProject);
  if (projectFolder === null) return { kind: "cannot_hold", because: NO_PROJECT_OPEN_REASON };
  const listedCompsReading = listedCompsReadingOf(status);
  if (listedCompsReading.kind !== "listed") return { kind: "cannot_hold", because: listedCompsReading.because };
  return projectTimeHoldOf(projectAsListed(listedCompsReading.comps, projectFolder).time_held);
}

/** The projects the runtime lists in `status`, or why it lists none now: a runtime of another age that refuses the listing is named by its notice's title, not by each refusal. */
export function listedCompsReadingOf(status: TatolabStatus): ListedCompsReading {
  const runtimeStatus = presentRuntimeStatus(status);
  if (runtimeStatus.runtimeState === "running" && status.projects !== null) return { kind: "listed", comps: status.projects };
  const runtimeOfAnotherAge = runtimeOfAnotherAgeShownFor(status);
  if (runtimeOfAnotherAge !== null) return { kind: "not_listed", because: presentRuntimeOfAnotherAge(runtimeOfAnotherAge).title };
  if (runtimeStatus.runtimeState === "running" && status.projects_not_listed_because !== null) return { kind: "listing_failed", because: status.projects_not_listed_because };
  return { kind: "not_listed", because: runtimeStatus.banner?.title ?? runtimeStatus.shortLabel };
}

/** A project of the open project the runtime lists failed, and why in its own words; `null` when it gives no reason. */
export interface OpenProjectFailure {
  comp: string;
  display_name: string;
  failed_because: string | null;
}

/** The display name of the project `selection` holds, as the runtime lists it, or as its tab names it before a listing; `null` while it holds no project, or one the runtime no longer lists. */
export function selectedCompDisplayNameOf(selection: StudioSelection, listedComps: ListedCompsReading, openCompTabs: OpenCompTabs): string | null {
  return selection.kind === "comp" ? compDisplayNameOf(selection.comp, listedComps, openCompTabs) : null;
}

/** The display name of the project `project` as the runtime lists it, `null` when it lists no such project; while it lists none, as its tab shows it, or its id. */
export function compDisplayNameOf(compId: string, listedComps: ListedCompsReading, openCompTabs: OpenCompTabs): string | null {
  if (listedComps.kind === "listed") return listedComps.comps.find((listed) => listed.comp === compId)?.display_name ?? null;
  return openCompTabs.tabs.find((tab) => tab.comp === compId)?.display_name ?? compId;
}

/** The failures `listedComps` lists for projects of the project in `projectFolder`, each in the runtime's words. */
export function projectFailuresOfTheProject(listedComps: readonly ListedComp[], projectFolder: string): OpenProjectFailure[] {
  return listedComps
    .filter((listing) => listing.location?.project_directory === projectFolder && listing.state === "failed")
    .map((listing) => ({ comp: listing.comp, display_name: listing.display_name, failed_because: listing.failed_because }));
}

/** The open comp tabs, in the strip's order, and the one shown. */
export interface OpenCompTabs {
  tabs: CompTabAddress[];
  active_comp: string | null;
}

/** The open project's folder, when one is read or unreadable; `null` while none is open. */
export function openProjectFolderOf(reading: OpenProjectReading): string | null {
  switch (reading.kind) {
    case "none_open":
      return null;
    case "unreadable":
      return reading.folder;
    case "read":
      return reading.open_project.project.folder;
  }
}

/** What the New project sheet opens with: a new project's suggested name and location, or a project `.zip` to import with the name and location it suggests. */
export type NewProjectSheetOpening = { kind: "new_project"; defaults: NewProjectDefaults } | { kind: "project_archive"; chosen: ProjectArchiveChosenToImport };

/** What the Project menu asks the person while its dialog shows: a new project's name, the shown project's new name, or whether to delete it. */
export type CompMenuQuestion = { kind: "name_a_new_comp" } | { kind: "rename_comp"; comp: string; display_name: string } | { kind: "delete_comp"; comp: string; display_name: string };

/** What Project › Node asks the person while its dialog shows: the selected node's new name, or whether to delete it; the node by its name at `level`, the path of subgraph node ids it sits in, in the project `display_name` names. */
export type NodeMenuQuestion = { kind: "rename_node" | "delete_node"; comp: string; display_name: string; node: string; level: readonly string[] };

/** The name of the one node `selection` holds, or `null` while it holds none or several. */
export function selectedNodeNameOf(selection: StudioSelection): string | null {
  return selection.kind === "node" ? selection.node : null;
}

/** What a studio window shows of the open project's views, one step of its view history: the layout's areas and the edges hidden, the area grown to fill the window, and what each view type was last opened on. */
export interface StudioViewsShown {
  layout: StudioAreaLayoutNode;
  edges_hidden: StudioLayoutEdgesHidden;
  expanded_area_id: string | null;
  views_opened_on: Readonly<Record<string, ViewOpenedOnAsked>>;
}

/** The studio window's state, each part watched by the shell and served to the views through their bridges. */
export class StudioWindowModel {
  readonly openProject = new WatchedStudioValue<OpenProjectReading>({ kind: "none_open" });
  readonly listedComps = new WatchedStudioValue<ListedCompsReading>({ kind: "not_listed", because: "" });
  readonly selection = new WatchedStudioValue<StudioSelection>({ kind: "nothing" });
  readonly openCompTabs = new WatchedStudioValue<OpenCompTabs>({ tabs: [], active_comp: null });
  readonly activeCompTab = new WatchedStudioValue<CompTabAddress | null>(null);
  /** What the Project menu's dialog asks while it shows; `null` while none does. */
  readonly compMenuQuestion = new WatchedStudioValue<CompMenuQuestion | null>(null);
  /** What Project › Node's dialog asks while it shows; `null` while none does. */
  readonly nodeMenuQuestion = new WatchedStudioValue<NodeMenuQuestion | null>(null);
  /** The latest ask, from Project › Node › Add node…, that the Comp graph showing the project open its node type search; `null` until one is asked, and again when another project opens. */
  readonly nodeTypeSearchAsk = new WatchedStudioValue<NodeTypeSearchAsk | null>(null);
  /** Why the last node Project › Node was asked to rename or delete was not, in the runtime's words, until it is dismissed or another is asked for. */
  readonly nodeMenuRefusal = new WatchedStudioValue<string | null>(null);
  /** Why the last project the person asked to delete was not, in the runtime's words, until it is dismissed or another is asked for. */
  readonly compDeletionRefusal = new WatchedStudioValue<string | null>(null);
  /** The tabs closed in this window, the last closed last, which Reopen closed tab opens again. */
  readonly closedCompTabs = new WatchedStudioValue<readonly CompTabAddress[]>([]);
  /** The section Settings shows while it is open; `null` while it is closed. */
  readonly settingsSection = new WatchedStudioValue<SettingsSection | null>(null);
  /** What the New project sheet opened with while it shows, a new project's name and location or a `.zip` to import; `null` while it is closed. */
  readonly newProjectSheetOpenedWith = new WatchedStudioValue<NewProjectSheetOpening | null>(null);
  /** Why the last rename, duplicate or delete the Projects window asked of a project did not happen, until it is dismissed or another is asked for. */
  readonly recentProjectChangeRefusal = new WatchedStudioValue<RecentProjectChangeRefusal | null>(null);
  /** Why the last project asked for did not open, until it is dismissed or another opens. */
  readonly projectOpeningRefusal = new WatchedStudioValue<string | null>(null);
  /** The project closing as this window closes, or the runtime's refusal to close it; `null` while it is not closing. */
  readonly projectClosing = new WatchedStudioValue<ProjectClosing | null>(null);
  /** Why the last view popped out of an area did not, until it is dismissed or another pops out. */
  readonly viewPopOutRefusal = new WatchedStudioValue<string | null>(null);
  /** The open project's layout; `null` while none is open. */
  readonly studioLayout = new WatchedStudioValue<StudioLayoutOfAFolder | null>(null);
  /** The area of the layout that fills the window in place of the layout; `null` while the layout shows. */
  readonly expandedAreaId = new WatchedStudioValue<string | null>(null);
  /** The area of the layout that last took the keyboard or the pointer, which its name tab marks; `null` until one has. */
  readonly focusedAreaId = new WatchedStudioValue<string | null>(null);
  /** Whether the dialog that names the layout to save as a preset shows. */
  readonly layoutPresetNameAsked = new WatchedStudioValue(false);
  /** What views of each type were last opened on, by view type id. */
  readonly viewsOpenedOn = new WatchedStudioValue<Readonly<Record<string, ViewOpenedOnAsked>>>({});
  /** Why File › Reload project was refused, in the words of what refused it; `null` while nothing was. */
  readonly projectReloadRefusal = new WatchedStudioValue<string | null>(null);
  /** Whether the global clock dialog, which Project › Global clock (experimental)… and the status bar's Global clock open, is shown. */
  readonly globalClockShown = new WatchedStudioValue(false);
  /** Why pausing or resuming the open project's global clock was refused, in the words of what refused it, until it is dismissed or it is asked again. */
  readonly projectTimeHoldRefusal = new WatchedStudioValue<{ asked_to_hold: boolean; because: string } | null>(null);
  /** Why the person's last undo or redo was refused, in the runtime's words, until it is dismissed or another is asked for. */
  readonly projectEditRefusal = new WatchedStudioValue<{ asked_to: "undo" | "redo"; because: string } | null>(null);
  /** Why the last update choice from the menus did not reach the app, until it is dismissed or another is made. */
  readonly appUpdateChoiceRefusal = new WatchedStudioValue<string | null>(null);
  /** Why acknowledging a warning's dialog could not be remembered, until it is dismissed. */
  readonly studioWarningDismissRefusal = new WatchedStudioValue<string | null>(null);
  /** The open project whose failure the window raises over the studio, until it is dismissed, the project leaves `failed`, or another project opens. */
  readonly openProjectFailureRaised = new WatchedStudioValue<OpenProjectFailure | null>(null);
  /** The open project's latest project action, when the runtime ended it `failed`, until it is dismissed, another action of the project begins, or another project opens. */
  readonly openProjectActionFailureRaised = new WatchedStudioValue<FailedProjectAction | null>(null);
  /** The workspace when the window is a studio window's Module manager window, as last read from disk; `null` in any other window. */
  readonly moduleManagerWorkspace = new WatchedStudioValue<OpenProjectReading | null>(null);
  /** The section the Module manager window was last asked to show, numbered so the same section asked again is shown again; `null` in any other window. */
  readonly moduleManagerSectionAsked = new WatchedStudioValue<ModuleManagerSectionAskNumbered | null>(null);
  /** The view the window shows when it is popped out of a studio window; `null` in the Projects and studio windows. */
  readonly poppedOutView = new WatchedStudioValue<PoppedOutView | null>(null);
  /** Which ways Back and Forward can step through the views the open project's studio window showed. */
  readonly viewHistorySteps = new WatchedStudioValue<StudioViewHistorySteps>(studioViewHistoryStepsOf(null));

  /** The views the open project's studio window showed as the person opened and closed them; `null` until the first is opened or closed, and again when another project opens. */
  private viewHistory: StudioViewHistory<StudioViewsShown> | null = null;

  /** The tab a project opens on once it is open and the runtime lists the project: the project New project just made, or with `project` `null` the first the runtime lists from the folder; cleared when any tab is opened. */
  private compTabAwaitedByTheOpeningProject: { project_folder: string; comp: string | null } | null = null;

  /** The comp asset of a project New project just made, whose tab opens once the runtime lists a project of it; `null` while none is awaited. */
  private compAssetAwaitedAsATab: string | null = null;

  /** Each failure of the open project's comps already raised, as its project id and its words, so the window raises a failure once until the project leaves `failed`. */
  private readonly openProjectFailuresRaised = new Set<string>();

  /** Each project whose latest project action failed, as the last status listed them. */
  private projectActionFailuresListed: readonly FailedProjectAction[] = [];

  /** Each failed project action, by its id, whose failure the person dismissed. */
  private readonly projectActionFailuresDismissed = new Set<string>();


  /** The one asset pick the window's asset picker shows, ended when the window's project stops being the one read. */
  readonly projectAssetPickHeld = new ProjectAssetPickHeldInTheWindow();

  constructor(private readonly layoutKept: StudioLayoutKeptInStorage) {
    this.openProject.watch((openProject) => {
      if (openProject.kind !== "read") this.projectAssetPickHeld.end("The project closed.");
    });
  }

  /** What the views are served from this model, each view type named through `viewTypeTitles`. */
  viewHostSources(viewTypeTitles: StudioViewTypeTitles): StudioWindowValuesServedToViews {
    const viewTypeAreaSources = this.viewTypeAreaSources(viewTypeTitles);
    return {
      watchAreasForTheViewType: (viewTypeId, listener) => watchAreasForTheViewType(viewTypeId, viewTypeAreaSources, listener),
      showViewTypeInArea: (viewTypeId, areaId) => showViewTypeInAreaOf(viewTypeId, areaId, viewTypeAreaSources),
      openProject: this.openProject,
      listedComps: this.listedComps,
      selection: this.selection,
      select: (selection) => this.select(selection),
      activeCompTab: this.activeCompTab,
      openCompTab: (compTab) => this.openCompTab(compTab),
      viewsOpenedOn: this.viewsOpenedOn,
      openView: (viewTypeId, on) => this.openView(viewTypeId, on, viewTypeTitles),
      pickAProjectAsset: (pick) => this.projectAssetPickHeld.start(pick, this.openProject.readLatest().kind === "read" ? null : "No project is open to choose an asset of."),
      answerTheProjectAssetPick: (asset) => this.projectAssetPickHeld.answer(asset),
      endTheProjectAssetPick: (because) => this.projectAssetPickHeld.end(because),
      nodeTypeSearchAsk: this.nodeTypeSearchAsk,
    };
  }

  private viewTypeAreaSources(viewTypeTitles: StudioViewTypeTitles): StudioViewTypeAreaSources {
    return {
      readChosenLayoutTree: () => {
        return this.studioLayout.readLatest()?.layout ?? null;
      },
      isAPoppedOutViewsWindow: () => this.poppedOutView.readLatest() !== null,
      viewTitleOf: (viewTypeId) => viewTypeTitles.viewTitleOf(viewTypeId),
      viewTypeIdOf: (viewTypeId) => viewTypeTitles.viewTypeIdOf(viewTypeId),
      watchChanges: (onChanged) => {
        const stopWatchingEach = [this.studioLayout.watch(onChanged), this.poppedOutView.watch(onChanged), viewTypeTitles.watchChanges(onChanged)];
        return () => {
          for (const stopWatching of stopWatchingEach) stopWatching();
        };
      },
      showViewTypeInTheArea: (showing) => this.showViewTypeInArea(showing.area_id, showing.view_type_id),
    };
  }

  /** Have the Module manager window show the section, and page, `asked` names, the window's next ask. */
  askTheModuleManagerToShow(asked: ModuleManagerSectionAsked): void {
    this.moduleManagerSectionAsked.publish({ ...asked, ask_number: (this.moduleManagerSectionAsked.readLatest()?.ask_number ?? 0) + 1 });
  }

  /** Show the window as the view `target` names, alone. */
  showAsPoppedOutView(target: PoppedOutView): void {
    this.poppedOutView.publish(target);
  }

  /** Show the popped-out view's project tab and selection as it popped out with them, once its project is shown. */
  pinThePoppedOutView(): void {
    const poppedOutView = this.poppedOutView.readLatest();
    const pin = poppedOutView === null ? null : poppedOutViewPinOf(poppedOutView.pinned_to);
    if (pin === null) return;
    this.compTabAwaitedByTheOpeningProject = null;
    if (pin.comp_tab !== null) this.openCompTab(pin.comp_tab);
    this.selection.publish(pin.selection);
  }

  /**
   * Open views of `viewTypeAsked` on `on`, in each area of the layout that shows that type, each view named through `viewTypeTitles`;
   * where none shows it, the window switches to the layout Studio ships that does, or gives it an area beside the comp graph. An area of
   * another view that fills the window is put back in the layout.
   */
  openView(viewTypeAsked: string, on: ViewOpeningTarget, viewTypeTitles: StudioViewTypeTitles): ViewOpening {
    return this.stepToTheViewsShownAfter(() => this.openViewOf(viewTypeAsked, on, viewTypeTitles));
  }

  private openViewOf(viewTypeAsked: string, on: ViewOpeningTarget, viewTypeTitles: StudioViewTypeTitles): ViewOpening {
    if (this.poppedOutView.readLatest() !== null) return { kind: "not_opened", because: "A popped-out view's window shows that view alone. Open it from the project's studio window." };
    const viewTypeIdOf = (viewTypeId: string) => viewTypeTitles.viewTypeIdOf(viewTypeId);
    const viewTypeId = viewTypeIdOf(viewTypeAsked);
    const studioLayout = this.studioLayout.readLatest();
    if (studioLayout !== null && !layoutShowsTheViewType(studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden), viewTypeId, viewTypeIdOf)) {
      const shippedLayout = shippedStudioLayoutHomeOf(viewTypeId, viewTypeIdOf);
      if (shippedLayout !== null) this.layOutAsTheShippedLayout(shippedLayout.layout_id);
      else {
        const layoutWithAnArea = layoutWithAnAreaBesideTheCompGraph(studioLayout.layout, viewTypeId, viewTypeIdOf);
        if (layoutWithAnArea === null) return { kind: "not_opened", because: `No area shows ${viewTypeTitles.viewTitleOf(viewTypeId) ?? "that view"}. Choose it in an area's view menu, then open it again.` };
        this.changeTheLayout((before) => ({ ...before, layout: layoutWithAnArea, edges_hidden: NO_STUDIO_LAYOUT_EDGE_HIDDEN }));
      }
    }
    // An area that fills the window hides the one that is opened.
    const expandedAreaId = this.expandedAreaId.readLatest();
    const layoutShown = this.studioLayout.readLatest()?.layout;
    if (expandedAreaId !== null && layoutShown !== undefined && !areasOfTheLayout(layoutShown).some((area) => area.area_id === expandedAreaId && area.view_type_id !== null && viewTypeIdOf(area.view_type_id) === viewTypeId)) this.expandedAreaId.publish(null);
    const opening: ViewOpenedOnAsked = { on, opening_id: crypto.randomUUID() };
    this.viewsOpenedOn.publish({ ...this.viewsOpenedOn.readLatest(), [viewTypeId]: opening });
    return { kind: "opened" };
  }

  /** Show `reading`; a project in another folder brings its own layouts and starts with no tabs and nothing selected. */
  showOpenProject(reading: OpenProjectReading): void {
    const folderBefore = openProjectFolderOf(this.openProject.readLatest());
    const folderNow = openProjectFolderOf(reading);
    this.openProject.publish(reading);
    if (folderNow === folderBefore && this.studioLayout.readLatest() !== null) return;
    if (folderNow !== folderBefore) {
      this.globalClockShown.publish(false);
      this.nodeTypeSearchAsk.publish(null);
      this.openProjectFailuresRaised.clear();
      this.openProjectFailureRaised.publish(null);
    }
    this.selection.publish({ kind: "nothing" });
    this.publishCompTabs({ tabs: [], active_comp: null });
    this.closedCompTabs.publish([]);
    this.studioLayout.publish(folderNow === null ? null : this.layoutKept.readLayoutOf(folderNow));
    this.expandedAreaId.publish(null);
    this.publishTheViewHistory(null);
    if (folderNow !== null && this.compTabAwaitedByTheOpeningProject?.project_folder !== folderNow) {
      this.compTabAwaitedByTheOpeningProject = { project_folder: folderNow, comp: null };
    }
    this.openTheCompTabTheOpeningProjectAwaits();
    this.raiseTheOpenProjectsProjectActionFailure();
    const listedComps = this.listedComps.readLatest();
    if (listedComps.kind === "listed") this.raiseEachNewFailureOfTheOpenProjectsProjects(listedComps.comps);
  }

  /** Stop raising the open project's comp action failure shown now. */
  dismissTheOpenProjectActionFailure(): void {
    const failureShown = this.openProjectActionFailureRaised.readLatest();
    if (failureShown === null) return;
    this.projectActionFailuresDismissed.add(failureShown.action);
    this.openProjectActionFailureRaised.publish(null);
  }

  /** Open the tab of the first comp the runtime lists of the project New project just made in `projectFolder`, as that project opens, or now when it is already open. */
  openTheNewProjectsComp(projectFolder: string): void {
    this.compTabAwaitedByTheOpeningProject = { project_folder: projectFolder, comp: null };
    this.openTheCompTabTheOpeningProjectAwaits();
  }

  /** Show the comps `status` lists. A tab takes the name the runtime lists its comp under, and one whose comp the runtime no longer lists stays open on its last address. */
  showStatus(status: TatolabStatus): void {
    this.projectActionFailuresListed = status.project_action_failures;
    this.raiseTheOpenProjectsProjectActionFailure();
    const listedComps = listedCompsReadingOf(status);
    this.listedComps.publish(listedComps);
    if (listedComps.kind !== "listed") return;
    this.openTheCompTabTheOpeningProjectAwaits();
    this.openTheTabOfTheAwaitedCompAssetOnceListed(listedComps.comps);
    this.raiseEachNewFailureOfTheOpenProjectsProjects(listedComps.comps);
    const { tabs, active_comp } = this.openCompTabs.readLatest();
    const displayNameListedFor = (tab: CompTabAddress) => listedComps.comps.find((listing) => listing.comp === tab.comp)?.display_name ?? tab.display_name;
    if (tabs.every((tab) => displayNameListedFor(tab) === tab.display_name)) return;
    this.publishCompTabs({ tabs: tabs.map((tab) => ({ ...tab, display_name: displayNameListedFor(tab) })), active_comp });
  }

  /** Select `selection`; in a studio window, a comp, nodes or a wire of it or a row a node of it holds open the comp's tab, or show it where it is open. */
  select(selection: StudioSelection): void {
    this.selection.publish(selection);
    if (this.poppedOutView.readLatest() !== null || selection.kind === "nothing" || selection.kind === "project") return;
    if (this.openCompTabs.readLatest().active_comp !== selection.comp) this.openCompTabOfAListedComp(selection.comp);
  }

  /** Open `compTab`, or show it where it is already open. */
  openCompTab(compTab: CompTabAddress): void {
    this.compTabAwaitedByTheOpeningProject = null;
    const { tabs } = this.openCompTabs.readLatest();
    const isOpen = tabs.some((tab) => tab.comp === compTab.comp);
    const closedCompTabs = this.closedCompTabs.readLatest();
    if (closedCompTabs.some((tab) => tab.comp === compTab.comp)) this.closedCompTabs.publish(closedCompTabs.filter((tab) => tab.comp !== compTab.comp));
    this.publishCompTabs({ tabs: isOpen ? tabs : [...tabs, compTab], active_comp: compTab.comp });
  }

  /** Open the tab of `compId` as the runtime lists it, named by its project when that is the open project or one of its imports, or else by its folder; as asked from the tray. */
  openCompTabOfAListedComp(compId: string): void {
    const listedComps = this.listedComps.readLatest();
    const listedComp = listedComps.kind === "listed" ? listedComps.comps.find((listing) => listing.comp === compId) : undefined;
    const projectFolder = listedComp?.location?.project_directory ?? null;
    this.openCompTab({
      comp: compId,
      project_name: projectFolder === null ? "" : (this.projectNameOfTheFolder(projectFolder) ?? lastNameOfThePath(projectFolder)),
      display_name: listedComp?.display_name ?? compId,
    });
  }

  /** Show the tab open on `project`. */
  chooseCompTab(comp: string): void {
    this.publishCompTabs({ ...this.openCompTabs.readLatest(), active_comp: comp });
  }

  /** Close the tab open on `project`, which Reopen closed tab can open again; closing the shown one shows the tab after it, or before it when it was last. */
  closeCompTab(compId: string): void {
    const closedTab = this.openCompTabs.readLatest().tabs.find((tab) => tab.comp === compId);
    if (closedTab === undefined) return;
    this.closedCompTabs.publish([...this.closedCompTabs.readLatest(), closedTab]);
    this.takeTheCompTabAway(compId);
  }

  /** Ask, in the Project menu's dialog, for a new project's name. */
  askForANewCompName(): void {
    this.compDeletionRefusal.publish(null);
    this.compMenuQuestion.publish({ kind: "name_a_new_comp" });
  }

  /** Whether the studio window shows a dialog of its own over its project tabs: the Project menu's, the global clock, Save layout as preset's, Settings, the New project sheet, or the asset picker. */
  isADialogShownOverTheCompTabs(): boolean {
    return (
      this.compMenuQuestion.readLatest() !== null ||
      this.globalClockShown.readLatest() ||
      this.layoutPresetNameAsked.readLatest() ||
      this.settingsSection.readLatest() !== null ||
      this.newProjectSheetOpenedWith.readLatest() !== null ||
      this.projectAssetPickHeld.projectAssetPick.readLatest() !== null
    );
  }

  /** Ask, in the Comp menu's dialog, about the comp selected in the Outliner: its new name, or whether to delete it. */
  askAboutTheSelectedComp(asked: "rename_comp" | "delete_comp"): void {
    const selection = this.selection.readLatest();
    const displayName = selectedCompDisplayNameOf(selection, this.listedComps.readLatest(), this.openCompTabs.readLatest());
    if (selection.kind !== "comp" || displayName === null) return;
    this.compDeletionRefusal.publish(null);
    this.compMenuQuestion.publish({ kind: asked, comp: selection.comp, display_name: displayName });
  }

  /**
   * Ask the Comp graph showing the comp shown, while one is, to open its node type search, as Tab on its canvas does, each
   * view type named through `viewTypeTitles`; an area grown over the layout is put back first, so the search shows. Answers
   * the area whose Comp graph is asked, `null` while no area shows one or no project is shown.
   */
  askTheCompGraphToAddANode(viewTypeTitles: StudioViewTypeTitles): string | null {
    const activeCompTab = this.activeCompTab.readLatest();
    const studioLayout = this.studioLayout.readLatest();
    this.nodeMenuRefusal.publish(null);
    if (activeCompTab === null || studioLayout === null) return null;
    const viewTypeIdOf = (viewTypeId: string) => viewTypeTitles.viewTypeIdOf(viewTypeId);
    const compGraphViewTypeId = viewTypeIdOf(COMP_GRAPH_VIEW_TYPE_ID);
    const compGraphAreaIds = areasOfTheLayout(studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden))
      .filter((area) => area.view_type_id !== null && viewTypeIdOf(area.view_type_id) === compGraphViewTypeId)
      .map((area) => area.area_id);
    if (compGraphAreaIds.length === 0) return null;
    const expandedAreaId = this.expandedAreaId.readLatest();
    if (expandedAreaId !== null && !compGraphAreaIds.includes(expandedAreaId)) this.expandArea(expandedAreaId, false);
    this.nodeTypeSearchAsk.publish({ comp: activeCompTab.comp, ask: crypto.randomUUID() });
    return expandedAreaId !== null && compGraphAreaIds.includes(expandedAreaId) ? expandedAreaId : (compGraphAreaIds[0] ?? null);
  }

  /** Ask, in Project › Node's dialog, for the selected node's new name, or whether to delete it, while one node is selected. */
  askAboutTheSelectedNode(asked: "rename_node" | "delete_node"): void {
    const selection = this.selection.readLatest();
    this.nodeMenuRefusal.publish(null);
    if (selection.kind !== "node") return;
    const displayName = compDisplayNameOf(selection.comp, this.listedComps.readLatest(), this.openCompTabs.readLatest()) ?? selection.comp;
    this.nodeMenuQuestion.publish({ kind: asked, comp: selection.comp, display_name: displayName, node: selection.node, level: selection.level ?? [] });
  }

  /** Open again the tab closed last, which Reopen closed tab does. */
  reopenTheLastClosedCompTab(): void {
    const closedCompTabs = this.closedCompTabs.readLatest();
    const lastClosedTab = closedCompTabs.at(-1);
    if (lastClosedTab === undefined) return;
    this.closedCompTabs.publish(closedCompTabs.slice(0, -1));
    this.openCompTab(lastClosedTab);
  }

  /** Show the tab after the shown one, or before it, round from the last to the first. */
  showTheCompTabBeside(direction: "next" | "previous"): void {
    const { tabs, active_comp } = this.openCompTabs.readLatest();
    const shownIndex = tabs.findIndex((tab) => tab.comp === active_comp);
    const besideTab = tabs[(shownIndex + (direction === "next" ? 1 : -1) + tabs.length) % tabs.length];
    if (besideTab !== undefined && besideTab.comp !== active_comp) this.chooseCompTab(besideTab.comp);
  }

  /** Take away every tab of `project`, which was deleted, open or left to reopen. */
  forgetTheTabsOfADeletedComp(compId: string): void {
    const selection = this.selection.readLatest();
    if (selection.kind !== "nothing" && selection.kind !== "project" && selection.comp === compId) this.selection.publish({ kind: "nothing" });
    this.closedCompTabs.publish(this.closedCompTabs.readLatest().filter((tab) => tab.comp !== compId));
    this.takeTheCompTabAway(compId);
  }

  /** Open the tab of the project the runtime lists of `compAsset`, which New project just made, now or once it lists one. */
  openTheTabOfTheNewCompAsset(compAsset: string): void {
    this.compAssetAwaitedAsATab = compAsset;
    const listedComps = this.listedComps.readLatest();
    if (listedComps.kind === "listed") this.openTheTabOfTheAwaitedCompAssetOnceListed(listedComps.comps);
  }

  private openTheTabOfTheAwaitedCompAssetOnceListed(listedComps: readonly ListedComp[]): void {
    if (this.compAssetAwaitedAsATab === null) return;
    const newComp = listedComps.find((listing) => listing.location?.comp_asset === this.compAssetAwaitedAsATab);
    if (newComp === undefined) return;
    this.compAssetAwaitedAsATab = null;
    this.openCompTabOfAListedComp(newComp.comp);
  }

  private takeTheCompTabAway(compId: string): void {
    const { tabs, active_comp } = this.openCompTabs.readLatest();
    const closedIndex = tabs.findIndex((tab) => tab.comp === compId);
    if (closedIndex === -1) return;
    const tabsLeft = tabs.filter((tab) => tab.comp !== compId);
    const nextActive = active_comp !== compId ? active_comp : (tabsLeft[Math.min(closedIndex, tabsLeft.length - 1)]?.comp ?? null);
    this.publishCompTabs({ tabs: tabsLeft, active_comp: nextActive });
  }

  /** Reshape the layout as `shape`, keeping the views it shows where they fit, every edge shown. */
  shapeTheLayout(shape: StudioLayoutShape): void {
    this.stepToTheViewsShownAfter(() => {
      this.expandedAreaId.publish(null);
      this.changeTheLayout((studioLayout) => ({ ...studioLayout, layout: studioLayoutShapedAs(studioLayout.layout, shape), edges_hidden: NO_STUDIO_LAYOUT_EDGE_HIDDEN }));
    });
  }

  /** Hide the layout's area at `edge`, or show it again. */
  toggleTheLayoutsEdge(edge: StudioLayoutEdge): void {
    this.stepToTheViewsShownAfter(() => {
      this.expandedAreaId.publish(null);
      this.changeTheLayout((studioLayout) => ({ ...studioLayout, edges_hidden: { ...studioLayout.edges_hidden, [edge]: !studioLayout.edges_hidden[edge] } }));
    });
  }

  /** Lay the window out as the preset the person saved at `presetIndex`, every edge shown; false when there is none there. */
  applyTheSavedLayoutPreset(presetIndex: number): boolean {
    const preset = this.studioLayout.readLatest()?.presets_saved[presetIndex];
    if (preset === undefined) return false;
    this.stepToTheViewsShownAfter(() => {
      this.expandedAreaId.publish(null);
      this.changeTheLayout((studioLayout) => ({ ...studioLayout, layout: preset.layout, edges_hidden: NO_STUDIO_LAYOUT_EDGE_HIDDEN }));
    });
    return true;
  }

  /** Lay the window out as the layout Studio ships as `layoutId`, every edge shown. */
  applyTheShippedLayout(layoutId: StudioLayoutShipped["layout_id"]): void {
    this.stepToTheViewsShownAfter(() => this.layOutAsTheShippedLayout(layoutId));
  }

  private layOutAsTheShippedLayout(layoutId: StudioLayoutShipped["layout_id"]): void {
    const shippedLayout = STUDIO_LAYOUTS_SHIPPED.find((shipped) => shipped.layout_id === layoutId);
    if (shippedLayout === undefined) return;
    this.expandedAreaId.publish(null);
    this.changeTheLayout((studioLayout) => ({ ...studioLayout, layout: shippedLayout.layout, edges_hidden: NO_STUDIO_LAYOUT_EDGE_HIDDEN }));
  }

  /** Save the layout, as it shows, as a preset named `title`, after the ones saved before. */
  saveTheLayoutAsAPreset(title: string): void {
    this.changeTheLayout((studioLayout) => ({
      ...studioLayout,
      presets_saved: [...studioLayout.presets_saved, { title, layout: studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden) }],
    }));
  }

  /** Take away the preset saved at `presetIndex`, from every project's layout menu. */
  deleteTheSavedLayoutPreset(presetIndex: number): void {
    this.changeTheLayout((studioLayout) => ({ ...studioLayout, presets_saved: studioLayout.presets_saved.filter((_, index) => index !== presetIndex) }));
  }

  /** Halve area `areaId`, a new area beside it (`row`) or under it (`column`) showing a view the layout doesn't show yet. */
  splitArea(areaId: string, direction: StudioAreaSplitDirection): void {
    this.stepToTheViewsShownAfter(() => {
      this.expandedAreaId.publish(null);
      this.changeTheLayoutTree((tree) =>
        layoutWithAreaSplit(tree, areaId, direction, { kind: "area", area_id: unusedStudioAreaLayoutNodeId(tree, "area"), view_type_id: viewTypeForANewAreaOf(tree) }),
      );
    });
  }

  /** Trade the places of area `areaId` and its neighbor in the split that holds it. */
  swapAreaWithItsNeighbor(areaId: string): void {
    this.changeTheLayoutTree((tree) => layoutWithAreaSwappedWithItsNeighbor(tree, areaId));
  }

  /** Close area `areaId`, its room given to the parts beside it; the layout's only area stays. */
  closeArea(areaId: string): void {
    this.stepToTheViewsShownAfter(() => {
      if (this.expandedAreaId.readLatest() === areaId) this.expandedAreaId.publish(null);
      this.changeTheLayoutTree((tree) => layoutWithAreaClosed(tree, areaId) ?? tree);
    });
  }

  /** Mark area `areaId` as the one the person works in, as taking the keyboard or the pointer inside it does. */
  focusArea(areaId: string): void {
    if (this.focusedAreaId.readLatest() !== areaId) this.focusedAreaId.publish(areaId);
  }

  /** Grow area `areaId` of the layout to fill the window, or put the layout back. */
  expandArea(areaId: string, isExpanded: boolean): void {
    this.stepToTheViewsShownAfter(() => {
      if (isExpanded) this.expandedAreaId.publish(areaId);
      else if (this.expandedAreaId.readLatest() === areaId) this.expandedAreaId.publish(null);
    });
  }

  /** Show `viewTypeId` in area `areaId` of the layout. */
  showViewTypeInArea(areaId: string, viewTypeId: string): void {
    this.stepToTheViewsShownAfter(() => this.changeTheLayoutTree((tree) => layoutWithAreaShowing(tree, areaId, viewTypeId)));
  }

  /** Have area `areaId` of the layout show the node `nodeId` of the nodes of its `node` view's type. */
  showNodeInArea(areaId: string, nodeId: string): void {
    this.stepToTheViewsShownAfter(() => this.changeTheLayoutTree((tree) => layoutWithAreaShowingNode(tree, areaId, nodeId)));
  }

  /**
   * Show the views the window showed one step `direction` through its view history, as Back and Forward do: the layout's areas,
   * the edges hidden, the area grown to fill the window and what each view was opened on, the presets saved left as they are;
   * false when no step lies that way.
   */
  stepThroughTheViewHistory(direction: StudioViewHistoryDirection): boolean {
    const viewsShownNow = this.viewsShown();
    if (this.viewHistory === null || viewsShownNow === null) return false;
    const stepped = studioViewHistoryStepped(studioViewHistoryWithTheShownStepAs(this.viewHistory, viewsShownNow), direction);
    if (Option.isNone(stepped)) return false;
    const { layout, edges_hidden: edgesHidden, expanded_area_id: expandedAreaId, views_opened_on: viewsOpenedOn } = stepped.value.shown;
    this.changeTheLayout((studioLayout) => ({ ...studioLayout, layout, edges_hidden: edgesHidden }));
    this.expandedAreaId.publish(expandedAreaId);
    this.viewsOpenedOn.publish(viewsOpenedOn);
    this.publishTheViewHistory(stepped.value);
    return true;
  }

  /** What the window shows of the open project's views now; `null` in a window that shows no project's layout. */
  private viewsShown(): StudioViewsShown | null {
    const studioLayout = this.studioLayout.readLatest();
    if (studioLayout === null || this.poppedOutView.readLatest() !== null) return null;
    return { layout: studioLayout.layout, edges_hidden: studioLayout.edges_hidden, expanded_area_id: this.expandedAreaId.readLatest(), views_opened_on: this.viewsOpenedOn.readLatest() };
  }

  /** Run `change`, which opens or closes views, and keep what the window shows after it as the view history's newest step when it differs from before; what `change` gives back. */
  private stepToTheViewsShownAfter<Changed>(change: () => Changed): Changed {
    const viewsShownBefore = this.viewsShown();
    const changed = change();
    const viewsShownAfter = this.viewsShown();
    if (viewsShownBefore !== null && viewsShownAfter !== null) {
      const history = this.viewHistory === null ? studioViewHistoryStartingAt(viewsShownBefore) : studioViewHistoryWithTheShownStepAs(this.viewHistory, viewsShownBefore);
      this.publishTheViewHistory(studioViewHistoryWithAStepTo(history, viewsShownAfter));
    }
    return changed;
  }

  private publishTheViewHistory(history: StudioViewHistory<StudioViewsShown> | null): void {
    this.viewHistory = history;
    this.viewHistorySteps.publish(studioViewHistoryStepsOf(history));
  }

  /** Keep `settings` with area `areaId` of the layout. */
  keepAreaSettings(areaId: string, settings: JsonValue): void {
    this.changeTheLayoutTree((tree) => layoutWithAreaSettings(tree, areaId, settings));
  }

  /** Keep the sizes a drag left split `splitId` of the layout at. */
  keepSplitSizes(splitId: string, sizePercentByPartId: Readonly<Record<string, number>>): void {
    this.changeTheLayoutTree((tree) => studioLayoutWithShownSplitSizes(tree, splitId, sizePercentByPartId));
  }

  private raiseTheOpenProjectsProjectActionFailure(): void {
    const projectFolder = openProjectFolderOf(this.openProject.readLatest());
    const failureListed = this.projectActionFailuresListed.find((failure) => failure.project_directory === projectFolder) ?? null;
    const failureToShow = failureListed === null || this.projectActionFailuresDismissed.has(failureListed.action) ? null : failureListed;
    const failureShown = this.openProjectActionFailureRaised.readLatest();
    if (failureToShow?.action !== failureShown?.action) this.openProjectActionFailureRaised.publish(failureToShow);
  }

  private raiseEachNewFailureOfTheOpenProjectsProjects(listedComps: readonly ListedComp[]): void {
    const projectFolder = openProjectFolderOf(this.openProject.readLatest());
    const failures = projectFolder === null ? [] : projectFailuresOfTheProject(listedComps, projectFolder);
    const failureKey = (failure: OpenProjectFailure) => `${failure.comp}\n${failure.failed_because ?? ""}`;
    const failureKeysListed = new Set(failures.map(failureKey));
    for (const raisedKey of this.openProjectFailuresRaised) if (!failureKeysListed.has(raisedKey)) this.openProjectFailuresRaised.delete(raisedKey);
    const failuresNotRaisedYet = failures.filter((failure) => !this.openProjectFailuresRaised.has(failureKey(failure)));
    for (const failure of failuresNotRaisedYet) this.openProjectFailuresRaised.add(failureKey(failure));
    const failureShown = this.openProjectFailureRaised.readLatest();
    const failureToShow = failuresNotRaisedYet.at(-1) ?? (failureShown !== null && failureKeysListed.has(failureKey(failureShown)) ? failureShown : null);
    if (failureToShow !== failureShown) this.openProjectFailureRaised.publish(failureToShow);
  }

  private openTheCompTabTheOpeningProjectAwaits(): void {
    const awaited = this.compTabAwaitedByTheOpeningProject;
    if (awaited === null || openProjectFolderOf(this.openProject.readLatest()) !== awaited.project_folder) return;
    const listedComps = this.listedComps.readLatest();
    const listedCompsOfTheProject = listedComps.kind === "listed" ? listedComps.comps.filter((listing) => listing.location?.project_directory === awaited.project_folder) : [];
    const compId = awaited.comp ?? listedCompsOfTheProject[0]?.comp ?? null;
    if (compId === null) return;
    this.openCompTab({
      comp: compId,
      project_name: this.projectNameOfTheFolder(awaited.project_folder) ?? lastNameOfThePath(awaited.project_folder),
      display_name: listedCompsOfTheProject.find((listing) => listing.comp === compId)?.display_name ?? compId,
    });
  }

  private projectNameOfTheFolder(projectFolder: string): string | null {
    const reading = this.openProject.readLatest();
    if (reading.kind !== "read") return null;
    if (reading.open_project.project.folder === projectFolder) return reading.open_project.project.name;
    for (const importedProject of reading.open_project.imports) {
      if (importedProject.source.kind === "folder" && importedProject.source.project.folder === projectFolder) return importedProject.name;
    }
    return null;
  }

  private publishCompTabs(openCompTabs: OpenCompTabs): void {
    this.openCompTabs.publish(openCompTabs);
    this.activeCompTab.publish(openCompTabs.tabs.find((tab) => tab.comp === openCompTabs.active_comp) ?? null);
  }

  /**
   * Keep each area of the open project's layout, and of each preset, under the id its view goes by in the window, read through
   * `viewTypeIdOf` once the project's views are listed, so an area saved under the node type the runtime listed its view as before
   * keeps showing that view whatever the runtime lists it as after; the steps of the view history are kept the same way.
   */
  keepEachAreaUnderTheIdOfItsView(viewTypeIdOf: (viewTypeId: string) => string): void {
    if (this.viewHistory !== null) {
      this.viewHistory = studioViewHistoryEachStepAs(this.viewHistory, (viewsShown) => ({ ...viewsShown, layout: layoutWithEachAreaUnderTheIdOfItsView(viewsShown.layout, viewTypeIdOf) }));
    }
    const studioLayout = this.studioLayout.readLatest();
    if (studioLayout === null) return;
    const layout = layoutWithEachAreaUnderTheIdOfItsView(studioLayout.layout, viewTypeIdOf);
    const presetsSaved = studioLayout.presets_saved.map((preset) => {
      const presetLayout = layoutWithEachAreaUnderTheIdOfItsView(preset.layout, viewTypeIdOf);
      return presetLayout === preset.layout ? preset : { ...preset, layout: presetLayout };
    });
    if (layout === studioLayout.layout && presetsSaved.every((preset, presetIndex) => preset === studioLayout.presets_saved[presetIndex])) return;
    this.changeTheLayout(() => ({ ...studioLayout, layout, presets_saved: presetsSaved }));
  }

  private changeTheLayoutTree(change: (tree: StudioAreaLayoutNode) => StudioAreaLayoutNode): void {
    this.changeTheLayout((studioLayout) => ({ ...studioLayout, layout: change(studioLayout.layout) }));
  }

  private changeTheLayout(change: (studioLayout: StudioLayoutOfAFolder) => StudioLayoutOfAFolder): void {
    const studioLayout = this.studioLayout.readLatest();
    const folder = openProjectFolderOf(this.openProject.readLatest());
    if (studioLayout === null || folder === null) return;
    const changedLayout = change(studioLayout);
    this.studioLayout.publish(changedLayout);
    this.layoutKept.keepLayoutOf(folder, changedLayout);
  }
}
