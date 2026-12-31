import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import type { MeasuredWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { ToggleChip } from "@tatolab/tato-app-view-sdk/design_system/toggle_chip";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { WindowedRecordGrid, type WindowedRecordGridColumn, type WindowedRecordGridOrder } from "@tatolab/tato-app-view-sdk/design_system/windowed_record_grid";
import { cn } from "cn";
import { useCallback, useMemo, useRef } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { DRAWN_AT_FIRST, HOUR_PICKS_AT_FIRST, type HourPicks, type SubjectOfTheHour } from "../hour/hour_picks";
import { TabWithAnHour } from "../hour/tab_with_an_hour";
import { countWords } from "../timeline/recorded_words";
import { ChosenWirePanel } from "./chosen_wire_panel";
import type { LivePerformanceShown } from "./live_performance_shown";
import { rateWords } from "./live_words";
import { paintTheMinute } from "./wire_minute_painting";
import { kindsCarried, rateOf, wiresInOrder, wiresOfTheMinute, wiresPicked, type FiguresOfAWire, type WireColumnId, type WireOfTheMinute, type WiresFilter } from "./wires_of_the_minute";

/** A wire's minute in its row; what it says is in the row's other cells. */
function MinuteStrip({ figures }: { figures: FiguresOfAWire }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintTheMinute(canvas, figures), [figures]),
  );
  return <canvas ref={canvasRef} aria-hidden className="block h-4 w-full rounded-[2px] bg-studio-area" />;
}

function DroppedCell({ words, isAny }: { words: string; isAny: boolean }) {
  return <span className={cn(isAny && "font-medium text-warn-text")}>{words}</span>;
}

const WIRES_COLUMNS: readonly WindowedRecordGridColumn<WireOfTheMinute, WireColumnId>[] = [
  { column_id: "from", heading: "From", width: "minmax(0, 3fr)", isSortable: true, cell: ({ from, wire }) => <span title={[from, wire.source.comp].filter(Boolean).join(", in ")}>{from}</span> },
  { column_id: "to", heading: "To", width: "minmax(0, 3fr)", isSortable: true, cell: ({ to, wire }) => <span title={[to, wire.target.comp].filter(Boolean).join(", in ")}>{to}</span> },
  { column_id: "carries", heading: "Carries", width: "minmax(0, 1.4fr)", showsFromWidth: 620, isSortable: true, cell: ({ carries }) => carries },
  { column_id: "sent", heading: "Sent/s", explanation: "Messages sent in the last second", width: "62px", isFigures: true, showsFromWidth: 820, isSortable: true, cell: ({ figures }) => rateWords(rateOf(figures, "sent")) },
  { column_id: "read", heading: "Read/s", explanation: "Messages its reader read in the last second", width: "62px", isFigures: true, showsFromWidth: 480, isSortable: true, cell: ({ figures }) => rateWords(rateOf(figures, "read")) },
  { column_id: "passed_over", heading: "Passed over/s", explanation: "Messages its reader left for a newer one in the last second", width: "104px", isFigures: true, showsFromWidth: 720, isSortable: true, cell: ({ figures }) => rateWords(rateOf(figures, "passed_over")) },
  {
    column_id: "dropped",
    heading: "Dropped/s",
    explanation: "Messages lost on their way in the last second",
    width: "82px",
    isFigures: true,
    showsFromWidth: 820,
    isSortable: true,
    cell: ({ figures }) => <DroppedCell words={rateWords(rateOf(figures, "dropped"))} isAny={(rateOf(figures, "dropped") ?? 0) > 0} />,
  },
  {
    column_id: "dropped_in_the_minute",
    heading: "Dropped, 1 min",
    explanation: "Messages lost on their way in the last minute",
    width: "116px",
    isFigures: true,
    isSortable: true,
    cell: ({ figures }, isShown) => (figures === null ? !isShown("minute") && "At each read" : <DroppedCell words={countWords(figures.droppedInTheMinute)} isAny={figures.droppedInTheMinute > 0} />),
  },
  { column_id: "minute", heading: "Last minute", width: "minmax(172px, 2.4fr)", showsFromWidth: 480, cell: ({ figures }) => (figures === null ? "Worked out at each read" : <MinuteStrip figures={figures} />) },
];

