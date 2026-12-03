import type { TatolabViewManifest } from "@tatolab/tato-app-view-sdk";
import { readTatolabViewManifest } from "@tatolab/tato-app-view-sdk/studio_host";
import type { ReactNode } from "react";
import type { ListedStudioView, StudioViewOpening } from "../../shared/tatolab_backend_contract";
import type { StudioAreaHeaderMenuIcon } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import type { JsonValue, StopWatching, StudioAreaExpansion, StudioViewHostServices, StudioViewTypeSource, ViewHeaderRow } from "./studio_view_contract";
import { WatchedStudioValue } from "./watched_studio_value";

/** What an area hands the view type it draws: the settings it saved, keeping the next ones, and where a frame's own header row lies. */
export interface StudioAreaOfTheView {
  /** The area's id in the layout; `null` where the view shows outside one, as a popped-out view does. */
  area_id: string | null;
  saved_settings: JsonValue | undefined;
  rememberSettings(nextSettings: JsonValue): void;
  header_row: WatchedStudioValue<ViewHeaderRow>;
  expansion: StudioAreaExpansion;
  node_shown: StudioAreaNodeShown;
}

/** Which node of its type a `node` view's area shows, and the choice of another; an area that keeps no choice shows the first. */
export interface StudioAreaNodeShown {
  /** The id of the node the area keeps showing; `null` to show the first of its type. */
  node_id: string | null;
  /** Keep showing the node `nodeId`; absent where the view shows outside a layout, which keeps no choice. */
  show?(nodeId: string): void;
}

/** What an area that keeps no choice of node shows: the first of the view's type. */
export const THE_FIRST_NODE_SHOWN: StudioAreaNodeShown = { node_id: null };

/** What the window calls a view an area saved that this build does not hold and the open project does not bring, which it never names by its id. */
export const A_VIEW_NOT_FOUND_TITLE = "View not found";

/**
 * How a layout names the view in the folder `viewFolder` of the `views/` of the project whose UUID is `project` before it knows the
 * view's type: the registry finds the listed view it names, whatever type the runtime lists it as.
 */
export function projectViewIdOf(project: string, viewFolder: string): string {
  return `${project}:${viewFolder}`;
}

/** What a view type declares to the views that list it: what it is for, where it shows, and the ports it reads and writes. */
export type StudioViewTypeDeclared = Pick<TatolabViewManifest, "description" | "placement" | "inputs" | "outputs">;

/** A view type as the registry holds it: what the view-type menu lists, and how an area draws it. */
export interface RegisteredStudioViewType {
  view_type_id: string;
  title: string;
  icon: StudioAreaHeaderMenuIcon;
  brought_by: StudioViewTypeSource;
  /** What the view type declares: a view's own, as its manifest declares it. */
  declared: StudioViewTypeDeclared;
  /** The view's frame across `area`, on the settings the area saved. */
  renderInAnArea(area: StudioAreaOfTheView, hostServices: StudioViewHostServices): ReactNode;
  /** What the view offers at the top of its area's menu, such as which node a node view shows, ending in a separator; absent when it offers nothing. The area's header holds only its name tab. */
  renderItemsInTheAreaMenu?(area: StudioAreaOfTheView, hostServices: StudioViewHostServices): ReactNode;
}

/** The views the open project and its imports bring, as the backend lists them, or why it lists none. */
export type ProjectStudioViewsReading =
  | { kind: "none_open" }
  | { kind: "listed"; studio_views: ListedStudioView[] }
  | { kind: "not_listed"; because: string };

/** A view that does not open, named as its manifest titles it and by who brought it, and why, in words naming its manifest's field or the runtime's. */
export interface StudioViewNotOpened {
  view_type_id: string;
  /** Its manifest's `title`, or its view type id when the manifest names none. */
  title: string;
  brought_by: StudioViewTypeSource;
  because: string;
}

/** The `title` the manifest `manifestJson` names, or `fallbackTitle` when it names none. */
export function titleTheManifestNames(manifestJson: JsonValue | null, fallbackTitle: string): string {
  if (typeof manifestJson !== "object" || manifestJson === null || Array.isArray(manifestJson)) return fallbackTitle;
  const title = manifestJson["title"];
  return typeof title === "string" && title !== "" ? title : fallbackTitle;
}

