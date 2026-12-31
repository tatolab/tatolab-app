import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { SegmentedChoiceControl, type SegmentedChoice } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { WindowedRecordGrid, type WindowedRecordGridColumn, type WindowedRecordGridOrder, type WindowedRecordRowInATree } from "@tatolab/tato-app-view-sdk/design_system/windowed_record_grid";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { MeasuredNode } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useMemo, useRef } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { DRAWN_AT_FIRST, HOUR_PICKS_AT_FIRST, type HourPicks, type SubjectOfTheHour } from "../hour/hour_picks";
import { TabWithAnHour } from "../hour/tab_with_an_hour";
import { countWords } from "../timeline/recorded_words";
import { ChosenNodePanel, ChosenStepPanel } from "./chosen_node_panel";
import type { LivePerformanceShown } from "./live_performance_shown";
import type { GraphicsPassesByNode } from "./graphics_passes_of_the_graphs";
import { millisecondsWords, NOTHING_MEASURED } from "./live_words";
import { paintTheLines, topOfTheScale } from "./node_minute_painting";
import { nodesFound, nodesInOrder, nodesOfTheMinute, rowsInOneList, rowsInsideANode, rowsUnderTheirComps, type FiguresOfANode, type NodeColumnId, type NodeOfTheMinute, type RowOfTheNodes } from "./nodes_of_the_minute";
import { secondOfTheMinute } from "./seconds_of_the_minute";
import { idsOfTheNodesWithSteps, stepsOfTheMinute, valuesReportedLast } from "./steps_of_the_minute";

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
  if (row.kind === "step") return <span title={row.step.name}>{row.step.name}</span>;
  if (row.kind === "pass") {
    return (
      <span title={`${row.pass.name}, graphics pass`}>
        {row.pass.name} <span className="ml-1 text-2xs">graphics pass</span>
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

/** What `words` says of the figures of `row`, a dash where a graphics pass has nothing but its graphics time. */
function wordsOfTheFigures(row: RowOfTheNodes, columnId: NodeColumnId, words: (figures: FiguresOfANode) => string): string {
  switch (row.kind) {
    case "comp":
      return "";
    case "node":
      return words(row.node.figures);
    case "step":
      return words(row.step.figures);
    case "pass":
      return millisecondsWords(columnId === "graphics" ? row.pass.averageMs : null);
  }
}

/** The figures whose line `row` draws; `null` for one that draws none. */
function figuresDrawnAsALine(row: RowOfTheNodes): FiguresOfANode | null {
  const figures = row.kind === "node" ? row.node.figures : row.kind === "step" ? row.step.figures : null;
  return figures?.longestMs === null ? null : figures;
}

function figuresColumn(column_id: NodeColumnId, heading: string, explanation: string, width: string, showsFromWidth: number, words: (figures: FiguresOfANode) => string): WindowedRecordGridColumn<RowOfTheNodes, NodeColumnId> {
  return { column_id, heading, explanation, width, isFigures: true, showsFromWidth, isSortable: true, cell: (row) => wordsOfTheFigures(row, column_id, words) };
}

const wholeWords = (count: number | null): string => (count === null ? NOTHING_MEASURED : countWords(count));

const FIGURES_COLUMNS: readonly WindowedRecordGridColumn<RowOfTheNodes, NodeColumnId>[] = [
  figuresColumn("time", "Time ms", "The median time of a run in the last minute", "84px", 0, ({ medianMs }) => millisecondsWords(medianMs)),
  figuresColumn("longest", "Longest", "The longest run in the last minute, in milliseconds", "72px", 0, ({ longestMs }) => millisecondsWords(longestMs)),
  figuresColumn("processor", "Processor", "The processor's time on a run, in milliseconds", "92px", 560, ({ processorMs }) => millisecondsWords(processorMs)),
  figuresColumn("graphics", "Graphics", "The graphics card's time on a run, in milliseconds; on a pass, over the last second it ran in", "88px", 480, ({ graphicsMs }) => millisecondsWords(graphicsMs)),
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
      cell: (row) => {
        const figures = figuresDrawnAsALine(row);
        if (figures === null) return row.kind !== "comp" && NOTHING_MEASURED;
        return <LongestOfEachSecond longest={figures.minute.longest} topMs={topMs} />;
      },
    },
  ];
}

