// The studio's menus as data, in the concept canvas's order. An entry whose work a later issue builds
// is listed dim, with why, so the menus keep their shape as each one lands. Linux draws them along
// the top of the window; macOS shows them in its one system menu bar, laid out as a Mac app's are.

import type { ModulesShown } from "../../shared/tatolab_electron_bridge_contract";
import type { SystemMenuBarEntry, SystemMenuBarItems, SystemMenuBarMenu, SystemMenuOfTheDesktop, TatolabAppUpdateState, TatolabPlatform } from "../../shared/tatolab_backend_contract";
import type { StudioMenu, StudioMenuEntry } from "@tatolab/tato-app-view-sdk/design_system/menu_bar";
import { presentTatolabAppUpdateMenuEntry } from "../presentation/app_update_presentation";
import { shiftedShortcutHint, shortcutHint, viewHistoryShortcutHint } from "../presentation/platform_presentation";
import { STUDIO_LAYOUT_PRESETS_ON_A_DIGIT, STUDIO_LAYOUTS_SHIPPED, type StudioLayoutShipped } from "./studio_layout";
import { STUDIO_LAYOUT_SHAPES, studioLayoutPicture, studioLayoutShapePicture, type StudioLayoutShape } from "./studio_layout_shapes";
import type { StudioViewHistoryDirection, StudioViewHistorySteps } from "./studio_view_history";

/** Why an entry whose work a later issue builds cannot run. */
export const NOT_IN_THIS_BUILD_REASON = "Not in this build yet";

/** What the studio's menus do. */
export interface StudioMenuBarCommands {
  /** File › Projects: show the Projects window, the recent projects, over the open project. */
  showProjects(): void;
  openAProject(): void;
  createAProject(): void;
  /** Import project .zip…: ask for a project `.zip`, then open the Import project sheet for it. */
  importAProjectArchive(): void;
  openSettings(): void;
  openAbout(): void;
  /** Check for Updates…: check for a newer Tato Studio, which downloads in the background. */
  checkForAppUpdates(): void;
  /** Restart to Update, or a newer version's download: take the version a check found. */
  takeTheNewerAppVersion(): void;
  /** Window › Layout's shapes: reshape the layout, keeping its views where they fit. */
  shapeTheLayout(shape: StudioLayoutShape): void;
  /** Window › Layout's layouts Studio ships, such as Code: lay the window out as the one `layoutId` names. */
  applyTheShippedLayout(layoutId: StudioLayoutShipped["layout_id"]): void;
  /** Window › Layout's saved presets: lay the window out as the one saved at `presetIndex`. */
  applyTheSavedLayoutPreset(presetIndex: number): void;
  /** Window › Layout › Delete saved layout: take away the preset saved at `presetIndex`. */
  deleteTheSavedLayoutPreset(presetIndex: number): void;
  /** Window › Layout › Save layout as preset…: ask for the preset's name. */
  askToSaveTheLayoutAsAPreset(): void;
  /** File › Reload project: have the runtime bring the open project to itself from scratch, its imports copied again and its environment made again, and load every stream again. */
  reloadTheProjectFromScratch(): void;
  /** Edit › Undo: undo the last edit the person made in the open project that is not undone yet. */
  undoYourLastEdit(): void;
  /** Edit › Redo: redo what the person's last undo in the open project reversed. */
  redoYourLastUndo(): void;
  /** File › Marketplace… and Modules…: open the project's Module manager window on the section `shows`. */
  openModuleManager(shows: ModulesShown): void;
  /** Project › Stream › New stream…: ask for a name, then make the stream in the open project. */
  createAStream(): void;
  /** Project › Stream › Rename stream…: ask for the new name of the stream selected in the Outliner. */
  renameTheSelectedStream(): void;
  /** Project › Stream › Delete stream…: ask, naming the stream selected in the Outliner, before deleting it. */
  deleteTheSelectedStream(): void;
  /** Project › Node › Add node…: open the Stream graph's own search of node types over the shown stream, the one chosen added at the level it shows. */
  addANodeToTheShownStream(): void;
  /** Project › Node › Rename node…: ask for the new name of the node selected in the Outliner or the Stream graph. */
  renameTheSelectedNode(): void;
  /** Project › Node › Delete node…: ask, naming the node selected in the Outliner or the Stream graph, before deleting it. */
  deleteTheSelectedNode(): void;
  /** The window's ⌘W, Ctrl W on Linux: close the shown stream tab. */
  closeTheShownStreamTab(): void;
  /** The window's ⇧⌘T, Ctrl Shift T on Linux: open again the tab closed last. */
  reopenTheLastClosedStreamTab(): void;
  /** The window's Ctrl Tab and Ctrl Shift Tab: show the next stream tab or the previous one. */
  showTheStreamTabBeside(direction: "next" | "previous"): void;
  /** Project › Global clock (experimental)… and the status bar's Global clock: show the dialog that pauses and resumes the open project's global clock. */
  openTheGlobalClock(): void;
  /** The global clock dialog's Pause clock, or Resume clock while it is paused, and its shortcut: hold the open project's time where it stands, or carry it on, every node running all the while. */
  holdOrReleaseTheProjectsTime(): void;
  /** Back and Forward: show the views the window showed one step `direction` through the ones the person opened and closed. */
  stepThroughTheViewHistory(direction: StudioViewHistoryDirection): void;
}

