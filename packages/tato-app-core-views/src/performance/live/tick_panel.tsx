// What ran in the tick of a chosen picture: every node beside its median of the last minute, and the
// steps of the one looked at in the second that held the tick.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { WindowedRecordGrid, type WindowedRecordGridColumn, type WindowedRecordGridOrder } from "@tatolab/tato-app-view-sdk/design_system/windowed_record_grid";
import type { LivePerformanceHeld } from "@tatolab/tato-app-view-sdk/live_performance_held";
import type { MeasuredNode, ProjectTickAsked } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useMemo } from "react";
import { countWords } from "../timeline/recorded_words";
import { useProjectTick } from "./finished_pictures_shown";
import { millisecondsWords, NOTHING_MEASURED } from "./live_words";
import type { NodeOfTheMinute } from "./nodes_of_the_minute";
import { nodesOfTheTick, nodesOfTheTickInOrder, stepsOfTheSecond, type NodeOfTheTick, type TickColumnId } from "./nodes_of_a_tick";
import { secondOfTheMinuteHolding } from "./seconds_of_the_minute";
import { stepsOfTheMinute } from "./steps_of_the_minute";

/** How much longer than usual `ms` is, with its sign; a dash for nothing to compare with. */
function overWords(ms: number | null): string {
  if (ms === null) return NOTHING_MEASURED;
  if (Math.abs(ms) < 0.05) return "0.0";
  return `${ms > 0 ? "+" : "−"}${millisecondsWords(Math.abs(ms))}`;
}

/** The time of a node, as wide as the cell at `longestMs`, with a mark at what it mostly takes. */
function TimeBar({ node: { tookMs, overMs }, longestMs }: { node: NodeOfTheTick; longestMs: number }) {
  const across = (ms: number) => `${longestMs === 0 ? 0 : Math.min(ms / longestMs, 1) * 100}%`;
  return (
    <span aria-hidden className="relative block h-3 w-full">
      <span className="absolute inset-y-0.5 left-0 rounded-[2px] bg-(--studio-recording-runs)" style={{ width: across(tookMs) }} />
      {overMs !== null && <span className="absolute inset-y-0 w-0.5 -translate-x-px bg-fg" style={{ left: across(tookMs - overMs) }} />}
    </span>
  );
}

function figuresColumn(column_id: TickColumnId, heading: string, explanation: string, width: string, showsFromWidth: number, words: (node: NodeOfTheTick) => string): WindowedRecordGridColumn<NodeOfTheTick, TickColumnId | "bar"> {
  return { column_id, heading, explanation, width, isFigures: true, showsFromWidth, isSortable: true, cell: words };
}

const columnsOf = (longestMs: number): readonly WindowedRecordGridColumn<NodeOfTheTick, TickColumnId | "bar">[] => [
  {
    column_id: "node",
    heading: "Node",
    width: "minmax(0, 2fr)",
    isSortable: true,
    cell: ({ name, runs }) => (
      <span title={name}>
        {name} {runs > 1 && <span className="ml-1 text-2xs">{countWords(runs)} runs</span>}
      </span>
    ),
  },
  { column_id: "bar", heading: "Beside its median", explanation: "Its time as a bar, with a mark at its median in the last minute", width: "minmax(120px, 2fr)", showsFromWidth: 520, cell: (node) => <TimeBar node={node} longestMs={longestMs} /> },
  figuresColumn("time", "Time ms", "How long its runs of the tick took together", "76px", 0, ({ tookMs }) => millisecondsWords(tookMs)),
  figuresColumn("median", "Median", "The median time of a run in the last minute, in milliseconds", "72px", 420, ({ medianMs }) => millisecondsWords(medianMs)),
  figuresColumn("over", "Difference", "How much longer than its median it took, in milliseconds", "104px", 0, ({ overMs }) => overWords(overMs)),
  figuresColumn("processor", "Processor", "The processor's time, in milliseconds", "84px", 620, ({ processorMs }) => millisecondsWords(processorMs)),
  figuresColumn("graphics", "Graphics", "The graphics card's time, in milliseconds", "80px", 340, ({ graphicsMs }) => millisecondsWords(graphicsMs)),
];

/** What a person picked of the nodes of a tick, which stays as they step from one tick to the next. */
export interface TickPicks {
  readonly order: WindowedRecordGridOrder<TickColumnId>;
  /** The node looked at, by its id in the list; `null` for the first. */
  readonly lookedAtId: string | null;
}

/** The node that took the most over its median first. */
export const TICK_PICKS_AT_FIRST: TickPicks = { order: { column_id: "over", isDescending: true }, lookedAtId: null };