/** What a person picked of the list of nodes, which outlives a connection lost and a look at another tab. */
export interface NodesListPicks {
  readonly shape: "tree" | "flat";
  readonly order: WindowedRecordGridOrder<NodeColumnId>;
  readonly foldedComps: ReadonlySet<string>;
  /** The nodes open on their steps and graphics passes, by their ids in the list. */
  readonly openNodes: ReadonlySet<string>;
  readonly chosenId: string | null;
  /** The node `chosenId` names or is inside, by its id in the list, shown while the row chosen is out of sight. */
  readonly chosenNodeId: string | null;
  readonly isAnHourShown: boolean;
  readonly hour: HourPicks;
}

const NONE: ReadonlySet<string> = new Set();

/** Every comp unfolded and no node open, the node that takes the longest first in each. */
export const NODES_LIST_PICKS_AT_FIRST: NodesListPicks = { shape: "tree", order: { column_id: "time", isDescending: true }, foldedComps: NONE, openNodes: NONE, chosenId: null, chosenNodeId: null, isAnHourShown: false, hour: HOUR_PICKS_AT_FIRST };

const SHAPES: readonly SegmentedChoice<NodesListPicks["shape"]>[] = [
  { choice: "tree", label: "Tree" },
  { choice: "flat", label: "Flat list" },
];

/** What the person searched for and picked, and what is told of another pick, of a node chosen and of one to show on the graph. */
interface PicksOfTheNodesTab {
  search: string;
  picks: NodesListPicks;
  onPicked: (picks: NodesListPicks) => void;
  onNodeChosen: (node: MeasuredNode) => void;
  onNodeShownOnTheGraph: (node: MeasuredNode) => void;
}

/** `picks` with `node` chosen, in sight in the tree; unchanged where it, or a step or a pass in it, is chosen already. */
export function withTheNodeChosen(picks: NodesListPicks, node: Pick<NodeOfTheMinute, "id" | "comp">): NodesListPicks {
  if (picks.chosenNodeId === node.id) return picks;
  return { ...picks, chosenId: node.id, chosenNodeId: node.id, foldedComps: withOrWithout(picks.foldedComps, node.comp, false) };
}

const asDrawn = ({ node, comp }: NodeOfTheMinute): SubjectOfTheHour => ({ id: node.node_id, askedAs: node.node_id, name: node.node, comp });

/** What the hour of `nodes` begins with: the one chosen, else those whose runs take the longest. */
function nodesDrawnAtFirst(nodes: readonly NodeOfTheMinute[], chosenNodeId: string | null): readonly SubjectOfTheHour[] {
  const chosen = nodes.find(({ id }) => id === chosenNodeId);
  return chosen === undefined ? nodesInOrder(nodes, "time", true).slice(0, DRAWN_AT_FIRST).map(asDrawn) : [asDrawn(chosen)];
}

/** `names` with `name` among them, or without it. */
function withOrWithout(names: ReadonlySet<string>, name: string, isAmongThem: boolean): ReadonlySet<string> {
  const changed = new Set(names);
  if (isAmongThem) changed.add(name);
  else changed.delete(name);
  return changed;
}

