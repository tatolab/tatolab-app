import { KeyValueRows, type KeyValueRow } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { BlockAtTheOtherEndOfMessages, PerformanceRecordingBlock, PerformanceRecordingBlockAsked, RanAtTheSameTime, WhatARecordedTickCountsOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useRef, type KeyboardEvent, type ReactNode } from "react";
import { COUNTS_OF_GRAPHICS_WORK, wordsOfTheCount, type CountOfGraphicsWork } from "../graphics_work";
import { blockReadFor, type BlockRead } from "./block_reading";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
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

/** What the graphics card did in `block`, of `count`; `null` where it was not counted. */
function factOfTheCount(count: CountOfGraphicsWork, block: PerformanceRecordingBlock): KeyValueRow | null {
  const words = wordsOfTheCount(count, block.graphics_work);
  return words === null ? null : [count.heading, words];
}

/** The facts of `block`; one that was not measured, or that it has not, is left out. */
function factsOf(block: PerformanceRecordingBlock, node: string | null): KeyValueRow[] {
  const { tick, began_after_its_tick_ns: afterItsTick, processor_time_ns: processorTime, core_it_began_on: beganOn, core_it_ended_on: endedOn } = block;
  const isAPoint = block.lasted_ns === 0;
  const facts: (KeyValueRow | null)[] = [
    isAPoint ? null : ["Time", durationWords(block.lasted_ns)],
    isAPoint ? null : ["Median time", `${durationWords(block.median_lasted_ns)}, of ${countWords(block.of_its_name.count)}`],
    node === null ? null : ["Node", node],
    tick === null ? null : [TICK_LABELS[tick.counts], countWords(tick.index)],
    ["Start", afterItsTick === null ? momentWords(block.began_after_ns, 1_000_000) : `${durationWords(afterItsTick)} after its tick`],
    processorTime === null ? null : ["Processor", durationWords(processorTime)],
    beganOn === null ? null : ["Core", endedOn === null || endedOn === beganOn ? String(beganOn) : `${beganOn}, then ${endedOn}`],
  ];
  return [...facts, ...COUNTS_OF_GRAPHICS_WORK.map((count): KeyValueRow | null => factOfTheCount(count, block))].filter((fact) => fact !== null);
}

/** What the blocks of one row that ran at the same time are called. */
function nameOfWhatRan({ name, block_count: count }: RanAtTheSameTime, isANodesRuns: boolean): string {
  if (isANodesRuns) return count === 1 ? "run" : `${countWords(count)} runs`;
  return count === 1 ? name : `${name} and ${countWords(count - 1)} more`;
}

