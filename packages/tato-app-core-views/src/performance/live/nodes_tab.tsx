import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { SegmentedChoiceControl, type SegmentedChoice } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { WindowedRecordGrid, type WindowedRecordGridColumn, type WindowedRecordGridOrder } from "@tatolab/tato-app-view-sdk/design_system/windowed_record_grid";
import type { MeasuredNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo, useRef } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { countWords } from "../timeline/recorded_words";
import { ChosenNodePanel } from "./chosen_node_panel";
import type { LivePerformanceShown } from "./live_performance_shown";
import { millisecondsWords, NOTHING_MEASURED } from "./live_words";
import { paintTheLines, topOfTheScale } from "./node_minute_painting";
import { nodesFound, nodesInOrder, nodesOfTheMinute, rowsInOneList, rowsUnderTheirComps, type FiguresOfANode, type NodeColumnId, type NodeOfTheMinute, type RowOfTheNodes } from "./nodes_of_the_minute";
import { secondOfTheMinute } from "./seconds_of_the_minute";

/** The longest run of each second as a line, up to `topMs`, the same for every row; what it says is in the row's other cells. */
function LongestOfEachSecond({ longest, topMs }: { longest: Float64Array; topMs: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintTheLines(canvas, [{ figures: longest, color: canvas.colors.quietWords }], topMs), [longest, topMs]),
  );
  return <canvas ref={canvasRef} aria-hidden className="block h-5 w-full" />;
}

/** What a node's name leaves out: the nodes it runs in, or that it has not started. */
function besideTheName({ node, runsIn }: NodeOfTheMinute): string {
  if (node.runs === "not_started") return "not started";
  return runsIn.length === 0 ? "" : `in ${runsIn.join(", ")}`;
}

function NodeNameCell({ row, isFlat }: { row: RowOfTheNodes; isFlat: boolean }) {
  if (row.kind === "comp") {
    return (
      <span className="font-medium text-fg">
        {row.comp}, {countWords(row.nodeCount)} {row.nodeCount === 1 ? "node" : "nodes"}
      </span>
    );
  }
  const { node } = row;
  const beside = [isFlat ? node.comp : "", besideTheName(node)].filter((words) => words !== "").join(", ");
  return (
    <span title={[node.node.node, beside].filter((words) => words !== "").join(", ")}>
      {node.node.node} {beside !== "" && <span className="ml-1 text-2xs">{beside}</span>}
    </span>
  );
}

function figuresColumn(column_id: NodeColumnId, heading: string, explanation: string, width: string, showsFromWidth: number, words: (figures: FiguresOfANode) => string): WindowedRecordGridColumn<RowOfTheNodes, NodeColumnId> {
  return { column_id, heading, explanation, width, isFigures: true, showsFromWidth, isSortable: true, cell: (row) => row.kind === "node" && words(row.node.figures) };
}

const wholeWords = (count: number | null): string => (count === null ? NOTHING_MEASURED : countWords(count));

const FIGURES_COLUMNS: readonly WindowedRecordGridColumn<RowOfTheNodes, NodeColumnId>[] = [
  figuresColumn("time", "Time ms", "The median time of a run in the last minute", "84px", 0, ({ medianMs }) => millisecondsWords(medianMs)),
  figuresColumn("longest", "Longest", "The longest run in the last minute, in milliseconds", "72px", 0, ({ longestMs }) => millisecondsWords(longestMs)),
  figuresColumn("processor", "Processor", "The processor's time on a run, in milliseconds", "92px", 560, ({ processorMs }) => millisecondsWords(processorMs)),
  figuresColumn("graphics", "Graphics", "The graphics card's time on a run, in milliseconds", "88px", 480, ({ graphicsMs }) => millisecondsWords(graphicsMs)),
  figuresColumn("runs", "Runs/s", "Runs finished in the last second", "64px", 640, ({ runsASecond }) => wholeWords(runsASecond)),
  figuresColumn("ticks_skipped", "Ticks skipped", "Ticks of the project's beat it went past in the last minute", "116px", 740, ({ ticksSkipped }) => wholeWords(ticksSkipped)),
];

function columnsOf(isFlat: boolean, topMs: number): readonly WindowedRecordGridColumn<RowOfTheNodes, NodeColumnId>[] {
  return [
    { column_id: "node", heading: "Node", width: "minmax(0, 2fr)", isSortable: true, cell: (row) => <NodeNameCell row={row} isFlat={isFlat} /> },
    ...FIGURES_COLUMNS,
    {
      column_id: "minute",
      heading: `Longest each second, 0 to ${topMs} ms`,
      explanation: "Every node's line has this one scale",
      width: "minmax(210px, 2fr)",
      showsFromWidth: 860,
      isSortable: true,
      cell: (row) => row.kind === "node" && row.node.figures.longestMs !== null && <LongestOfEachSecond longest={row.node.figures.minute.longest} topMs={topMs} />,
    },
  ];
}

/** What a person picked of the list of nodes, which outlives a connection lost and a look at another tab. */
export interface NodesListPicks {
  readonly shape: "tree" | "flat";
  readonly order: WindowedRecordGridOrder<NodeColumnId>;
  readonly foldedComps: ReadonlySet<string>;
  readonly chosenId: string | null;
}

const NO_COMPS: ReadonlySet<string> = new Set();

/** Every comp unfolded, the node that takes the longest first in each. */
export const NODES_LIST_PICKS_AT_FIRST: NodesListPicks = { shape: "tree", order: { column_id: "time", isDescending: true }, foldedComps: NO_COMPS, chosenId: null };

const SHAPES: readonly SegmentedChoice<NodesListPicks["shape"]>[] = [
  { choice: "tree", label: "Tree" },
  { choice: "flat", label: "Flat list" },
];

