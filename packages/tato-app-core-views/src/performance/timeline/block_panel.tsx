import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { KeyValueRows, type KeyValueRow } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { PerformanceRecordingBlock, PerformanceRecordingBlockAsked, RanAtTheSameTime, WhatARecordedTickCountsOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useRef, type ReactNode } from "react";
import { useBlockRead } from "./block_reading";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "./canvas_painting";
import { longestOfItsName, paintEveryOfItsName, placeOfTheSpikeAt } from "./every_tick_painting";
import type { StretchByLane } from "./recorded_lanes";
import { countWords, durationWords, momentWords } from "./recorded_words";
import { nodeOfTheRow } from "./timeline_rows";

const TICK_LABELS: Record<WhatARecordedTickCountsOnTheWire, string> = { beat: "Tick", step: "Step", interval: "Its own tick", other: "Tick" };

/** A block of a recording by where it is, however finely the timeline is drawn. */
export interface BlockOfTheRecording {
  row: number;
  depth: number;
  name: string;
  began_after_ns: number;
  lasted_ns: number;
}

function blockOfItsNameAt({ name, of_its_name: named }: PerformanceRecordingBlock, row: number, place: number): BlockOfTheRecording {
  return { row, depth: named.depth[place] ?? 0, name, began_after_ns: named.began_after_ns[place] ?? 0, lasted_ns: named.lasted_ns[place] ?? 0 };
}

function PanelColumn({ title, aside, children }: { title: string; aside?: string | undefined; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2 px-3 py-2.5 @2xl/recording-timeline:min-h-0 @2xl/recording-timeline:overflow-y-auto">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="truncate text-xs font-medium text-fg" title={title}>
          {title}
        </h3>
        {aside !== undefined && <span className="shrink-0 text-2xs text-fg-3 tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

/** The facts of `block`; one that was not measured, or that it has not, is left out. */
function factsOf(block: PerformanceRecordingBlock, node: string | null): KeyValueRow[] {
  const { tick, began_after_its_tick_ns: afterItsTick, processor_time_ns: processorTime } = block;
  const facts: (KeyValueRow | null)[] = [
    node === null ? null : ["Node", node],
    tick === null ? null : [TICK_LABELS[tick.counts], countWords(tick.index)],
    ["Start", afterItsTick === null ? momentWords(block.began_after_ns, 1_000_000) : `${durationWords(afterItsTick)} after its tick`],
    ["Time", durationWords(block.lasted_ns)],
    processorTime === null ? null : ["Processor", durationWords(processorTime)],
    ["Median time", `${durationWords(block.median_lasted_ns)}, of ${countWords(block.of_its_name.count)}`],
  ];
  return facts.filter((fact) => fact !== null);
}

/** What the blocks of one row that ran at the same time are called. */
function nameOfWhatRan({ name, block_count: count }: RanAtTheSameTime, isANodesRuns: boolean): string {
  if (isANodesRuns) return count === 1 ? "run" : `${countWords(count)} runs`;
  return count === 1 ? name : `${name} and ${countWords(count - 1)} more`;
}

function RanAtTheSameTimeTable({ ran, whole, onChosen }: { ran: readonly RanAtTheSameTime[]; whole: StretchByLane; onChosen: (ran: RanAtTheSameTime) => void }) {
  if (ran.length === 0) return <p className="text-2xs text-fg-3">Nothing else ran.</p>;
  return (
    <table className="w-full table-fixed border-collapse text-2xs">
      <thead>
        <tr className="text-fg-3">
          <th scope="col" className="py-1 text-left font-normal">
            Name
          </th>
          <th scope="col" className="py-1 text-left font-normal">
            Node
          </th>
          <th scope="col" className="w-16 py-1 text-right font-normal">
            Overlap
          </th>
        </tr>
      </thead>
      <tbody>
        {ran.map((one) => {
          const name = nameOfWhatRan(one, whole.stretch.rows[one.row]?.kind === "node");
          return (
            <tr key={one.row} className="cursor-default border-t border-line text-fg-2 hover:bg-hover" onClick={() => onChosen(one)} data-recording-ran-at-the-same-time={one.row}>
              <td className="py-1 pr-2">
                <button type="button" className="block max-w-full truncate text-left text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring" title={name}>
                  {name}
                </button>
              </td>
              <td className="truncate py-1 pr-2">{nodeOfTheRow(whole.stretch.rows, one.row)}</td>
              <td className="py-1 text-right tabular-nums">{durationWords(one.overlap_ns)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** How long each block of the name of `block` took; pressing a spike chooses it. */
function EveryOfItsName({ block, lastedNs, onChosen }: { block: PerformanceRecordingBlock; lastedNs: number; onChosen: (place: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintEveryOfItsName(canvas, block, lastedNs), [block, lastedNs]),
  );
  return (
    <>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`The time each ${block.name} took, the whole recording`}
        className="h-20 min-h-0 w-full cursor-pointer @2xl/recording-timeline:flex-1"
        onClick={({ currentTarget, clientX }) => {
          const box = currentTarget.getBoundingClientRect();
          const place = placeOfTheSpikeAt(block, lastedNs, box.width, clientX - box.left);
          if (place !== null) onChosen(place);
        }}
        data-recording-every-tick=""
      />
      <div className="flex shrink-0 justify-between text-2xs text-fg-3 tabular-nums">
        <span>0 s</span>
        <span>{durationWords(lastedNs)}</span>
      </div>
    </>
  );
}

/** The facts of the block chosen on a timeline, what ran while it did, and how long every block of its name took. */
export function BlockPanel({
  connection,
  recording,
  asked,
  whole,
  onChosen,
}: {
  connection: TatoAppViewConnection;
  recording: string;
  asked: PerformanceRecordingBlockAsked;
  whole: StretchByLane;
  /** Another block was chosen here. */
  onChosen: (block: BlockOfTheRecording) => void;
}) {
  const reading = useBlockRead(connection, recording, asked);
  const { rows, recording_lasted_ns: lastedNs } = whole.stretch;
  const block = reading?.kind === "read" ? reading.read : null;
  return (
    <div className="h-52 max-h-2/5 shrink-0 overflow-y-auto border-t border-studio-area-header-line" data-recording-block-panel="">
      {reading?.kind === "not_read" && <RefusalLine layout="bar" tone="failure" lead="This block wasn't read:" words={reading.because} data-recording-block-refusal="" />}
      {block !== null && (
        <div className="grid divide-studio-area-header-line max-@2xl/recording-timeline:divide-y @2xl/recording-timeline:h-full @2xl/recording-timeline:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,4fr)] @2xl/recording-timeline:divide-x">
          <PanelColumn title={block.name}>
            <div className="text-2xs tabular-nums">
              <KeyValueRows rows={factsOf(block, nodeOfTheRow(rows, asked.row))} data-recording-block-facts="" />
            </div>
          </PanelColumn>
          <PanelColumn title="Running at the same time">
            <RanAtTheSameTimeTable ran={block.running_at_the_same_time} whole={whole} onChosen={(ran) => onChosen({ row: ran.row, depth: 0, name: ran.name, began_after_ns: ran.began_after_ns, lasted_ns: ran.lasted_ns })} />
          </PanelColumn>
          <PanelColumn title={block.tick === null ? `Every ${block.name}` : `${block.name} in every tick`} aside={`0 to ${durationWords(longestOfItsName(block))}`}>
            <EveryOfItsName block={block} lastedNs={lastedNs} onChosen={(place) => onChosen(blockOfItsNameAt(block, asked.row, place))} />
          </PanelColumn>
        </div>
      )}
    </div>
  );
}