/** A listed view's manifest read through the view SDK's schema, or why the view does not open, in the runtime's words or the schema's. */
export function manifestOfAListedView(listed: Pick<ListedStudioView, "manifest_json"> & StudioViewOpening): { kind: "opens"; manifest: TatolabViewManifest } | { kind: "not_opened"; because: string } {
  if (!listed.opens) return { kind: "not_opened", because: listed.not_opened_because };
  const manifestReading = readTatolabViewManifest(listed.manifest_json);
  return manifestReading.kind === "read" ? { kind: "opens", manifest: manifestReading.manifest } : { kind: "not_opened", because: manifestReading.because };
}

/** Makes the view type a listed view's manifest declares, brought by the project its `project_name` names: the open project or the import whose `views/` holds it. */
export type ProjectStudioViewTypeMaker = (listed: ListedStudioView, manifest: TatolabViewManifest) => RegisteredStudioViewType;

interface ProjectStudioViewTypesRead {
  readFrom: ProjectStudioViewsReading;
  viewTypes: RegisteredStudioViewType[];
  notOpened: StudioViewNotOpened[];
}

/** Every view type an area can show, by id: the studio's own, then those the open project brings. */
export class StudioViewTypeRegistry {
  private readonly viewTypesById = new Map<string, RegisteredStudioViewType>();
  /** What the backend lists of the open project's views; each area and the view-type menu redraw on a new listing. */
  readonly projectStudioViews = new WatchedStudioValue<ProjectStudioViewsReading>({ kind: "none_open" });
  private projectStudioViewTypesRead: ProjectStudioViewTypesRead | null = null;
  private readonly viewTypesOfferedInDeveloperModeById = new Map<string, RegisteredStudioViewType>();
  /** Whether Developer mode is on, as the status carries it; each area and the view-type menu redraw when it changes. */
  readonly developerMode = new WatchedStudioValue<boolean>(false);

  constructor(
    viewTypes: readonly RegisteredStudioViewType[],
    private readonly projectStudioViewTypeOf: ProjectStudioViewTypeMaker | null = null,
    private readonly studioViewTypesNotOpenedList: readonly StudioViewNotOpened[] = [],
    viewTypesOfferedInDeveloperMode: readonly RegisteredStudioViewType[] = [],
  ) {
    for (const viewType of viewTypes) this.viewTypesById.set(viewType.view_type_id, viewType);
    for (const viewType of viewTypesOfferedInDeveloperMode) this.viewTypesOfferedInDeveloperModeById.set(viewType.view_type_id, viewType);
  }

  private viewTypesOfferedNow(): RegisteredStudioViewType[] {
    return [...this.viewTypesById.values(), ...(this.developerMode.readLatest() ? this.viewTypesOfferedInDeveloperModeById.values() : [])];
  }

  /** The view type `viewTypeId` names, or `null` for one this build does not hold and the open project does not bring; a project's view is named by `viewTypeIdOf`'s id. */
  viewTypeWithId(viewTypeId: string): RegisteredStudioViewType | null {
    const registeredId = this.viewTypeIdOf(viewTypeId);
    return this.viewTypesOfferedNow().find((viewType) => viewType.view_type_id === registeredId) ?? this.readProjectStudioViewTypes().viewTypes.find((viewType) => viewType.view_type_id === registeredId) ?? null;
  }

  /**
   * The id a view `viewTypeId` names goes by in the window: a project's view, opening or not, by the type the runtime lists it as, also
   * when `viewTypeId` is the `<project uuid>:<view folder>` or the `<project name>:<view folder>` a layout saved before held; anything
   * else by `viewTypeId` itself.
   */
  viewTypeIdOf(viewTypeId: string): string {
    const reading = this.projectStudioViews.readLatest();
    if (reading.kind !== "listed" || this.viewTypesById.has(viewTypeId) || this.viewTypesOfferedInDeveloperModeById.has(viewTypeId)) return viewTypeId;
    const listed =
      reading.studio_views.find((view) => view.view_type_id === viewTypeId) ??
      reading.studio_views.find((view) => view.project !== null && projectViewIdOf(view.project, view.view_folder) === viewTypeId) ??
      reading.studio_views.find((view) => view.project !== null && `${view.project_name}:${view.view_folder}` === viewTypeId);
    return listed?.view_type_id ?? viewTypeId;
  }

