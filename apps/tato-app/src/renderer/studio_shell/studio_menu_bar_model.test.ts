import { describe, expect, it, vi } from "vitest";
import type { TatolabAppUpdateState } from "../../shared/tatolab_backend_contract";
import type { StudioMenuEntry } from "@tatolab/tato-app-view-sdk/design_system/menu_bar";
import {
  APP_UPDATE_UNDER_WAY_REASON,
  NO_PROJECT_OPEN_REASON,
  studioLayoutMenuEntries,
  studioMenuBarMenus,
  studioMenusInTheSystemMenuBar,
  studioMenusSentToTheSystemMenuBar,
  NO_NODE_SELECTED_REASON,
  NO_COMP_GRAPH_SHOWN_REASON,
  NO_COMP_SELECTED_REASON,
  NO_COMP_SHOWN_REASON,
  NO_VIEW_TO_GO_BACK_TO_REASON,
  NO_VIEW_TO_GO_FORWARD_TO_REASON,
  type StudioLayoutInTheMenus,
  type WhatTheProjectMenuActsOn,
  type StudioMenuBarCommands,
} from "./studio_menu_bar_model";
import type { StudioViewHistorySteps } from "./studio_view_history";

function commandsCounted(): StudioMenuBarCommands {
  return {
    showProjects: vi.fn(),
    openAProject: vi.fn(),
    importAProjectArchive: vi.fn(),
    createAProject: vi.fn(),
    openSettings: vi.fn(),
    openAbout: vi.fn(),
    checkForAppUpdates: vi.fn(),
    takeTheNewerAppVersion: vi.fn(),
    reloadTheProjectFromScratch: vi.fn(),
    undoYourLastEdit: vi.fn(),
    redoYourLastUndo: vi.fn(),
    openModuleManager: vi.fn(),
    createAComp: vi.fn(),
    renameTheSelectedComp: vi.fn(),
    deleteTheSelectedComp: vi.fn(),
    addANodeToTheShownComp: vi.fn(),
    renameTheSelectedNode: vi.fn(),
    deleteTheSelectedNode: vi.fn(),
    closeTheShownCompTab: vi.fn(),
    reopenTheLastClosedCompTab: vi.fn(),
    showTheCompTabBeside: vi.fn(),
    openTheGlobalClock: vi.fn(),
    holdOrReleaseTheProjectsTime: vi.fn(),
    stepThroughTheViewHistory: vi.fn(),
    shapeTheLayout: vi.fn(),
    applyTheShippedLayout: vi.fn(),
    applyTheSavedLayoutPreset: vi.fn(),
    deleteTheSavedLayoutPreset: vi.fn(),
    askToSaveTheLayoutAsAPreset: vi.fn(),
  };
}

const LAYOUT_WITH_NO_PRESET: StudioLayoutInTheMenus = { preset_titles_saved: [] };

const NO_COMP_SELECTED: WhatTheProjectMenuActsOn = { selected_comp: null, selected_node: null, shown_comp: null, is_the_comp_graph_shown: true };

/** The comp `main` selected in the Outliner and shown in its tab. */
const MAIN_SELECTED: WhatTheProjectMenuActsOn = { selected_comp: "main", selected_node: null, shown_comp: "main", is_the_comp_graph_shown: true };

/** The node `clock` of the shown project `main` selected. */
const CLOCK_NODE_SELECTED: WhatTheProjectMenuActsOn = { selected_comp: null, selected_node: "clock", shown_comp: "main", is_the_comp_graph_shown: true };

const NO_VIEW_HISTORY: StudioViewHistorySteps = { can_go_back: false, can_go_forward: false };

const UP_TO_DATE: TatolabAppUpdateState = { kind: "up_to_date" };

function entryOf(menus: ReturnType<typeof studioMenuBarMenus>, menuLabel: string, entryLabel: string): StudioMenuEntry | undefined {
  return menus.find((menu) => menu.label === menuLabel)?.entries.find((entry) => entry.kind !== "separator" && entry.label === entryLabel);
}

