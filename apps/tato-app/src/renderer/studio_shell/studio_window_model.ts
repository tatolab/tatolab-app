// What the studio window holds between renders: the open project and the runtime's streams it
// serves its views, the selection, the open stream tabs, the open project's layout, and the views it
// showed, which Back and Forward step through.

import { Option } from "effect";
import type { FailedProjectStreamAction, ListedStream, NewProjectDefaults, OpenProjectReading, PoppedOutView, ProjectArchiveChosenToImport, TatolabStatus } from "../../shared/tatolab_backend_contract";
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
import type { JsonValue, ListedStreamsReading, StopWatching, StreamTabAddress, StudioSelection, ViewOpenedOnAsked, ViewOpening, ViewOpeningTarget } from "../view_host/studio_view_contract";
import { areasOfTheLayout, layoutShowsTheViewType, layoutWithAreaClosed, layoutWithEachAreaUnderTheIdOfItsView, layoutWithAreaSettings, layoutWithAreaShowing, layoutWithAreaShowingNode, layoutWithAreaSplit, layoutWithAreaSwappedWithItsNeighbour, unusedStudioAreaLayoutNodeId, type StudioAreaLayoutNode, type StudioAreaSplitDirection } from "./studio_area_layout";
import { shippedStudioLayoutHomeOf, STREAM_GRAPH_VIEW_TYPE_ID, STUDIO_LAYOUTS_SHIPPED, type StudioLayoutKeptInStorage, type StudioLayoutOfAFolder, type StudioLayoutShipped } from "./studio_layout";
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

/** The open project's time as the runtime lists its streams in `status`, held or not, or why it can be neither now. */
export function projectTimeHoldReadingOf(status: TatolabStatus, openProject: OpenProjectReading): ProjectTimeHold {
  const projectFolder = openProjectFolderOf(openProject);
  if (projectFolder === null) return { kind: "cannot_hold", because: NO_PROJECT_OPEN_REASON };
  const listedStreamsReading = listedStreamsReadingOf(status);
  if (listedStreamsReading.kind !== "listed") return { kind: "cannot_hold", because: listedStreamsReading.because };
  return projectTimeHoldOf(projectAsListed(listedStreamsReading.streams, projectFolder).time_held);
}

/** The streams the runtime lists in `status`, or why it lists none now: a runtime of another age that refuses the listing is named by its notice's title, not by each refusal. */
export function listedStreamsReadingOf(status: TatolabStatus): ListedStreamsReading {
  const runtimeStatus = presentRuntimeStatus(status);
  if (runtimeStatus.runtimeState === "running" && status.streams !== null) return { kind: "listed", streams: status.streams };
  const runtimeOfAnotherAge = runtimeOfAnotherAgeShownFor(status);
  if (runtimeOfAnotherAge !== null) return { kind: "not_listed", because: presentRuntimeOfAnotherAge(runtimeOfAnotherAge).title };
  if (runtimeStatus.runtimeState === "running" && status.streams_not_listed_because !== null) return { kind: "listing_failed", because: status.streams_not_listed_because };
  return { kind: "not_listed", because: runtimeStatus.banner?.title ?? runtimeStatus.shortLabel };
}

/** A stream of the open project the runtime lists failed, and why in its own words; `null` when it gives no reason. */
export interface OpenProjectStreamFailure {
  stream: string;
  display_name: string;
  failed_because: string | null;
}

/** The display name of the stream `selection` holds, as the runtime lists it, or as its tab names it before a listing; `null` while it holds no stream, or one the runtime no longer lists. */
export function selectedStreamDisplayNameOf(selection: StudioSelection, listedStreams: ListedStreamsReading, openStreamTabs: OpenStreamTabs): string | null {
  return selection.kind === "stream" ? streamDisplayNameOf(selection.stream, listedStreams, openStreamTabs) : null;
}

/** The display name of the stream `stream` as the runtime lists it, `null` when it lists no such stream; while it lists none, as its tab shows it, or its id. */
export function streamDisplayNameOf(stream: string, listedStreams: ListedStreamsReading, openStreamTabs: OpenStreamTabs): string | null {
  if (listedStreams.kind === "listed") return listedStreams.streams.find((listed) => listed.stream === stream)?.display_name ?? null;
  return openStreamTabs.tabs.find((tab) => tab.stream === stream)?.display_name ?? stream;
}