/** What Window › Layout lists of the open project's layout: the titles of the presets the person saved. */
export interface StudioLayoutInTheMenus {
  preset_titles_saved: readonly string[];
}

/**
 * What Project's entries act on: the display name of the stream selected in the Outliner, for Rename stream… and Delete
 * stream…; the name of the one node selected, for Rename node… and Delete node…; and the display name of the stream shown,
 * which Add node… adds to through the Stream graph, while an area of the layout shows one. Each name is `null` while there is none.
 */
export interface WhatTheProjectMenuActsOn {
  selected_stream: string | null;
  selected_node: string | null;
  shown_stream: string | null;
  is_the_stream_graph_shown: boolean;
}

/** Why Project › Stream's Rename stream… and Delete stream… cannot run while no stream is selected in the Outliner. */
export const NO_STREAM_SELECTED_REASON = "Select a stream in the Outliner first";

/** Why Project › Node's Rename node… and Delete node… cannot run while no single node is selected. */
export const NO_NODE_SELECTED_REASON = "Select one node in the Outliner or the Stream graph first";

/** Why Project › Node › Add node… cannot run while no stream tab is shown. */
export const NO_STREAM_SHOWN_REASON = "Open a stream first";

/** Why Project › Node › Add node… cannot run while no area of the layout shows the Stream graph, whose node type search it opens. */
export const NO_STREAM_GRAPH_SHOWN_REASON = "Show the Stream graph in an area first";

/** Why Project › Node › Add node… cannot run with `selection`, or `null` when it can. */
function whyNoNodeCanBeAdded(selection: WhatTheProjectMenuActsOn): string | null {
  if (selection.shown_stream === null) return NO_STREAM_SHOWN_REASON;
  return selection.is_the_stream_graph_shown ? null : NO_STREAM_GRAPH_SHOWN_REASON;
}

/** Why Back cannot run while no view was shown before the ones shown now. */
export const NO_VIEW_TO_GO_BACK_TO_REASON = "No view was open before this one";

/** Why Forward cannot run while Back has not stepped away from a view. */
export const NO_VIEW_TO_GO_FORWARD_TO_REASON = "Go back to a view first";

/** Why an entry that acts on the open project cannot run while none is open. */
export const NO_PROJECT_OPEN_REASON = "Open a project first";

function laterCommand(label: string, shortcut?: string): StudioMenuEntry {
  return shortcut === undefined
    ? { kind: "unavailable_command", label, unavailableBecause: NOT_IN_THIS_BUILD_REASON }
    : { kind: "unavailable_command", label, shortcutHint: shortcut, unavailableBecause: NOT_IN_THIS_BUILD_REASON };
}