/** What a person picked of the list of wires, which outlives a connection lost and a look at another tab. */
export interface WiresListPicks {
  readonly filter: WiresFilter;
  readonly order: WindowedRecordGridOrder<WireColumnId>;
  readonly chosenId: string | null;
  readonly isAnHourShown: boolean;
  readonly hour: HourPicks;
}

/** Every wire, those that dropped most in the last minute first. */
export const WIRES_LIST_PICKS_AT_FIRST: WiresListPicks = { filter: { kind: "all" }, order: { column_id: "dropped_in_the_minute", isDescending: true }, chosenId: null, isAnHourShown: false, hour: HOUR_PICKS_AT_FIRST };

/** Whether a column goes from A the first time its heading is pressed; one of figures starts with the most. */
const STARTS_FROM_THE_FIRST: ReadonlySet<WireColumnId> = new Set(["from", "to", "carries"]);

const isTheSameFilter = (one: WiresFilter, other: WiresFilter): boolean => one.kind === other.kind && (one.kind !== "carries" || (other.kind === "carries" && one.carries === other.carries));

/** All, those dropping, and each kind of thing carried, each with how many wires it picks; one is on at a time. */
function WiresFilters({ wires, filter, onFiltered }: { wires: readonly WireOfTheMinute[]; filter: WiresFilter; onFiltered: (filter: WiresFilter) => void }) {
  const kinds = kindsCarried(wires);
  const choices: { words: string; count: number; picks: WiresFilter }[] = [
    { words: "All", count: wires.length, picks: { kind: "all" } },
    { words: "Dropping", count: wiresPicked(wires, { kind: "dropping" }, "").length, picks: { kind: "dropping" } },
    ...kinds.map(({ carries, count }) => ({ words: carries, count, picks: { kind: "carries", carries } as const })),
    // The kind picked stays to be let go of once no wire carries it.
    ...(filter.kind === "carries" && kinds.every(({ carries }) => carries !== filter.carries) ? [{ words: filter.carries, count: 0, picks: filter }] : []),
  ];
  return (
    <div role="group" aria-label="Show wires" className="flex min-w-0 flex-wrap gap-1">
      {choices.map(({ words, count, picks }) => (
        <ToggleChip key={`${picks.kind} ${words}`} words={`${words} ${countWords(count)}`} isOn={isTheSameFilter(filter, picks)} onToggled={(isOn) => onFiltered(isOn ? picks : { kind: "all" })} data-live-wires-filter={words} />
      ))}
    </div>
  );
}

/** The wires of `wires` that carry messages as the hour draws them, one of each link, whose others the hour tells with it. */
function carryingMessages(wires: readonly WireOfTheMinute[]): readonly SubjectOfTheHour[] {
  const ofEachLink = new Map(wires.filter(({ figures }) => figures !== null).map(({ wire, from, to }) => [wire.link, { id: JSON.stringify([wire.source.node_id, wire.source.port, wire.target.node_id, wire.target.port]), askedAs: wire.link, name: `${from} to ${to}`, comp: wire.target.comp ?? "" }]));
  return [...ofEachLink.values()];
}

/** What the hour of `wires` begins with: the one chosen, else those that dropped the most. */
function wiresDrawnAtFirst(wires: readonly WireOfTheMinute[], chosenId: string | null): readonly SubjectOfTheHour[] {
  const chosen = carryingMessages(wires.filter(({ id }) => id === chosenId));
  return chosen.length > 0 ? chosen : carryingMessages(wiresInOrder(wires, "dropped_in_the_minute", true)).slice(0, DRAWN_AT_FIRST);
}

/** What the person searched for and picked, and what is told of another pick, of a wire chosen and of one to show on the graph. */
interface PicksOfTheWiresTab {
  search: string;
  picks: WiresListPicks;
  onPicked: (picks: WiresListPicks) => void;
  onWireChosen: (wire: MeasuredWire) => void;
  onWireShownOnTheGraph: (wire: MeasuredWire) => void;
}