describe("the studio's File menu", () => {
  it("leads with Projects, which shows the Projects window with or without a project open", () => {
    for (const layoutInTheMenus of [null, LAYOUT_WITH_NO_PRESET]) {
      const commands = commandsCounted();
      const fileMenu = studioMenuBarMenus("macos", layoutInTheMenus, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands).find((menu) => menu.label === "File");
      const projects = fileMenu?.entries[0];
      expect(projects).toMatchObject({ kind: "command", label: "Projects" });
      if (projects?.kind === "command") projects.onChosen();
      expect(commands.showProjects).toHaveBeenCalledOnce();
    }
  });

  it("opens the Module manager window on the marketplace or on the project's modules while a project is open, and says why each waits while none is", () => {
    const commands = commandsCounted();
    const menus = studioMenuBarMenus("macos", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    const marketplace = entryOf(menus, "File", "Marketplace…");
    const modules = entryOf(menus, "File", "Modules…");
    if (marketplace?.kind !== "command" || modules?.kind !== "command") throw new Error("File › Marketplace… or Modules… is not a command");
    marketplace.onChosen();
    modules.onChosen();
    expect(commands.openModuleManager).toHaveBeenNthCalledWith(1, "marketplace");
    expect(commands.openModuleManager).toHaveBeenNthCalledWith(2, "added_to_this_project");
    expect(entryOf(menus, "File", "Module manager…")).toBeUndefined();
    for (const label of ["Marketplace…", "Modules…"]) {
      expect(entryOf(studioMenuBarMenus("macos", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands), "File", label)).toEqual({ kind: "unavailable_command", label, unavailableBecause: NO_PROJECT_OPEN_REASON });
    }
  });
});

describe("the studio's Edit menu", () => {
  it("undoes and redoes the person's edits while a project is open, and says why they wait while none is", () => {
    const commands = commandsCounted();
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    for (const entryLabel of ["Undo", "Redo"]) {
      const entry = entryOf(menus, "Edit", entryLabel);
      if (entry?.kind !== "command") throw new Error(`Edit › ${entryLabel} is not a command`);
      entry.onChosen();
    }
    expect(commands.undoYourLastEdit).toHaveBeenCalledOnce();
    expect(commands.redoYourLastUndo).toHaveBeenCalledOnce();
    expect(entryOf(studioMenuBarMenus("linux", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands), "Edit", "Undo")).toEqual({ kind: "unavailable_command", label: "Undo", shortcutHint: "Ctrl Z", unavailableBecause: NO_PROJECT_OPEN_REASON });
  });
});

describe("the layout menu", () => {
  it("lists the layouts Studio ships, then the presets saved, the first nine on the digits, then Save layout as preset…, the presets to delete, and the shapes", () => {
    const commands = commandsCounted();
    const presetTitles = ["Show night", "Rehearsal", "3", "4", "5", "6", "7", "8", "9", "Tenth"];
    const entries = studioLayoutMenuEntries("macos", { preset_titles_saved: presetTitles }, commands);
    const labels = entries.map((entry) => (entry.kind === "separator" ? "—" : entry.label));
    expect(labels).toEqual(["Composition", "Edit", "Code", "Review", "—", ...presetTitles, "—", "Save layout as preset…", "Delete saved layout", "Shape"]);
    expect(entries.find((entry) => entry.kind === "command" && entry.label === "Rehearsal")).toMatchObject({ shortcutHint: "⌘2" });
    expect(entries.find((entry) => entry.kind === "command" && entry.label === "Tenth")).not.toHaveProperty("shortcutHint");
    const submenuEntries = (label: string) => entries.flatMap((entry) => (entry.kind === "submenu" && entry.label === label ? entry.entries : []));
    for (const entry of [...entries, ...submenuEntries("Shape"), ...submenuEntries("Delete saved layout")]) if (entry.kind === "command") entry.onChosen();
    expect(submenuEntries("Delete saved layout").map((entry) => (entry.kind === "command" ? entry.label : "?"))).toEqual(presetTitles);
    expect(commands.shapeTheLayout).toHaveBeenCalledWith("grid");
    expect(commands.applyTheShippedLayout).toHaveBeenCalledWith("composition");
    expect(commands.applyTheShippedLayout).toHaveBeenCalledWith("code");
    expect(commands.applyTheSavedLayoutPreset).toHaveBeenCalledWith(0);
    expect(commands.applyTheSavedLayoutPreset).toHaveBeenCalledWith(9);
    expect(commands.deleteTheSavedLayoutPreset).toHaveBeenCalledWith(9);
    expect(commands.askToSaveTheLayoutAsAPreset).toHaveBeenCalledOnce();
  });

  it("goes from the layouts Studio ships straight to Save layout as preset… and the shapes while no preset is saved", () => {
    const labels = studioLayoutMenuEntries("linux", LAYOUT_WITH_NO_PRESET, commandsCounted()).map((entry) => (entry.kind === "separator" ? "—" : entry.label));
    expect(labels).toEqual(["Composition", "Edit", "Code", "Review", "—", "Save layout as preset…", "Shape"]);
  });

  it("draws each shipped layout's and each shape's picture, and no preset or Save layout as preset… with one", () => {
    const entries = studioLayoutMenuEntries("macos", { preset_titles_saved: ["Show night"] }, commandsCounted());
    const withAPicture = (menuEntries: readonly StudioMenuEntry[]) => menuEntries.flatMap((entry) => (entry.kind === "command" && entry.picture !== undefined ? [entry.label] : []));
    expect(withAPicture(entries)).toEqual(["Composition", "Edit", "Code", "Review"]);
    const shapes = entries.flatMap((entry) => (entry.kind === "submenu" && entry.label === "Shape" ? entry.entries : []));
    expect(withAPicture(shapes)).toEqual(["Single", "Two columns", "Two rows", "Three columns", "Grid 2×2", "Main + right", "Left + main + right", "Main + bottom"]);
  });

  it("is the Window menu's Layout submenu", () => {
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted());
    const layoutEntry = entryOf(menus, "Window", "Layout");
    expect(layoutEntry?.kind === "submenu" ? layoutEntry.entries.length : 0).toBe(studioLayoutMenuEntries("linux", LAYOUT_WITH_NO_PRESET, commandsCounted()).length);
  });
});

