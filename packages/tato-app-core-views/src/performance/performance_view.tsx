import type { TatoAppViewConnection, ViewAskDone } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { CheckBox } from "@tatolab/tato-app-view-sdk/design_system/check_box";
import { ConfirmationDialog } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { InlineLink } from "@tatolab/tato-app-view-sdk/design_system/inline_link";
import { IconButtonMenu, MenuCheckboxItem, MenuItem, MenuNote, MenuSeparator, MoreActionsMenu } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { NamingDialog } from "@tatolab/tato-app-view-sdk/design_system/naming_dialog";
import { RecordTable, type RecordTableColumn } from "@tatolab/tato-app-view-sdk/design_system/record_table";
import { RefusalLine, type RefusalTone } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { SearchField } from "@tatolab/tato-app-view-sdk/design_system/search_field";
import { SegmentedChoiceControl, type SegmentedChoice } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import { useViewReading, useViewReadingSoFar } from "@tatolab/tato-app-view-sdk/design_system/view_readings";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import type { ListedCompsReading, ListRecordingsToolResult, MeasuredNode, MeasuredWire, PerformanceRecordingExporting, SavedRecordingOnTheWire, StudioSelection, WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ArrowLeftRight, ChevronDown, ChevronLeft, Flag, Pause, Pin, Play, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { byteLengthInWords } from "../shared/byte_length_words";
import { COMP_GRAPH_VIEW_TYPE_ID } from "../shared/comp_graph_view_type";
import { openingTaken, settingsWithTheOpeningTaken } from "../shared/opening_taken";
import { CoreViewFrame } from "../shared/core_view_page";
import { ComparisonPage } from "./comparison/comparison_page";
import { tableOfEverythingCompared, withTheSidesSwapped, type OfEachSide } from "./comparison/recordings_compared";
import { useRecordingsCompared, type RecordingsToCompare } from "./comparison/recordings_compared_reading";
import {
  elapsedWords,
  coresNotSeenWords,
  countsAnything,
  countsGraphicsWorkWords,
  countsLessThanAskedWords,
  eventsLostOf,
  eventsLostWords,
  graphicsCardWords,
  howARecordingEndedByItselfWords,
  isUnderWay,
  lengthWords,
  packageWords,
  recordedForMsOf,
  roomTheRecordingsTakeWords,
  whatBecomesOfTheRecordingsWords,
  whatElseTheRowSays,
  whenItBeganWords,
} from "./performance_recording_words";
import { SavedRecording } from "./timeline/saved_recording";
import { isEveryGraphRead, namesOfTheNodes, useCompGraphs } from "./live/comp_graphs_watched";
import { useFinishedPictures } from "./live/finished_pictures_shown";
import { FRAMES_PICKS_AT_FIRST, FramesTab, pictureNodeShown } from "./live/frames_tab";
import { useLivePerformance } from "./live/live_performance_shown";
import { idOfTheSelectedNode, measuredWiresOfTheSelection, selectionOfAMeasuredNode, selectionOfAMeasuredWire } from "./live/places_on_the_graphs";
import { nodeInTheList } from "./live/nodes_of_the_minute";
import { pictureNodesTimed } from "./live/picture_nodes";
import { NODES_LIST_PICKS_AT_FIRST, NodesTab, withTheNodeChosen } from "./live/nodes_tab";
import { wiresInTheList } from "./live/wires_of_the_minute";
import { WIRES_LIST_PICKS_AT_FIRST, WiresTab } from "./live/wires_tab";

const RECORDINGS_COLUMNS: readonly RecordTableColumn[] = [
  { column_id: "compare", heading: "Compare" },
  { column_id: "name", heading: "Name", takesTheRoomLeft: true },
  { column_id: "when", heading: "When", showsFrom: "small_width" },
  { column_id: "length", heading: "Length", isFigures: true, showsFrom: "medium_width" },
  { column_id: "size", heading: "Size", isFigures: true, showsFrom: "medium_width" },
  { column_id: "kept", heading: "Kept", showsFrom: "full_width" },
];

type PerformanceTab = "frames" | "nodes" | "wires" | "recordings";

const PERFORMANCE_TABS: readonly SegmentedChoice<PerformanceTab>[] = [
  { choice: "frames", label: "Frames" },
  { choice: "nodes", label: "Nodes" },
  { choice: "wires", label: "Wires" },
  { choice: "recordings", label: "Recordings" },
];

/** What the view last has to tell the person: a refusal, a recording that ended by itself, or where one was exported to. */
type PerformanceNotice = { tone: RefusalTone; lead: string; words: string };

/** The ids of the recordings of `listing` that are under way. */
function idsUnderWay(listing: ListRecordingsToolResult): readonly string[] {
  return listing.recordings.filter(isUnderWay).map((recording) => recording.recording_id);
}

/** Whether `recording` is of the project in `projectFolder`, by the ids the runtime lists that project's comps under. */
function isOfTheProjectIn(projectFolder: string | null, listedComps: ListedCompsReading | null, recording: SavedRecordingOnTheWire): boolean {
  return listedComps?.kind === "listed" && listedComps.comps.some((listed) => listed.project_id === recording.project_id && listed.location?.project_directory === projectFolder);
}

/** The red dot that means recording. */
function RecordingDot() {
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-danger" />;
}

/** Record, which says when it counts what the graphics card does, beside the menu that choice is made in. */
function RecordButton({ disabledReason, onPressed, counts, onCountsChosen }: { disabledReason: string | null; onPressed: () => void; counts: WhatARecordingCounts; onCountsChosen: (counts: WhatARecordingCounts) => void }) {
  return (
    <span className="inline-flex items-center">
      <ActionButton size="small" disabledReason={disabledReason} onPressed={onPressed} data-performance-record="">
        <RecordingDot />
        {countsAnything(counts) ? "Record and count" : "Record"}
      </ActionButton>
      <IconButtonMenu icon={ChevronDown} label="What to record" size="compact" data-performance-what-to-record="">
        {/* The other two count it too, so it is ticked and stays so while either is. */}
        <MenuCheckboxItem isChecked={countsAnything(counts)} onCheckedChange={(isChosen) => onCountsChosen(isChosen ? { counts_graphics_work: true } : {})} data-performance-count-graphics-work="">
          Count the graphics card's work
        </MenuCheckboxItem>
        <MenuNote>Triangles, pixels and draws of each pass. Slows the card a little.</MenuNote>
        <MenuCheckboxItem isChecked={counts.counts_each_mesh === true} onCheckedChange={(isChosen) => onCountsChosen({ ...counts, counts_graphics_work: true, counts_each_mesh: isChosen })} data-performance-count-each-mesh="">
          Mesh by mesh too
        </MenuCheckboxItem>
        <MenuCheckboxItem isChecked={counts.counts_shader_numbers === true} onCheckedChange={(isChosen) => onCountsChosen({ ...counts, counts_graphics_work: true, counts_shader_numbers: isChosen })} data-performance-count-shader-numbers="">
          Numbers its shaders tell too
        </MenuCheckboxItem>
        <MenuNote>Such as the lights each pixel worked out. Both slow passes down: take their times from another recording.</MenuNote>
      </IconButtonMenu>
    </span>
  );
}

/** A recording under way: how long it has recorded, how large it is, what it lost so far and the last marker added here, then a button that adds one at that moment, and Stop. */
function RecordingUnderWayStrip({ recording, lastMarker, onMarkerAdded, onStopped }: { recording: SavedRecordingOnTheWire; lastMarker: string | null; onMarkerAdded: () => void; onStopped: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md bg-status-danger-ground py-0.5 pr-0.5 pl-2 text-xs text-status-danger-text" data-performance-recording-under-way={recording.recording_id}>
      <RecordingDot />
      <span className="font-medium text-fg tabular-nums">{elapsedWords(recordedForMsOf(recording) ?? 0)}</span>
      <span className="truncate tabular-nums">
        {byteLengthInWords(Number(recording.bytes))}, {eventsLostWords(eventsLostOf(recording) ?? 0)}
        {recording.counts_graphics_work === true && ", counting the card's work"}
        {lastMarker !== null && `, ${lastMarker.toLowerCase()}`}
      </span>
      <ActionButton size="small" label={`Add a marker to ${recording.name}`} onPressed={onMarkerAdded} data-performance-marker={recording.recording_id}>
        <Flag className="size-3.5" strokeWidth={1.75} aria-hidden />
        Marker
      </ActionButton>
      <ActionButton size="small" label={`Stop recording ${recording.name}`} onPressed={onStopped} data-performance-stop={recording.recording_id}>
        Stop
      </ActionButton>
    </div>
  );
}

function KeptCell({ isKept }: { isKept: boolean }) {
  if (!isKept) return null;
  return (
    <>
      <Pin className="size-3.5 text-fg-2" strokeWidth={1.75} aria-hidden />
      <span className="sr-only">Kept</span>
    </>
  );
}

/** A recording's name, which opens it once it has ended. */
function NameCell({ recording, onOpened }: { recording: SavedRecordingOnTheWire; onOpened: () => void }) {
  const whatElse = whatElseTheRowSays(recording);
  return (
    <span className="flex min-w-0 flex-col @md/record-table:flex-row @md/record-table:items-center @md/record-table:gap-2">
      {isUnderWay(recording) ? (
        <span className="truncate text-fg">{recording.name}</span>
      ) : (
        <span className="truncate">
          <InlineLink destination={{ onPressed: onOpened }} data-performance-open={recording.recording_id}>
            {recording.name}
          </InlineLink>
        </span>
      )}
      {whatElse !== "" && <span className="truncate text-2xs text-fg-3">{whatElse}</span>}
    </span>
  );
}

/** The recordings, the latest first, each with its menu and a box to tick to compare it, over how much room they take; `openedLast` is the one that was open until now. */
function RecordingsList({ listing, ticked, onTicked, openedLast, onOpened, onRenamed, onKept, onExported, onDeleted }: { listing: ListRecordingsToolResult; ticked: readonly string[]; onTicked: (recording: string, isTicked: boolean) => void; openedLast: string | null } & Record<"onOpened" | "onRenamed" | "onKept" | "onExported" | "onDeleted", (recording: SavedRecordingOnTheWire) => void>) {
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const nowMs = Date.now();
  const listRef = useRef<HTMLDivElement>(null);
  // The keyboard comes back to the recording it left the list by.
  useEffect(() => {
    if (openedLast !== null) listRef.current?.querySelector<HTMLElement>(`[data-performance-open="${CSS.escape(openedLast)}"]`)?.focus();
  }, [openedLast]);
  return (
    <>
      <div ref={listRef} className="scrollbar-thin min-h-0 flex-1 overflow-auto" data-performance-recordings="">
        <RecordTable
          label="Performance recordings"
          columns={RECORDINGS_COLUMNS}
          selectedRowId={selectedRowId}
          onRowSelected={setSelectedRowId}
          rows={listing.recordings.map((recording) => {
            const recordedForMs = recordedForMsOf(recording);
            return {
              row_id: recording.recording_id,
              cells: [
                <CheckBox
                  key="compare"
                  label={`Compare ${recording.name}`}
                  isTicked={ticked.includes(recording.recording_id)}
                  isDisabled={isUnderWay(recording)}
                  onTicked={(isTicked) => onTicked(recording.recording_id, isTicked)}
                  data-performance-tick={recording.recording_id}
                />,
                <NameCell key="name" recording={recording} onOpened={() => onOpened(recording)} />,
                whenItBeganWords(Number(recording.began_at_unix_ms), nowMs),
                recordedForMs === null ? "" : lengthWords(recordedForMs),
                byteLengthInWords(Number(recording.bytes)),
                <KeptCell key="kept" isKept={recording.is_kept} />,
              ],
              trailing: (
                <MoreActionsMenu label={`More for ${recording.name}`} data-performance-recording-menu={recording.recording_id}>
                  <MenuItem isDisabled={isUnderWay(recording)} onChosen={() => onOpened(recording)} data-performance-open-from-the-menu="">
                    Open
                  </MenuItem>
                  <MenuItem onChosen={() => onRenamed(recording)} data-performance-rename="">
                    Rename…
                  </MenuItem>
                  <MenuItem onChosen={() => onKept(recording)} data-performance-keep="">
                    {recording.is_kept ? "Stop keeping" : "Keep"}
                  </MenuItem>
                  <MenuItem isDisabled={isUnderWay(recording)} onChosen={() => onExported(recording)} data-performance-export="">
                    Export for Perfetto…
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem isDestructive isDisabled={isUnderWay(recording)} onChosen={() => onDeleted(recording)} data-performance-delete="">
                    Delete…
                  </MenuItem>
                </MoreActionsMenu>
              ),
            };
          })}
        />
      </div>
      <p className="shrink-0 border-t border-studio-area-header-line px-3 py-2 text-2xs text-fg-3" data-performance-room="">
        {roomTheRecordingsTakeWords(listing)}
        <span className="max-[448px]:hidden"> {whatBecomesOfTheRecordingsWords(listing)}</span>
      </p>
    </>
  );
}

function BackToTheRecordings({ onPressed }: { onPressed: () => void }) {
  return (
    <ActionButton size="small" label="Back to the recordings" onPressed={onPressed} data-performance-back="">
      <ChevronLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
      Back
    </ActionButton>
  );
}

/** What the toolbar shows of two recordings compared: the way back to the list, `children`, Swap, and Export the table once they are read. */
function ComparisonTools({ onClosed, onSwapped, onExported, children }: { onClosed: () => void; onSwapped: () => void; onExported: (() => void) | null; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" data-performance-comparison-tools="">
      <BackToTheRecordings onPressed={onClosed} />
      <h2 className="truncate text-xs font-medium text-fg">Two recordings compared</h2>
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {children}
        <ActionButton size="small" icon={ArrowLeftRight} label="Swap A and B" onPressed={onSwapped} data-performance-swap="">
          Swap
        </ActionButton>
        <ActionButton size="small" isDisabled={onExported === null} onPressed={() => onExported?.()} data-performance-export-table="">
          Export the table…
        </ActionButton>
      </span>
    </div>
  );
}

/** What the toolbar shows of the recording that is open: the way back to the list, its name and facts, `children`, and Export. */
function OpenRecordingTools({ recording, onClosed, onExported, children }: { recording: SavedRecordingOnTheWire; onClosed: () => void; onExported: () => void; children: ReactNode }) {
  const eventsLost = eventsLostOf(recording);
  const facts = [lengthWords(recordedForMsOf(recording) ?? 0), byteLengthInWords(Number(recording.bytes)), eventsLost === null ? null : eventsLostWords(eventsLost), countsGraphicsWorkWords(recording), coresNotSeenWords(recording), graphicsCardWords(recording), ...(recording.packages ?? []).map((made) => `${made.name} ${packageWords(made)}`)].filter((words) => words !== null);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2" data-performance-open-recording={recording.recording_id}>
      <BackToTheRecordings onPressed={onClosed} />
      <h2 className="truncate text-xs font-medium text-fg">{recording.name}</h2>
      {/* A fact with no room is left out whole, on a line below the one shown. */}
      <span className="flex h-4 min-w-0 flex-wrap overflow-hidden text-2xs leading-4 whitespace-pre text-fg-3 tabular-nums" title={facts.join(", ")} data-performance-facts="">
        {facts.map((fact, place) => (
          <span key={fact}>{place === 0 ? fact : `, ${fact}`}</span>
        ))}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {children}
        <ActionButton size="small" onPressed={onExported} data-performance-export-open="">
          Export for Perfetto…
        </ActionButton>
      </span>
    </div>
  );
}