/** The steps of `node` in the second that ended the tick, beside what each mostly takes. */
function StepsOfTheNode({ node, held, atMs }: { node: NodeOfTheTick; held: LivePerformanceHeld | null; atMs: number }) {
  const newest = held?.seconds.at(-1);
  const second = newest === undefined ? null : secondOfTheMinuteHolding(atMs, newest);
  const isPast = newest !== undefined && atMs <= Number(newest.measured_at_us) / 1000;
  const steps = held === null || second === null ? null : stepsOfTheSecond(stepsOfTheMinute(held, node.nodeId), second);
  return (
    <section aria-label={`Steps of ${node.name}`} className="scrollbar-thin flex min-h-0 w-72 shrink-0 flex-col gap-1 overflow-auto border-l border-studio-area-header-line px-3 py-2 text-2xs max-[640px]:w-full max-[640px]:border-t max-[640px]:border-l-0" data-tick-steps="">
      <h3 className="truncate text-xs font-medium text-fg" title={node.name}>
        Steps of {node.name}
      </h3>
      {steps === null ? (
        <p className="text-fg-3">{held === null || (second === null && isPast) ? "That second was not measured." : "Measuring that second"}</p>
      ) : steps.length === 0 ? (
        <p className="text-fg-3">It timed no step in that second.</p>
      ) : (
        <table className="w-full table-fixed border-collapse text-fg-2">
          <thead className="text-fg-3">
            <tr>
              <th scope="col" className="py-1 text-left font-normal">
                Step
              </th>
              <th scope="col" className="w-20 py-1 text-right font-normal" title="The longest in the second that held the tick, in milliseconds">
                Longest ms
              </th>
              <th scope="col" className="w-16 py-1 text-right font-normal" title="The median in the last minute, in milliseconds">
                Median
              </th>
            </tr>
          </thead>
          <tbody>
            {steps.map(({ name, longestMs, medianMs }) => (
              <tr key={name} className="border-t border-line">
                <td className="truncate py-1" title={name}>
                  {name}
                </td>
                <td className="py-1 text-right tabular-nums text-fg">{millisecondsWords(longestMs)}</td>
                <td className="py-1 text-right tabular-nums">{millisecondsWords(medianMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-fg-3">Steps are measured by the second, so these are the longest of the second that held the tick.</p>
    </section>
  );
}

/** Every node that ran in `tick`, whose picture was finished at `atMs` of the machine's clock, in the order picked. */
export function TickPanel({ connection, projectFolder, tick, atMs, held, minute, picks, onPicked, onNodeChosen }: { connection: TatoAppViewConnection; projectFolder: string; tick: ProjectTickAsked; atMs: number; held: LivePerformanceHeld | null; minute: readonly NodeOfTheMinute[]; picks: TickPicks; onPicked: (picks: TickPicks) => void; onNodeChosen: (node: MeasuredNode) => void }) {
  const { order, lookedAtId } = picks;
  const shown = useProjectTick(connection, projectFolder, tick);
  const reading = shown?.reading;
  const nodes = useMemo(() => (reading?.kind === "read" ? nodesOfTheTickInOrder(nodesOfTheTick(reading.read.nodes, minute), order.column_id, order.isDescending) : []), [reading, minute, order]);
  const longestMs = nodes.reduce((longest, { tookMs }) => Math.max(longest, tookMs), 0);
  const columns = useMemo(() => columnsOf(longestMs), [longestMs]);
  if (shown === null || reading === undefined) return <WaitingState title="Reading the tick" data-performance-state="reading_the_tick" />;
  if (reading.kind === "not_read") return <WaitingState isFailure title="The tick can't be read" explanation={reading.because} data-performance-state="tick_not_read" />;
  const lookedAt = nodes.find(({ id }) => id === lookedAtId) ?? nodes[0];
  if (lookedAt === undefined) return <EmptyState title="Nothing is known of this tick" explanation="The runtime keeps what ran for a minute." data-performance-state="tick_gone" />;
  return (
    <div aria-busy={shown.isBeforeTheOneAsked} className="flex min-h-48 flex-1 max-[640px]:flex-none max-[640px]:flex-col">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col max-[640px]:h-56 max-[640px]:flex-none">
        <h3 className="shrink-0 px-3 py-2 text-xs font-medium text-fg" data-tick-shown={shown.tick}>
          Tick {countWords(shown.tick)}: every node that ran
        </h3>
        <WindowedRecordGrid
          label={`Nodes of tick ${countWords(shown.tick)}`}
          columns={columns}
          rows={nodes}
          idOf={({ id }) => id}
          order={order}
          onOrdered={(column_id) => column_id !== "bar" && onPicked({ ...picks, order: { column_id, isDescending: order.column_id === column_id ? !order.isDescending : column_id !== "node" } })}
          selectedRowId={lookedAt.id}
          onRowSelected={(id) => {
            onPicked({ ...picks, lookedAtId: id });
            const measured = nodes.find((node) => node.id === id)?.ofTheMinute?.node;
            if (measured !== undefined) onNodeChosen(measured);
          }}
          data-tick-nodes=""
        />
      </div>
      <StepsOfTheNode node={lookedAt} held={held} atMs={atMs} />
    </div>
  );
}