/** Every wire of the project, in the order picked, and the one chosen larger beneath. */
function WiresList({ wires, search, picks, onPicked, onWireChosen, onWireShownOnTheGraph }: { wires: readonly WireOfTheMinute[] } & PicksOfTheWiresTab) {
  const { filter, order, chosenId } = picks;
  const shown = useMemo(() => wiresInOrder(wiresPicked(wires, filter, search), order.column_id, order.isDescending), [wires, filter, search, order]);
  const chosen = wires.find(({ id }) => id === chosenId);
  const orderBy = (columnId: WireColumnId) => onPicked({ ...picks, order: { column_id: columnId, isDescending: order.column_id === columnId ? !order.isDescending : !STARTS_FROM_THE_FIRST.has(columnId) } });
  const choose = (rowId: string) => {
    onPicked({ ...picks, chosenId: rowId });
    const row = wires.find(({ id }) => id === rowId);
    if (row !== undefined) onWireChosen(row.wire);
  };
  const isNoneDropping = filter.kind === "dropping" && search.trim() === "";
  return (
    <>
      <WindowedRecordGrid
        label="Wires"
        columns={WIRES_COLUMNS}
        rows={shown}
        idOf={({ id }) => id}
        order={order}
        onOrdered={orderBy}
        selectedRowId={chosenId}
        onRowSelected={choose}
        whenEmpty={
          isNoneDropping ? (
            <EmptyState title="No wire dropped anything in the last minute" data-performance-state="no_wire_dropping" />
          ) : (
            <EmptyState title="No wire matches" explanation="Clear the search or pick another filter." data-performance-state="no_wire_matches" />
          )
        }
        data-live-wires=""
      />
      <p className="shrink-0 border-t border-studio-area-header-line px-3 py-2 text-2xs text-fg-3" data-live-wires-count="">
        {countWords(shown.length)} {shown.length === 1 ? "wire" : "wires"}.<span className="max-[448px]:hidden"> Passed over: the reader asked only for the newest. Dropped: lost.</span>
      </p>
      {chosen !== undefined && <ChosenWirePanel key={chosen.id} wire={chosen} onShownOnTheGraph={() => onWireShownOnTheGraph(chosen.wire)} />}
    </>
  );
}

/** The last minute of every wire of the project, or why there is nothing to show of it. */
function MinuteOfTheWires({ shown, wires, isPaused, ...picked }: { shown: LivePerformanceShown | null; wires: readonly WireOfTheMinute[] | null; isPaused: boolean } & PicksOfTheWiresTab) {
  if (shown?.kind === "not_measured") return <WaitingState title="Wires can't be measured" explanation={shown.because} data-performance-state="not_measured" />;
  if (wires === null && isPaused) return <EmptyState title="Paused" explanation="Carry on to measure the wires." data-performance-state="paused" />;
  if (wires === null) return <WaitingState title="Measuring the wires" data-performance-state="measuring" />;
  if (wires.length === 0) return <EmptyState title="No wires yet" explanation="Wires show here once nodes are wired together and the project plays." data-performance-state="no_wires" />;
  return <WiresList wires={wires} {...picked} />;
}

/** The Wires tab: each wire of the open project and what became of its messages in the last minute, or the past hour of those picked. */
export function WiresTab({ connection, projectFolder, nodeNames, shown, isPaused, ...picked }: { connection: TatoAppViewConnection; projectFolder: string; nodeNames: NodeNamesById; shown: LivePerformanceShown | null; isPaused: boolean } & PicksOfTheWiresTab) {
  const { picks, onPicked } = picked;
  const held = shown?.kind === "measured" ? shown.held : null;
  const wires = useMemo(() => (held === null ? null : wiresOfTheMinute(held)), [held]);
  const listed = useMemo(() => (wires === null ? null : carryingMessages(wires)), [wires]);
  return (
    <TabWithAnHour
      connection={connection}
      projectFolder={projectFolder}
      isPaused={isPaused}
      kind="wire"
      listed={listed}
      drawnAtFirst={() => wiresDrawnAtFirst(wires ?? [], picks.chosenId)}
      nodeNames={nodeNames}
      picks={picks}
      onPicked={onPicked}
      controls={wires !== null && wires.length > 0 && <WiresFilters wires={wires} filter={picks.filter} onFiltered={(filter) => onPicked({ ...picks, filter })} />}
    >
      <MinuteOfTheWires shown={shown} wires={wires} isPaused={isPaused} {...picked} />
    </TabWithAnHour>
  );
}