/** What the person searched for and picked, and what is told of another pick and of a node chosen. */
interface PicksOfTheNodesTab {
  search: string;
  picks: NodesListPicks;
  onPicked: (picks: NodesListPicks) => void;
  onNodeChosen: (node: MeasuredNode) => void;
}

const compOfARowId = (rowId: string, rows: readonly RowOfTheNodes[]): string | null => {
  const row = rows.find(({ id }) => id === rowId);
  return row?.kind === "comp" ? row.comp : null;
};

/** Every node of the project under its comp or in one list, in the order picked, and the one chosen larger beneath. */
function NodesList({ nodes, ticksSkippedForTheGraphicsCard, search, picks, onPicked, onNodeChosen }: { nodes: readonly NodeOfTheMinute[]; ticksSkippedForTheGraphicsCard: number } & PicksOfTheNodesTab) {
  const { shape, order, foldedComps, chosenId } = picks;
  const isFlat = shape === "flat";
  // A search shows all it finds, whatever is folded, and leaves the folds for when it is cleared.
  const isSearching = search.trim() !== "";
  const found = useMemo(() => nodesInOrder(nodesFound(nodes, search), order.column_id, order.isDescending), [nodes, search, order]);
  const rows = useMemo(() => {
    if (isFlat) return rowsInOneList(found);
    return rowsUnderTheirComps(found, nodes, isSearching ? NO_COMPS : foldedComps);
  }, [isFlat, found, nodes, isSearching, foldedComps]);
  const topMs = useMemo(() => topOfTheScale(nodes.reduce((highest, { figures }) => Math.max(highest, figures.longestMs ?? 0), 0)), [nodes]);
  const columns = useMemo(() => columnsOf(isFlat, topMs), [isFlat, topMs]);
  const chosen = nodes.find(({ id }) => id === chosenId);
  const orderBy = (columnId: NodeColumnId) => onPicked({ ...picks, order: { column_id: columnId, isDescending: order.column_id === columnId ? !order.isDescending : columnId !== "node" } });
  const choose = (rowId: string) => {
    onPicked({ ...picks, chosenId: rowId });
    const row = rows.find(({ id }) => id === rowId);
    if (row?.kind === "node") onNodeChosen(row.node.node);
  };
  const fold = (rowId: string, isExpanded: boolean) => {
    const comp = compOfARowId(rowId, rows);
    if (comp === null || isSearching) return;
    const folded = new Set(foldedComps);
    if (isExpanded) folded.delete(comp);
    else folded.add(comp);
    onPicked({ ...picks, foldedComps: folded });
  };
  return (
    <>
      <div className="flex shrink-0 border-b border-studio-area-header-line px-2 py-1.5">
        <SegmentedChoiceControl label="Show nodes as" choices={SHAPES} chosen={shape} onChosen={(chosenShape) => onPicked({ ...picks, shape: chosenShape })} dataAttributeOfEachSegment="data-live-nodes-shape" />
      </div>
      <WindowedRecordGrid
        label="Nodes"
        columns={columns}
        rows={rows}
        idOf={({ id }) => id}
        order={order}
        onOrdered={orderBy}
        selectedRowId={chosenId}
        onRowSelected={choose}
        inTheTree={isFlat ? undefined : (row) => (row.kind === "comp" ? { depth: 0, isExpanded: !row.isFolded, position: row.position, setSize: row.setSize } : { depth: row.node.comp === "" ? 0 : 1, isExpanded: null, position: row.position, setSize: row.setSize })}
        onRowExpanded={fold}
        whenEmpty={<EmptyState title="No node matches" explanation="Clear the search." data-performance-state="no_node_matches" />}
        data-live-nodes=""
      />
      <p className="shrink-0 border-t border-studio-area-header-line px-3 py-2 text-2xs text-fg-3" data-live-nodes-count="">
        {countWords(found.length)} {found.length === 1 ? "node" : "nodes"}.<span className="max-[448px]:hidden"> Time is the median of a run over the last minute. A dash means there is nothing to show.</span>
        {ticksSkippedForTheGraphicsCard > 0 && ` The project skipped ${countWords(ticksSkippedForTheGraphicsCard)} ticks in it for the graphics card to catch up.`}
      </p>
      {chosen !== undefined && <ChosenNodePanel key={chosen.id} node={chosen} />}
    </>
  );
}

/** The Nodes tab: each node of the open project and how long its runs took in the last minute. */
export function NodesTab({ shown, isPaused, ...picked }: { shown: LivePerformanceShown | null; isPaused: boolean } & PicksOfTheNodesTab) {
  const held = shown?.kind === "measured" ? shown.held : null;
  const nodes = useMemo(() => (held === null ? null : nodesOfTheMinute(held)), [held]);
  if (shown?.kind === "not_measured") return <WaitingState title="Nodes can't be measured" explanation={shown.because} data-performance-state="not_measured" />;
  if (held === null || nodes === null) {
    if (isPaused) return <EmptyState title="Paused" explanation="Carry on to measure the nodes." data-performance-state="paused" />;
    return <WaitingState title="Measuring the nodes" data-performance-state="measuring" />;
  }
  if (nodes.length === 0) return <EmptyState title="No nodes yet" explanation="Nodes show here once the project has some and plays." data-performance-state="no_nodes" />;
  const newest = held.seconds.at(-1);
  const secondsOfTheMinute = newest === undefined ? [] : held.seconds.filter((second) => secondOfTheMinute(second, newest) >= 0);
  const ticksSkippedForTheGraphicsCard = secondsOfTheMinute.reduce((sum, second) => sum + Number(second.ticks_skipped_for_the_graphics_card), 0);
  return <NodesList nodes={nodes} ticksSkippedForTheGraphicsCard={ticksSkippedForTheGraphicsCard} {...picked} />;
}
