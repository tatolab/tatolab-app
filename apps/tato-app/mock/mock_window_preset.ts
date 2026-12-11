import type { TatolabPlatform } from "../src/shared/tatolab_backend_contract";
import { STUDIO_LAYOUT_SHAPES } from "../src/renderer/studio_shell/studio_layout_shapes";

const PRESET_STEP_TIMEOUT_MILLISECONDS = 3000;
const PRESET_POLL_MILLISECONDS = 40;

/** The first element `selector` matches in the window, or else in a view's frame; a core view's frame is on the window's origin, so its page is reachable. */
function queryTheWindowAndItsViewFrames<ElementType extends Element>(selector: string): ElementType | null {
  const inTheWindow = document.querySelector<ElementType>(selector);
  if (inTheWindow !== null) return inTheWindow;
  for (const viewFrame of document.querySelectorAll<HTMLIFrameElement>("iframe[data-tatolab-view]")) {
    const inTheFrame = viewFrame.contentDocument?.querySelector<ElementType>(selector) ?? null;
    if (inTheFrame !== null) return inTheFrame;
  }
  return null;
}

/** Resolves with the first element `selector` matches once it is in the page or a view's frame, or `null` after `timeoutMilliseconds`. */
function waitForElement<ElementType extends Element>(selector: string, timeoutMilliseconds = PRESET_STEP_TIMEOUT_MILLISECONDS): Promise<ElementType | null> {
  const startedAt = performance.now();
  return new Promise((resolve) => {
    const look = () => {
      const element = queryTheWindowAndItsViewFrames<ElementType>(selector);
      if (element) resolve(element);
      else if (performance.now() - startedAt > timeoutMilliseconds) resolve(null);
      else window.setTimeout(look, PRESET_POLL_MILLISECONDS);
    };
    look();
  });
}

async function clickWhenShown(selector: string, timeoutMilliseconds = PRESET_STEP_TIMEOUT_MILLISECONDS): Promise<boolean> {
  const element = await waitForElement<HTMLElement>(selector, timeoutMilliseconds);
  element?.click();
  return element !== null;
}

/** Presses the element `selector` matches as a pointer does, for a control that opens on the press rather than the click, as a menu's trigger. */
async function pressWhenShown(selector: string): Promise<boolean> {
  const element = await waitForElement<HTMLElement>(selector);
  if (element === null) return false;
  // An event made in the window and sent into a view's frame leaves that frame's menus placed at its corner, so each is made in the element's own page.
  const PointerEventOfTheElementsPage = element.ownerDocument.defaultView?.PointerEvent ?? PointerEvent;
  for (const eventName of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    element.dispatchEvent(new PointerEventOfTheElementsPage(eventName, { bubbles: true, cancelable: true, button: 0, pointerType: "mouse", isPrimary: true }));
  }
  element.click();
  return true;
}