/** What the toolbar shows of a tab of what the project does now: Pause, or Carry on while it is paused, a search for what `searchFor` says, `null` for a tab with none, then `children`. */
function LiveTools({ isPaused, onPaused, searchFor, search, onSearched, children }: { isPaused: boolean; onPaused: (isPaused: boolean) => void; searchFor: string | null; search: string; onSearched: (search: string) => void; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5" data-performance-live-tools="">
      <ActionButton size="small" icon={isPaused ? Play : Pause} onPressed={() => onPaused(!isPaused)} data-performance-pause="">
        {isPaused ? "Carry on" : "Pause"}
      </ActionButton>
      <span className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
        {searchFor !== null && <SearchField label={searchFor} placeholder={searchFor} text={search} onTextChanged={onSearched} data-performance-search="" />}
        {children}
      </span>
    </div>
  );
}

const SEARCH_FOR: Record<Exclude<PerformanceTab, "recordings">, string | null> = { frames: null, nodes: "Find a node", wires: "Find a wire or node" };

/** Asks for a recording's new name, and stays open with the runtime's words when it is refused. */
function RenamingDialog({ recording, onClosed, rename }: { recording: SavedRecordingOnTheWire; onClosed: () => void; rename: (name: string) => Promise<ViewAskDone> }) {
  const [name, setName] = useState(recording.name);
  const [isAsking, setIsAsking] = useState(false);
  const [refusalWords, setRefusalWords] = useState<string | null>(null);
  const sendTheName = async () => {
    setIsAsking(true);
    const renamed = await rename(name.trim());
    setIsAsking(false);
    if (renamed.kind === "refused") setRefusalWords(renamed.because);
    else onClosed();
  };
  return (
    <NamingDialog
      isOpen
      onOpenChange={(isOpen) => !isOpen && onClosed()}
      title="Rename the recording"
      explanation="The name shows in this list, and names the file it is exported to."
      name={name}
      onNameChanged={(typedName) => {
        setName(typedName);
        setRefusalWords(null);
      }}
      nameRefusal={name.trim() === "" ? "A recording needs a name." : null}
      confirmWords="Rename"
      pendingWords="Renaming…"
      isAsking={isAsking}
      refusal={refusalWords === null ? null : { lead: "It wasn't renamed:", words: refusalWords }}
      onConfirmed={() => void sendTheName()}
      data-performance-renaming=""
    />
  );
}

