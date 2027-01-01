import { cn } from "cn";
import { SegmentedChoiceControl } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import type { ComparedTimesOfRecordedBlocks, PerformanceRecordingPictures, PerformanceRecordingsCompared, SavedRecordingOnTheWire, TimesOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { lengthWords, recordedForMsOf, whenItBeganWords } from "../performance_recording_words";
import { timeBetweenTicks } from "../timeline/beat_ticks";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { paintTheGapsBetweenPictures, tallestGapDrawn } from "../timeline/overview_painting";
import { countWords, durationWords } from "../timeline/recorded_words";
import { labelOfTheKind } from "../timeline/timeline_rows";
import { COMPARED_FIGURES, type ComparedCountOfGraphicsWork, type ComparedFigure, comparedGraphicsWorkOf, type ComparedNode, comparedNodesOf, differenceWords, figureOfEachSide, type FigureOfEachSide, figuresOfThePictures, type OfEachSide, type PicturesOfEachSide, readsTheSameInBoth, type StatedOfBoth, theNodeThatDiffersMost, whatDiffersBetween, whatItIsInsideOf } from "./recordings_compared";

const HEADING_CELL = "py-1 text-right font-normal";
const FIGURE_CELL = "py-1 text-right tabular-nums";
/** What a cell says where a recording has nothing to put in it. */
const NOTHING_THERE = "none";

const COLOR_OF_EACH_SIDE: OfEachSide<string> = { a: "var(--studio-recording-compared-a)", b: "var(--studio-recording-compared-b)" };
type Side = keyof OfEachSide<unknown>;

/** The letter of one of the two recordings, beside a dot of its color. */
function SideMark({ side }: { side: Side }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-fg">
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: COLOR_OF_EACH_SIDE[side] }} />
      {side.toUpperCase()}
    </span>
  );
}

const inWords = (figure: number | null, words: (figure: number) => string): string => (figure === null ? NOTHING_THERE : words(figure));
const differenceInWords = (difference: number | null, words: (figure: number) => string): string => (difference === null ? "" : differenceWords(difference, words));