/** Why the updates entry is dim while a check, a download or an install is under way. */
export const APP_UPDATE_UNDER_WAY_REASON = "An update is under way";

/** The updates entry for `appUpdate`, which follows About Tato Studio: dim, with why, in an app that cannot update itself or while an update is under way. */
function appUpdateMenuEntry(appUpdate: TatolabAppUpdateState, commands: StudioMenuBarCommands): StudioMenuEntry {
  const menuEntry = presentTatolabAppUpdateMenuEntry(appUpdate);
  if (menuEntry === null) {
    return { kind: "unavailable_command", label: "Check for Updates…", unavailableBecause: appUpdate.kind === "not_offered" ? appUpdate.reason : APP_UPDATE_UNDER_WAY_REASON };
  }
  if (!menuEntry.isEnabled) return { kind: "unavailable_command", label: menuEntry.label, unavailableBecause: APP_UPDATE_UNDER_WAY_REASON };
  return { kind: "command", label: menuEntry.label, onChosen: menuEntry.command === "check_for_updates" ? commands.checkForAppUpdates : commands.takeTheNewerAppVersion };
}

/** The studio's own menus, each listed once for both platforms' bars to arrange. */
interface StudioMenuParts {
  fileEntries: StudioMenuEntry[];
  undoAndRedoEntries: StudioMenuEntry[];
  /** Undo and Redo beside macOS's own text editing, which keeps ⌘Z and ⇧⌘Z in its menu while the window's keys undo the project outside a text field. */
  undoAndRedoBesideTextEditing: StudioMenuEntry[];
  settingsEntry: StudioMenuEntry;
  addMenu: StudioMenu;
  projectMenu: StudioMenu;
  windowEntries: StudioMenuEntry[];
  /** Back and Forward through the views the window showed. */
  viewHistoryEntries: StudioMenuEntry[];
  aboutEntry: StudioMenuEntry;
  appUpdateEntry: StudioMenuEntry;
  documentationEntry: StudioMenuEntry;
}

/**
 * The layout menu's entries, the same under Window › Layout and behind the title row's layout button: the layouts Studio ships, the
 * presets saved, the first ones on the digits, Save layout as preset…, the presets to delete, and the plain shapes to reshape it as.
 */
export function studioLayoutMenuEntries(platform: TatolabPlatform, layout: StudioLayoutInTheMenus, commands: StudioMenuBarCommands): StudioMenuEntry[] {
  const presetEntries = layout.preset_titles_saved.map((title, presetIndex): StudioMenuEntry => {
    const onChosen = () => commands.applyTheSavedLayoutPreset(presetIndex);
    return presetIndex < STUDIO_LAYOUT_PRESETS_ON_A_DIGIT ? { kind: "command", label: title, shortcutHint: shortcutHint(platform, String(presetIndex + 1)), onChosen } : { kind: "command", label: title, onChosen };
  });
  const presetDeletionEntries = layout.preset_titles_saved.map((title, presetIndex): StudioMenuEntry => ({ kind: "command", label: title, onChosen: () => commands.deleteTheSavedLayoutPreset(presetIndex) }));
  return [
    ...STUDIO_LAYOUTS_SHIPPED.map(({ layout_id: layoutId, title, layout: shippedLayout }): StudioMenuEntry => ({ kind: "command", label: title, picture: studioLayoutPicture(shippedLayout), onChosen: () => commands.applyTheShippedLayout(layoutId) })),
    { kind: "separator" },
    ...presetEntries,
    ...(presetEntries.length > 0 ? [{ kind: "separator" } as const] : []),
    { kind: "command", label: "Save layout as preset…", onChosen: commands.askToSaveTheLayoutAsAPreset },
    ...(presetDeletionEntries.length > 0 ? [{ kind: "submenu", label: "Delete saved layout", entries: presetDeletionEntries } as const] : []),
    {
      kind: "submenu",
      label: "Shape",
      entries: STUDIO_LAYOUT_SHAPES.map(({ shape, title }): StudioMenuEntry => ({ kind: "command", label: title, picture: studioLayoutShapePicture(shape), onChosen: () => commands.shapeTheLayout(shape) })),
    },
  ];
}