/** The failures `listedStreams` lists for streams of the project in `projectFolder`, each in the runtime's words. */
export function streamFailuresOfTheProject(listedStreams: readonly ListedStream[], projectFolder: string): OpenProjectStreamFailure[] {
  return listedStreams
    .filter((listing) => listing.location?.project_directory === projectFolder && listing.state === "failed")
    .map((listing) => ({ stream: listing.stream, display_name: listing.display_name, failed_because: listing.failed_because }));
}

/** The open stream tabs, in the strip's order, and the one shown. */
export interface OpenStreamTabs {
  tabs: StreamTabAddress[];
  active_stream: string | null;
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

/** What the Stream menu asks the person while its dialog shows: a new stream's name, the shown stream's new name, or whether to delete it. */
export type StreamMenuQuestion = { kind: "name_a_new_stream" } | { kind: "rename_stream"; stream: string; display_name: string } | { kind: "delete_stream"; stream: string; display_name: string };

/** What Project › Node asks the person while its dialog shows: the selected node's new name, or whether to delete it; the node by its name at `level`, the path of subgraph node ids it sits in, in the stream `display_name` names. */
export type NodeMenuQuestion = { kind: "rename_node" | "delete_node"; stream: string; display_name: string; node: string; level: readonly string[] };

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
  readonly listedStreams = new WatchedStudioValue<ListedStreamsReading>({ kind: "not_listed", because: "" });
  readonly selection = new WatchedStudioValue<StudioSelection>({ kind: "nothing" });
  readonly openStreamTabs = new WatchedStudioValue<OpenStreamTabs>({ tabs: [], active_stream: null });
  readonly activeStreamTab = new WatchedStudioValue<StreamTabAddress | null>(null);
  /** What the Stream menu's dialog asks while it shows; `null` while none does. */
  readonly streamMenuQuestion = new WatchedStudioValue<StreamMenuQuestion | null>(null);
  /** What Project › Node's dialog asks while it shows; `null` while none does. */
  readonly nodeMenuQuestion = new WatchedStudioValue<NodeMenuQuestion | null>(null);
  /** The latest ask, from Project › Node › Add node…, that the Stream graph showing the stream open its node type search; `null` until one is asked, and again when another project opens. */
  readonly nodeTypeSearchAsk = new WatchedStudioValue<NodeTypeSearchAsk | null>(null);
  /** Why the last node Project › Node was asked to rename or delete was not, in the runtime's words, until it is dismissed or another is asked for. */
  readonly nodeMenuRefusal = new WatchedStudioValue<string | null>(null);
  /** Why the last stream the person asked to delete was not, in the runtime's words, until it is dismissed or another is asked for. */
  readonly streamDeletionRefusal = new WatchedStudioValue<string | null>(null);
  /** The tabs closed in this window, the last closed last, which Reopen closed tab opens again. */
  readonly closedStreamTabs = new WatchedStudioValue<readonly StreamTabAddress[]>([]);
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
  /** The open project's stream whose failure the window raises over the studio, until it is dismissed, the stream leaves `failed`, or another project opens. */
  readonly openProjectStreamFailureRaised = new WatchedStudioValue<OpenProjectStreamFailure | null>(null);
  /** The open project's latest stream action, when the runtime ended it `failed`, until it is dismissed, another action of the project begins, or another project opens. */
  readonly openProjectStreamActionFailureRaised = new WatchedStudioValue<FailedProjectStreamAction | null>(null);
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

  /** The tab a project opens on once it is open and the runtime lists the stream: the stream New project just made, or with `stream` `null` the first the runtime lists from the folder; cleared when any tab is opened. */
  private streamTabAwaitedByTheOpeningProject: { project_folder: string; stream: string | null } | null = null;

  /** The stream asset of a stream New stream just made, whose tab opens once the runtime lists a stream of it; `null` while none is awaited. */
  private streamAssetAwaitedAsATab: string | null = null;

  /** Each failure of the open project's streams already raised, as its stream id and its words, so the window raises a failure once until the stream leaves `failed`. */
  private readonly openProjectStreamFailuresRaised = new Set<string>();

  /** Each project whose latest stream action failed, as the last status listed them. */
  private projectStreamActionFailuresListed: readonly FailedProjectStreamAction[] = [];