/** The time between the pictures of one recording, `acrossNs` of it across and `tallestNs` up. */
function PicturesChart({ pictures, acrossNs, tallestNs, label }: { pictures: PerformanceRecordingPictures; acrossNs: number; tallestNs: number; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tickNs = timeBetweenTicks(pictures);
  const paint = useCallback((canvas: CanvasToPaint) => paintTheGapsBetweenPictures(canvas, { pictures, tickNs, lastedNs: acrossNs, tallestNs }), [pictures, tickNs, acrossNs, tallestNs]);
  useCanvasPainting(canvasRef, useCanvasMeasured(canvasRef), paint);
  return (
    <>
      <canvas ref={canvasRef} role="img" aria-label={label} className="block h-24 w-full" />
      <p className="pt-1 text-2xs text-fg-3 tabular-nums">{tickNs === null ? `${durationWords(tallestNs)} tall` : `Dashed: one tick, ${durationWords(tickNs)}`}</p>
    </>
  );
}

/** One of the recordings: its name, when and how long, over its pictures. */
function RecordingCompared({ side, recording, nowMs, children }: { side: Side; recording: SavedRecordingOnTheWire; nowMs: number; children: ReactNode }) {
  return (
    <section aria-label={`${side.toUpperCase()}, ${recording.name}`} className="min-w-0 flex-1 basis-72 px-3 py-2.5" data-compared-recording={recording.recording_id}>
      <div className="flex min-w-0 items-baseline gap-2 pb-2 text-xs">
        <SideMark side={side} />
        <h3 className="truncate font-medium text-fg" title={recording.name}>
          {recording.name}
        </h3>
        <span className="ml-auto shrink-0 text-2xs text-fg-3 tabular-nums">
          {whenItBeganWords(Number(recording.began_at_unix_ms), nowMs, "to_the_second")}, {lengthWords(recordedForMsOf(recording) ?? 0)}
        </span>
      </div>
      {children}
    </section>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-medium text-fg">{children}</h3>;
}

/** The figures of the pictures of each recording, a row for each and one for how much more B's are. */
function PicturesTable({ compared, pictures }: { compared: PerformanceRecordingsCompared; pictures: PicturesOfEachSide }) {
  const figures = figuresOfThePictures(compared.pictures, pictures);
  const { a, b } = compared.pictures;
  const areOfOneNode = a === null || b === null || a.node === b.node;
  const nodeOf: OfEachSide<string | undefined> = { a: a?.node, b: b?.node };
  return (
    <section className="flex flex-col gap-1 border-t border-studio-area-header-line px-3 py-2.5">
      <SectionHeading>{areOfOneNode ? `Pictures of ${a?.node ?? b?.node ?? "neither"}` : "Pictures"}</SectionHeading>
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-140 table-fixed border-collapse text-2xs" data-compared-pictures="">
          <thead className="text-fg-3">
            <tr>
              <th scope="col" className="w-36 py-1 text-left font-normal">
                <span className="sr-only">Recording</span>
              </th>
              {figures.map(({ heading, explanation }) => (
                <th key={heading} scope="col" title={explanation} className={HEADING_CELL}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["a", "b"] as const).map((side) => (
              <tr key={side} className="border-t border-line text-fg-2">
                <th scope="row" className="truncate py-1 text-left font-normal">
                  <SideMark side={side} /> {!areOfOneNode && <span className="text-fg-3">{nodeOf[side]}</span>}
                </th>
                {figures.map(({ heading, figures: sides, words }) => (
                  <td key={heading} className={FIGURE_CELL}>
                    {inWords(sides[side], words)}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-line text-fg">
              <th scope="row" className="py-1 text-left font-normal">
                B minus A
              </th>
              {figures.map(({ heading, figures: sides, words }) => (
                <td key={heading} className={FIGURE_CELL}>
                  {differenceInWords(sides.difference, words)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

const timesOfEachSide = (time: ComparedTimesOfRecordedBlocks | null, figure: ComparedFigure): FigureOfEachSide => figureOfEachSide<TimesOfRecordedBlocks>(time ?? { a: null, b: null }, (side) => side[figure]);

function DifferenceHeadings({ of, sideWidth = "w-16" }: { of: string; sideWidth?: string }) {
  return (
    <>
      <th scope="col" className="truncate py-1 pl-1.5 text-left font-normal" title={of}>
        {of}
      </th>
      <th scope="col" className={cn(HEADING_CELL, sideWidth)}>
        <SideMark side="a" />
      </th>
      <th scope="col" className={cn(HEADING_CELL, sideWidth)}>
        <SideMark side="b" />
      </th>
      <th scope="col" className={cn(HEADING_CELL, "w-22 pr-1.5")}>
        B minus A
      </th>
    </>
  );
}

function DifferenceCells({ sides }: { sides: FigureOfEachSide }) {
  return (
    <>
      <td className={FIGURE_CELL}>{inWords(sides.a, durationWords)}</td>
      <td className={FIGURE_CELL}>{inWords(sides.b, durationWords)}</td>
      <td className={cn(FIGURE_CELL, "pr-1.5 text-fg")}>{differenceInWords(sides.difference, durationWords)}</td>
    </>
  );
}

const nameOfTheNode = (node: ComparedNode): string => node.name ?? "Of no node";

/** The nodes in either recording, how long their runs took in each; the one chosen shows its steps and passes beside it. */
function NodesTable({ nodes, chosen, figure, onChosen }: { nodes: readonly ComparedNode[]; chosen: ComparedNode; figure: ComparedFigure; onChosen: (node: ComparedNode) => void }) {
  return (
    <table className="w-full table-fixed border-collapse self-start text-2xs" data-compared-nodes="">
      <thead className="text-fg-3">
        <tr>
          <DifferenceHeadings of="Node, its runs" />
        </tr>
      </thead>
      <tbody>
        {nodes.map((node) => {
          const isChosen = node === chosen;
          return (
            <tr key={node.key} onClick={() => onChosen(node)} className={cn("border-t border-line text-fg-2", isChosen ? "bg-studio-tree-selected" : "hover:bg-hover")}>
              <td className="truncate pl-1.5">
                <button type="button" aria-pressed={isChosen} title={nameOfTheNode(node)} className="block w-full truncate rounded-sm py-1 text-left text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset" data-compared-node={node.name ?? ""}>
                  {nameOfTheNode(node)}
                </button>
              </td>
              <DifferenceCells sides={timesOfEachSide(node.runs, figure)} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A bar for each side, as long as its figure is of `longest`. */
function BarsOfEachSide({ sides, longest }: { sides: FigureOfEachSide; longest: number }) {
  return (
    <span aria-hidden className="flex flex-col gap-px pt-0.5">
      {(["a", "b"] as const).map((side) => (
        <span key={side} className="h-1 rounded-r-sm" style={{ width: `${((sides[side] ?? 0) / Math.max(longest, 1)) * 100}%`, background: COLOR_OF_EACH_SIDE[side] }} />
      ))}
    </span>
  );
}

/** The steps, passes and waits of `node`, how long each took in either recording, the longest first. */
function PartsTable({ node, times, figure }: { node: ComparedNode; times: readonly ComparedTimesOfRecordedBlocks[]; figure: ComparedFigure }) {
  const parts = node.parts.map((time) => ({ time, sides: timesOfEachSide(time, figure), longest: Math.max(time.a?.[figure] ?? 0, time.b?.[figure] ?? 0) })).sort((one, other) => other.longest - one.longest);
  if (parts.length === 0) return <p className="py-1 text-2xs text-fg-3">{nameOfTheNode(node)} recorded no steps or passes.</p>;
  const longest = parts[0]?.longest ?? 0;
  return (
    <table className="w-full table-fixed border-collapse self-start text-2xs" data-compared-parts={node.name ?? ""}>
      <thead className="text-fg-3">
        <tr>
          <DifferenceHeadings of={`${nameOfTheNode(node)}, its steps and passes`} />
        </tr>
      </thead>
      <tbody>
        {parts.map(({ time, sides }) => {
          const insideOf = whatItIsInsideOf(times, time);
          const facts = [insideOf === "" ? null : `in ${insideOf}`, labelOfTheKind(time.kind)].filter((words) => words !== null).join(", ");
          return (
            <tr key={times.indexOf(time)} className="border-t border-line text-fg-2" data-compared-part={time.name}>
              <td className="py-1 pr-3 pl-1.5">
                <span className="block truncate" title={`${time.name}, ${facts}`}>
                  <span className="text-fg">{time.name}</span> <span className="text-fg-3">{facts}</span>
                </span>
                <BarsOfEachSide sides={sides} longest={longest} />
              </td>
              <DifferenceCells sides={sides} />
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** What the graphics card did in each pass of `node` in both recordings, a line for each count; nothing for a node neither counted. */
function GraphicsWorkTable({ node, recordings }: { node: ComparedNode; recordings: OfEachSide<SavedRecordingOnTheWire> }) {
  const passes = node.parts.map((time, place) => ({ time, place, counts: comparedGraphicsWorkOf(time) })).filter(({ counts }) => counts.length > 0);
  if (passes.length === 0) return null;
  const statedOfTheSide = (time: ComparedTimesOfRecordedBlocks, { count, stated }: ComparedCountOfGraphicsWork, side: Side) => {
    const wasNotCounted = time[side] !== null && recordings[side].counts_graphics_work !== true && count.isInEveryRecording !== true;
    return stated[side] ?? (wasNotCounted ? "not counted" : time[side] !== null && count.isInEveryRecording === true ? "none noted" : NOTHING_THERE);
  };
  return (
    <section className="flex flex-col gap-1">
      <h4 className="text-2xs font-medium text-fg">What the graphics card did for {nameOfTheNode(node)}: the median tick, its passes of one name together, and in all over the whole recording</h4>
      <div className="gap-6 @2xl/comparison:columns-2">
        {passes.map(({ time, place, counts }) => (
          <table key={place} className="mb-3 w-full table-fixed break-inside-avoid border-collapse text-2xs" data-compared-graphics-work={time.name}>
            <thead className="text-fg-3">
              <tr>
                <DifferenceHeadings of={time.name} sideWidth="w-20" />
              </tr>
            </thead>
            <tbody>
              {counts.map((compared) => {
                const { heading, explanation, words, differenceWords: wordsOfADifference = words } = compared.count;
                return (
                <tr key={heading} className="border-t border-line text-fg-2">
                  <th scope="row" title={explanation} className="truncate py-1 pl-1.5 text-left font-normal text-fg">
                    {heading}
                  </th>
                  <td className={FIGURE_CELL}>{statedOfTheSide(time, compared, "a")}</td>
                  <td className={FIGURE_CELL}>{statedOfTheSide(time, compared, "b")}</td>
                  <td className={cn(FIGURE_CELL, "pr-1.5 text-fg")}>{differenceInWords(compared.sides.difference, wordsOfADifference)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  );
}

function StatedOfBothTable({ stated }: { stated: readonly StatedOfBoth[] }) {
  return (
    <table className="w-full table-fixed border-collapse text-2xs" data-compared-differences="">
      <thead className="text-fg-3">
        <tr>
          <th scope="col" className="py-1 text-left font-normal">
            <span className="sr-only">What differs</span>
          </th>
          {(["a", "b"] as const).map((side) => (
            <th key={side} scope="col" className="py-1 text-left font-normal">
              <SideMark side={side} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {stated.map(({ what, a, b }) => (
          <tr key={what} className="border-t border-line text-fg-2">
            <th scope="row" className="truncate py-1 pr-2 text-left font-normal text-fg" title={what}>
              {what}
            </th>
            {[a, b].map((ofASide, place) => (
              <td key={place} className="truncate py-1 pr-2 tabular-nums" title={ofASide ?? undefined}>
                {ofASide ?? <span className="text-fg-3">{NOTHING_THERE}</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Two recordings beside each other: their pictures at one scale, how long each node and its steps and passes took in both, and what differs between them. */
export function ComparisonPage({ recordings, compared, pictures }: { recordings: OfEachSide<SavedRecordingOnTheWire>; compared: PerformanceRecordingsCompared; pictures: PicturesOfEachSide }) {
  const [figure, setFigure] = useState<ComparedFigure>("median_lasted_ns");
  const nodes = comparedNodesOf(compared.times);
  const [keyChosen, setKeyChosen] = useState<number | null>(null);
  const chosen = nodes.find((node) => node.key === keyChosen) ?? theNodeThatDiffersMost(nodes);
  const nowMs = Date.now();
  const drawn = [pictures.a, pictures.b].filter((side) => side !== null);
  const acrossNs = Math.max(1, ...[recordings.a, recordings.b].map((recording) => (recordedForMsOf(recording) ?? 0) * 1_000_000), ...drawn.map((side) => side.finished_after_ns.at(-1) ?? 0));
  const tallestNs = Math.max(1, ...drawn.map((side) => tallestGapDrawn(side, timeBetweenTicks(side))));
  const { thatDiffer, thatAreTheSame } = whatDiffersBetween(recordings, compared);
  return (
    <div className="scrollbar-thin @container/comparison min-h-0 flex-1 overflow-auto" data-recordings-compared="">
      <div className="flex flex-wrap">
        {(["a", "b"] as const).map((side) => {
          const ofTheSide = pictures[side];
          return (
            <RecordingCompared key={side} side={side} recording={recordings[side]} nowMs={nowMs}>
              {ofTheSide === null ? (
                <p className="text-2xs text-fg-3">No node finished two pictures.</p>
              ) : (
                <PicturesChart pictures={ofTheSide} acrossNs={acrossNs} tallestNs={tallestNs} label={`Time between the pictures of ${compared.pictures[side]?.node ?? ""} in ${recordings[side].name}, those over one and a half ticks in red`} />
              )}
            </RecordingCompared>
          );
        })}
      </div>
      <PicturesTable compared={compared} pictures={pictures} />
      <section className="flex flex-col gap-2 border-t border-studio-area-header-line px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <SectionHeading>Time taken</SectionHeading>
          {figure !== "lasted_ns_in_all" && <span className="text-2xs text-fg-3">Of each tick: a pass that runs several times on one counts together.</span>}
          <span className="ml-auto">
            <SegmentedChoiceControl label="Figure compared" choices={COMPARED_FIGURES.map(({ figure: choice, label }) => ({ choice, label }))} chosen={figure} onChosen={setFigure} />
          </span>
        </div>
        {chosen === null ? (
          <p className="text-2xs text-fg-3">Nothing ran in either.</p>
        ) : (
          <div className="grid gap-x-6 gap-y-3 @2xl/comparison:grid-cols-2">
            <NodesTable nodes={nodes} chosen={chosen} figure={figure} onChosen={(node) => setKeyChosen(node.key)} />
            <PartsTable node={chosen} times={compared.times} figure={figure} />
          </div>
        )}
        {chosen !== null && <GraphicsWorkTable node={chosen} recordings={recordings} />}
        {compared.more_times && <p className="text-2xs text-fg-3">The {countWords(compared.times.length)} that took the longest are shown.</p>}
      </section>
      <section className="flex flex-col gap-1 border-t border-studio-area-header-line px-3 py-2.5">
        <SectionHeading>What differs</SectionHeading>
        {thatDiffer.length === 0 ? <p className="text-2xs text-fg-3">{compared.input_values === null ? "Nothing else recorded of them." : "Nothing recorded of them."}</p> : <StatedOfBothTable stated={thatDiffer} />}
        {compared.input_values === null && <p className="text-2xs text-fg-3">Input values are not compared: one of the recordings kept none.</p>}
        {compared.packages_that_differ === null && <p className="text-2xs text-fg-3">Installed packages are not compared: one of the recordings does not say which it was made with.</p>}
        {compared.packages_that_differ?.some(readsTheSameInBoth) === true && <p className="text-2xs text-fg-3">A package that may differ reads the same in both, and its code may have changed: its folder has no commit, or has changes since it.</p>}
        {compared.input_values?.more === true && <p className="text-2xs text-fg-3">More input values differ than are shown.</p>}
      </section>
      {thatAreTheSame.length > 0 && (
        <section className="flex flex-col gap-1 border-t border-studio-area-header-line px-3 py-2.5">
          <SectionHeading>The same in both</SectionHeading>
          <p className="text-2xs text-fg-2 tabular-nums">{thatAreTheSame.map(({ what, a }) => `${what}: ${a}`).join(", ")}</p>
        </section>
      )}
    </div>
  );
}