describe("the studio's project menus", () => {
  it("are File, Edit, Add, Project, Window and Help, on Linux or macOS", () => {
    for (const layoutInTheMenus of [null, LAYOUT_WITH_NO_PRESET]) {
      const linuxMenus = studioMenuBarMenus("linux", layoutInTheMenus, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted());
      expect(linuxMenus.map((menu) => menu.label)).toEqual(["File", "Edit", "Add", "Project", "Window", "Help"]);
      const macMenus = studioMenusInTheSystemMenuBar(layoutInTheMenus, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted());
      expect(macMenus.map((menu) => menu.label)).toEqual(["Tato Studio", "File", "Edit", "Add", "Project", "View", "Window", "Help"]);
    }
  });

  it("keeps Reload project at the end of File, reloading the open project from scratch, and waiting while no project is open", () => {
    const commands = commandsCounted();
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(menus.find((menu) => menu.label === "File")?.entries.slice(-2).map((entry) => (entry.kind === "separator" ? "—" : entry.label))).toEqual(["—", "Reload project"]);
    const entry = entryOf(menus, "File", "Reload project");
    if (entry?.kind !== "command") expect.unreachable("Reload project is no command");
    entry.onChosen();
    expect(commands.reloadTheProjectFromScratch).toHaveBeenCalledOnce();
    expect(entryOf(studioMenuBarMenus("macos", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted()), "File", "Reload project")).toMatchObject({ kind: "unavailable_command", unavailableBecause: NO_PROJECT_OPEN_REASON });
  });
});

describe("Help's updates entry", () => {
  it("follows About Tato Studio, checks for updates, and turns into Restart to Update once a newer version is staged", () => {
    const commands = commandsCounted();
    const helpEntries = studioMenuBarMenus("linux", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands).find((menu) => menu.label === "Help")?.entries ?? [];
    expect(helpEntries.slice(0, 2)).toMatchObject([
      { kind: "command", label: "About Tato Studio" },
      { kind: "command", label: "Check for Updates…" },
    ]);
    const checkForUpdates = entryOf(studioMenuBarMenus("linux", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands), "Help", "Check for Updates…");
    if (checkForUpdates?.kind !== "command") throw new Error("Help › Check for Updates… is not a command");
    checkForUpdates.onChosen();
    expect(commands.checkForAppUpdates).toHaveBeenCalledOnce();
    const restartToUpdate = entryOf(studioMenuBarMenus("macos", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, { kind: "ready_to_restart", version: "0.47.0" }, commands), "Help", "Restart to Update to 0.47.0");
    if (restartToUpdate?.kind !== "command") throw new Error("Help › Restart to Update is not a command");
    restartToUpdate.onChosen();
    expect(commands.takeTheNewerAppVersion).toHaveBeenCalledOnce();
  });

  it("is dim, with why, while an update is under way and in an app that cannot update itself", () => {
    const commands = commandsCounted();
    expect(entryOf(studioMenuBarMenus("macos", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, { kind: "downloading", version: "0.47.0", percent: 42 }, commands), "Help", "Downloading Update…")).toEqual({
      kind: "unavailable_command",
      label: "Downloading Update…",
      unavailableBecause: APP_UPDATE_UNDER_WAY_REASON,
    });
    expect(entryOf(studioMenuBarMenus("macos", null, NO_COMP_SELECTED, NO_VIEW_HISTORY, { kind: "not_offered", reason: "Only a packaged Tato Studio updates itself." }, commands), "Help", "Check for Updates…")).toEqual({
      kind: "unavailable_command",
      label: "Check for Updates…",
      unavailableBecause: "Only a packaged Tato Studio updates itself.",
    });
  });
});