  /** Each failed stream action, by its id, whose failure the person dismissed. */
  private readonly projectStreamActionFailuresDismissed = new Set<string>();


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
      listedStreams: this.listedStreams,
      selection: this.selection,
      select: (selection) => this.select(selection),
      activeStreamTab: this.activeStreamTab,
      openStreamTab: (streamTab) => this.openStreamTab(streamTab),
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

  /** Show the popped-out view's stream tab and selection as it popped out with them, once its project is shown. */
  pinThePoppedOutView(): void {
    const poppedOutView = this.poppedOutView.readLatest();
    const pin = poppedOutView === null ? null : poppedOutViewPinOf(poppedOutView.pinned_to);
    if (pin === null) return;
    this.streamTabAwaitedByTheOpeningProject = null;
    if (pin.stream_tab !== null) this.openStreamTab(pin.stream_tab);
    this.selection.publish(pin.selection);
  }

  /**
   * Open views of `viewTypeAsked` on `on`, in each area of the layout that shows that type, each view named through `viewTypeTitles`;
   * where none shows it, the window switches to the layout Studio ships that does.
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
      if (shippedLayout === null) return { kind: "not_opened", because: `No area shows ${viewTypeTitles.viewTitleOf(viewTypeId) ?? "that view"}. Choose it in an area's view menu, then open it again.` };
      this.layOutAsTheShippedLayout(shippedLayout.layout_id);
    }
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
      this.openProjectStreamFailuresRaised.clear();
      this.openProjectStreamFailureRaised.publish(null);
    }
    this.selection.publish({ kind: "nothing" });
    this.publishStreamTabs({ tabs: [], active_stream: null });
    this.closedStreamTabs.publish([]);
    this.studioLayout.publish(folderNow === null ? null : this.layoutKept.readLayoutOf(folderNow));
    this.expandedAreaId.publish(null);
    this.publishTheViewHistory(null);
    if (folderNow !== null && this.streamTabAwaitedByTheOpeningProject?.project_folder !== folderNow) {
      this.streamTabAwaitedByTheOpeningProject = { project_folder: folderNow, stream: null };
    }
    this.openTheStreamTabTheOpeningProjectAwaits();
    this.raiseTheOpenProjectsStreamActionFailure();
    const listedStreams = this.listedStreams.readLatest();
    if (listedStreams.kind === "listed") this.raiseEachNewFailureOfTheOpenProjectsStreams(listedStreams.streams);
  }

  /** Stop raising the open project's stream action failure shown now. */
  dismissTheOpenProjectStreamActionFailure(): void {
    const failureShown = this.openProjectStreamActionFailureRaised.readLatest();
    if (failureShown === null) return;
    this.projectStreamActionFailuresDismissed.add(failureShown.action);
    this.openProjectStreamActionFailureRaised.publish(null);
  }

  /** Open the tab of `stream`, the stream of the project New project just made in `projectFolder`, as that project opens, or now when it is already open. */
  openTheNewProjectsStream(projectFolder: string, stream: string): void {
    this.streamTabAwaitedByTheOpeningProject = { project_folder: projectFolder, stream };
    this.openTheStreamTabTheOpeningProjectAwaits();
  }

  /** Show the streams `status` lists. A tab takes the name the runtime lists its stream under, and one whose stream the runtime no longer lists stays open on its last address. */
  showStatus(status: TatolabStatus): void {
    this.projectStreamActionFailuresListed = status.project_stream_action_failures;
    this.raiseTheOpenProjectsStreamActionFailure();
    const listedStreams = listedStreamsReadingOf(status);
    this.listedStreams.publish(listedStreams);
    if (listedStreams.kind !== "listed") return;
    this.openTheStreamTabTheOpeningProjectAwaits();
    this.openTheTabOfTheAwaitedStreamAssetOnceListed(listedStreams.streams);
    this.raiseEachNewFailureOfTheOpenProjectsStreams(listedStreams.streams);
    const { tabs, active_stream } = this.openStreamTabs.readLatest();
    const displayNameListedFor = (tab: StreamTabAddress) => listedStreams.streams.find((listing) => listing.stream === tab.stream)?.display_name ?? tab.display_name;
    if (tabs.every((tab) => displayNameListedFor(tab) === tab.display_name)) return;
    this.publishStreamTabs({ tabs: tabs.map((tab) => ({ ...tab, display_name: displayNameListedFor(tab) })), active_stream });
  }