/** Every node of the project under its comp or in one list, in the order picked, and the one chosen larger beneath. */
function NodesList({ held, nodes, graphicsPasses, ticksSkippedForTheGraphicsCard, search, picks, onPicked, onNodeChosen, onNodeShownOnTheGraph }: { held: LivePerformanceHeld; nodes: readonly NodeOfTheMinute[]; graphicsPasses: GraphicsPassesByNode; ticksSkippedForTheGraphicsCard: number } & PicksOfTheNodesTab) {
  const { shape, order, foldedComps, openNodes, chosenId, chosenNodeId } = picks;
  const isFlat = shape === "flat";
  // A search shows all it finds, whatever is folded, and leaves the folds for when it is cleared.
  const isSearching = search.trim() !== "";
  const found = useMemo(() => nodesInOrder(nodesFound(nodes, search), order.column_id, order.isDescending), [nodes, search, order]);
  const rows = useMemo(() => {
    if (isFlat) return rowsInOneList(found);
    return rowsUnderTheirComps(found, nodes, isSearching ? NONE : foldedComps).flatMap((row) => {
      if (row.kind !== "node" || !openNodes.has(row.id)) return [row];
      const nodeId = row.node.node.node_id;
      return [row, ...rowsInsideANode(row.node, stepsOfTheMinute(held, nodeId), graphicsPasses.get(nodeId) ?? [], order.column_id, order.isDescending)];
    });
  }, [isFlat, found, nodes, isSearching, foldedComps, openNodes, held, graphicsPasses, order]);
  const nodesWithSteps = useMemo(() => idsOfTheNodesWithSteps(held), [held]);
  const canBeOpened = ({ node, figures }: NodeOfTheMinute) => nodesWithSteps.has(node.node_id) || figures.graphicsMs !== null;
  const topMs = useMemo(() => topOfTheScale(nodes.reduce((highest, { figures }) => Math.max(highest, figures.longestMs ?? 0), 0)), [nodes]);
  const columns = useMemo(() => columnsOf(isFlat, topMs), [isFlat, topMs]);
  const rowChosen = rows.find(({ id }) => id === chosenId);
  const chosen = rowChosen === undefined || rowChosen.kind === "comp" ? nodes.find(({ id }) => id === chosenNodeId) : rowChosen.node;
  const orderBy = (columnId: NodeColumnId) => onPicked({ ...picks, order: { column_id: columnId, isDescending: order.column_id === columnId ? !order.isDescending : columnId !== "node" } });
  const choose = (rowId: string) => {
    const row = rows.find(({ id }) => id === rowId);
    onPicked({ ...picks, chosenId: rowId, chosenNodeId: row === undefined || row.kind === "comp" ? null : row.node.id });
    if (row !== undefined && row.kind !== "comp" && (row.kind === "node" || row.node !== chosen)) onNodeChosen(row.node.node);
  };
  const fold = (rowId: string, isExpanded: boolean) => {
    const row = rows.find(({ id }) => id === rowId);
    // A step or a pass chosen in a node that closes leaves the node chosen.
    if (row?.kind === "node") onPicked({ ...picks, openNodes: withOrWithout(openNodes, rowId, isExpanded), chosenId: !isExpanded && chosen === row.node ? rowId : chosenId });
    if (row?.kind === "comp" && !isSearching) onPicked({ ...picks, foldedComps: withOrWithout(foldedComps, row.comp, !isExpanded) });
  };
  const placeInTheTree = (row: RowOfTheNodes): WindowedRecordRowInATree => {
    const { position, setSize } = row;
    if (row.kind === "comp") return { depth: 0, isExpanded: !row.isFolded, position, setSize };
    const depthOfTheNode = row.node.comp === "" ? 0 : 1;
    if (row.kind === "node") return { depth: depthOfTheNode, isExpanded: canBeOpened(row.node) ? openNodes.has(row.id) : null, position, setSize };
    return { depth: depthOfTheNode + 1, isExpanded: null, position, setSize };
  };
  return (
    <>
      <WindowedRecordGrid
        label="Nodes"
        columns={columns}
        rows={rows}
        idOf={({ id }) => id}
        order={order}
        onOrdered={orderBy}
        selectedRowId={chosenId}
        onRowSelected={choose}
        inTheTree={isFlat ? undefined : placeInTheTree}
        onRowExpanded={fold}
        whenEmpty={<EmptyState title="No node matches" explanation="Clear the search." data-performance-state="no_node_matches" />}
        data-live-nodes=""
      />
      <p className="shrink-0 border-t border-studio-area-header-line px-3 py-2 text-2xs text-fg-3" data-live-nodes-count="">
        {countWords(found.length)} {found.length === 1 ? "node" : "nodes"}.<span className="max-[448px]:hidden"> Time is the median of a run over the last minute. A dash means there is nothing to show.</span>
        {ticksSkippedForTheGraphicsCard > 0 && ` The project skipped ${countWords(ticksSkippedForTheGraphicsCard)} ticks in it for the graphics card to catch up.`}
      </p>
      {rowChosen?.kind === "step" ? (
        <ChosenStepPanel key={rowChosen.id} node={rowChosen.node} step={rowChosen.step} onShownOnTheGraph={() => onNodeShownOnTheGraph(rowChosen.node.node)} />
      ) : (
        chosen !== undefined && <ChosenNodePanel key={chosen.id} node={chosen} values={valuesReportedLast(held, chosen.node.node_id)} onShownOnTheGraph={() => onNodeShownOnTheGraph(chosen.node)} />
      )}
    </>
  );
}