  /** The view type `viewTypeId` names when Developer mode offers it and is off now, or `null`. */
  viewTypeHeldForDeveloperMode(viewTypeId: string): RegisteredStudioViewType | null {
    return this.developerMode.readLatest() ? null : (this.viewTypesOfferedInDeveloperModeById.get(viewTypeId) ?? null);
  }

  /** The studio's own view types, in the order the view-type menu lists them, those Developer mode offers last while it is on. */
  studioViewTypes(): RegisteredStudioViewType[] {
    return this.viewTypesOfferedNow().filter((viewType) => viewType.brought_by.kind === "tato_studio");
  }

  /** Studio's own views that do not open, each with why. */
  studioViewTypesNotOpened(): readonly StudioViewNotOpened[] {
    return this.studioViewTypesNotOpenedList;
  }

  /** The view types the open project and its imports bring. */
  projectViewTypes(): RegisteredStudioViewType[] {
    return [...[...this.viewTypesById.values()].filter((viewType) => viewType.brought_by.kind === "project"), ...this.readProjectStudioViewTypes().viewTypes];
  }

  /** The views the open project brings that do not open, each with why. */
  projectViewTypesNotOpened(): StudioViewNotOpened[] {
    return this.readProjectStudioViewTypes().notOpened;
  }

  private readProjectStudioViewTypes(): ProjectStudioViewTypesRead {
    const reading = this.projectStudioViews.readLatest();
    if (this.projectStudioViewTypesRead?.readFrom === reading) return this.projectStudioViewTypesRead;
    const viewTypes: RegisteredStudioViewType[] = [];
    const notOpened: StudioViewNotOpened[] = [];
    if (reading.kind === "listed" && this.projectStudioViewTypeOf !== null) {
      for (const listed of reading.studio_views) {
        const viewTypeId = listed.view_type_id;
        const notOpenedBecause = (because: string): StudioViewNotOpened => ({
          view_type_id: viewTypeId,
          title: titleTheManifestNames(listed.manifest_json, listed.view_folder),
          brought_by: { kind: "project", project_name: listed.project_name },
          because,
        });
        const manifestReading = manifestOfAListedView(listed);
        if (listed.project !== null && (this.viewTypesById.has(viewTypeId) || this.viewTypesOfferedInDeveloperModeById.has(viewTypeId))) notOpened.push(notOpenedBecause(`Studio's own view \`${viewTypeId}\` has this type.`));
        else if (manifestReading.kind === "not_opened") notOpened.push(notOpenedBecause(manifestReading.because));
        else viewTypes.push(this.projectStudioViewTypeOf(listed, manifestReading.manifest));
      }
    }
    this.projectStudioViewTypesRead = { readFrom: reading, viewTypes, notOpened };
    return this.projectStudioViewTypesRead;
  }
}

/** The titles `registry`'s view types go by, which change as the open project's views are listed again or Developer mode turns on or off. */
export function studioViewTypeTitlesOf(registry: StudioViewTypeRegistry): { viewTitleOf(viewTypeId: string): string | null; viewTypeIdOf(viewTypeId: string): string; watchChanges(onChanged: () => void): StopWatching } {
  return {
    viewTitleOf: (viewTypeId) => registry.viewTypeWithId(viewTypeId)?.title ?? null,
    viewTypeIdOf: (viewTypeId) => registry.viewTypeIdOf(viewTypeId),
    watchChanges: (onChanged) => {
      const stopWatchingEach = [registry.projectStudioViews.watch(onChanged), registry.developerMode.watch(onChanged)];
      return () => {
        for (const stopWatching of stopWatchingEach) stopWatching();
      };
    },
  };
}