function studioMenuParts(
  platform: TatolabPlatform,
  layout: StudioLayoutInTheMenus | null,
  selection: WhatTheProjectMenuActsOn,
  viewHistory: StudioViewHistorySteps,
  appUpdate: TatolabAppUpdateState,
  commands: StudioMenuBarCommands,
  settingsLabel: string,
): StudioMenuParts {
  const projectCommand = (label: string, onChosen: () => void, shortcut?: string): StudioMenuEntry => {
    if (layout === null) return shortcut === undefined ? { kind: "unavailable_command", label, unavailableBecause: NO_PROJECT_OPEN_REASON } : { kind: "unavailable_command", label, shortcutHint: shortcut, unavailableBecause: NO_PROJECT_OPEN_REASON };
    return shortcut === undefined ? { kind: "command", label, onChosen } : { kind: "command", label, shortcutHint: shortcut, onChosen };
  };
  const projectCommandOrUnavailable = (label: string, onChosen: () => void, unavailableBecause: string | null, shortcut?: string): StudioMenuEntry => {
    if (layout === null || unavailableBecause === null) return projectCommand(label, onChosen, shortcut);
    return shortcut === undefined ? { kind: "unavailable_command", label, unavailableBecause } : { kind: "unavailable_command", label, shortcutHint: shortcut, unavailableBecause };
  };
  const studioLayoutEntry: StudioMenuEntry =
    layout === null
      ? { kind: "unavailable_command", label: "Layout", unavailableBecause: "Open a project to lay out its areas" }
      : { kind: "submenu", label: "Layout", entries: studioLayoutMenuEntries(platform, layout, commands) };
  return {
    fileEntries: [
      { kind: "command", label: "Projects", onChosen: commands.showProjects },
      { kind: "separator" },
      { kind: "command", label: "Open project…", shortcutHint: shortcutHint(platform, "O"), onChosen: commands.openAProject },
      { kind: "command", label: "New project…", shortcutHint: shortcutHint(platform, "N"), onChosen: commands.createAProject },
      { kind: "separator" },
      { kind: "command", label: "Import project .zip…", onChosen: commands.importAProjectArchive },
      laterCommand("Save version…"),
      projectCommand("Marketplace…", () => commands.openModuleManager("marketplace")),
      projectCommand("Modules…", () => commands.openModuleManager("added_to_this_project")),
      { kind: "separator" },
      projectCommand("Reload project", commands.reloadTheProjectFromScratch),
    ],
    undoAndRedoEntries: [projectCommand("Undo", commands.undoYourLastEdit, shortcutHint(platform, "Z")), projectCommand("Redo", commands.redoYourLastUndo, shiftedShortcutHint(platform, "Z"))],
    undoAndRedoBesideTextEditing: [projectCommand("Undo Your Last Edit", commands.undoYourLastEdit), projectCommand("Redo Your Last Undo", commands.redoYourLastUndo)],
    settingsEntry: { kind: "command", label: settingsLabel, shortcutHint: shortcutHint(platform, ","), onChosen: commands.openSettings },
    addMenu: { label: "Add", entries: [laterCommand("Node…", "Shift A"), laterCommand("Connection…"), laterCommand("Variable…"), laterCommand("Frame")] },
    projectMenu: {
      label: "Project",
      entries: [
        {
          kind: "submenu",
          label: "Stream",
          entries: [
            projectCommand("New stream…", commands.createAStream),
            projectCommandOrUnavailable("Rename stream…", commands.renameTheSelectedStream, selection.selected_stream === null ? NO_STREAM_SELECTED_REASON : null),
            projectCommandOrUnavailable("Delete stream…", commands.deleteTheSelectedStream, selection.selected_stream === null ? NO_STREAM_SELECTED_REASON : null),
          ],
        },
        {
          kind: "submenu",
          label: "Node",
          entries: [
            projectCommandOrUnavailable("Add node…", commands.addANodeToTheShownStream, whyNoNodeCanBeAdded(selection)),
            projectCommandOrUnavailable("Rename node…", commands.renameTheSelectedNode, selection.selected_node === null ? NO_NODE_SELECTED_REASON : null),
            projectCommandOrUnavailable("Delete node…", commands.deleteTheSelectedNode, selection.selected_node === null ? NO_NODE_SELECTED_REASON : null),
          ],
        },
        { kind: "separator" },
        projectCommand("Global clock (experimental)…", commands.openTheGlobalClock),
      ],
    },
    windowEntries: [studioLayoutEntry, laterCommand("Maximise area"), laterCommand("New window")],
    viewHistoryEntries: [
      projectCommandOrUnavailable("Back", () => commands.stepThroughTheViewHistory("back"), viewHistory.can_go_back ? null : NO_VIEW_TO_GO_BACK_TO_REASON, viewHistoryShortcutHint(platform, "back")),
      projectCommandOrUnavailable("Forward", () => commands.stepThroughTheViewHistory("forward"), viewHistory.can_go_forward ? null : NO_VIEW_TO_GO_FORWARD_TO_REASON, viewHistoryShortcutHint(platform, "forward")),
    ],
    aboutEntry: { kind: "command", label: "About Tato Studio", onChosen: commands.openAbout },
    appUpdateEntry: appUpdateMenuEntry(appUpdate, commands),
    documentationEntry: laterCommand("Documentation"),
  };
}