  /** Select `selection`; in a studio window, a stream or nodes of it open the stream's tab, or show it where it is open. */
  select(selection: StudioSelection): void {
    this.selection.publish(selection);
    if (this.poppedOutView.readLatest() !== null || (selection.kind !== "stream" && selection.kind !== "node" && selection.kind !== "nodes")) return;
    if (this.openStreamTabs.readLatest().active_stream !== selection.stream) this.openStreamTabOfAListedStream(selection.stream);
  }

  /** Open `streamTab`, or show it where it is already open. */
  openStreamTab(streamTab: StreamTabAddress): void {
    this.streamTabAwaitedByTheOpeningProject = null;
    const { tabs } = this.openStreamTabs.readLatest();
    const isOpen = tabs.some((tab) => tab.stream === streamTab.stream);
    const closedStreamTabs = this.closedStreamTabs.readLatest();
    if (closedStreamTabs.some((tab) => tab.stream === streamTab.stream)) this.closedStreamTabs.publish(closedStreamTabs.filter((tab) => tab.stream !== streamTab.stream));
    this.publishStreamTabs({ tabs: isOpen ? tabs : [...tabs, streamTab], active_stream: streamTab.stream });
  }

  /** Open the tab of `streamId` as the runtime lists it, named by its project when that is the open project or one of its imports, or else by its folder; as asked from the tray. */
  openStreamTabOfAListedStream(streamId: string): void {
    const listedStreams = this.listedStreams.readLatest();
    const listedStream = listedStreams.kind === "listed" ? listedStreams.streams.find((stream) => stream.stream === streamId) : undefined;
    const projectFolder = listedStream?.location?.project_directory ?? null;
    this.openStreamTab({
      stream: streamId,
      project_name: projectFolder === null ? "" : (this.projectNameOfTheFolder(projectFolder) ?? projectFolder.split(/[\\/]/).filter((pathPart) => pathPart !== "").at(-1) ?? projectFolder),
      display_name: listedStream?.display_name ?? streamId,
    });
  }

  /** Show the tab open on `stream`. */
  chooseStreamTab(stream: string): void {
    this.publishStreamTabs({ ...this.openStreamTabs.readLatest(), active_stream: stream });
  }

  /** Close the tab open on `stream`, which Reopen closed tab can open again; closing the shown one shows the tab after it, or before it when it was last. */
  closeStreamTab(stream: string): void {
    const closedTab = this.openStreamTabs.readLatest().tabs.find((tab) => tab.stream === stream);
    if (closedTab === undefined) return;
    this.closedStreamTabs.publish([...this.closedStreamTabs.readLatest(), closedTab]);
    this.takeTheStreamTabAway(stream);
  }

  /** Ask, in the Stream menu's dialog, for a new stream's name. */
  askForANewStreamName(): void {
    this.streamDeletionRefusal.publish(null);
    this.streamMenuQuestion.publish({ kind: "name_a_new_stream" });
  }

  /** Whether the studio window shows a dialog of its own over its stream tabs: the Stream menu's, the global clock, Save layout as preset's, Settings, the New project sheet, or the asset picker. */
  isADialogShownOverTheStreamTabs(): boolean {
    return (
      this.streamMenuQuestion.readLatest() !== null ||
      this.globalClockShown.readLatest() ||
      this.layoutPresetNameAsked.readLatest() ||
      this.settingsSection.readLatest() !== null ||
      this.newProjectSheetOpenedWith.readLatest() !== null ||
      this.projectAssetPickHeld.projectAssetPick.readLatest() !== null
    );
  }

  /** Ask, in the Stream menu's dialog, about the stream selected in the Outliner: its new name, or whether to delete it. */
  askAboutTheSelectedStream(asked: "rename_stream" | "delete_stream"): void {
    const selection = this.selection.readLatest();
    const displayName = selectedStreamDisplayNameOf(selection, this.listedStreams.readLatest(), this.openStreamTabs.readLatest());
    if (selection.kind !== "stream" || displayName === null) return;
    this.streamDeletionRefusal.publish(null);
    this.streamMenuQuestion.publish({ kind: asked, stream: selection.stream, display_name: displayName });
  }