/** Right-clicks the element `selector` matches as a pointer does at its middle, opening its right-click menu. */
async function rightClickWhenShown(selector: string): Promise<boolean> {
  const element = await waitForElement<HTMLElement>(selector);
  if (element === null) return false;
  const bounds = element.getBoundingClientRect();
  const MouseEventOfTheElementsPage = element.ownerDocument.defaultView?.MouseEvent ?? MouseEvent;
  element.dispatchEvent(new MouseEventOfTheElementsPage("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 }));
  return true;
}

/** Presses the studio's shortcut for `key`, held with ⌘ on macOS and Ctrl on Linux. */
function pressTheStudioShortcut(key: string, platform: TatolabPlatform): void {
  document.dispatchEvent(new KeyboardEvent("keydown", { key, metaKey: platform === "macos", ctrlKey: platform === "linux", bubbles: true }));
}

/** Types `text` into the input `selector` matches as a person would, so React sees the change. */
async function typeWhenShown(selector: string, text: string): Promise<void> {
  const input = await waitForElement<HTMLInputElement>(selector);
  if (input === null) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Opens every closed row of the outliner, from the top, until none is left closed. */
async function openEveryOutlinerRow(): Promise<void> {
  await waitForElement(`[data-outliner] [role="treeitem"]`);
  for (;;) {
    const closedRowToggle = queryTheWindowAndItsViewFrames<HTMLElement>(`[data-outliner] [role="treeitem"][aria-expanded="false"] [data-tree-row-toggle]`);
    if (closedRowToggle === null) return;
    const closedRow = closedRowToggle.closest('[role="treeitem"]');
    closedRowToggle.click();
    // The Outliner keeps a row's opening in its area's settings, so the row draws open once Studio has kept them.
    const startedAt = performance.now();
    while (closedRow?.getAttribute("aria-expanded") === "false" && performance.now() - startedAt < PRESET_STEP_TIMEOUT_MILLISECONDS) {
      await new Promise((settled) => window.setTimeout(settled, PRESET_POLL_MILLISECONDS));
    }
    if (closedRow?.getAttribute("aria-expanded") === "false") return;
  }
}

/**
 * Drives the mock window to the screen the page's query names, as a person would get there, once the window has
 * mounted. In the studio: `?layout_shape=<shape>` (that shape chosen from the title row's layout menu, as `grid`), `?outliner=open`
 * (every row opened), `?select=<row id>` (that outliner row clicked, as `stream:<stream id>`), `?open_stream=<stream id>`
 * (its row double-clicked, opening its tab), `?add_node=<words>` (those words typed in the stream graph's Add node search and Enter pressed, as `Glow Blur`), `?node_search=open` (the Add node search opened and left open, with `?node_search_entry=<entry id>` each such entry of its left-hand list clicked in turn, as `category:Filters` then `category:Pulse Stage`, `?node_search_words=<words>` those words typed, and `?node_search_item=<item id>` the pointer rested on that row, as `nodes.looks:GlowBlur`), `?select_node=<node name>` (that node's card clicked in the stream graph, as `posterimage` with the backend's `?state=node-not-ready`), `?rest_on_link=<link id>` (the pointer rested on that link of the stream graph, so it draws its live words, as `render-scene-linear-link` with the backend's `?main_graph=every_pin_kind_with_a_scene_render`), `?asset_picker=open` (the selected node's asset field's Choose an asset… pressed, opening the asset picker; the recorded catalog lists no node type taking a project asset, so the field shows only where a test lists one), `?code_file=<file>` (that file of the open project, as `nodes/looks.py`, opened from the code area's + menu, with `?area_menu=…&area_view=code` showing one), `?menu=<menu>` (that menu of the bar opened, as `Window`) with
 * `?submenu=<entry>` (that entry's submenu opened, as `Layout`) or `?menu_entry=<entry>` (that entry chosen, as `New stream…`; on macOS the backend's `?system_menu_entry=Stream › New stream…` chooses it), `?stream_name=<name>` (that name typed in New stream's or Rename stream's dialog), and `?area_menu=<area id>` (that area's
 * view-type menu opened) with `?area_view=<view type id>` (that view chosen in it, as a project's view with the backend's `?studio_views=fixture`), `?library_shown=node_types|views|graph_generators|assets` (that choice of the Library's Show menu, with `?library_asset=<path>` that asset's card clicked, as `media/lobby-intro.mp4`, and `?library_asset_change=rename|move|delete` that change's form opened from its card's ⋯ menu), `?library_row=<row id>` (that Library row clicked, as `source:project/category:Every pin kind/node_type:nodes.glow:Glow`, with `?library_row_menu=open|move_to_group|put_back` its right-click menu opened, left open or that choice chosen, and `?library_node_type_group=<group>` that group typed in Move to group's form and Move pressed, as `Show/Levels`), `?transaction_row=<transaction>` (that row of Transactions clicked, with the backend's `?developer_mode=on` and `?area_view=transactions`) and `?transactions_filter=open` (its Filter ▾ opened); with the backend's `?project=none|unreadable` (none shows the Projects window, empty with `?recent=none`), `?popped_out_view=<popped-out view as JSON>` (the window an area's Pop out into a window opens), `?module_manager=open` (the window File › Marketplace… and Modules… open) with `?module_manager_section=<section>` (the section it opens on, as `added_to_this_project`) and `?catalog=unserved|newer_runtime` (get.tatolab.com answering the catalog with a 404, or listing Microphone at a version needing a newer runtime than the one answering), there `?module_page=<row id>` (that card or list row pressed, opening the module's page, as `catalog:tatolab-camera` or `import:lobby-wall`) and `?module_action=add|clone|update|remove|confirm_remove|check_for_updates|actions` (that button pressed on the page or tab shown, Update and Uninstall… chosen from the first row's ⋯ menu where no page is open and `actions` leaving that menu open, `confirm_remove` choosing Uninstall… and then the dialog's Uninstall, with the backend's `?marketplace_add=refused|never_ends` and `?module_remove=refused`), `?subgraphs=generated` (the main stream holding a graph generator's frozen output), `?main_graph=every_pin_kind` (the main stream holding the graph recorded from streamlib's sample project that declares each kind of pin, its `sweep` linked by its named type `nodes.sweep:Sweep` into `sweep_position`, whose input draws the mock project's default control of that type with the backend's `?node_bodies=served`, and its Graph Input `warmth_base`, whose `pin_type` input chooses Float, linked into `warmth.base`, with the backend's `?refusal=link_of_another_type|link_needs_a_module_conversion|input_takes_no_wire|value_of_another_type` replaying the runtime's recorded refusal of a link between the very pins it was recorded for, `tally.tally` into `warmth.base`, `sweep.result` into `beat.beats_per_minute` or `caption.result` into `warmth_base.port`, or of a value set on `sweep.width`), `?main_graph=every_pin_kind_with_a_warned_link` (that graph with a stand-in warning, the one streamlib's engine test pins for two stated meanings, on its link from `beat.count` into `warmth.count`), `?main_graph=every_pin_kind_with_a_failed_link` (that graph with that link failed, as the runtime lists a link it could not wire), `?main_graph=every_pin_kind_with_a_bundle` (that graph with a stand-in `mixer` node, of a bundle input `levels` its card keeps open and a bundle output `meters`, each of a Float `left` and `right`, `warmth.result` linked into the member `levels.right`), `?main_graph=every_pin_kind_with_a_wired_config_input` (that graph with a stand-in `tensortoaudio`, a `TensorToAudio` whose `sample_rate` value input takes a link from `beat.count`), `?main_graph=every_pin_kind_with_a_make_bundle` (that graph with a stand-in Make Bundle `make_reading`, whose `bundle_type` chooses among its stream's bundles `Reading` and `Tone` and holds `Reading` saved unnamed), `?main_graph=every_pin_kind_with_a_scene_render` (that graph with a stand-in Scene Render `render` whose float `scene_linear`, in Linear Rec.709 (sRGB), is linked into a stand-in Color transform `color_transform`, whose color spaces, display, view and look are menus of the project's OCIO config, whose `changed`, like the `displayed` of a stand-in Output transform `output_transform`, is the same render as an 8-bit sRGB - Display picture, beside a stand-in H.264 decoder `decoder` whose `input_color_space`, holding `S-Log3 S-Gamut3.Cine`, is a menu of the project's OCIO config with None first, the backend's `?display_view=refused` refusing the Node visualizer's port viewers through the project's display view) or `?main_graph=large` (the main stream holding 300 nodes of four inputs each and 450 links, every card at a saved place, for the canvas measurements of `scripts/verify/measure-the-canvas-frame-times.mjs`); either takes precedence over every other choice of the main stream, `?state=node-error|node-not-ready|dropping` included, `?node_states=stopped` (every node of the main stream reading `Stopped`, so the Node visualizer shows its placeholders), `?graph_inputs=declared` (the main stream declaring four Graph Inputs, a ranged number, a bool, a list of numbers and a record, which Perform shows; `?state=node-error|node-not-ready|dropping` and `?studio_views=fixture` take precedence), and `?wire_controls=named` (each Texture input a node type describes naming the Studio's `preview`, which shows the picture on its wire on the node). `?page=projects` opens the Projects window from File › Projects; `?page=settings` opens Settings, on
 * `?section=general|developer|project|runtime|command-line|about`; there `?restart=pressed|refused` presses Restart and `?link=pressed`
 * presses Link tatolab, with the backend's `?cli_link=not_linked`. `?sheet=new_project` presses the Projects window's New project, then
 * `?new_project_name=<name>` types that name and `?new_project=browse|create` presses Browse… or Create. On the
 * Projects window, `?projects_view=grid|list` chooses that layout from the View menu, `?projects_sort=last_edited|name`
 * that order from the sort menu, `?projects_search=<text>` opens the search and types the text,
 * `?projects_menu=new|view|sort|project` leaves that menu open (`project` the first project's ⋯ menu), and
 * `?projects_dialog=rename|delete|import_archive` opens the first project's Rename or Delete dialog, or the Import project sheet for a `.zip`.
 */
export async function driveMockWindowToPreset(pageQuery: URLSearchParams, platform: TatolabPlatform): Promise<void> {
  const layoutShapeTitle = STUDIO_LAYOUT_SHAPES.find(({ shape }) => shape === pageQuery.get("layout_shape"))?.title;
  if (layoutShapeTitle !== undefined && (await pressWhenShown("[data-studio-layout-menu]")) && (await waitForElement(`[role="menuitem"]`)) !== null) {
    [...document.querySelectorAll<HTMLElement>(`[role="menuitem"]`)].find((menuItem) => menuItem.textContent?.trim() === layoutShapeTitle)?.click();
  }
  if (pageQuery.get("outliner") === "open") await openEveryOutlinerRow();
  const selectedRow = pageQuery.get("select");
  if (selectedRow !== null) await clickWhenShown(`[data-outliner] [data-tree-row-id="${CSS.escape(selectedRow)}"]`);
  const openedStream = pageQuery.get("open_stream");
  if (openedStream !== null) {
    const streamRow = await waitForElement<HTMLElement>(`[data-outliner] [data-tree-row-id="${CSS.escape(`stream:${openedStream}`)}"]`);
    streamRow?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  }
  const nodeAdded = pageQuery.get("add_node");
  if (nodeAdded !== null && (await clickWhenShown(`[data-node-graph-tool="add_node"]`))) {
    await typeWhenShown(`[role="dialog"] [role="combobox"]`, nodeAdded);
    // The search lists what the words match once React has drawn them, and Enter places the first match.
    await new Promise((settled) => window.setTimeout(settled, 300));
    queryTheWindowAndItsViewFrames<HTMLElement>(`[role="dialog"] [role="combobox"]`)?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }
  if (pageQuery.get("node_search") === "open" && (await clickWhenShown(`[data-node-graph-tool="add_node"]`))) {
    for (const entryOpened of pageQuery.getAll("node_search_entry")) await clickWhenShown(`[data-search-popover-entry="${CSS.escape(entryOpened)}"]`);
    const wordsSearched = pageQuery.get("node_search_words");
    if (wordsSearched !== null) await typeWhenShown(`[role="dialog"] [role="combobox"]`, wordsSearched);
    const itemRestedOn = pageQuery.get("node_search_item");
    const rowRestedOn = itemRestedOn === null ? null : await waitForElement<HTMLElement>(`[data-search-popover-item="${CSS.escape(itemRestedOn)}"]`);
    rowRestedOn?.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
  }
  const selectedNode = pageQuery.get("select_node");
  if (selectedNode !== null) await clickWhenShown(`[data-stream-graph] .react-flow__node:has([data-node-graph-card="${CSS.escape(selectedNode)}"])`);
  const linkRestedOn = pageQuery.get("rest_on_link");
  const linkRestedOnElement = linkRestedOn === null ? null : await waitForElement<SVGGElement>(`[data-stream-graph] [data-node-graph-link="${CSS.escape(linkRestedOn)}"]`);
  // React hears the pointer entering an element from the `pointerover` that reaches it.
  const PointerEventOfTheLinksPage = linkRestedOnElement?.ownerDocument.defaultView?.PointerEvent ?? PointerEvent;
  linkRestedOnElement?.dispatchEvent(new PointerEventOfTheLinksPage("pointerover", { bubbles: true, pointerType: "mouse", isPrimary: true }));
  if (pageQuery.get("asset_picker") === "open") await clickWhenShown(`[data-property-asset-choose]`, 6000);
  const areaMenu = pageQuery.get("area_menu");
  if (areaMenu !== null) await pressWhenShown(`[data-area-view-type-menu="${CSS.escape(areaMenu)}"]`);
  const areaView = pageQuery.get("area_view");
  if (areaMenu !== null && areaView !== null) await clickWhenShown(`[data-view-type-choice="${CSS.escape(areaView)}"]`);
  const codeFile = pageQuery.get("code_file");
  if (codeFile !== null) {
    await pressWhenShown(`[data-code-file-menu="open"]`);
    await clickWhenShown(`[data-code-file-choice$="/${CSS.escape(codeFile)}"]`);
  }
  const transactionRow = pageQuery.get("transaction_row");
  if (transactionRow !== null) await clickWhenShown(`[data-record-table-row="${CSS.escape(transactionRow)}"]`);
  if (pageQuery.get("transactions_filter") === "open") await pressWhenShown(`[data-transactions-filter]`);
  const libraryShown = pageQuery.get("library_shown");
  if (libraryShown !== null) {
    await pressWhenShown(`[data-library-shown]`);
    await clickWhenShown(`[data-library-shown-choice="${CSS.escape(libraryShown)}"]`);
  }
  const libraryAsset = pageQuery.get("library_asset");
  if (libraryAsset !== null) await clickWhenShown(`[data-library-asset="${CSS.escape(libraryAsset)}"]`);
  const libraryAssetChange = pageQuery.get("library_asset_change");
  if (libraryAsset !== null && libraryAssetChange !== null && (await pressWhenShown(`[data-library-asset="${CSS.escape(libraryAsset)}"] ~ * [data-project-asset-more-actions]`))) {
    await clickWhenShown(`[data-library-asset-change="${CSS.escape(libraryAssetChange)}"]`);
  }
  const modulePage = pageQuery.get("module_page");
  if (modulePage !== null) await clickWhenShown(`[data-module-manager-row="${CSS.escape(modulePage)}"] :is([data-module-card-open], [data-module-list-row-open])`);
  const moduleAction = pageQuery.get("module_action") ?? "";
  const moduleActionSelector = {
    add: "[data-module-manager-import]",
    clone: "[data-module-manager-clone]",
    update: "[data-module-manager-update]",
    remove: "[data-module-manager-remove]",
    confirm_remove: "[data-module-manager-remove]",
    actions: "[data-module-manager-actions]",
    check_for_updates: "[data-module-manager-check-for-updates]",
  }[moduleAction];
  // Check for updates says why it cannot act until the project's modules are listed.
  if (moduleActionSelector !== undefined && (modulePage !== null || (await waitForElement("[data-module-manager-row]")) !== null)) {
    const isAChoiceOfARowsMenu = modulePage === null && ["update", "remove", "confirm_remove", "actions"].includes(moduleAction);
    if (isAChoiceOfARowsMenu) await pressWhenShown("[data-module-manager-actions]");
    if (moduleAction !== "actions") await (isAChoiceOfARowsMenu ? clickWhenShown(moduleActionSelector) : pressWhenShown(moduleActionSelector));
  }
  if (moduleAction === "confirm_remove") await clickWhenShown("[data-module-manager-confirm-remove]");
  const libraryRow = pageQuery.get("library_row");
  if (libraryRow !== null) await clickWhenShown(`[data-library-declarations] [data-tree-row-id="${CSS.escape(libraryRow)}"]`);
  const libraryRowMenu = pageQuery.get("library_row_menu");
  if (libraryRow !== null && libraryRowMenu !== null && (await rightClickWhenShown(`[data-library-declarations] [data-tree-row-id="${CSS.escape(libraryRow)}"]`)) && libraryRowMenu !== "open") {
    await clickWhenShown(`[data-library-node-type-choice="${CSS.escape(libraryRowMenu)}"]`);
  }
  const libraryNodeTypeGroup = pageQuery.get("library_node_type_group");
  if (libraryNodeTypeGroup !== null) {
    await typeWhenShown("[data-library-node-type-group-field]", libraryNodeTypeGroup);
    await clickWhenShown('[data-library-node-type-group-action="move"]');
  }
  const menu = pageQuery.get("menu");
  if (menu !== null) await pressWhenShown(`[data-studio-menu="${CSS.escape(menu)}"]`);
  const submenu = pageQuery.get("submenu");
  if (submenu !== null) {
    const submenuTrigger = await waitForElement<HTMLElement>(`[data-slot="dropdown-menu-sub-trigger"]`);
    if (submenuTrigger?.textContent?.includes(submenu) === true) submenuTrigger.click();
  }
  const menuEntry = pageQuery.get("menu_entry");
  if (menu !== null && menuEntry !== null && (await waitForElement(`[role="menuitem"]`)) !== null) {
    [...document.querySelectorAll<HTMLElement>(`[role="menuitem"]`)].find((menuItem) => menuItem.textContent?.trim().startsWith(menuEntry) === true)?.click();
  }
  const streamName = pageQuery.get("stream_name");
  if (streamName !== null) await typeWhenShown(`[data-naming-dialog-name]`, streamName);

  const page = pageQuery.get("page");
  if (page === "projects") {
    await pressWhenShown(`[data-studio-menu="File"]`);
    [...document.querySelectorAll<HTMLElement>(`[role="menuitem"]`)].find((menuItem) => menuItem.textContent?.trim() === "Projects")?.click();
  }
  if (page === "settings") pressTheStudioShortcut(",", platform);
  const section = pageQuery.get("section");
  if (page === "settings" && section !== null) await clickWhenShown(`[data-settings-section="${CSS.escape(section)}"]`);
  if (pageQuery.get("restart") === "pressed" || pageQuery.get("restart") === "refused") await clickWhenShown(`[data-runtime-action="restart"]:not([disabled])`);
  if (pageQuery.get("link") === "pressed") await clickWhenShown(`[data-settings-action="link-command-line-tool"]`);
  await driveTheProjectsWindowToPreset(pageQuery);
  if (pageQuery.get("sheet") === "new_project") {
    await clickWhenShown(`[data-projects-action="new"]`);
    const newProjectName = pageQuery.get("new_project_name");
    if (newProjectName !== null) await typeWhenShown(`[data-new-project-name]`, newProjectName);
    const newProjectAction = pageQuery.get("new_project");
    if (newProjectAction === "browse" || newProjectAction === "create") await clickWhenShown(`[data-new-project-action="${newProjectAction}"]`);
  }
}

/** The Projects window's layout, order, search and open menu the page's query names. */
async function driveTheProjectsWindowToPreset(pageQuery: URLSearchParams): Promise<void> {
  const projectsView = pageQuery.get("projects_view");
  if (projectsView !== null) {
    await pressWhenShown(`[data-projects-view]`);
    await clickWhenShown(`[data-projects-view-choice="${CSS.escape(projectsView)}"]`);
  }
  const projectsSort = pageQuery.get("projects_sort");
  if (projectsSort !== null) {
    await pressWhenShown(`[data-projects-sort]`);
    await clickWhenShown(`[data-projects-sort-choice="${CSS.escape(projectsSort)}"]`);
  }
  const projectsSearch = pageQuery.get("projects_search");
  if (projectsSearch !== null) {
    await clickWhenShown(`button[data-projects-search]`);
    await typeWhenShown(`input[data-projects-search]`, projectsSearch);
  }
  const projectsMenu = pageQuery.get("projects_menu");
  if (projectsMenu === "new") await pressWhenShown(`[data-projects-action="new-menu"]`);
  if (projectsMenu === "view") await pressWhenShown(`[data-projects-view]`);
  if (projectsMenu === "sort") await pressWhenShown(`[data-projects-sort]`);
  if (projectsMenu === "project") await pressWhenShown(`[data-projects-project] [data-project-more-actions]`);
  const projectsDialog = pageQuery.get("projects_dialog");
  if (projectsDialog === "rename" || projectsDialog === "delete") {
    await pressWhenShown(`[data-projects-project] [data-project-more-actions]`);
    await clickWhenShown(`[data-project-action="${projectsDialog}"]`);
  }
  if (projectsDialog === "import_archive") {
    await pressWhenShown(`[data-projects-action="new-menu"]`);
    await clickWhenShown(`[data-projects-new-menu-choice="import-archive"]`);
  }
}