/** The studio's menus along the top of its window, as Linux shows them, Window › Back and Forward following `viewHistory`, Project's Stream and Node entries following `selection`, Window › Layout offering the shapes and the presets `layout` saved, or naming why it waits while no project is open, and Help's updates entry following `appUpdate`. */
export function studioMenuBarMenus(
  platform: TatolabPlatform,
  layout: StudioLayoutInTheMenus | null,
  selection: WhatTheProjectMenuActsOn,
  viewHistory: StudioViewHistorySteps,
  appUpdate: TatolabAppUpdateState,
  commands: StudioMenuBarCommands,
): StudioMenu[] {
  const parts = studioMenuParts(platform, layout, selection, viewHistory, appUpdate, commands, "Settings…");
  return [
    { label: "File", entries: parts.fileEntries },
    { label: "Edit", entries: [...parts.undoAndRedoEntries, { kind: "separator" }, parts.settingsEntry] },
    parts.addMenu,
    parts.projectMenu,
    { label: "Window", entries: [...parts.viewHistoryEntries, { kind: "separator" }, ...parts.windowEntries] },
    { label: "Help", entries: [parts.aboutEntry, parts.appUpdateEntry, { kind: "separator" }, parts.documentationEntry] },
  ];
}

/** One entry of a studio menu in macOS's system menu bar: one of the studio's own, or items only the desktop draws. */
export type StudioMenuEntryInTheSystemMenuBar = StudioMenuEntry | { kind: "system_items"; systemItems: SystemMenuBarItems };

/** One menu of macOS's system menu bar as the studio lays it out: its name, which of the desktop's own menus it is, if any, and its entries. */
export interface StudioMenuInTheSystemMenuBar {
  label: string;
  systemMenu: SystemMenuOfTheDesktop | null;
  entries: readonly StudioMenuEntryInTheSystemMenuBar[];
}