  /**
   * Ask the Stream graph showing the stream shown, while one is, to open its node type search, as Tab on its canvas does, each
   * view type named through `viewTypeTitles`; an area grown over the layout is put back first, so the search shows. Answers
   * the area whose Stream graph is asked, `null` while no area shows one or no stream is shown.
   */
  askTheStreamGraphToAddANode(viewTypeTitles: StudioViewTypeTitles): string | null {
    const activeStreamTab = this.activeStreamTab.readLatest();
    const studioLayout = this.studioLayout.readLatest();
    this.nodeMenuRefusal.publish(null);
    if (activeStreamTab === null || studioLayout === null) return null;
    const viewTypeIdOf = (viewTypeId: string) => viewTypeTitles.viewTypeIdOf(viewTypeId);
    const streamGraphViewTypeId = viewTypeIdOf(STREAM_GRAPH_VIEW_TYPE_ID);
    const streamGraphAreaIds = areasOfTheLayout(studioLayoutWithEdgesHidden(studioLayout.layout, studioLayout.edges_hidden))
      .filter((area) => area.view_type_id !== null && viewTypeIdOf(area.view_type_id) === streamGraphViewTypeId)
      .map((area) => area.area_id);
    if (streamGraphAreaIds.length === 0) return null;
    const expandedAreaId = this.expandedAreaId.readLatest();
    if (expandedAreaId !== null && !streamGraphAreaIds.includes(expandedAreaId)) this.expandArea(expandedAreaId, false);
    this.nodeTypeSearchAsk.publish({ stream: activeStreamTab.stream, ask: crypto.randomUUID() });
    return expandedAreaId !== null && streamGraphAreaIds.includes(expandedAreaId) ? expandedAreaId : (streamGraphAreaIds[0] ?? null);
  }

  /** Ask, in Project › Node's dialog, for the selected node's new name, or whether to delete it, while one node is selected. */
  askAboutTheSelectedNode(asked: "rename_node" | "delete_node"): void {
    const selection = this.selection.readLatest();
    this.nodeMenuRefusal.publish(null);
    if (selection.kind !== "node") return;
    const displayName = streamDisplayNameOf(selection.stream, this.listedStreams.readLatest(), this.openStreamTabs.readLatest()) ?? selection.stream;
    this.nodeMenuQuestion.publish({ kind: asked, stream: selection.stream, display_name: displayName, node: selection.node, level: selection.level ?? [] });
  }

  /** Open again the tab closed last, which Reopen closed tab does. */
  reopenTheLastClosedStreamTab(): void {
    const closedStreamTabs = this.closedStreamTabs.readLatest();
    const lastClosedTab = closedStreamTabs.at(-1);
    if (lastClosedTab === undefined) return;
    this.closedStreamTabs.publish(closedStreamTabs.slice(0, -1));
    this.openStreamTab(lastClosedTab);
  }

  /** Show the tab after the shown one, or before it, round from the last to the first. */
  showTheStreamTabBeside(direction: "next" | "previous"): void {
    const { tabs, active_stream } = this.openStreamTabs.readLatest();
    const shownIndex = tabs.findIndex((tab) => tab.stream === active_stream);
    const besideTab = tabs[(shownIndex + (direction === "next" ? 1 : -1) + tabs.length) % tabs.length];
    if (besideTab !== undefined && besideTab.stream !== active_stream) this.chooseStreamTab(besideTab.stream);
  }

  /** Take away every tab of `stream`, which was deleted, open or left to reopen. */
  forgetTheTabsOfADeletedStream(stream: string): void {
    const selection = this.selection.readLatest();
    if ((selection.kind === "stream" || selection.kind === "node" || selection.kind === "nodes") && selection.stream === stream) this.selection.publish({ kind: "nothing" });
    this.closedStreamTabs.publish(this.closedStreamTabs.readLatest().filter((tab) => tab.stream !== stream));
    this.takeTheStreamTabAway(stream);
  }

  /** Open the tab of the stream the runtime lists of `streamAsset`, which New stream just made, now or once it lists one. */
  openTheTabOfTheNewStreamAsset(streamAsset: string): void {
    this.streamAssetAwaitedAsATab = streamAsset;
    const listedStreams = this.listedStreams.readLatest();
    if (listedStreams.kind === "listed") this.openTheTabOfTheAwaitedStreamAssetOnceListed(listedStreams.streams);
  }

