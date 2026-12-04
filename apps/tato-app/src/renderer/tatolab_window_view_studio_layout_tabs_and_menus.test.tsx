// @vitest-environment happy-dom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectTransaction } from "../shared/tatolab_backend_contract";
import { mockStreamIdOf } from "../../mock/mock_stream_fixtures";
import { mountedWindowOverTheMock, textOf, pressAsAPointerDoes, systemMenuBarOverTheMock, chooseFromTheMenuBar, chooseFromTheMenuBarSubmenu, PULSE_STAGE_FOLDER, CAMERA_PROJECT, PULSE_STAGE_MAIN_STREAM, coreViewPage, inTheCoreView, outlinerRow, outlinerRowIds, AREAS_OF_THE_COMPOSITION_LAYOUT, AREAS_OF_THE_EDIT_LAYOUT, areaIdsShown, theAreasShownAre, keepThePulseStageLayout, cleanUpTheWindowsOfEarlierTests } from "./tatolab_window_view_test_support";

// Monaco left in the page listens on the document's body and rejects on events of every later test, so
// Code's editor here says Monaco didn't load; the code pane's text and saves are tested beside it.
vi.mock("@tatolab/tato-app-view-sdk/design_system/support/code_text_editor_monaco", () => {
  throw new Error("Monaco is not loaded in the window's tests.");
});

afterEach(cleanUpTheWindowsOfEarlierTests);

/** How many group rows the Outliner draws. */
function groupRowCount(): number {
  return outlinerRowIds().filter((rowId) => rowId.startsWith("group:")).length;
}