/** The studio's menus as macOS's one menu bar shows them, in the places a Mac app keeps them: Back and Forward, following `viewHistory`, in View; Project's Stream and Node entries following `selection`; About, the updates entry following `appUpdate`, and Settings in the app menu, the desktop's text editing in Edit, its window controls in Window. */
export function studioMenusInTheSystemMenuBar(
  layout: StudioLayoutInTheMenus | null,
  selection: WhatTheProjectMenuActsOn,
  viewHistory: StudioViewHistorySteps,
  appUpdate: TatolabAppUpdateState,
  commands: StudioMenuBarCommands,
): StudioMenuInTheSystemMenuBar[] {
  const parts = studioMenuParts("macos", layout, selection, viewHistory, appUpdate, commands, "Settings…");
  return [
    {
      label: "Tato Studio",
      systemMenu: "app",
      entries: [parts.aboutEntry, parts.appUpdateEntry, { kind: "separator" }, parts.settingsEntry, { kind: "separator" }, { kind: "system_items", systemItems: "app_services_hide_and_quit" }],
    },
    { label: "File", systemMenu: null, entries: [...parts.fileEntries, { kind: "separator" }, { kind: "system_items", systemItems: layout === null ? "close_window" : "close_window_beside_close_tab" }] },
    { label: "Edit", systemMenu: null, entries: [{ kind: "system_items", systemItems: "text_editing" }, { kind: "separator" }, ...parts.undoAndRedoBesideTextEditing] },
    { ...parts.addMenu, systemMenu: null },
    { ...parts.projectMenu, systemMenu: null },
    { label: "View", systemMenu: null, entries: [...parts.viewHistoryEntries, { kind: "separator" }, { kind: "system_items", systemItems: "full_screen" }] },
    {
      label: "Window",
      systemMenu: "window",
      entries: [
        { kind: "system_items", systemItems: "window_arrangement" },
        { kind: "separator" },
        ...parts.windowEntries,
        { kind: "separator" },
        { kind: "system_items", systemItems: "bring_all_to_front" },
      ],
    },
    { label: "Help", systemMenu: "help", entries: [parts.documentationEntry] },
  ];
}

/** The studio's menus as the window sends them to the system menu bar, and what each entry's `entry_id` runs when the person chooses it there. */
export interface StudioMenusSentToTheSystemMenuBar {
  menus: SystemMenuBarMenu[];
  onChosenByEntryId: ReadonlyMap<string, () => void>;
}

/** `menus` in the system menu bar's wire shape, each entry's `entry_id` the path of labels down to it, as `File › Open project…`. */
export function studioMenusSentToTheSystemMenuBar(menus: readonly StudioMenuInTheSystemMenuBar[]): StudioMenusSentToTheSystemMenuBar {
  const onChosenByEntryId = new Map<string, () => void>();
  const entriesOnTheWire = (entries: readonly StudioMenuEntryInTheSystemMenuBar[], labelsAbove: readonly string[]): SystemMenuBarEntry[] =>
    entries.map((entry): SystemMenuBarEntry => {
      switch (entry.kind) {
        case "separator":
          return { kind: "separator" };
        case "system_items":
          return { kind: "system_items", system_items: entry.systemItems };
        case "submenu":
          return { kind: "submenu", label: entry.label, entries: entriesOnTheWire(entry.entries, [...labelsAbove, entry.label]) };
        case "choice": {
          const entryId = [...labelsAbove, entry.label].join(" › ");
          onChosenByEntryId.set(entryId, entry.onChosen);
          return { kind: "choice", entry_id: entryId, label: entry.label, shortcut_hint: entry.shortcutHint ?? null, is_chosen: entry.isChosen };
        }
        case "command": {
          const entryId = [...labelsAbove, entry.label].join(" › ");
          onChosenByEntryId.set(entryId, entry.onChosen);
          return { kind: "command", entry_id: entryId, label: entry.label, shortcut_hint: entry.shortcutHint ?? null, unavailable_because: null };
        }
        case "unavailable_command":
          return {
            kind: "command",
            entry_id: [...labelsAbove, entry.label].join(" › "),
            label: entry.label,
            shortcut_hint: entry.shortcutHint ?? null,
            unavailable_because: entry.unavailableBecause,
          };
      }
    });
  return {
    menus: menus.map((menu) => ({ label: menu.label, system_menu: menu.systemMenu, entries: entriesOnTheWire(menu.entries, [menu.label]) })),
    onChosenByEntryId,
  };
}