/** The last minute of every node of the project, or why there is nothing to show of it. */
function MinuteOfTheNodes({ shown, nodes, graphicsPasses, isPaused, ...picked }: { shown: LivePerformanceShown | null; nodes: readonly NodeOfTheMinute[] | null; graphicsPasses: GraphicsPassesByNode; isPaused: boolean } & PicksOfTheNodesTab) {
  const held = shown?.kind === "measured" ? shown.held : null;
  if (shown?.kind === "not_measured") return <WaitingState title="Nodes can't be measured" explanation={shown.because} data-performance-state="not_measured" />;
  if (held === null || nodes === null) {
    if (isPaused) return <EmptyState title="Paused" explanation="Carry on to measure the nodes." data-performance-state="paused" />;
    return <WaitingState title="Measuring the nodes" data-performance-state="measuring" />;
  }
  if (nodes.length === 0) return <EmptyState title="No nodes yet" explanation="Nodes show here once the project has some and plays." data-performance-state="no_nodes" />;
  const newest = held.seconds.at(-1);
  const secondsOfTheMinute = newest === undefined ? [] : held.seconds.filter((second) => secondOfTheMinute(second, newest) >= 0);
  const ticksSkippedForTheGraphicsCard = secondsOfTheMinute.reduce((sum, second) => sum + Number(second.ticks_skipped_for_the_graphics_card), 0);
  return <NodesList held={held} nodes={nodes} graphicsPasses={graphicsPasses} ticksSkippedForTheGraphicsCard={ticksSkippedForTheGraphicsCard} {...picked} />;
}

/** The Nodes tab: each node of the open project and how long its runs took in the last minute, or the past hour of those picked. */
export function NodesTab({ connection, projectFolder, nodeNames, isPaused, ...tab }: { connection: TatoAppViewConnection; projectFolder: string; nodeNames: NodeNamesById; shown: LivePerformanceShown | null; graphicsPasses: GraphicsPassesByNode; isPaused: boolean } & PicksOfTheNodesTab) {
  const { shown, picks, onPicked } = tab;
  const held = shown?.kind === "measured" ? shown.held : null;
  const nodes = useMemo(() => (held === null ? null : nodesOfTheMinute(held)), [held]);
  const listed = useMemo(() => nodes?.map(asDrawn) ?? null, [nodes]);
  const hasNodes = nodes !== null && nodes.length > 0;
  return (
    <TabWithAnHour
      connection={connection}
      projectFolder={projectFolder}
      isPaused={isPaused}
      kind="node"
      listed={listed}
      drawnAtFirst={() => nodesDrawnAtFirst(nodes ?? [], picks.chosenNodeId)}
      nodeNames={nodeNames}
      picks={picks}
      onPicked={onPicked}
      controls={hasNodes && <SegmentedChoiceControl label="Show nodes as" choices={SHAPES} chosen={picks.shape} onChosen={(shape) => onPicked({ ...picks, shape })} dataAttributeOfEachSegment="data-live-nodes-shape" />}
    >
      <MinuteOfTheNodes {...tab} nodes={nodes} isPaused={isPaused} />
    </TabWithAnHour>
  );
}
