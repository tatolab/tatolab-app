import { useViewReading } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { TreeView } from "@tatolab/tato-app-view-sdk/design_system/tree_view";
import { SearchField } from "@tatolab/tato-app-view-sdk/design_system/search_field";
import { StudioViewToolbarTools } from "@tatolab/tato-app-view-sdk/design_system/studio_area_frame";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { IconButtonMenu, MenuItem, MenuItemThatCannotBeChosen, RightClickMenuItem, RightClickMenuItemThatCannotBeChosen, RightClickMenuSeparator } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { ChevronDown, ChevronRight, Code, Combine, ExternalLink, Frame, Link, ListFilter, Pencil, Plus, Trash2 } from "lucide-react";
import { putTheSceneObjectOnTheDrag } from "@tatolab/tato-app-view-sdk/design_system/support/scene_object_drag";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { ToggleIconButton } from "@tatolab/tato-app-view-sdk/design_system/toggle_icon_button";
import { ToggleChip } from "@tatolab/tato-app-view-sdk/design_system/toggle_chip";
import { NodeGraphCardKindMark } from "@tatolab/tato-app-view-sdk/design_system/node_graph/node_card_kind_mark";
import type { NodeGraphCardKind } from "@tatolab/tato-app-view-sdk/design_system/support/node_graph_canvas_contract";
import { studioIconNamed } from "@tatolab/tato-app-view-sdk/design_system/support/studio_icons";
import { useNodeTypesOfTheProject } from "../shared/use_node_types_of_the_project";
import { useStreamGraphEditsSentToTheRuntime } from "../shared/stream_graph_edit_sending";
import { StreamGraphEditRefusalBar } from "../shared/stream_graph_edit_refusal_bar";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { ListedStreamsReading, StreamGraphReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { codeOfTheNodeType, openTheCodeOfTheNodeType } from "../shared/code_of_the_node_type";
import { CoreViewFrame } from "../shared/core_view_page";
import { RefusalOfTheLatestAskBar, useRefusalOfTheLatestAsk } from "../shared/refusal_of_the_latest_ask";
import { useRowExpansionKeptInSettings } from "../shared/row_expansion_kept_in_settings";
import { nodesTheSelectionHolds } from "../shared/nodes_of_the_selection";
import { nameTheRenamedNodeTook } from "../shared/stream_graph_edits";
import {
  closedOutlinerRowIdsAbove,
  doesTheFilterListEveryNode,
  doTheNodesHideTheirPins,
  groupOfTheSelectedNodes,
  nodesTheRowActsOn,
  outlinerNodeEdits,
  type OutlinerNodeEdit,
  type OutlinerNodesActedOn,
  OUTLINER_FILTER_OF_EVERY_NODE,
  type OutlinerFilter,
  outlinerRowIdsOfTheSelection,
  outlinerTreeOfTheProject,
  selectionAfterTheOutlinerPick,
  streamsTheOutlinerShows,
  type OutlinerRowExpansionChoices,
  type OutlinerStreamGraphReadings,
} from "./outliner_tree_of_the_project";

const NO_STREAMS_LISTED: readonly string[] = [];

/** The kinds of node the filter offers, each with its chip's words. */
const KINDS_THE_FILTER_OFFERS: readonly { kind: NodeGraphCardKind; words: string }[] = [
  { kind: { look: "function", language: null }, words: "Functions" },
  { kind: { look: "process" }, words: "Processes" },
  { kind: { look: "shader" }, words: "Shaders" },
  { kind: { look: "subgraph" }, words: "Subgraphs" },
];
const NO_ROWS_SELECTED = { picked_last: null, all: new Set<string>() };

/** The latest graph of each stream of `streams`, by stream id, watched for as long as the stream is among them. */
function useGraphsOfTheStreams(connection: TatoAppViewConnection, streams: readonly string[]): OutlinerStreamGraphReadings {
  const [graphsByStream, setGraphsByStream] = useState<OutlinerStreamGraphReadings>({});
  const streamsKey = streams.join("\n");
  useEffect(() => {
    const watchedStreams = streamsKey === "" ? [] : streamsKey.split("\n");
    setGraphsByStream((graphsSoFar) =>
      Object.keys(graphsSoFar).every((stream) => watchedStreams.includes(stream)) ? graphsSoFar : Object.fromEntries(Object.entries(graphsSoFar).filter(([stream]) => watchedStreams.includes(stream))),
    );
    const stopWatchingEach = watchedStreams.map((stream) =>
      connection.watchStreamGraph(stream, (reading: StreamGraphReading) => setGraphsByStream((graphsSoFar) => ({ ...graphsSoFar, [stream]: reading }))),
    );
    return () => {
      for (const stopWatching of stopWatchingEach) stopWatching();
    };
  }, [connection, streamsKey]);
  return graphsByStream;
}

/** The open project's streams as a tree, each holding its groups and its nodes. */
function OutlinerBody({ connection }: { connection: TatoAppViewConnection }) {
  const openProject = useViewReading(connection.watchOpenProject);
  const listedStreams = useViewReading(connection.watchListedStreams);
  const selection = useViewReading(connection.watchSelection);
  const activeStreamTab = useViewReading(connection.watchActiveStreamTab);
  const shownStreams = useMemo(
    () => (openProject?.kind === "read" && listedStreams !== null ? streamsTheOutlinerShows(openProject.open_project, listedStreams) : NO_STREAMS_LISTED),
    [openProject, listedStreams],
  );
  const streamGraphs = useGraphsOfTheStreams(connection, shownStreams);
  const openProjectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const nodeTypesReading = useNodeTypesOfTheProject(connection, openProjectFolder);
  const settings = useViewReading(connection.watchSettings);
  const [expansionChoices, toggleTheRow, openTheRows] = useRowExpansionKeptInSettings(connection.rememberSettings, settings);
  const [askRefusal, showTheRefusalOf] = useRefusalOfTheLatestAsk();
  const { sendTheGesture, sendTheSuggestedEdit, refusalOfTheLatestEdit } = useStreamGraphEditsSentToTheRuntime(connection, openProject?.kind === "read" ? openProject.open_project.project.folder : null);
  const groupOfTheSelection = useMemo(() => groupOfTheSelectedNodes(selection, streamGraphs), [selection, streamGraphs]);
  const groupTheSelectedNodes = useCallback(() => {
    if (groupOfTheSelection.kind === "groups") void sendTheGesture(groupOfTheSelection.actions);
  }, [groupOfTheSelection, sendTheGesture]);
  const [renamingRowId, renameTheRow] = useState<string | null>(null);
  const editTheNodes = (edit: OutlinerNodeEdit, actedOn: OutlinerNodesActedOn | null) => {
    const editing = outlinerNodeEdits(edit, actedOn, streamGraphs);
    if (editing.kind === "cannot_edit" || actedOn === null) return;
    void sendTheGesture(editing.actions, [], (appliedOperations) => {
      if (openProject?.kind !== "read") return;
      // As the Stream graph's own delete does, the stream is selected once its nodes are gone; a renamed node stays selected by the name the runtime cast.
      if (edit.kind === "delete") void connection.select({ kind: "stream", stream: actedOn.stream, project_folder: openProject.open_project.project.folder });
      const renamed = editing.actions[0];
      if (edit.kind === "rename" && renamed?.operation === "rename_node")
        void connection.select({ kind: "node", stream: actedOn.stream, node: nameTheRenamedNodeTook(appliedOperations, renamed.node, edit.name) });
    });
  };
  const answerTheNodeShortcut = (keyboardEvent: KeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.altKey || keyboardEvent.target instanceof HTMLInputElement) return;
    const selectedNodes = nodesTheSelectionHolds(selection);
    if (selectedNodes === null) return;
    const key = keyboardEvent.key.toLowerCase();
    const isCommand = keyboardEvent.metaKey || keyboardEvent.ctrlKey;
    const edit = ((): OutlinerNodeEdit | "rename" | null => {
      if ((key === "f" && !isCommand && !keyboardEvent.shiftKey) || (key === "g" && isCommand && !keyboardEvent.shiftKey)) return { kind: "group" };
      if (key === "g" && isCommand && keyboardEvent.shiftKey) return { kind: "collapse" };
      if ((key === "delete" || key === "backspace") && !isCommand) return { kind: "delete" };
      if (key === "f2" && selectedNodes.nodes.length === 1) return "rename";
      return null;
    })();
    if (edit === null) return;
    keyboardEvent.preventDefault();
    if (edit === "rename") renameTheRow(outlinerRowIdsOfTheSelection(selection ?? { kind: "nothing" }).picked_last);
    else editTheNodes(edit, selectedNodes);
  };
  const [searchWords, setSearchWords] = useState("");
  const [isTheFilterShown, showTheFilter] = useState(false);
  const [filter, setFilter] = useState<OutlinerFilter>(OUTLINER_FILTER_OF_EVERY_NODE);
  const isFiltering = !doesTheFilterListEveryNode(filter);
  const [expansionChoicesWhileSearching, setExpansionChoicesWhileSearching] = useState<OutlinerRowExpansionChoices>({});
  const isSearching = searchWords.trim() !== "" || isFiltering;
  const listedStreamsReading = useMemo<ListedStreamsReading>(() => listedStreams ?? { kind: "not_listed", because: "" }, [listedStreams]);
  const openStream = activeStreamTab?.stream ?? null;
  const outlinerRows = useMemo(
    () =>
      openProject?.kind === "read"
        ? outlinerTreeOfTheProject(
            openProject.open_project,
            listedStreamsReading,
            streamGraphs,
            openStream,
            isSearching ? expansionChoicesWhileSearching : expansionChoices,
            searchWords,
            filter,
          )
        : [],
    [openProject, listedStreamsReading, streamGraphs, openStream, expansionChoices, expansionChoicesWhileSearching, isSearching, searchWords, filter],
  );
  // A row selected anywhere else, as a prim picked in a Scene view, opens the rows above it once, so it shows; the person may close them
  // again. Not before the area's settings are read, so the rows it opens join the ones kept, and not for a row picked while a search
  // shows every row it keeps open.
  const rowPickedLast = selection === null ? null : outlinerRowIdsOfTheSelection(selection).picked_last;
  const rowShownLast = useRef<string | null>(null);
  useEffect(() => {
    if (rowPickedLast === null || isSearching) rowShownLast.current = rowPickedLast;
    if (rowPickedLast === null || rowPickedLast === rowShownLast.current || settings === null || openProject?.kind !== "read") return;
    const closedRowsAbove = closedOutlinerRowIdsAbove(openProject.open_project, listedStreamsReading, streamGraphs, openStream, expansionChoices, rowPickedLast);
    if (closedRowsAbove === null) return;
    rowShownLast.current = rowPickedLast;
    if (closedRowsAbove.length > 0) openTheRows(closedRowsAbove);
  }, [rowPickedLast, isSearching, settings, openProject, listedStreamsReading, streamGraphs, openStream, expansionChoices, openTheRows]);
  if (openProject === null) return null;
  if (openProject.kind === "none_open") return <WaitingState title="No project is open" explanation="Open or create one from the File menu." />;
  if (openProject.kind === "unreadable") return <WaitingState isFailure title={`${openProject.folder} can't be read`} explanation={openProject.refusal} />;
  const rowsOfTheSelection = selection === null ? NO_ROWS_SELECTED : outlinerRowIdsOfTheSelection(selection);
  const toggleTheKind = (look: NodeGraphCardKind["look"], isOn: boolean) =>
    setFilter((filterSoFar) => {
      const kinds = new Set(filterSoFar.kinds);
      if (isOn) kinds.add(look);
      else kinds.delete(look);
      return { kinds };
    });
  const meaningOfRow = (rowId: string) => outlinerRows.find((outlinerRow) => outlinerRow.row.row_id === rowId)?.meaning ?? { kind: "nothing_to_select" as const };
  const codeOfTheNodeTypeOf = (nodeType: string) => codeOfTheNodeType(nodeTypesReading, openProject.open_project.imports, nodeType);
  const openTheCodeOf = (nodeType: string) => showTheRefusalOf("Didn't open the code:", openTheCodeOfTheNodeType(connection, codeOfTheNodeTypeOf(nodeType)));
  const openTheStreamTab = (meaning: { stream: string; project_name: string; display_name: string }) =>
    showTheRefusalOf("Didn't open the stream:", connection.openStreamTab({ stream: meaning.stream, project_name: meaning.project_name, display_name: meaning.display_name }));
  const dragOfTheRow = (rowId: string) => {
    const meaning = meaningOfRow(rowId);
    if (meaning.kind !== "node_contents_row") return null;
    const name = meaning.path.slice(meaning.path.lastIndexOf("/") + 1);
    return (dataTransfer: DataTransfer) => putTheSceneObjectOnTheDrag(dataTransfer, { stream: meaning.stream, node: meaning.node, path: meaning.path, name });
  };
  const isARowDriven = outlinerRows.some((outlinerRow) => outlinerRow.row.drivenBy !== undefined);
  const hoverActionsOfRow = (rowId: string) => {
    const meaning = meaningOfRow(rowId);
    if (meaning.kind === "stream") return <IconButton icon={ExternalLink} label={`Open ${meaning.display_name} in a tab`} size="compact" onPressed={() => openTheStreamTab(meaning)} data-outliner-row-action="open_stream" />;
    if (meaning.kind !== "node") return null;
    const code = codeOfTheNodeTypeOf(meaning.node_type);
    return code.kind === "opens" ? <IconButton icon={Code} label="Edit code" size="compact" onPressed={() => openTheCodeOf(meaning.node_type)} data-outliner-row-action="edit_code" /> : null;
  };
  const rightClickChoicesOfRow = (rowId: string) => {
    const meaning = meaningOfRow(rowId);
    if (meaning.kind !== "node") return null;
    const actedOn = nodesTheRowActsOn(selection, meaning);
    const isOneNode = actedOn.nodes.length === 1;
    const code = codeOfTheNodeTypeOf(meaning.node_type);
    const hidesThePins = doTheNodesHideTheirPins(actedOn, streamGraphs);
    const editChoice = (edit: OutlinerNodeEdit, choice: { icon: typeof Code; words: string; shortcutHint?: string; isDestructive?: boolean; dataName: string }) => {
      const editing = outlinerNodeEdits(edit, actedOn, streamGraphs);
      return editing.kind === "edits" ? (
        <RightClickMenuItem icon={choice.icon} shortcutHint={choice.shortcutHint} isDestructive={choice.isDestructive} onChosen={() => editTheNodes(edit, actedOn)} data-outliner-choice={choice.dataName}>
          {choice.words}
        </RightClickMenuItem>
      ) : (
        <RightClickMenuItemThatCannotBeChosen icon={choice.icon} whyItCannotBeChosen={editing.because} data-outliner-choice={choice.dataName}>
          {choice.words}
        </RightClickMenuItemThatCannotBeChosen>
      );
    };
    return (
      <>
        {isOneNode &&
          (code.kind === "opens" ? (
            <RightClickMenuItem icon={Code} onChosen={() => openTheCodeOf(meaning.node_type)} data-outliner-choice="edit_code">
              Edit code
            </RightClickMenuItem>
          ) : (
            <RightClickMenuItemThatCannotBeChosen icon={Code} whyItCannotBeChosen={code.because} data-outliner-choice="edit_code">
              Edit code
            </RightClickMenuItemThatCannotBeChosen>
          ))}
        {isOneNode && (
          <RightClickMenuItem icon={Pencil} shortcutHint="F2" onChosen={() => renameTheRow(rowId)} data-outliner-choice="rename">
            Rename
          </RightClickMenuItem>
        )}
        {isOneNode && <RightClickMenuSeparator />}
        {editChoice({ kind: "group" }, { icon: Frame, words: "Group", shortcutHint: "F", dataName: "group" })}
        {editChoice({ kind: "collapse" }, { icon: Combine, words: "Collapse", shortcutHint: "⇧⌘G", dataName: "collapse" })}
        {hidesThePins
          ? editChoice({ kind: "show_pins" }, { icon: ChevronDown, words: "Show pins", dataName: "show_pins" })
          : editChoice({ kind: "hide_pins" }, { icon: ChevronRight, words: "Hide pins", dataName: "hide_pins" })}
        <RightClickMenuSeparator />
        {editChoice({ kind: "delete" }, { icon: Trash2, words: "Delete", shortcutHint: "⌫", isDestructive: true, dataName: "delete" })}
      </>
    );
  };
  return (
    <>
      <StudioViewToolbarTools label="Outliner search">
        <SearchField
          label="Search the outliner"
          placeholder="Search streams and nodes"
          text={searchWords}
          onTextChanged={(typedWords) => {
            setSearchWords(typedWords);
            setExpansionChoicesWhileSearching({});
          }}
          width="fills_the_row"
          data-outliner-search=""
        />
        <ToggleIconButton icon={ListFilter} label="Filter the nodes" isOn={isTheFilterShown || isFiltering} onToggled={showTheFilter} size="compact" data-outliner-filter-toggle="" />
        <IconButtonMenu icon={Plus} label="Add to the outliner" data-outliner-add-menu="">
          {groupOfTheSelection.kind === "groups" ? (
            <MenuItem icon={studioIconNamed("graph_group")} shortcutHint="F" onChosen={groupTheSelectedNodes} data-outliner-group-selected-nodes="">
              Group selected nodes
            </MenuItem>
          ) : (
            <MenuItemThatCannotBeChosen whyItCannotBeChosen={groupOfTheSelection.because} data-outliner-group-selected-nodes="">
              Group selected nodes
            </MenuItemThatCannotBeChosen>
          )}
        </IconButtonMenu>
      </StudioViewToolbarTools>
      {(isTheFilterShown || isFiltering) && (
        <div className="flex flex-wrap gap-1 px-2 pb-1.5" role="group" aria-label="Filter the nodes" data-outliner-filter="">
          {KINDS_THE_FILTER_OFFERS.map(({ kind, kind: { look }, words }) => (
            <ToggleChip
              key={look}
              words={words}
              mark={<NodeGraphCardKindMark kind={kind} look="glyph" />}
              isOn={filter.kinds.has(look)}
              onToggled={(isOn) => toggleTheKind(look, isOn)}
              data-outliner-filter-kind={look}
            />
          ))}
        </div>
      )}
      <RefusalOfTheLatestAskBar refusal={askRefusal} />
      <StreamGraphEditRefusalBar refusal={refusalOfTheLatestEdit} sendTheSuggestedEdit={sendTheSuggestedEdit} />
      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto" data-outliner="" onKeyDown={answerTheNodeShortcut}>
        {isSearching && outlinerRows.length === 0 ? (
          <WaitingState title={searchWords.trim() === "" ? "No node matches the filter" : `Nothing matches “${searchWords.trim()}”`} data-outliner-state="no_row_matches" />
        ) : (
          <TreeView
            label="Outliner"
            hoverActionsOfRow={hoverActionsOfRow}
            dragOfTheRow={dragOfTheRow}
            rows={outlinerRows.map((outlinerRow) => outlinerRow.row)}
            selectedRowId={rowsOfTheSelection.picked_last}
            alsoSelectedRowIds={rowsOfTheSelection.all}
            onRowSelected={(rowId, pick) => {
              const meaning = meaningOfRow(rowId);
              if (meaning.kind === "stream") showTheRefusalOf("Didn't select:", connection.select({ kind: "stream", stream: meaning.stream, project_folder: meaning.project_folder }));
              if (meaning.kind === "node") showTheRefusalOf("Didn't select:", connection.select(selectionAfterTheOutlinerPick(selection ?? { kind: "nothing" }, meaning, pick, outlinerRows)));
              if (meaning.kind === "node_contents_row") showTheRefusalOf("Didn't select:", connection.select({ kind: "node_contents_row", stream: meaning.stream, node: meaning.node, path: meaning.path }));
            }}
            onRowActivated={(rowId) => {
              const meaning = meaningOfRow(rowId);
              if (meaning.kind === "stream") openTheStreamTab(meaning);
              if (meaning.kind === "node") openTheCodeOf(meaning.node_type);
            }}
            rightClickChoicesOfRow={rightClickChoicesOfRow}
            selectsTheRowRightClicked
            renamingRowId={renamingRowId}
            onRenameEnded={(rowId, name) => {
              renameTheRow(null);
              const meaning = meaningOfRow(rowId);
              if (name !== null && meaning.kind === "node") editTheNodes({ kind: "rename", name }, { stream: meaning.stream, nodes: [meaning.node] });
            }}
            onExpansionToggled={(rowId, expand) => (isSearching ? setExpansionChoicesWhileSearching((choicesSoFar) => ({ ...choicesSoFar, [rowId]: expand })) : toggleTheRow(rowId, expand))}
          />
        )}
      </div>
      {isARowDriven && (
        <p className="flex shrink-0 items-center gap-1.5 border-t px-3 py-1.5 text-2xs text-fg-3" data-outliner-driven-key="">
          <Link className="size-[11px] shrink-0" strokeWidth={1.75} aria-hidden />
          marks an object a Model node is driving.
        </p>
      )}
    </>
  );
}

/** The Outliner view's whole frame: the open project's streams as a tree, under its header row. */
export function OutlinerView({ connection }: { connection: TatoAppViewConnection }) {
  return (
    <CoreViewFrame connection={connection} toolbarLabel="Outliner tools">
      <OutlinerBody connection={connection} />
    </CoreViewFrame>
  );
}