describe("the studio's menus in macOS's system menu bar", () => {
  it("leave ⌘W to Close Window while no project is open, and to the window's own Close tab while one is", () => {
    const closeWindowOf = (layoutInTheMenus: StudioLayoutInTheMenus | null) =>
      studioMenusSentToTheSystemMenuBar(studioMenusInTheSystemMenuBar(layoutInTheMenus, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted())).menus.find((menu) => menu.label === "File")?.entries.at(-1);
    expect(closeWindowOf(null)).toEqual({ kind: "system_items", system_items: "close_window" });
    expect(closeWindowOf(LAYOUT_WITH_NO_PRESET)).toEqual({ kind: "system_items", system_items: "close_window_beside_close_tab" });
  });

  it("keep About and Settings… in the app menu, and the desktop's own items where a Mac app keeps them", () => {
    const { menus } = studioMenusSentToTheSystemMenuBar(studioMenusInTheSystemMenuBar(LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted()));
    const labelsOf = (menuLabel: string) =>
      menus.find((menu) => menu.label === menuLabel)?.entries.map((entry) => (entry.kind === "system_items" ? `[${entry.system_items}]` : entry.kind === "separator" ? "—" : entry.label));
    expect(labelsOf("Tato Studio")).toEqual(["About Tato Studio", "Check for Updates…", "—", "Settings…", "—", "[app_services_hide_and_quit]"]);
    expect(labelsOf("File")?.slice(-2)).toEqual(["—", "[close_window_beside_close_tab]"]);
    expect(labelsOf("Edit")).toEqual(["[text_editing]", "—", "Undo Your Last Edit", "Redo Your Last Undo"]);
    expect(labelsOf("View")).toEqual(["Back", "Forward", "—", "[full_screen]"]);
    expect(labelsOf("Window")).toEqual(["[window_arrangement]", "—", "Layout", "Maximize area", "New window", "—", "[bring_all_to_front]"]);
    expect(labelsOf("Help")).toEqual(["Documentation"]);
  });

  it("send each entry under the path of labels down to it, running its command when chosen there, and a dim one with why", () => {
    const commands = commandsCounted();
    const { menus, onChosenByEntryId } = studioMenusSentToTheSystemMenuBar(studioMenusInTheSystemMenuBar(null, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands));
    onChosenByEntryId.get("File › Open project…")?.();
    onChosenByEntryId.get("Tato Studio › About Tato Studio")?.();
    onChosenByEntryId.get("Tato Studio › Check for Updates…")?.();
    expect(commands.openAProject).toHaveBeenCalledOnce();
    expect(commands.openAbout).toHaveBeenCalledOnce();
    expect(commands.checkForAppUpdates).toHaveBeenCalledOnce();
    expect(menus.find((menu) => menu.label === "File")?.entries.find((entry) => entry.kind === "command" && entry.label === "Reload project")).toEqual({
      kind: "command",
      entry_id: "File › Reload project",
      label: "Reload project",
      shortcut_hint: null,
      unavailable_because: NO_PROJECT_OPEN_REASON,
    });
    expect(onChosenByEntryId.has("File › Reload project")).toBe(false);
  });
});

/** The labels down Project and its submenus, a submenu's in brackets after its own. */
function projectMenuLabelsOf(menus: readonly { label: string; entries: readonly StudioMenuEntry[] }[]): unknown[] {
  const labelsOf = (entries: readonly StudioMenuEntry[]): unknown[] => entries.map((entry) => (entry.kind === "separator" ? "—" : entry.kind === "submenu" ? [entry.label, labelsOf(entry.entries)] : [entry.label, entry.kind]));
  return labelsOf(menus.find((menu) => menu.label === "Project")?.entries ?? []);
}