describe("the studio", () => {
  it("names a runtime older than this Studio in the status bar, whose panel shows the one notice", async () => {
    await mountedWindowOverTheMock("state=running&runtime_age=older");

    const runtimePhrase = await waitFor(() => document.querySelector<HTMLElement>("[data-studio-status-bar-runtime='of_another_age']") ?? expect.unreachable("no runtime of another age in the status bar"));
    expect(runtimePhrase.textContent).toBe("tatolabd 0.55.2 · older than this Studio");
    fireEvent.click(runtimePhrase);
    await waitFor(() => expect(screen.getByText("The runtime is older than this Studio")).toBeTruthy());
    expect(document.querySelectorAll("[data-runtime-of-another-age]")).toHaveLength(1);
  });

  it("opens the project on its default layout, the outliner showing the project's streams, the open tab's stream open on its nodes, each under its kind's mark and nothing else", async () => {
    await mountedWindowOverTheMock("state=running");

    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    const groupRow = expect.stringMatching(new RegExp(`^group:${PULSE_STAGE_MAIN_STREAM}/`));
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("kaleidoscope")));
    expect(outlinerRowIds()).toEqual([
      `stream:${PULSE_STAGE_MAIN_STREAM}`,
      groupRow,
      ...["clock", "beat", "follow", "set_pulse", "set_clock", "previous_pulse", "cue", "click", "speaker"].map(mainNodeRowId),
      groupRow,
      ...["canvas", "speed", "segments", "get_clock", "get_pulse", "orbits", "kaleidoscope", "glow", "title", "program"].map(mainNodeRowId),
      `stream:${mockStreamIdOf({ project_directory: PULSE_STAGE_FOLDER, stream_name: "recorder" })}`,
      `stream:${mockStreamIdOf({ project_directory: PULSE_STAGE_FOLDER, stream_name: "rehearsal" })}`,
    ]);
    expect(outlinerRow(`stream:${PULSE_STAGE_MAIN_STREAM}`).getAttribute("aria-level")).toBe("1");
    expect(coreViewPage("outliner").querySelector("[data-outliner] [data-tree-column-headings]")).toBeNull();
    expect(outlinerRow(`stream:${PULSE_STAGE_MAIN_STREAM}`).textContent).toBe("main");
    const pictureGroupRowId = outlinerRowIds().filter((rowId) => rowId.startsWith("group:"))[1] ?? expect.unreachable("no second group row");
    expect([outlinerRow(pictureGroupRowId).getAttribute("aria-level"), outlinerRow(pictureGroupRowId).textContent]).toEqual(["2", "Picture"]);
    const kindMarked = (rowId: string) => [outlinerRow(rowId).textContent, outlinerRow(rowId).querySelector("[data-tree-row-kind]")?.getAttribute("data-tree-row-kind")];
    expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-level")).toBe("3");
    expect(kindMarked(mainNodeRowId("kaleidoscope"))).toEqual(["Kaleidoscope", "shader"]);
    expect(kindMarked(mainNodeRowId("set_pulse"))).toEqual(["set_pulse", "process"]);
    expect(kindMarked(mainNodeRowId("glow"))).toEqual(["glow", "subgraph"]);
    expect(coreViewPage("outliner").body.textContent).not.toContain("rehearsal Pulse Stage");

    fireEvent.click(outlinerRow(mainNodeRowId("kaleidoscope")));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-selected")).toBe("true"));
    await waitFor(() => expect(coreViewPage("properties").querySelector<HTMLInputElement>('input[aria-label="Node name"]')?.value).toBe("Kaleidoscope"));
    // The heading is the node's name alone: its type, the same words, and its id stay out of it, the id copied from its menu.
    expect(coreViewPage("properties").querySelector("[data-properties-node-type]")).toBeNull();
    expect(coreViewPage("properties").querySelector('[data-properties-node-menu="kaleidoscope"]')).not.toBeNull();

    const outlinerFrame = document.querySelector<HTMLIFrameElement>('[data-studio-area="outliner"] iframe[data-tatolab-view="outliner"]') ?? expect.unreachable("no Outliner frame");
    expect(outlinerFrame.hasAttribute("sandbox")).toBe(false);
    expect(outlinerFrame.getAttribute("src")).toMatch(/\/core_views\/outliner\/index\.html$/);
  });

  it("selects nodes together with ⌘ in the outliner, the graph and Properties showing the same nodes, and groups them from the + menu", { timeout: 20_000 }, async () => {
    await mountedWindowOverTheMock("state=running");
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("kaleidoscope")));
    const groupsBefore = groupRowCount();

    fireEvent.click(outlinerRow(mainNodeRowId("kaleidoscope")));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-selected")).toBe("true"));
    fireEvent.click(outlinerRow(mainNodeRowId("glow")), { metaKey: true });
    await waitFor(() => expect(outlinerRow(mainNodeRowId("glow")).getAttribute("aria-selected")).toBe("true"));
    expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(coreViewPage("properties").body.textContent).toContain("Kaleidoscope, glow. Select one node to edit its config."));
    expect(coreViewPage("properties").body.textContent).toContain("2 nodes selected");
    const streamGraph = await waitFor(() => coreViewPage("stream_graph", "stream-graph").querySelector<HTMLElement>("[data-stream-graph]") ?? expect.unreachable("no stream graph drawn"));
    await waitFor(() => expect([...streamGraph.querySelectorAll<HTMLElement>("[data-node-graph-card][data-selected]")].map((card) => card.dataset.nodeGraphCard).sort()).toEqual(["glow", "kaleidoscope"]));

    pressAsAPointerDoes(coreViewPage("outliner").querySelector<HTMLElement>("[data-outliner-add-menu]") ?? expect.unreachable("no + menu"));
    fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>("[data-outliner-group-selected-nodes]") ?? expect.unreachable("no Group selected nodes")));
    await waitFor(() => expect(groupRowCount()).toBe(groupsBefore + 1), { timeout: 5000 });
  });

  it("groups the nodes selected in the outliner on F, and leaves F alone while nothing can be grouped", { timeout: 20_000 }, async () => {
    await mountedWindowOverTheMock("state=running");
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("orbits")));
    const groupsBefore = groupRowCount();
    expect(fireEvent.keyDown(outlinerRow(mainNodeRowId("orbits")), { key: "f" })).toBe(true);

    fireEvent.click(outlinerRow(mainNodeRowId("orbits")));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("orbits")).getAttribute("aria-selected")).toBe("true"));
    fireEvent.click(outlinerRow(mainNodeRowId("kaleidoscope")), { metaKey: true });
    await waitFor(() => expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-selected")).toBe("true"));
    await waitFor(() => expect(coreViewPage("properties").body.textContent).toContain("2 nodes selected"));
    expect(fireEvent.keyDown(outlinerRow(mainNodeRowId("kaleidoscope")), { key: "f" })).toBe(false);
    await waitFor(() => expect(groupRowCount()).toBe(groupsBefore + 1), { timeout: 5000 });
  });

  it("offers a node row's actions on a right-click, only those every selected node shares with several selected, and each one acts", { timeout: 30_000 }, async () => {
    await mountedWindowOverTheMock("state=running");
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    const outliner = () => coreViewPage("outliner");
    // The menu opens over the window, outside the Outliner's frame.
    const choice = (name: string) => document.querySelector<HTMLElement>(`[data-outliner-choice="${name}"]`);
    const choicesOffered = () => [...document.querySelectorAll<HTMLElement>("[data-outliner-choice]")].map((offered) => offered.dataset.outlinerChoice);
    const closeTheMenu = async () => {
      const anyChoice = document.querySelector<HTMLElement>("[data-outliner-choice]") ?? expect.unreachable("no menu open");
      fireEvent.keyDown(anyChoice, { key: "Escape" });
      await waitFor(() => expect(document.querySelector("[data-outliner-choice]")).toBeNull());
    };
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("kaleidoscope")));

    // A right-click on a row not selected selects it, and offers what can be done to it with the shortcuts that do it.
    fireEvent.contextMenu(outlinerRow(mainNodeRowId("kaleidoscope")));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("kaleidoscope")).getAttribute("aria-selected")).toBe("true"));
    await waitFor(() => expect(choicesOffered()).toEqual(["edit_code", "rename", "group", "collapse", "hide_pins", "delete"]));
    expect(choice("delete")?.textContent).toContain("⌫");
    expect(choice("rename")?.textContent).toContain("F2");
    await closeTheMenu();

    // With two selected, only what applies to both is offered, and Delete takes both away.
    fireEvent.click(outlinerRow(mainNodeRowId("glow")), { metaKey: true });
    await waitFor(() => expect(outlinerRow(mainNodeRowId("glow")).getAttribute("aria-selected")).toBe("true"));
    fireEvent.contextMenu(outlinerRow(mainNodeRowId("glow")));
    await waitFor(() => expect(choicesOffered()).toEqual(["group", "collapse", "hide_pins", "delete"]));
    fireEvent.click(choice("delete") ?? expect.unreachable("no Delete"));
    await waitFor(() => expect(outlinerRowIds()).not.toContain(mainNodeRowId("kaleidoscope")), { timeout: 5000 });
    expect(outlinerRowIds()).not.toContain(mainNodeRowId("glow"));

    // Rename turns the row's name into a field; Return renames the node, which stays selected by its new name.
    fireEvent.contextMenu(outlinerRow(mainNodeRowId("orbits")));
    fireEvent.click(await waitFor(() => choice("rename") ?? expect.unreachable("no Rename")));
    const nameField = await waitFor(() => outliner().querySelector<HTMLInputElement>("[data-tree-row-name-field]") ?? expect.unreachable("no name field"));
    expect(nameField.value).toBe("orbits");
    // The runtime casts the name typed, and the node stays selected by the name it took.
    fireEvent.change(nameField, { target: { value: "Big Spinner" } });
    fireEvent.keyDown(nameField, { key: "Enter" });
    fireEvent.blur(nameField);
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("big-spinner")), { timeout: 5000 });
    await waitFor(() => expect(outlinerRow(mainNodeRowId("big-spinner")).getAttribute("aria-selected")).toBe("true"));

    // F2 renames the selected node too, and Escape leaves its name as it was.
    fireEvent.keyDown(outlinerRow(mainNodeRowId("big-spinner")), { key: "F2" });
    const fieldAgain = await waitFor(() => outliner().querySelector<HTMLInputElement>("[data-tree-row-name-field]") ?? expect.unreachable("no name field on F2"));
    fireEvent.change(fieldAgain, { target: { value: "not kept" } });
    fireEvent.keyDown(fieldAgain, { key: "Escape" });
    fireEvent.blur(fieldAgain);
    await waitFor(() => expect(outliner().querySelector("[data-tree-row-name-field]")).toBeNull());
    expect(outlinerRowIds()).toContain(mainNodeRowId("big-spinner"));

    // ⌫ deletes the selected node.
    fireEvent.keyDown(outlinerRow(mainNodeRowId("big-spinner")), { key: "Backspace" });
    await waitFor(() => expect(outlinerRowIds()).not.toContain(mainNodeRowId("big-spinner")), { timeout: 5000 });
  });

  it("groups, hides and shows the pins of, and collapses into a subgraph every node selected, from a row's menu and from ⇧⌘G", { timeout: 30_000 }, async () => {
    await mountedWindowOverTheMock("state=running");
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    const choice = (name: string) => document.querySelector<HTMLElement>(`[data-outliner-choice="${name}"]`);
    const chooseOnTheRow = async (node: string, name: string) => {
      fireEvent.contextMenu(outlinerRow(mainNodeRowId(node)));
      fireEvent.click(await waitFor(() => choice(name) ?? expect.unreachable(`no ${name} on ${node}'s menu`)));
      await waitFor(() => expect(document.querySelector("[data-outliner-choice]")).toBeNull());
    };
    const streamGraph = await waitFor(() => coreViewPage("stream_graph", "stream-graph").querySelector<HTMLElement>("[data-stream-graph]") ?? expect.unreachable("no stream graph drawn"));
    const isCollapsed = (node: string) => streamGraph.querySelector<HTMLElement>(`[data-node-graph-card="${node}"]`)?.hasAttribute("data-collapsed");
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("canvas")));
    fireEvent.click(outlinerRow(mainNodeRowId("canvas")));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("canvas")).getAttribute("aria-selected")).toBe("true"));
    fireEvent.click(outlinerRow(mainNodeRowId("speed")), { metaKey: true });
    await waitFor(() => expect(outlinerRow(mainNodeRowId("speed")).getAttribute("aria-selected")).toBe("true"));
    expect(outlinerRow(mainNodeRowId("canvas")).getAttribute("aria-selected")).toBe("true");

    await chooseOnTheRow("speed", "hide_pins");
    await waitFor(() => expect([isCollapsed("canvas"), isCollapsed("speed")]).toEqual([true, true]), { timeout: 5000 });
    await chooseOnTheRow("speed", "show_pins");
    await waitFor(() => expect([isCollapsed("canvas"), isCollapsed("speed")]).toEqual([false, false]), { timeout: 5000 });

    const groupsBefore = groupRowCount();
    await chooseOnTheRow("speed", "group");
    await waitFor(() => expect(groupRowCount()).toBe(groupsBefore + 1), { timeout: 5000 });

    await waitFor(() => expect(outlinerRow(mainNodeRowId("speed")).getAttribute("aria-selected")).toBe("true"));
    expect(fireEvent.keyDown(outlinerRow(mainNodeRowId("speed")), { key: "G", metaKey: true, shiftKey: true })).toBe(false);
    await waitFor(() => expect(outlinerRowIds()).toContain(mainNodeRowId("subgraph")), { timeout: 5000 });
    expect(outlinerRowIds()).not.toContain(mainNodeRowId("speed"));
  });

  it("names the project once on macOS, at the start of the title row before the stream tabs, never on a tab", async () => {
    await mountedWindowOverTheMock("state=running");
    await waitFor(() => expect(document.querySelector("[data-studio-window-title]")?.textContent).toBe("Pulse Stage"));
    const streamTabs = within(await screen.findByRole("tablist", { name: "Open streams" }));
    await waitFor(() => expect(streamTabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main"]));
  });

  it("on Linux, draws the menus in a row of their own with the stream tabs under them, and leaves the project's name to the window's title bar", async () => {
    await mountedWindowOverTheMock("platform=linux&state=running");
    const streamTabs = await screen.findByRole("tablist", { name: "Open streams" });
    expect(document.querySelector("[data-studio-window-title]")).toBeNull();
    const menuRow = document.querySelector("[data-studio-menu-row]") ?? expect.unreachable("no menu row");
    expect(menuRow.querySelector("[data-studio-menu]")).not.toBeNull();
    expect(menuRow.contains(streamTabs)).toBe(false);
    expect(menuRow.compareDocumentPosition(streamTabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows a project's streams waiting on the runtime while it lists none", async () => {
    await mountedWindowOverTheMock("state=not-running");
    await waitFor(() => outlinerRow("streams-waiting"));
    expect(outlinerRow("streams-waiting").textContent).toBe("Streams not read yet");
  });

  it("moves through the outliner from the keyboard, opening and closing rows and selecting as it goes", async () => {
    await mountedWindowOverTheMock("state=running");
    const mainStreamRowId = `stream:${PULSE_STAGE_MAIN_STREAM}`;
    const rehearsalRowId = `stream:${mockStreamIdOf({ project_directory: PULSE_STAGE_FOLDER, stream_name: "rehearsal" })}`;
    await waitFor(() => outlinerRow(`node:${PULSE_STAGE_MAIN_STREAM}/clock`));
    const beatGroupRowId = outlinerRowIds().find((rowId) => rowId.startsWith("group:")) ?? expect.unreachable("no group row");
    const tree = inTheCoreView("outliner").getByRole("tree", { name: "Outliner" });
    outlinerRow(mainStreamRowId).focus();

    fireEvent.keyDown(tree, { key: "End" });
    expect(coreViewPage("outliner").activeElement).toBe(outlinerRow(rehearsalRowId));
    await waitFor(() => expect(outlinerRow(rehearsalRowId).getAttribute("aria-selected")).toBe("true"));
    fireEvent.keyDown(tree, { key: "Home" });
    await waitFor(() => expect(outlinerRow(mainStreamRowId).getAttribute("aria-selected")).toBe("true"));
    fireEvent.keyDown(tree, { key: "ArrowLeft" });
    await waitFor(() => expect(outlinerRow(mainStreamRowId).getAttribute("aria-expanded")).toBe("false"));
    fireEvent.keyDown(tree, { key: "ArrowRight" });
    await waitFor(() => expect(outlinerRow(mainStreamRowId).getAttribute("aria-expanded")).toBe("true"));
    await waitFor(() => expect(outlinerRowIds()).toContain(`node:${PULSE_STAGE_MAIN_STREAM}/clock`));
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    await waitFor(() => expect(coreViewPage("outliner").activeElement).toBe(outlinerRow(beatGroupRowId)));
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    await waitFor(() => expect(outlinerRow(`node:${PULSE_STAGE_MAIN_STREAM}/clock`).getAttribute("aria-selected")).toBe("true"));
    fireEvent.keyDown(tree, { key: "ArrowLeft" });
    await waitFor(() => expect(coreViewPage("outliner").activeElement).toBe(outlinerRow(beatGroupRowId)));
    fireEvent.keyDown(tree, { key: "ArrowLeft" });
    await waitFor(() => expect(outlinerRow(beatGroupRowId).getAttribute("aria-expanded")).toBe("false"));
    fireEvent.keyDown(tree, { key: "ArrowLeft" });
    expect(coreViewPage("outliner").activeElement).toBe(outlinerRow(mainStreamRowId));
  });

  it("opens a stream's tab from the outliner and from the app's request, shows one tab per stream, and closes it", async () => {
    let askToShowAStream: (streamId: string) => void = () => expect.unreachable("the window did not listen for stream requests");
    await mountedWindowOverTheMock("state=running", {
      onStreamPageRequested: (listener) => {
        askToShowAStream = listener;
        return () => undefined;
      },
    });
    await waitFor(() => outlinerRow(`stream:${PULSE_STAGE_MAIN_STREAM}`));
    await waitFor(() => expect(within(screen.getByRole("tablist", { name: "Open streams" })).getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main"]));

    fireEvent.doubleClick(outlinerRow(`stream:${PULSE_STAGE_MAIN_STREAM}`));
    fireEvent.keyDown(inTheCoreView("outliner").getByRole("tree", { name: "Outliner" }), { key: "Enter" });
    const cameraStream = mockStreamIdOf({ project_directory: CAMERA_PROJECT, stream_name: "main" });
    act(() => askToShowAStream(cameraStream));

    const streamTabs = within(screen.getByRole("tablist", { name: "Open streams" }));
    expect(streamTabs.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["main", "camera"]);
    expect(streamTabs.getAllByRole("tab").map((tab) => tab.getAttribute("aria-selected"))).toEqual(["false", "true"]);
    fireEvent.click(screen.getByRole("button", { name: "Close camera" }));
    expect(streamTabs.getAllByRole("tab").map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true"]);
  });

  it("pauses and resumes the open project's global clock from its dialog, which the status bar's Global clock and Project › Global clock (experimental)… open, and from Ctrl Shift F, every node still running", async () => {
    await mountedWindowOverTheMock("state=running&platform=linux");
    const globalClockButton = () => document.querySelector<HTMLElement>("[data-studio-status-bar] [data-studio-status-bar-global-clock]") ?? expect.unreachable("no Global clock in the status bar");
    const globalClockDialog = () => document.querySelector<HTMLElement>("[data-global-clock-dialog]");
    const clockShown = () => [textOf("[data-global-clock-state]"), document.querySelector("[data-global-clock-face]")?.getAttribute("data-global-clock-face"), textOf("[data-global-clock-action]"), globalClockButton().textContent];
    await waitFor(() => expect(globalClockButton().textContent).toBe("Global clock"));
    expect(document.querySelector("[data-studio-title-row] [data-studio-time-hold]")).toBeNull();

    fireEvent.click(globalClockButton());
    await waitFor(() => expect(globalClockDialog()).not.toBeNull());
    expect(textOf("[data-global-clock-dialog]")).toContain("Experimental");
    expect(textOf("[data-global-clock-dialog]")).toContain("Cameras and other live sources keep streaming");
    await waitFor(() => expect(clockShown()).toEqual(["Running", "running", "Pause clock", "Global clock"]));
    fireEvent.click(screen.getByRole("button", { name: "Pause clock" }));
    await waitFor(() => expect(clockShown()).toEqual(["Paused", "still", "Resume clock", "Global clock · paused"]));
    // The clock's dialog leaves its own shortcut working.
    fireEvent.keyDown(document, { key: "F", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(clockShown()).toEqual(["Running", "running", "Pause clock", "Global clock"]));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(globalClockDialog()).toBeNull());

    fireEvent.keyDown(document, { key: "F", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(globalClockButton().textContent).toBe("Global clock · paused"));
    await chooseFromTheMenuBar("Project", /^Global clock \(experimental\)…/);
    await waitFor(() => expect(clockShown()).toEqual(["Paused", "still", "Resume clock", "Global clock · paused"]));
    fireEvent.click(screen.getByRole("button", { name: "Resume clock" }));
    await waitFor(() => expect(clockShown()).toEqual(["Running", "running", "Pause clock", "Global clock"]));
    // Pausing the clock is a fact about time: the outliner still lists the project's stream, and nothing offers to stop it.
    expect(document.body.textContent).not.toMatch(/\b(Stop|Stopped|Play)\b/);
  });

  it("says inside the global clock dialog why a pause was refused, and not again over the window once the dialog closes", async () => {
    await mountedWindowOverTheMock("state=running&platform=linux", {
      setOpenProjectTimeHeld: async () => {
        throw "set_stream_time_held failed: the stream is not loaded";
      },
    });
    fireEvent.click(await waitFor(() => document.querySelector<HTMLElement>("[data-studio-status-bar-global-clock]") ?? expect.unreachable("no Global clock")));
    fireEvent.click(await screen.findByRole("button", { name: "Pause clock" }));
    await waitFor(() => expect(textOf("[data-explanation-dialog-refusal]")).toContain("The clock wasn't paused: set_stream_time_held failed"));
    expect(document.querySelector("[data-project-time-hold-refusal]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.querySelector("[data-global-clock-dialog]")).toBeNull());
    expect(document.querySelector("[data-project-time-hold-refusal]")).toBeNull();

    fireEvent.keyDown(document, { key: "F", ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(textOf("[data-project-time-hold-refusal]")).toContain("The clock wasn't paused"));
  });

  it("on Linux, makes a stream from Project › Stream › New stream… and opens its tab, renames it once it is selected in the outliner, and deletes it once the question naming it is answered", async () => {
    await mountedWindowOverTheMock("state=running&platform=linux");
    const streamTabNames = () => within(screen.getByRole("tablist", { name: "Open streams" })).getAllByRole("tab").map((tab) => tab.textContent);
    const outlinerRowNamed = (name: string) => [...coreViewPage("outliner").querySelectorAll<HTMLElement>("[data-outliner] [data-tree-row-id]")].find((row) => row.textContent === name);
    await waitFor(() => expect(streamTabNames()).toEqual(["main"]));

    await chooseFromTheMenuBarSubmenu("Project", "Stream", /^New stream…/);
    const newStreamName = await waitFor(() => document.querySelector<HTMLInputElement>("[data-name-form-dialog=\"new_stream\"] [data-naming-dialog-name]") ?? expect.unreachable("no New stream dialog"));
    fireEvent.change(newStreamName, { target: { value: "  " } });
    fireEvent.keyDown(newStreamName, { key: "Enter" });
    expect(document.querySelector("[data-name-form-dialog]")).not.toBeNull();
    fireEvent.change(newStreamName, { target: { value: "Lobby preview" } });
    fireEvent.keyDown(newStreamName, { key: "Enter" });
    await waitFor(() => expect(document.querySelector("[data-name-form-dialog]")).toBeNull());
    await waitFor(() => expect(streamTabNames()).toEqual(["main", "Lobby preview"]));
    await waitFor(() => expect(coreViewPage("outliner").querySelector("[data-tree-row-current]")?.textContent).toBe("Lobby preview"));

    const projectMenuTrigger = document.querySelector<HTMLElement>("[data-studio-menu=\"Project\"]") ?? expect.unreachable("no Project menu");
    pressAsAPointerDoes(projectMenuTrigger);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Stream" }));
    expect((await screen.findByRole("menuitem", { name: /^Rename stream…/ })).getAttribute("aria-disabled")).toBe("true");
    pressAsAPointerDoes(projectMenuTrigger);
    await waitFor(() => expect(screen.queryByRole("menuitem", { name: /^Rename stream…/ })).toBeNull());
    fireEvent.click(outlinerRowNamed("Lobby preview") ?? expect.unreachable("no Lobby preview row"));
    await chooseFromTheMenuBarSubmenu("Project", "Stream", /^Rename stream…/);
    const newName = await waitFor(() => document.querySelector<HTMLInputElement>("[data-name-form-dialog=\"rename_stream\"] [data-naming-dialog-name]") ?? expect.unreachable("no Rename stream dialog"));
    expect(newName.value).toBe("Lobby preview");
    fireEvent.change(newName, { target: { value: "Lobby loop" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    await waitFor(() => expect(streamTabNames()).toEqual(["main", "Lobby loop"]));

    await chooseFromTheMenuBarSubmenu("Project", "Stream", /^Delete stream…/);
    await waitFor(() => expect(textOf("[data-delete-stream-dialog]")).toContain("Delete “Lobby loop”?"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(streamTabNames()).toEqual(["main"]));
    expect(outlinerRowNamed("Lobby loop")).toBeUndefined();
    pressAsAPointerDoes(projectMenuTrigger);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Stream" }));
    expect((await screen.findByRole("menuitem", { name: /^Rename stream…/ })).getAttribute("aria-disabled")).toBe("true");
  });

  it("adds a node to the shown stream through the Stream graph's own search, and renames and deletes the node selected, from Project › Node, each an edit Undo and Redo step", async () => {
    await mountedWindowOverTheMock("state=running&platform=linux");
    const mainNodeRowId = (node: string) => `node:${PULSE_STAGE_MAIN_STREAM}/${node}`;
    const outlinerNodeRows = () => outlinerRowIds().filter((rowId) => rowId.startsWith(`node:${PULSE_STAGE_MAIN_STREAM}/`));
    const isRenameNodeDimmed = async () => {
      pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-menu=\"Project\"]") ?? expect.unreachable("no Project menu"));
      fireEvent.click(await screen.findByRole("menuitem", { name: "Node" }));
      const isDimmed = (await screen.findByRole("menuitem", { name: /^Rename node…/ })).getAttribute("aria-disabled") === "true";
      fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
      pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-menu=\"Project\"]") ?? expect.unreachable("no Project menu"));
      await waitFor(() => expect(screen.queryByRole("menuitem", { name: /^Rename node…/ })).toBeNull());
      return isDimmed;
    };
    await waitFor(() => outlinerRow(mainNodeRowId("kaleidoscope")));
    expect(await isRenameNodeDimmed()).toBe(true);

    fireEvent.click(outlinerRow(mainNodeRowId("kaleidoscope")));
    await chooseFromTheMenuBarSubmenu("Project", "Node", /^Rename node…/);
    const newName = await waitFor(() => document.querySelector<HTMLInputElement>("[data-name-form-dialog=\"rename_node\"] [data-naming-dialog-name]") ?? expect.unreachable("no Rename node dialog"));
    expect(newName.value).toBe("kaleidoscope");
    fireEvent.change(newName, { target: { value: "Mirror Ball" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    await waitFor(() => expect(outlinerRow(mainNodeRowId("mirror-ball")).getAttribute("aria-selected")).toBe("true"));
    expect(outlinerNodeRows()).not.toContain(mainNodeRowId("kaleidoscope"));
    expect(document.querySelector("[data-node-menu-refusal]")).toBeNull();

    await chooseFromTheMenuBarSubmenu("Project", "Node", /^Delete node…/);
    await waitFor(() => expect(textOf("[data-delete-node-dialog]")).toContain("Delete “"));
    const nodeRowsBeforeTheDelete = outlinerNodeRows().length;
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(outlinerNodeRows()).toHaveLength(nodeRowsBeforeTheDelete - 1));
    expect(outlinerNodeRows()).not.toContain(mainNodeRowId("mirror-ball"));
    expect(document.querySelector("[data-node-menu-refusal]")).toBeNull();
    expect(await isRenameNodeDimmed()).toBe(true);
    await chooseFromTheMenuBar("Edit", /^Undo/);
    await waitFor(() => expect(outlinerNodeRows()).toContain(mainNodeRowId("mirror-ball")));
    await chooseFromTheMenuBar("Edit", /^Redo/);
    await waitFor(() => expect(outlinerNodeRows()).not.toContain(mainNodeRowId("mirror-ball")));

    await chooseFromTheMenuBarSubmenu("Project", "Node", /^Add node…/);
    const streamGraph = coreViewPage("stream_graph", "stream-graph");
    const search = await waitFor(() => streamGraph.querySelector<HTMLElement>(`[data-stream-graph-node-type-search="${PULSE_STAGE_MAIN_STREAM}"]`) ?? expect.unreachable("the Stream graph opened no node type search"));
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-studio-area="stream-graph"] iframe')));
    const firstNodeType = await waitFor(() => within(search).getAllByRole("option")[0] ?? expect.unreachable("the search offers no node type"));
    fireEvent.click(firstNodeType);
    await waitFor(() => expect(outlinerNodeRows()).toHaveLength(nodeRowsBeforeTheDelete));
    expect(streamGraph.querySelector("[data-stream-graph-node-type-search]")).toBeNull();
  });

  it("says in the runtime's words why New stream made no stream, and keeps the dialog open", async () => {
    await mountedWindowOverTheMock("state=running&platform=linux", {
      createStreamInTheOpenProject: async () => {
        throw "create_stream failed: streams/lobby_preview.json already holds a stream asset";
      },
    });
    await chooseFromTheMenuBarSubmenu("Project", "Stream", /^New stream…/);
    const newStreamName = await waitFor(() => document.querySelector<HTMLInputElement>("[data-naming-dialog-name]") ?? expect.unreachable("no New stream dialog"));
    fireEvent.change(newStreamName, { target: { value: "Lobby preview" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(textOf("[data-naming-dialog-refusal]")).toContain("streams/lobby_preview.json already holds a stream asset"));
    expect(document.querySelector("[data-name-form-dialog]")).not.toBeNull();
  });

  it("closes the shown tab with ⌘W, reopens it with ⇧⌘T, and moves between tabs with ⌃Tab and ⌃⇧Tab, none of them behind a dialog", async () => {
    let askToShowAStream: (streamId: string) => void = () => expect.unreachable("the window did not listen for stream requests");
    await mountedWindowOverTheMock("state=running", {
      onStreamPageRequested: (listener) => {
        askToShowAStream = listener;
        return () => undefined;
      },
    });
    const streamTabs = () => within(screen.getByRole("tablist", { name: "Open streams", hidden: true })).getAllByRole("tab", { hidden: true });
    const shownTabName = () => streamTabs().find((tab) => tab.getAttribute("aria-selected") === "true")?.textContent;
    await waitFor(() => expect(streamTabs().map((tab) => tab.textContent)).toEqual(["main"]));
    act(() => askToShowAStream(mockStreamIdOf({ project_directory: CAMERA_PROJECT, stream_name: "main" })));
    expect(shownTabName()).toBe("camera");

    fireEvent.keyDown(document, { key: "Tab", ctrlKey: true });
    expect(shownTabName()).toBe("main");
    fireEvent.keyDown(document, { key: "Tab", ctrlKey: true, shiftKey: true });
    expect(shownTabName()).toBe("camera");

    fireEvent.keyDown(document, { key: "w", metaKey: true });
    expect(streamTabs().map((tab) => tab.textContent)).toEqual(["main"]);
    fireEvent.keyDown(document, { key: "T", metaKey: true, shiftKey: true });
    expect(streamTabs().map((tab) => tab.textContent)).toEqual(["main", "camera"]);
    expect(shownTabName()).toBe("camera");

    fireEvent.keyDown(document, { key: ",", metaKey: true });
    await waitFor(() => expect(document.querySelector("[role=dialog]")).not.toBeNull());
    fireEvent.keyDown(document, { key: "w", metaKey: true });
    fireEvent.keyDown(document, { key: "Tab", ctrlKey: true });
    expect(streamTabs().map((tab) => tab.textContent)).toEqual(["main", "camera"]);
    expect(shownTabName()).toBe("camera");
  });

  it("on macOS, offers the Project menu in the system menu bar, its Stream submenu renaming and deleting only a stream selected in the outliner, and no tab entries", async () => {
    const { backendChanges, menusShownLast, chooseFromTheSystemMenuBar } = systemMenuBarOverTheMock();
    await mountedWindowOverTheMock("state=running", backendChanges);
    await waitFor(() => expect(within(screen.getByRole("tablist", { name: "Open streams" })).getAllByRole("tab")).toHaveLength(1));
    const projectMenu = () => menusShownLast().find((menu) => menu.label === "Project") ?? expect.unreachable("no Project menu");
    const streamEntry = (label: string) => {
      const streamSubmenu = projectMenu().entries.find((entry) => entry.kind === "submenu" && entry.label === "Stream");
      return (streamSubmenu?.kind === "submenu" ? streamSubmenu.entries.find((entry) => entry.kind === "command" && entry.label === label) : undefined) ?? expect.unreachable(`no ${label}`);
    };
    await waitFor(() => expect(streamEntry("New stream…")).toMatchObject({ shortcut_hint: null, unavailable_because: null }));
    expect(streamEntry("Rename stream…")).toMatchObject({ unavailable_because: "Select a stream in the Outliner first" });
    expect(JSON.stringify(menusShownLast())).not.toMatch(/Close tab|Reopen closed tab|Next tab|Previous tab/);

    fireEvent.click(await waitFor(() => outlinerRow(`stream:${PULSE_STAGE_MAIN_STREAM}`)));
    await waitFor(() => expect(streamEntry("Rename stream…")).toMatchObject({ unavailable_because: null }));
    chooseFromTheSystemMenuBar("Project › Stream › Rename stream…");
    await waitFor(() => expect((document.querySelector<HTMLInputElement>("[data-name-form-dialog=\"rename_stream\"] [data-naming-dialog-name]") ?? expect.unreachable("no Rename stream dialog")).value).toBe("main"));
  });

  it("applies the saved presets with ⌘1 to ⌘9 in their order, and leaves the layout as it is on a digit with no preset", async () => {
    keepThePulseStageLayout({
      presets_saved: [
        { title: "Graph alone", layout: { kind: "area", area_id: "stream-graph", view_type_id: "stream_graph" } },
        { title: "Viewer alone", layout: { kind: "area", area_id: "viewer", view_type_id: "viewer" } },
      ],
    });
    await mountedWindowOverTheMock("state=running");
    await theAreasShownAre(AREAS_OF_THE_COMPOSITION_LAYOUT);

    fireEvent.keyDown(document, { key: "2", metaKey: true });
    await theAreasShownAre(["viewer"]);
    fireEvent.keyDown(document, { key: "1", metaKey: true });
    await theAreasShownAre(["stream-graph"]);
    fireEvent.keyDown(document, { key: "3", metaKey: true });
    await act(() => new Promise<void>((settled) => setTimeout(settled, 50)));
    expect(areaIdsShown()).toEqual(["stream-graph"]);
  });

  it("steps back and forward through the layouts shown with the mouse's back and forward buttons, and with ⌘[ and ⌘]", async () => {
    keepThePulseStageLayout({ presets_saved: [{ title: "Viewer alone", layout: { kind: "area", area_id: "viewer", view_type_id: "viewer" } }] });
    await mountedWindowOverTheMock("state=running");
    await theAreasShownAre(AREAS_OF_THE_COMPOSITION_LAYOUT);
    fireEvent.keyDown(document, { key: "1", metaKey: true });
    await theAreasShownAre(["viewer"]);

    expect(fireEvent.mouseDown(document.body, { button: 3 })).toBe(false);
    expect(fireEvent.mouseUp(document.body, { button: 3 })).toBe(false);
    await theAreasShownAre(AREAS_OF_THE_COMPOSITION_LAYOUT);
    fireEvent.mouseUp(document.body, { button: 4 });
    await theAreasShownAre(["viewer"]);
    expect(fireEvent.keyDown(document, { key: "[", metaKey: true })).toBe(false);
    await theAreasShownAre(AREAS_OF_THE_COMPOSITION_LAYOUT);
    fireEvent.keyDown(document, { key: "]", metaKey: true });
    await theAreasShownAre(["viewer"]);
  });

  it("on Linux, steps back and forward with Alt ← and Alt → and from Window › Back, and leaves the keys to a text field holding the focus", async () => {
    await mountedWindowOverTheMock("platform=linux&state=running");
    const isTheViewerExpanded = () => document.querySelector('[data-studio-area="viewer"]')?.hasAttribute("data-studio-area-expanded") ?? false;
    const expand = () => coreViewPage("viewer", "viewer").querySelector<HTMLElement>("[data-viewer-expand]") ?? expect.unreachable("no Expand in the visualizer's toolbar");
    // The view toggles from the expansion it last heard, so Expand works once that has crossed its port.
    await waitFor(() => expect(expand().getAttribute("aria-pressed")).toBe("false"));
    // The frame's page can be replaced while it loads, taking the button found with it, so each try presses the one shown now.
    await waitFor(() => {
      if (!isTheViewerExpanded()) fireEvent.click(expand());
      expect(isTheViewerExpanded()).toBe(true);
    });

    const textField = document.body.appendChild(document.createElement("input"));
    expect(fireEvent.keyDown(textField, { key: "ArrowLeft", altKey: true })).toBe(true);
    textField.remove();
    await act(() => new Promise<void>((settled) => setTimeout(settled, 50)));
    expect(isTheViewerExpanded()).toBe(true);
    expect(fireEvent.keyDown(document, { key: "ArrowLeft", altKey: true })).toBe(false);
    await waitFor(() => expect(isTheViewerExpanded()).toBe(false));
    fireEvent.keyDown(document, { key: "ArrowRight", altKey: true });
    await waitFor(() => expect(isTheViewerExpanded()).toBe(true));
    await chooseFromTheMenuBar("Window", /^Back/);
    await waitFor(() => expect(isTheViewerExpanded()).toBe(false));
  });

  it("expands the Node visualizer to fill the window from its toolbar, and puts the layout back with Esc or Expand again", async () => {
    await mountedWindowOverTheMock("state=running");
    const viewerArea = () => document.querySelector<HTMLElement>('[data-studio-area="viewer"]') ?? expect.unreachable("no viewer area");
    const expand = () => coreViewPage("viewer", "viewer").querySelector<HTMLElement>("[data-viewer-expand]") ?? expect.unreachable("no Expand in the visualizer's toolbar");
    await waitFor(() => expect(expand().closest('[role="toolbar"]')?.getAttribute("aria-label")).toBe("Node visualizer tools"));
    expect(viewerArea().hasAttribute("data-studio-area-expanded")).toBe(false);

    fireEvent.click(expand());
    await waitFor(() => expect(viewerArea().hasAttribute("data-studio-area-expanded")).toBe(true));
    await waitFor(() => expect(expand().getAttribute("aria-pressed")).toBe("true"));
    expect(document.querySelectorAll("[data-studio-area-expanded]")).toHaveLength(1);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(viewerArea().hasAttribute("data-studio-area-expanded")).toBe(false));

    await waitFor(() => expect(expand().getAttribute("aria-pressed")).toBe("false"));
    fireEvent.click(expand());
    await waitFor(() => expect(viewerArea().hasAttribute("data-studio-area-expanded")).toBe(true));
    // The view toggles from the expansion it last heard, which crosses its port after the area expands.
    await waitFor(() => expect(expand().getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(expand());
    await waitFor(() => expect(viewerArea().hasAttribute("data-studio-area-expanded")).toBe(false));
  });

  it("undoes and redoes the person's last edit with ⌘Z and ⇧⌘Z, and leaves ⌘Z to a text field holding the focus", async () => {
    const asked: string[] = [];
    const transactionAnswered = (undoOrRedo: string): ProjectTransaction => ({
      format_version: 2,
      transaction: `${undoOrRedo}-1`,
      commit: "c1",
      parent_commit: null,
      author_kind: "person",
      author_name: "sam",
      operations: [],
      inverse_operations: [],
      undoes: undoOrRedo === "undo" ? "t1" : null,
      redoes: undoOrRedo === "redo" ? "t1" : null,
      idempotency_key: null,
      undo_state: null,
      applied_at: "2026-11-10T12:00:00Z",
    });
    await mountedWindowOverTheMock("state=running", {
      readThePersonEditingInStudio: async () => ({ kind: "person", name: "sam" }),
      undoInTheOpenProject: async (author) => {
        asked.push(`undo by ${author.name}`);
        return transactionAnswered("undo");
      },
      redoInTheOpenProject: async (author) => {
        asked.push(`redo by ${author.name}`);
        return transactionAnswered("redo");
      },
    });
    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);

    fireEvent.keyDown(document, { key: "z", metaKey: true });
    await waitFor(() => expect(asked).toEqual(["undo by sam"]));
    fireEvent.keyDown(document, { key: "Z", metaKey: true, shiftKey: true });
    await waitFor(() => expect(asked).toEqual(["undo by sam", "redo by sam"]));

    const textField = document.createElement("input");
    document.body.append(textField);
    fireEvent.keyDown(textField, { key: "z", metaKey: true });
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    document.body.append(checkbox);
    fireEvent.keyDown(checkbox, { key: "z", metaKey: true });
    await waitFor(() => expect(asked).toEqual(["undo by sam", "redo by sam", "undo by sam"]));
    textField.remove();
    checkbox.remove();
  });

  it("says in the runtime's words that nothing was undone when ⌘Z finds nothing left to undo", async () => {
    await mountedWindowOverTheMock("state=running", {
      readThePersonEditingInStudio: async () => ({ kind: "person", name: "Sam" }),
      undoInTheOpenProject: () => Promise.reject(new Error("undo failed: Sam has no transaction left to undo")),
    });
    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);

    fireEvent.keyDown(document, { key: "z", metaKey: true });
    const notice = await waitFor(() => document.querySelector<HTMLElement>("[data-project-edit-refusal]") ?? expect.unreachable("no notice"));
    expect(notice.textContent).toContain("Nothing was undone");
    expect(notice.textContent).toContain("Sam has no transaction left to undo");
  });

  it("on Linux, reshapes the layout from the window's own Window › Layout", async () => {
    await mountedWindowOverTheMock("platform=linux&state=running");
    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);

    pressAsAPointerDoes(await waitFor(() => document.querySelector<HTMLElement>('[data-studio-menu="Window"]') ?? expect.unreachable("no Window menu")));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Layout" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Shape" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Single" }));
    await theAreasShownAre(["stream-graph"]);
  });

  it("draws no player control in the title row and no Run menu on Linux, and leaves F5 and Shift F5 to the page", async () => {
    await mountedWindowOverTheMock("platform=linux&state=running");
    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);
    const titleRow = document.querySelector<HTMLElement>("[data-studio-title-row]") ?? expect.unreachable("no title row");
    expect(within(titleRow).queryByRole("button", { name: /Play|Pause|Stop|Resume/ })).toBeNull();
    expect([...document.querySelectorAll<HTMLElement>("[data-studio-menu]")].map((menu) => menu.dataset.studioMenu)).toEqual(["File", "Edit", "Add", "Project", "Window", "Help"]);

    expect(fireEvent.keyDown(document, { key: "F5" })).toBe(true);
    expect(fireEvent.keyDown(document, { key: "F5", shiftKey: true })).toBe(true);
  });

  it("hides the layout's left and right areas from the title row's buttons, reshapes it from the layout menu, and saves it as a preset", async () => {
    await mountedWindowOverTheMock("state=running");
    const edgeButton = (edge: string) => document.querySelector<HTMLElement>(`[data-studio-layout-edge="${edge}"]`) ?? expect.unreachable(`no ${edge} edge button`);
    await waitFor(() => expect(areaIdsShown()).toEqual(["outliner", "stream-graph", "viewer", "properties"]));
    expect(document.querySelector("[data-studio-layout-edge=bottom]")).toBeNull();

    fireEvent.click(edgeButton("left"));
    await waitFor(() => expect(areaIdsShown()).toEqual(["stream-graph", "viewer", "properties"]));
    expect(edgeButton("left").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(edgeButton("right"));
    await waitFor(() => expect(areaIdsShown()).toEqual(["stream-graph"]));
    fireEvent.click(edgeButton("left"));
    fireEvent.click(edgeButton("right"));
    await waitFor(() => expect(areaIdsShown()).toEqual(["outliner", "stream-graph", "viewer", "properties"]));

    pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-layout-menu]") ?? expect.unreachable("no layout menu button"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Shape" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Two rows" }));
    await waitFor(() => expect(areaIdsShown()).toEqual(["stream-graph", "outliner"]));
    await waitFor(() => expect(edgeButton("bottom")).not.toBeNull());

    pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-layout-menu]") ?? expect.unreachable("no layout menu button"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Save layout as preset…" }));
    const presetDialog = await waitFor(() => document.querySelector<HTMLElement>('[data-name-form-dialog="save_layout_preset"]') ?? expect.unreachable("no Save layout as preset dialog"));
    fireEvent.change(within(presetDialog).getByRole("textbox"), { target: { value: "Show night" } });
    fireEvent.click(within(presetDialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(document.querySelector('[data-name-form-dialog="save_layout_preset"]')).toBeNull());

    pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-layout-menu]") ?? expect.unreachable("no layout menu button"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Shape" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Single" }));
    await theAreasShownAre(["stream-graph"]);
    pressAsAPointerDoes(document.querySelector<HTMLElement>("[data-studio-layout-menu]") ?? expect.unreachable("no layout menu button"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Show night ⌘1" }));
    await theAreasShownAre(["stream-graph", "outliner"]);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.keyDown(document, { key: "1", metaKey: true });
    await theAreasShownAre(["stream-graph", "outliner"]);
  });

  it("on macOS, draws no menus of its own and shows them in the system menu bar, where Window › Layout reshapes the layout", async () => {
    const { backendChanges, menusShownLast, chooseFromTheSystemMenuBar } = systemMenuBarOverTheMock();
    await mountedWindowOverTheMock("state=running", backendChanges);
    await theAreasShownAre(AREAS_OF_THE_EDIT_LAYOUT);
    expect(document.querySelector("[data-studio-menu]")).toBeNull();
    expect(document.querySelector("[data-studio-title-row]")).not.toBeNull();
    expect(menusShownLast().map((menu) => [menu.label, menu.system_menu])).toEqual([
      ["Tato Studio", "app"],
      ["File", null],
      ["Edit", null],
      ["Add", null],
      ["Project", null],
      ["View", null],
      ["Window", "window"],
      ["Help", "help"],
    ]);

    expect(menusShownLast().find((menu) => menu.label === "Window")?.entries[2]).toMatchObject({
      kind: "submenu",
      label: "Layout",
      entries: expect.arrayContaining([
        { kind: "command", entry_id: "Window › Layout › Composition", label: "Composition", shortcut_hint: null, unavailable_because: null },
        expect.objectContaining({ kind: "submenu", label: "Shape", entries: expect.arrayContaining([{ kind: "command", entry_id: "Window › Layout › Shape › Single", label: "Single", shortcut_hint: null, unavailable_because: null }]) }),
      ]),
    });
    await chooseFromTheSystemMenuBar("Window › Layout › Shape › Single");
    await theAreasShownAre(["stream-graph"]);
  });
});