  private openTheTabOfTheAwaitedStreamAssetOnceListed(listedStreams: readonly ListedStream[]): void {
    if (this.streamAssetAwaitedAsATab === null) return;
    const newStream = listedStreams.find((listing) => listing.location?.stream_asset === this.streamAssetAwaitedAsATab);
    if (newStream === undefined) return;
    this.streamAssetAwaitedAsATab = null;
    this.openStreamTabOfAListedStream(newStream.stream);
  }

  private takeTheStreamTabAway(stream: string): void {
    const { tabs, active_stream } = this.openStreamTabs.readLatest();
    const closedIndex = tabs.findIndex((tab) => tab.stream === stream);
    if (closedIndex === -1) return;
    const tabsLeft = tabs.filter((tab) => tab.stream !== stream);
    const nextActive = active_stream !== stream ? active_stream : (tabsLeft[Math.min(closedIndex, tabsLeft.length - 1)]?.stream ?? null);
    this.publishStreamTabs({ tabs: tabsLeft, active_stream: nextActive });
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

  /** Trade the places of area `areaId` and its neighbour in the split that holds it. */
  swapAreaWithItsNeighbour(areaId: string): void {
    this.changeTheLayoutTree((tree) => layoutWithAreaSwappedWithItsNeighbour(tree, areaId));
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

  private raiseTheOpenProjectsStreamActionFailure(): void {
    const projectFolder = openProjectFolderOf(this.openProject.readLatest());
    const failureListed = this.projectStreamActionFailuresListed.find((failure) => failure.project_directory === projectFolder) ?? null;
    const failureToShow = failureListed === null || this.projectStreamActionFailuresDismissed.has(failureListed.action) ? null : failureListed;
    const failureShown = this.openProjectStreamActionFailureRaised.readLatest();
    if (failureToShow?.action !== failureShown?.action) this.openProjectStreamActionFailureRaised.publish(failureToShow);
  }

  private raiseEachNewFailureOfTheOpenProjectsStreams(listedStreams: readonly ListedStream[]): void {
    const projectFolder = openProjectFolderOf(this.openProject.readLatest());
    const failures = projectFolder === null ? [] : streamFailuresOfTheProject(listedStreams, projectFolder);
    const failureKey = (failure: OpenProjectStreamFailure) => `${failure.stream}\n${failure.failed_because ?? ""}`;
    const failureKeysListed = new Set(failures.map(failureKey));
    for (const raisedKey of this.openProjectStreamFailuresRaised) if (!failureKeysListed.has(raisedKey)) this.openProjectStreamFailuresRaised.delete(raisedKey);
    const failuresNotRaisedYet = failures.filter((failure) => !this.openProjectStreamFailuresRaised.has(failureKey(failure)));
    for (const failure of failuresNotRaisedYet) this.openProjectStreamFailuresRaised.add(failureKey(failure));
    const failureShown = this.openProjectStreamFailureRaised.readLatest();
    const failureToShow = failuresNotRaisedYet.at(-1) ?? (failureShown !== null && failureKeysListed.has(failureKey(failureShown)) ? failureShown : null);
    if (failureToShow !== failureShown) this.openProjectStreamFailureRaised.publish(failureToShow);
  }

  private openTheStreamTabTheOpeningProjectAwaits(): void {
    const awaited = this.streamTabAwaitedByTheOpeningProject;
    if (awaited === null || openProjectFolderOf(this.openProject.readLatest()) !== awaited.project_folder) return;
    const listedStreams = this.listedStreams.readLatest();
    const listedStreamsOfTheProject = listedStreams.kind === "listed" ? listedStreams.streams.filter((listing) => listing.location?.project_directory === awaited.project_folder) : [];
    const stream = awaited.stream ?? listedStreamsOfTheProject[0]?.stream ?? null;
    if (stream === null) return;
    this.openStreamTab({
      stream,
      project_name: this.projectNameOfTheFolder(awaited.project_folder) ?? awaited.project_folder.split(/[\\/]/).filter((pathPart) => pathPart !== "").at(-1) ?? awaited.project_folder,
      display_name: listedStreamsOfTheProject.find((listing) => listing.stream === stream)?.display_name ?? stream,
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

  private publishStreamTabs(openStreamTabs: OpenStreamTabs): void {
    this.openStreamTabs.publish(openStreamTabs);
    this.activeStreamTab.publish(openStreamTabs.tabs.find((tab) => tab.stream === openStreamTabs.active_stream) ?? null);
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