describe("the studio's Project menu", () => {
  it("holds Comp and Node submenus and Global clock (experimental)…, and nothing about tabs", () => {
    const menus = studioMenuBarMenus("macos", LAYOUT_WITH_NO_PRESET, MAIN_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commandsCounted());
    expect(projectMenuLabelsOf(menus)).toEqual([
      [
        "Comp",
        [
          ["New comp…", "command"],
          ["Rename comp…", "command"],
          ["Delete comp…", "command"],
        ],
      ],
      [
        "Node",
        [
          ["Add node…", "command"],
          ["Rename node…", "unavailable_command"],
          ["Delete node…", "unavailable_command"],
        ],
      ],
      "—",
      ["Global clock (experimental)…", "command"],
    ]);
  });

  it("makes, renames and deletes comps, the comp selected in the Outliner, and opens the global clock", () => {
    const commands = commandsCounted();
    const menus = studioMenusInTheSystemMenuBar(LAYOUT_WITH_NO_PRESET, MAIN_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    const { onChosenByEntryId } = studioMenusSentToTheSystemMenuBar(menus);
    for (const entryId of ["Project › Comp › New comp…", "Project › Comp › Rename comp…", "Project › Comp › Delete comp…", "Project › Global clock (experimental)…"]) onChosenByEntryId.get(entryId)?.();
    expect(commands.createAComp).toHaveBeenCalledOnce();
    expect(commands.renameTheSelectedComp).toHaveBeenCalledOnce();
    expect(commands.deleteTheSelectedComp).toHaveBeenCalledOnce();
    expect(commands.openTheGlobalClock).toHaveBeenCalledOnce();
    expect(commands.holdOrReleaseTheProjectsTime).not.toHaveBeenCalled();
  });

  it("dims Rename comp… and Delete comp… while no comp is selected in the Outliner, every entry while no project is open, and File no longer lists New comp", () => {
    const commands = commandsCounted();
    const compEntryOf = (menus: ReturnType<typeof studioMenuBarMenus>, label: string) => {
      const compSubmenu = menus.find((menu) => menu.label === "Project")?.entries.find((entry) => entry.kind === "submenu" && entry.label === "Comp");
      return compSubmenu?.kind === "submenu" ? compSubmenu.entries.find((entry) => entry.kind !== "separator" && entry.label === label) : undefined;
    };
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(compEntryOf(menus, "New comp…")).toMatchObject({ kind: "command" });
    expect(compEntryOf(menus, "Rename comp…")).toEqual({ kind: "unavailable_command", label: "Rename comp…", unavailableBecause: NO_COMP_SELECTED_REASON });
    expect(compEntryOf(menus, "Delete comp…")).toEqual({ kind: "unavailable_command", label: "Delete comp…", unavailableBecause: NO_COMP_SELECTED_REASON });
    const menusWithNoProject = studioMenuBarMenus("linux", null, MAIN_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(compEntryOf(menusWithNoProject, "Rename comp…")).toEqual({ kind: "unavailable_command", label: "Rename comp…", unavailableBecause: NO_PROJECT_OPEN_REASON });
    expect(entryOf(menusWithNoProject, "Project", "Global clock (experimental)…")).toEqual({ kind: "unavailable_command", label: "Global clock (experimental)…", unavailableBecause: NO_PROJECT_OPEN_REASON });
    expect(entryOf(menus, "File", "New comp")).toBeUndefined();
  });
});

describe("the studio's Project › Node menu", () => {
  /** The entry `label` of Project › Node in `menus`. */
  const nodeEntryOf = (menus: ReturnType<typeof studioMenuBarMenus>, label: string) => {
    const nodeSubmenu = menus.find((menu) => menu.label === "Project")?.entries.find((entry) => entry.kind === "submenu" && entry.label === "Node");
    return nodeSubmenu?.kind === "submenu" ? nodeSubmenu.entries.find((entry) => entry.kind !== "separator" && entry.label === label) : undefined;
  };

  it("adds a node to the shown stream, and renames and deletes the one node selected", () => {
    const commands = commandsCounted();
    const { onChosenByEntryId } = studioMenusSentToTheSystemMenuBar(studioMenusInTheSystemMenuBar(LAYOUT_WITH_NO_PRESET, CLOCK_NODE_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands));
    for (const entryId of ["Project › Node › Add node…", "Project › Node › Rename node…", "Project › Node › Delete node…"]) onChosenByEntryId.get(entryId)?.();
    expect(commands.addANodeToTheShownComp).toHaveBeenCalledOnce();
    expect(commands.renameTheSelectedNode).toHaveBeenCalledOnce();
    expect(commands.deleteTheSelectedNode).toHaveBeenCalledOnce();
  });

  it("dims Rename node… and Delete node… while no single node is selected, Add node… while no comp is shown or no area shows the Comp graph, and every entry while no project is open", () => {
    const commands = commandsCounted();
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, MAIN_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(nodeEntryOf(menus, "Add node…")).toMatchObject({ kind: "command" });
    expect(nodeEntryOf(menus, "Rename node…")).toEqual({ kind: "unavailable_command", label: "Rename node…", unavailableBecause: NO_NODE_SELECTED_REASON });
    expect(nodeEntryOf(menus, "Delete node…")).toEqual({ kind: "unavailable_command", label: "Delete node…", unavailableBecause: NO_NODE_SELECTED_REASON });
    const menusWithNoTab = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(nodeEntryOf(menusWithNoTab, "Add node…")).toEqual({ kind: "unavailable_command", label: "Add node…", unavailableBecause: NO_COMP_SHOWN_REASON });
    const menusWithNoCompGraph = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, { ...MAIN_SELECTED, is_the_comp_graph_shown: false }, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(nodeEntryOf(menusWithNoCompGraph, "Add node…")).toEqual({ kind: "unavailable_command", label: "Add node…", unavailableBecause: NO_COMP_GRAPH_SHOWN_REASON });
    const menusWithNoProject = studioMenuBarMenus("linux", null, CLOCK_NODE_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(nodeEntryOf(menusWithNoProject, "Rename node…")).toEqual({ kind: "unavailable_command", label: "Rename node…", unavailableBecause: NO_PROJECT_OPEN_REASON });
  });
});

describe("Back and Forward through the views the window showed", () => {
  it("sit in View on macOS on ⌘[ and ⌘], and atop Window on Linux on Alt ← and Alt →, each stepping its way", () => {
    const commands = commandsCounted();
    const canGoBothWays: StudioViewHistorySteps = { can_go_back: true, can_go_forward: true };
    const macViewMenu = studioMenusInTheSystemMenuBar(LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, canGoBothWays, UP_TO_DATE, commands).find((menu) => menu.label === "View")?.entries ?? [];
    expect(macViewMenu.slice(0, 2)).toMatchObject([
      { kind: "command", label: "Back", shortcutHint: "⌘[" },
      { kind: "command", label: "Forward", shortcutHint: "⌘]" },
    ]);
    const linuxMenus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, canGoBothWays, UP_TO_DATE, commands);
    const linuxWindowMenu = linuxMenus.find((menu) => menu.label === "Window")?.entries ?? [];
    expect(linuxWindowMenu.map((entry) => (entry.kind === "separator" ? "—" : entry.label))).toEqual(["Back", "Forward", "—", "Layout", "Maximize area", "New window"]);
    expect(linuxWindowMenu.slice(0, 2)).toMatchObject([{ shortcutHint: "Alt ←" }, { shortcutHint: "Alt →" }]);
    for (const entry of linuxWindowMenu.slice(0, 2)) if (entry.kind === "command") entry.onChosen();
    expect(commands.stepThroughTheViewHistory).toHaveBeenNthCalledWith(1, "back");
    expect(commands.stepThroughTheViewHistory).toHaveBeenNthCalledWith(2, "forward");
  });

  it("say why they wait while no view lies that way, and while no project is open", () => {
    const commands = commandsCounted();
    const menus = studioMenuBarMenus("linux", LAYOUT_WITH_NO_PRESET, NO_COMP_SELECTED, NO_VIEW_HISTORY, UP_TO_DATE, commands);
    expect(entryOf(menus, "Window", "Back")).toEqual({ kind: "unavailable_command", label: "Back", shortcutHint: "Alt ←", unavailableBecause: NO_VIEW_TO_GO_BACK_TO_REASON });
    expect(entryOf(menus, "Window", "Forward")).toEqual({ kind: "unavailable_command", label: "Forward", shortcutHint: "Alt →", unavailableBecause: NO_VIEW_TO_GO_FORWARD_TO_REASON });
    const menusWithNoProject = studioMenuBarMenus("linux", null, NO_COMP_SELECTED, { can_go_back: true, can_go_forward: true }, UP_TO_DATE, commands);
    expect(entryOf(menusWithNoProject, "Window", "Back")).toEqual({ kind: "unavailable_command", label: "Back", shortcutHint: "Alt ←", unavailableBecause: NO_PROJECT_OPEN_REASON });
  });
});

