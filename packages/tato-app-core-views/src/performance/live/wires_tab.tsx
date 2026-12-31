import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { ToggleChip } from "@tatolab/tato-app-view-sdk/design_system/toggle_chip";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { WindowedRecordGrid, type WindowedRecordGridColumn, type WindowedRecordGridOrder } from "@tatolab/tato-app-view-sdk/design_system/windowed_record_grid";
import { cn } from "cn";
import { useCallback, useMemo, useRef, useState } from "react";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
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
  return <canvas ref={canvasRef} aria-hidden className="block h-4 w-full" />;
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
    cell: ({ figures }) => figures !== null && <DroppedCell words={countWords(figures.droppedInTheMinute)} isAny={figures.droppedInTheMinute > 0} />,
  },
  { column_id: "minute", heading: "Last minute", width: "minmax(150px, 2.4fr)", showsFromWidth: 480, cell: ({ figures }) => (figures === null ? <span className="text-fg-3">Worked out at each read</span> : <MinuteStrip figures={figures} />) },
];

const MOST_DROPPED_FIRST: WindowedRecordGridOrder<WireColumnId> = { column_id: "dropped_in_the_minute", isDescending: true };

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
    <div role="group" aria-label="Show wires" className="flex shrink-0 flex-wrap gap-1 border-b border-studio-area-header-line px-2 py-1.5">
      {choices.map(({ words, count, picks }) => (
        <ToggleChip key={`${picks.kind} ${words}`} words={`${words} ${countWords(count)}`} isOn={isTheSameFilter(filter, picks)} onToggled={(isOn) => onFiltered(isOn ? picks : { kind: "all" })} data-live-wires-filter={words} />
      ))}
    </div>
  );
}

/** Every wire of the project, those that dropped most in the last minute first until another heading is pressed, and the one chosen larger beneath. */
function WiresList({ wires, search }: { wires: readonly WireOfTheMinute[]; search: string }) {
  const [filter, setFilter] = useState<WiresFilter>({ kind: "all" });
  const [order, setOrder] = useState(MOST_DROPPED_FIRST);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const shown = useMemo(() => wiresInOrder(wiresPicked(wires, filter, search), order.column_id, order.isDescending), [wires, filter, search, order]);
  const chosen = wires.find(({ id }) => id === chosenId);
  const orderBy = (columnId: WireColumnId) => setOrder((before) => ({ column_id: columnId, isDescending: before.column_id === columnId ? !before.isDescending : !STARTS_FROM_THE_FIRST.has(columnId) }));
  return (
    <>
      <WiresFilters wires={wires} filter={filter} onFiltered={setFilter} />
      {shown.length === 0 ? (
        <EmptyState title="No wire matches" explanation="Clear the search or pick another filter." data-performance-state="no_wire_matches" />
      ) : (
        <WindowedRecordGrid label="Wires" columns={WIRES_COLUMNS} rows={shown} idOf={({ id }) => id} order={order} onOrdered={orderBy} selectedRowId={chosenId} onRowSelected={setChosenId} data-live-wires="" />
      )}
      <p className="shrink-0 border-t border-studio-area-header-line px-3 py-2 text-2xs text-fg-3" data-live-wires-count="">
        {countWords(shown.length)} {shown.length === 1 ? "wire" : "wires"}.<span className="max-[448px]:hidden"> Passed over: the reader asked only for the newest. Dropped: lost.</span>
      </p>
      {chosen !== undefined && <ChosenWirePanel key={chosen.id} wire={chosen} />}
    </>
  );
}

/** The Wires tab: each wire of the open project and what became of its messages in the last minute. */
export function WiresTab({ shown, search }: { shown: LivePerformanceShown | null; search: string }) {
  const held = shown?.kind === "measured" ? shown.held : null;
  const wires = useMemo(() => (held === null ? null : wiresOfTheMinute(held)), [held]);
  if (shown?.kind === "not_measured") return <WaitingState title="Wires can't be measured" explanation={shown.because} data-performance-state="not_measured" />;
  if (wires === null) return <WaitingState title="Measuring the wires" data-performance-state="measuring" />;
  if (wires.length === 0) return <EmptyState title="No wires yet" explanation="Wires show here once nodes are wired together and the project plays." data-performance-state="no_wires" />;
  return <WiresList wires={wires} search={search} />;
}