/** The Performance view's whole frame: Record or the recording under way in its toolbar, over the recordings the runtime holds. */
export function PerformanceView({ connection }: { connection: TatoAppViewConnection }) {
  const openProject = useViewReading(connection.watchOpenProject);
  const listedComps = useViewReading(connection.watchListedComps);
  const selection = useViewReading(connection.watchSelection);
  const recordingsReading = useViewReading(connection.watchPerformanceRecordings);
  const [tab, setTab] = useState<PerformanceTab>("frames");
  const [isPaused, setIsPaused] = useState(false);
  const [framesPicks, setFramesPicks] = useState(FRAMES_PICKS_AT_FIRST);
  const [nodesPicks, setNodesPicks] = useState(NODES_LIST_PICKS_AT_FIRST);
  const [wiresPicks, setWiresPicks] = useState(WIRES_LIST_PICKS_AT_FIRST);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<PerformanceNotice | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [counts, setCounts] = useState<WhatARecordingCounts>({});
  const [openRecordingId, setOpenRecordingId] = useState<string | null>(null);
  const [recordingOpenedLast, setRecordingOpenedLast] = useState<string | null>(null);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const [toCompare, setToCompare] = useState<RecordingsToCompare | null>(null);
  const [areTheSidesSwapped, setAreTheSidesSwapped] = useState(false);
  const [recordingRenamed, setRecordingRenamed] = useState<SavedRecordingOnTheWire | null>(null);
  const [recordingToDelete, setRecordingToDelete] = useState<SavedRecordingOnTheWire | null>(null);
  const [isAskingToDelete, setIsAskingToDelete] = useState(false);
  const [lastMarkers, setLastMarkers] = useState<ReadonlyMap<string, string>>(new Map());
  const [idsUnderWayBefore, setIdsUnderWayBefore] = useState<readonly string[]>([]);
  const [countsAwaited, setCountsAwaited] = useState<WhatARecordingCounts | null>(null);

  const listing = recordingsReading?.kind === "listed" ? recordingsReading.listing : null;
  const idsUnderWayNow = listing === null ? idsUnderWayBefore : idsUnderWay(listing);
  if (listing !== null && idsUnderWayNow.join() !== idsUnderWayBefore.join()) {
    setIdsUnderWayBefore(idsUnderWayNow);
    for (const recording of listing.recordings) {
      if (!idsUnderWayBefore.includes(recording.recording_id)) continue;
      const howItEnded = howARecordingEndedByItselfWords(recording);
      if (howItEnded !== null) setNotice({ tone: "warning", ...howItEnded });
    }
    const begun = listing.recordings.find((recording) => isUnderWay(recording) && !idsUnderWayBefore.includes(recording.recording_id));
    if (countsAwaited !== null && begun !== undefined) {
      setCountsAwaited(null);
      const countsLess = countsLessThanAskedWords(countsAwaited, begun);
      if (countsLess !== null) setNotice({ tone: "warning", ...countsLess });
    }
  }

  const openProjectFolder = openProject?.kind === "read" ? openProject.open_project.project.folder : null;
  const livePerformance = useLivePerformance(connection, tab === "recordings" ? null : openProjectFolder, isPaused, framesPicks.chosen?.finishedAtMs);
  const areTheGraphsKeptUp = tab === "frames" || (tab === "nodes" && (!isPaused || nodesPicks.isAnHourShown)) || (tab === "wires" && (!isPaused || wiresPicks.isAnHourShown));
  const compGraphs = useCompGraphs(connection, listedComps, openProjectFolder, areTheGraphsKeptUp ? "kept_up" : tab === "recordings" ? "left_as_read" : "read_once");
  const nodeNames = useMemo(() => namesOfTheNodes(compGraphs), [compGraphs]);
  const areTheGraphsRead = openProjectFolder !== null && isEveryGraphRead(compGraphs, listedComps, openProjectFolder);
  const pictureNodes = useMemo(() => (tab === "frames" && areTheGraphsRead ? pictureNodesTimed(compGraphs, livePerformance) : []), [tab, areTheGraphsRead, compGraphs, livePerformance]);
  const pictureNode = pictureNodeShown(pictureNodes, framesPicks.nodeId, selection);
  const finishedPictures = useFinishedPictures(connection, tab === "frames" && framesPicks.lasts !== "hour" ? openProjectFolder : null, pictureNode?.nodeId ?? null, isPaused, framesPicks.timesAsked);
  const isAnHourOfPicksShown = (tab === "nodes" && nodesPicks.isAnHourShown) || (tab === "wires" && wiresPicks.isAnHourShown);
  const selectionsAskedFor = useRef(0);
  const selectionFollowed = useRef<StudioSelection | null>(null);
  const openedOn = useViewReading(connection.watchOpenedOn);
  const settings = useViewReadingSoFar(connection.watchSettings);
  const openingTakenLast = useRef<string | null>(null);
  const [openingShown, setOpeningShown] = useState<string | null>(null);
  // Brings up the tab of the selection the view is opened on, which the effect below then chooses there. An opening is let go of once something else is selected, as one from before this area showed Performance.
  useEffect(() => {
    if (openedOn?.kind !== "selection" || settings.kind !== "read" || selection === null) return;
    const { opening_id: openingId, selection: selectionToShow } = openedOn;
    if (openingTakenLast.current === openingId || openingTaken(settings.reading) === openingId) return;
    openingTakenLast.current = openingId;
    void connection.rememberSettings(settingsWithTheOpeningTaken(settings.reading, openingId));
    if (JSON.stringify(selection) !== JSON.stringify(selectionToShow)) return;
    selectionFollowed.current = null;
    setOpeningShown(openingId);
    setTab(selectionToShow.kind === "wire" ? "wires" : "nodes");
    setSearch("");
    setIsPaused(false);
    setFramesPicks((before) => ({ ...before, chosen: null }));
    setNodesPicks((before) => ({ ...before, isAnHourShown: false, chosenNodeId: null }));
    setWiresPicks((before) => ({ ...before, isAnHourShown: false }));
  }, [connection, openedOn, settings, selection]);
  // What is selected anywhere else in Studio is chosen here too, as soon as it is measured, unless something is chosen here first.
  useEffect(() => {
    if (selection === null || selection === selectionFollowed.current || !areTheGraphsRead || livePerformance?.kind !== "measured") return;
    // One asked for from here arrives after what was chosen since, as by an arrow key held down.
    if (selectionsAskedFor.current > 0 || (selection.kind !== "node" && selection.kind !== "wire")) {
      selectionFollowed.current = selection;
      return;
    }
    const nodeId = idOfTheSelectedNode(compGraphs, selection);
    const node = nodeId === null ? null : nodeInTheList(livePerformance.held, nodeId);
    const wires = measuredWiresOfTheSelection(compGraphs, selection, wiresInTheList(livePerformance.held));
    const [firstWire] = wires;
    if (node !== null) setNodesPicks((before) => withTheNodeChosen(before, node));
    if (firstWire !== undefined) setWiresPicks((before) => (wires.some(({ id }) => id === before.chosenId) ? before : { ...before, chosenId: firstWire.id }));
    if (node !== null || firstWire !== undefined) selectionFollowed.current = selection;
  }, [selection, openingShown, areTheGraphsRead, livePerformance, compGraphs]);
  const pauseOrCarryOn = (isToPause: boolean) => {
    setIsPaused(isToPause);
    // The pictures that stay are of the node shown, whatever is selected in Studio since.
    setFramesPicks((before) => ({ ...before, chosen: isToPause ? before.chosen : null, nodeId: pictureNode?.nodeId ?? before.nodeId }));
  };
  const whyRecordCannotBePressed = isStarting ? "Starting…" : openProjectFolder === null ? "Open a project to record it" : null;
  const tellWhenRefused = async (lead: string, asked: Promise<ViewAskDone>): Promise<void> => {
    setNotice(null);
    const answer = await asked;
    if (answer.kind === "refused") setNotice({ tone: "failure", lead, words: answer.because });
  };
  const selectInStudio = async (name: string, selected: StudioSelection | null): Promise<boolean> => {
    selectionFollowed.current = selection;
    if (selected === null) {
      setNotice({ tone: "plain", lead: "Not selected:", words: areTheGraphsRead ? `no comp graph shows ${name}.` : "the comp graphs aren't read yet." });
      return false;
    }
    setNotice(null);
    selectionsAskedFor.current += 1;
    const answer = await connection.select(selected);
    selectionsAskedFor.current -= 1;
    if (answer.kind === "refused") setNotice({ tone: "failure", lead: "It wasn't selected:", words: answer.because });
    return answer.kind !== "refused";
  };
  const showOnTheGraph = async (name: string, shown: StudioSelection | null) => {
    if ((await selectInStudio(name, shown)) && shown !== null) await tellWhenRefused("It isn't shown:", connection.openView(COMP_GRAPH_VIEW_TYPE_ID, { kind: "selection", selection: shown }));
  };
  const placeOfTheNode = (node: MeasuredNode) => [node.node, selectionOfAMeasuredNode(compGraphs, node.node_id)] as const;
  const placeOfTheWire = (wire: MeasuredWire) => [`the wire from ${wire.source.node} to ${wire.target.node}`, selectionOfAMeasuredWire(compGraphs, wire)] as const;
  const record = async () => {
    if (openProjectFolder === null) return;
    setIsStarting(true);
    setCountsAwaited(counts);
    const asked = connection.startAPerformanceRecordingOfTheProject(openProjectFolder, counts);
    await tellWhenRefused("Recording didn't start:", asked);
    if ((await asked).kind === "refused") setCountsAwaited(null);
    setIsStarting(false);
  };
  const addAMarker = async (recording: SavedRecordingOnTheWire) => {
    const { recording_id: id } = recording;
    const name = `Marker at ${elapsedWords(recordedForMsOf(recording) ?? 0)}`;
    setNotice(null);
    const answer = await connection.changeAPerformanceRecording(id, { kind: "add_marker", name });
    if (answer.kind === "refused") setNotice({ tone: "failure", lead: "The marker wasn't added:", words: answer.because });
    else setLastMarkers((before) => new Map(before).set(id, name));
  };
  const tellOfTheExport = async (asked: Promise<PerformanceRecordingExporting>) => {
    setNotice(null);
    const exporting = await asked;
    if (exporting.kind === "not_exported") setNotice({ tone: "failure", lead: "It wasn't exported:", words: exporting.because });
    if (exporting.kind === "exported") setNotice({ tone: "plain", lead: `Exported to ${exporting.exported.path}.`, words: exporting.exported.notice });
  };
  const exportForPerfetto = (recording: SavedRecordingOnTheWire) => tellOfTheExport(connection.exportAPerformanceRecording(recording.recording_id, recording.name));

  const recordings = listing === null ? [] : listing.recordings;
  const recordingsUnderWay = recordings.filter(isUnderWay);
  const stripsUnderWay = recordingsUnderWay.map((recording) => (
    <RecordingUnderWayStrip
      key={recording.recording_id}
      recording={recording}
      lastMarker={lastMarkers.get(recording.recording_id) ?? null}
      onMarkerAdded={() => void addAMarker(recording)}
      onStopped={() => void tellWhenRefused("Recording didn't stop:", connection.changeAPerformanceRecording(recording.recording_id, { kind: "stop" }))}
    />
  ));
  const isTheOpenProjectRecorded = recordingsUnderWay.some((recording) => isOfTheProjectIn(openProjectFolder, listedComps, recording));
  // A recording deleted while it is open, from here or by an agent, leaves the list to go back to.
  const openRecording = recordings.find((recording) => recording.recording_id === openRecordingId) ?? null;
  const recordingOf = (id: string | undefined) => recordings.find((recording) => recording.recording_id === id);
  const [first, second] = [recordingOf(toCompare?.[0]), recordingOf(toCompare?.[1])];
  const readingOfTheTwo = useRecordingsCompared(connection, toCompare);
  const comparison = useMemo(() => {
    if (readingOfTheTwo?.kind !== "read" || !areTheSidesSwapped) return readingOfTheTwo;
    return { ...readingOfTheTwo, compared: withTheSidesSwapped(readingOfTheTwo.compared), pictures: { a: readingOfTheTwo.pictures.b, b: readingOfTheTwo.pictures.a } };
  }, [readingOfTheTwo, areTheSidesSwapped]);
  // As with the one open, a recording deleted while it is compared leaves the list to go back to.
  const recordingsCompared: OfEachSide<SavedRecordingOnTheWire> | null = first === undefined || second === undefined ? null : areTheSidesSwapped ? { a: second, b: first } : { a: first, b: second };
  const tickedToCompare = recordings.filter((recording) => ticked.includes(recording.recording_id) && !isUnderWay(recording));
  const compareTheTwoTicked = () => {
    // The list has the latest first, and the earlier of the two is A.
    const [later, earlier] = tickedToCompare;
    if (later === undefined || earlier === undefined) return;
    setNotice(null);
    setAreTheSidesSwapped(false);
    setRecordingOpenedLast(later.recording_id);
    setToCompare([earlier.recording_id, later.recording_id]);
  };
  const recordButton = <RecordButton disabledReason={whyRecordCannotBePressed} onPressed={() => void record()} counts={counts} onCountsChosen={setCounts} />;
  const recordingsTab: ReactNode =
    recordingsReading === null ? null : listing === null ? (
      <WaitingState title="Recordings can't be listed" explanation={recordingsReading.kind === "not_listed" ? recordingsReading.because : undefined} data-performance-state="not_listed" />
    ) : listing.recordings.length === 0 ? (
      <EmptyState title="No recordings yet" explanation="Record a few seconds, then find them here." data-performance-state="none_yet">
        {recordButton}
      </EmptyState>
    ) : recordingsCompared !== null && comparison !== null ? (
      comparison.kind === "read" ? (
        <ComparisonPage recordings={recordingsCompared} compared={comparison.compared} pictures={comparison.pictures} />
      ) : comparison.kind === "reading" ? (
        <WaitingState title="Comparing the recordings" data-performance-state="comparing" />
      ) : (
        <WaitingState isFailure title="The recordings can't be compared" explanation={comparison.because} data-performance-state="not_compared" />
      )
    ) : openRecording !== null ? (
      <SavedRecording key={openRecording.recording_id} connection={connection} recording={openRecording.recording_id} counts={openRecording} />
    ) : (
      <RecordingsList
        listing={listing}
        ticked={ticked}
        onTicked={(recording, isTicked) => setTicked((before) => [...before.filter((id) => id !== recording), ...(isTicked ? [recording] : [])])}
        openedLast={recordingOpenedLast}
        onOpened={(recording) => {
          setNotice(null);
          setRecordingOpenedLast(recording.recording_id);
          setOpenRecordingId(recording.recording_id);
        }}
        onRenamed={setRecordingRenamed}
        onKept={(recording) =>
          void tellWhenRefused(
            recording.is_kept ? "It is still kept:" : "It wasn't kept:",
            connection.changeAPerformanceRecording(recording.recording_id, { kind: "keep", is_kept: !recording.is_kept }),
          )
        }
        onExported={(recording) => void exportForPerfetto(recording)}
        onDeleted={(recording) => {
          setRecordingToDelete(recording);
          setIsAskingToDelete(true);
        }}
      />
    );
  const recordingsTools: ReactNode =
    listing === null ? null : recordingsCompared !== null && comparison !== null ? (
          <ComparisonTools
            onClosed={() => setToCompare(null)}
            onSwapped={() => setAreTheSidesSwapped((before) => !before)}
            onExported={
              comparison.kind !== "read"
                ? null
                : () => void tellOfTheExport(connection.exportATableComparingPerformanceRecordings(tableOfEverythingCompared(recordingsCompared, comparison.compared, comparison.pictures), `${recordingsCompared.a.name} and ${recordingsCompared.b.name}`))
            }
          >
            {stripsUnderWay}
          </ComparisonTools>
        ) : openRecording !== null ? (
          <OpenRecordingTools recording={openRecording} onClosed={() => setOpenRecordingId(null)} onExported={() => void exportForPerfetto(openRecording)}>
            {stripsUnderWay}
          </OpenRecordingTools>
        ) : (
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5" data-performance-tools="">
            {stripsUnderWay}
            {recordings.length > 1 && (
              <ActionButton size="small" disabledReason={tickedToCompare.length === 2 ? null : "Tick two recordings to compare them"} onPressed={compareTheTwoTicked} data-performance-compare="">
                Compare
              </ActionButton>
            )}
            {!isTheOpenProjectRecorded && listing.recordings.length > 0 && recordButton}
          </div>
        );
  return (
    <CoreViewFrame
      connection={connection}
      toolbarLabel="Performance tools"
      toolbarTools={
        <>
          <SegmentedChoiceControl label="Performance" choices={PERFORMANCE_TABS} chosen={tab} onChosen={setTab} dataAttributeOfEachSegment="data-performance-tab" />
          {tab !== "recordings" ? (
            <LiveTools searchFor={isAnHourOfPicksShown ? null : SEARCH_FOR[tab]} isPaused={isPaused} onPaused={pauseOrCarryOn} search={search} onSearched={setSearch}>
              {stripsUnderWay}
              {!isTheOpenProjectRecorded && recordButton}
            </LiveTools>
          ) : (
            recordingsTools
          )}
        </>
      }
    >
      {notice !== null && (
        <RefusalLine
          layout="bar"
          tone={notice.tone}
          lead={notice.lead}
          words={notice.words}
          action={<IconButton icon={X} label="Dismiss" size="compact" onPressed={() => setNotice(null)} />}
          data-performance-notice={notice.tone}
        />
      )}
      {tab === "recordings" ? (
        recordingsTab
      ) : openProjectFolder === null ? (
        <EmptyState title="No project is open" explanation={`Open a project to see its ${tab}.`} data-performance-state="no_project" />
      ) : tab === "frames" ? (
        <FramesTab
          connection={connection}
          projectFolder={openProjectFolder}
          nodes={pictureNodes}
          node={pictureNode}
          areTheGraphsRead={areTheGraphsRead}
          pictures={finishedPictures}
          nodeNames={nodeNames}
          live={livePerformance}
          isPaused={isPaused}
          picks={framesPicks}
          onPicked={(picks) => {
            setFramesPicks(picks);
            if (picks.chosen !== null) setIsPaused(true);
          }}
          onNodePicked={(nodeId) => {
            setIsPaused(false);
            setFramesPicks((before) => ({ ...before, nodeId, chosen: null, timesAsked: before.timesAsked + 1 }));
          }}
          onNodeChosen={(node) => void selectInStudio(...placeOfTheNode(node))}
        />
      ) : tab === "nodes" ? (
        <NodesTab connection={connection} projectFolder={openProjectFolder} nodeNames={nodeNames} shown={livePerformance} isPaused={isPaused} search={search} picks={nodesPicks} onPicked={setNodesPicks} onNodeChosen={(node) => void selectInStudio(...placeOfTheNode(node))} onNodeShownOnTheGraph={(node) => void showOnTheGraph(...placeOfTheNode(node))} />
      ) : (
        <WiresTab connection={connection} projectFolder={openProjectFolder} nodeNames={nodeNames} shown={livePerformance} isPaused={isPaused} search={search} picks={wiresPicks} onPicked={setWiresPicks} onWireChosen={(wire) => void selectInStudio(...placeOfTheWire(wire))} onWireShownOnTheGraph={(wire) => void showOnTheGraph(...placeOfTheWire(wire))} />
      )}
      {recordingRenamed !== null && (
        <RenamingDialog
          recording={recordingRenamed}
          onClosed={() => setRecordingRenamed(null)}
          rename={(name) => connection.changeAPerformanceRecording(recordingRenamed.recording_id, { kind: "rename", name })}
        />
      )}
      <ConfirmationDialog
        isOpen={isAskingToDelete}
        onOpenChange={setIsAskingToDelete}
        onClosedCompletely={() => setRecordingToDelete(null)}
        question={recordingToDelete === null ? null : { title: `Delete “${recordingToDelete.name}”?`, explanation: "Its file is deleted from this computer. This can't be undone.", confirmWords: "Delete" }}
        isDestructive
        onConfirmed={() => {
          if (recordingToDelete === null) return;
          setIsAskingToDelete(false);
          void tellWhenRefused("It wasn't deleted:", connection.changeAPerformanceRecording(recordingToDelete.recording_id, { kind: "delete" }));
        }}
        data-performance-deleting=""
      />
    </CoreViewFrame>
  );
}