function RanAtTheSameTimeTable({ ran, whole, onChosen }: { ran: readonly RanAtTheSameTime[]; whole: StretchByLane; onChosen: (ran: RanAtTheSameTime) => void }) {
  if (ran.length === 0) return <p className="text-2xs text-fg-3">No other node ran, and nothing ran on the graphics card.</p>;
  return (
    <table className="w-full table-fixed border-collapse text-2xs">
      <thead>
        <tr className="text-fg-3">
          <th scope="col" className="w-2/5 py-1 text-left font-normal">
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
          const node = nodeOfTheRow(whole.stretch.rows, one.row) ?? "";
          return (
            <tr key={one.row} className="cursor-default border-t border-line text-fg-2 hover:bg-hover" onClick={() => onChosen(one)} data-recording-ran-at-the-same-time={one.row}>
              <td className="py-1 pr-2">
                <button type="button" className="block max-w-full truncate text-left text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring" title={name}>
                  {name}
                </button>
              </td>
              <td className="truncate py-1 pr-2" title={node}>
                {node}
              </td>
              <td className="py-1 text-right tabular-nums">{durationWords(one.overlap_ns)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The blocks at the other end of the messages a block read, or sent; none is written for one that did neither. */
function MessagesTable({ heading, ends, onChosen }: { heading: string; ends: readonly BlockAtTheOtherEndOfMessages[]; onChosen: (end: BlockAtTheOtherEndOfMessages) => void }) {
  if (ends.length === 0) return null;
  return (
    <table className="w-full table-fixed border-collapse text-2xs">
      <thead>
        <tr className="text-fg-3">
          <th scope="col" className="py-1 text-left font-normal">
            {heading}
          </th>
          <th scope="col" className="w-16 py-1 text-right font-normal">
            Messages
          </th>
          <th scope="col" className="w-16 py-1 text-right font-normal">
            Time
          </th>
        </tr>
      </thead>
      <tbody>
        {ends.map((end) => (
          <tr key={`${end.row} ${end.depth} ${end.began_after_ns}`} className="cursor-default border-t border-line text-fg-2 hover:bg-hover" onClick={() => onChosen(end)} data-recording-messages={heading}>
            <td className="py-1 pr-2">
              <button type="button" className="block max-w-full truncate text-left text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring" title={end.name}>
                {end.name}
              </button>
            </td>
            <td className="py-1 text-right tabular-nums">{countWords(end.message_count)}</td>
            <td className="py-1 text-right tabular-nums">{durationWords(end.lasted_ns)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The place `key` moves to from `place` among `count` blocks; `null` for a key that moves to none. */
function placeTheKeyMovesTo(key: string, place: number, count: number): number | null {
  if (key === "ArrowRight" || key === "ArrowUp") return Math.min(place + 1, count - 1);
  if (key === "ArrowLeft" || key === "ArrowDown") return Math.max(place - 1, 0);
  if (key === "Home") return 0;
  return key === "End" ? count - 1 : null;
}

/** How long each block of the name of `block` took; pressing a spike, or the keys, choose another. */
function EveryOfItsName({ block, chosenDepth, lastedNs, onChosen }: { block: PerformanceRecordingBlock; chosenDepth: number; lastedNs: number; onChosen: (place: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback((canvas: CanvasToPaint) => paintEveryOfItsName(canvas, block, lastedNs), [block, lastedNs]),
  );
  const { count, began_after_ns: began, depth } = block.of_its_name;
  const chosenPlace = began.findIndex((at, place) => at === block.began_after_ns && depth[place] === chosenDepth);
  return (
    <>
      <canvas
        ref={canvasRef}
        role="slider"
        tabIndex={0}
        aria-label={`The time each ${block.name} took`}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={chosenPlace + 1}
        aria-valuetext={`${countWords(chosenPlace + 1)} of ${countWords(count)}, ${durationWords(block.lasted_ns)}, median ${durationWords(block.median_lasted_ns)}`}
        className="h-20 min-h-10 w-full cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring @2xl/recording-timeline:flex-1"
        onKeyDown={(keyboardEvent: KeyboardEvent<HTMLCanvasElement>) => {
          const place = keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey ? null : placeTheKeyMovesTo(keyboardEvent.key, chosenPlace, count);
          if (place === null) return;
          keyboardEvent.preventDefault();
          if (place !== chosenPlace) onChosen(place);
        }}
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
  read,
  asked,
  whole,
  onChosen,
  onChosenToMoveTo,
}: {
  /** What was last read, which may still be the block chosen before. */
  read: BlockRead | null;
  /** The block chosen. */
  asked: PerformanceRecordingBlockAsked;
  whole: StretchByLane;
  /** Another block of the same name was chosen here. */
  onChosen: (block: BlockOfTheRecording) => void;
  /** One that ran at the same time was, or one at the other end of its messages. */
  onChosenToMoveTo: (block: BlockOfTheRecording) => void;
}) {
  const { rows, recording_lasted_ns: lastedNs } = whole.stretch;
  const reading = read?.reading;
  const block = reading?.kind === "read" ? reading.read : null;
  // The facts are of the block read, not of the one it is still being read for.
  const { row, depth } = read?.asked ?? asked;
  const isOfTheChosen = blockReadFor(read, asked) !== null;
  const moveTo = ({ row, name, began_after_ns, lasted_ns }: Omit<BlockOfTheRecording, "depth">, depth: number) => onChosenToMoveTo({ row, depth, name, began_after_ns, lasted_ns });
  return (
    <div aria-busy={!isOfTheChosen && reading?.kind !== "not_read"} className="h-52 min-h-0 overflow-y-auto border-t border-studio-area-header-line" data-recording-block-panel="">
      {reading?.kind === "not_read" && <RefusalLine layout="bar" tone="failure" lead="This block wasn't read:" words={reading.because} data-recording-block-refusal="" />}
      {block !== null && (
        <div className="grid divide-studio-area-header-line max-@2xl/recording-timeline:divide-y @2xl/recording-timeline:h-full @2xl/recording-timeline:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,4fr)] @2xl/recording-timeline:divide-x">
          <PanelColumn title={block.name}>
            <div className="text-2xs tabular-nums">
              <KeyValueRows rows={factsOf(block, nodeOfTheRow(rows, row))} data-recording-block-facts="" />
            </div>
          </PanelColumn>
          <div className="min-w-0 @2xl/recording-timeline:min-h-0 @2xl/recording-timeline:overflow-y-auto">
            {block.read_messages_of.length + block.sent_messages_to.length > 0 && (
              <PanelColumn title="Messages">
                <MessagesTable heading="Read from" ends={block.read_messages_of} onChosen={(end) => moveTo(end, end.depth)} />
                <MessagesTable heading="Sent to" ends={block.sent_messages_to} onChosen={(end) => moveTo(end, end.depth)} />
              </PanelColumn>
            )}
            <PanelColumn title="Running at the same time">
              <RanAtTheSameTimeTable ran={block.running_at_the_same_time} whole={whole} onChosen={(ran) => moveTo(ran, 0)} />
            </PanelColumn>
          </div>
          <PanelColumn title={`Every ${block.name}`} aside={`0 to ${durationWords(longestOfItsName(block))}`}>
            <EveryOfItsName block={block} chosenDepth={depth} lastedNs={lastedNs} onChosen={(place) => onChosen(blockOfItsNameAt(block, row, place))} />
          </PanelColumn>
        </div>
      )}
    </div>
  );
}
