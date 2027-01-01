import { cn } from "cn";
import { SegmentedChoiceControl } from "@tatolab/tato-app-view-sdk/design_system/segmented_choice_control";
import type { PerformanceRecordingTotals, TotalOfRecordedBlocks, WorkOfAGraphicsPass } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ArrowDown } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { COUNTS_IN_ALL, COUNTS_OF_GRAPHICS_WORK, countsAnyOfThemHas, wordsOfTheCount, type CountOfGraphicsWork } from "../graphics_work";
import { countWords, durationWords } from "./recorded_words";
import { labelOfTheKind } from "./timeline_rows";

interface FiguresColumn {
  heading: string;
  /** What the heading leaves unsaid. */
  explanation: string;
  /** `null` for a total without it. */
  figure: (total: TotalOfRecordedBlocks) => number | null;
  words: (total: TotalOfRecordedBlocks) => string;
}

function columnOf(heading: string, explanation: string, figure: (total: TotalOfRecordedBlocks) => number, words: (figure: number) => string): FiguresColumn {
  return { heading, explanation, figure, words: (total) => words(figure(total)) };
}

const TOTAL_COLUMN = columnOf("Total", "The time they took in all", (total) => total.lasted_ns_in_all, durationWords);
const TIME_COLUMNS: readonly FiguresColumn[] = [
  columnOf("Count", "How many there were", (total) => total.block_count, countWords),
  TOTAL_COLUMN,
  columnOf("Own", "The part of the total when no step inside of them was running", (total) => total.lasted_ns_outside_of_those_inside, durationWords),
  columnOf("Median", "The time half of them took no longer than", (total) => total.median_lasted_ns, durationWords),
  columnOf("Longest", "The time the longest took", (total) => total.longest_lasted_ns, durationWords),
];

/** A column for each of `counts` any of `totals` has in the work `workOf` answers of it. */
function columnsOfTheWork(totals: readonly TotalOfRecordedBlocks[], counts: readonly CountOfGraphicsWork[], workOf: (total: TotalOfRecordedBlocks) => WorkOfAGraphicsPass | null): FiguresColumn[] {
  return countsAnyOfThemHas(totals.map(workOf), counts).map((count) => ({
    heading: count.heading,
    explanation: count.explanation,
    figure: (total) => {
      const work = workOf(total);
      return work === null ? null : count.figure(work);
    },
    words: (total) => wordsOfTheCount(count, workOf(total)) ?? "",
  }));
}

/** The columns of what the graphics card did in `totals`: the median of each count any of them has, then what those a pass may do now and then come to in all. */
function graphicsWorkColumnsOf(totals: readonly TotalOfRecordedBlocks[]): FiguresColumn[] {
  return [...columnsOfTheWork(totals, COUNTS_OF_GRAPHICS_WORK, (total) => total.median_graphics_work), ...columnsOfTheWork(totals, COUNTS_IN_ALL, (total) => total.graphics_work_in_all)];
}

/** Whether the totals show how long each took, or what the graphics card did in it. */
export type WhatTotalsShow = "time" | "graphics_work";

const WHAT_TOTALS_SHOW: readonly { choice: WhatTotalsShow; label: string }[] = [
  { choice: "time", label: "Time" },
  { choice: "graphics_work", label: "Graphics work" },
];

/** Says that more ran than the `count` totals the runtime answered. */
export function OnlyTheLongestAreShown({ count }: { count: number }) {
  return <p className="px-3 py-1.5 text-2xs text-fg-3">The {countWords(count)} that took the longest are shown.</p>;
}

/** Each step, run and pass: how many there were and how long they took, or, for a recording that has any, what the graphics card did in each pass. The most of one figure comes first, the total's until another heading is pressed. */
export const TotalsTable = memo(function TotalsTable({ totals: { totals, more }, shown, onShown }: { totals: PerformanceRecordingTotals; shown: WhatTotalsShow; onShown: (shown: WhatTotalsShow) => void }) {
  const [headingSortedBy, setHeadingSortedBy] = useState(TOTAL_COLUMN.heading);
  const graphicsWorkColumns = useMemo(() => graphicsWorkColumnsOf(totals), [totals]);
  const isGraphicsWorkShown = shown === "graphics_work" && graphicsWorkColumns.length > 0;
  const columns = isGraphicsWorkShown ? graphicsWorkColumns : TIME_COLUMNS;
  // The passes of what the graphics card did come the longest first until one of its own headings is pressed.
  const sortedBy = columns.find(({ heading }) => heading === headingSortedBy) ?? TOTAL_COLUMN;
  const sorted = useMemo(() => {
    const figureOf = (total: TotalOfRecordedBlocks) => sortedBy.figure(total) ?? -1;
    return totals
      .map((total, place) => ({ total, place }))
      .filter(({ total }) => !isGraphicsWorkShown || total.median_graphics_work !== null)
      .sort((one, other) => figureOf(other.total) - figureOf(one.total));
  }, [totals, sortedBy, isGraphicsWorkShown]);
  if (totals.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">Nothing ran.</p>;
  return (
    <>
      {graphicsWorkColumns.length > 0 && (
        <div className="sticky left-0 flex w-fit items-center gap-2 px-3 py-1.5">
          <SegmentedChoiceControl label="What the totals show" choices={WHAT_TOTALS_SHOW} chosen={shown} onChosen={onShown} dataAttributeOfEachSegment="data-recording-totals-of" />
          {isGraphicsWorkShown && <span className="text-2xs text-fg-3">The median of one pass{sortedBy === TOTAL_COLUMN && ", the longest in all first"}</span>}
        </div>
      )}
      <table className="w-full table-fixed border-collapse text-2xs" style={isGraphicsWorkShown ? { minWidth: `${25 + columns.length * 7.5}rem` } : undefined} data-recording-totals="">
        <thead className="sticky top-0 z-1 bg-studio-area-header text-fg-3">
          <tr>
            <th scope="col" className="sticky left-0 bg-studio-area-header py-1 pl-3 text-left font-normal">
              Name
            </th>
            <th scope="col" className="hidden py-1 text-left font-normal @lg/recording-timeline:table-cell">
              Node
            </th>
            <th scope="col" className="hidden w-28 py-1 text-left font-normal @2xl/recording-timeline:table-cell">
              Kind
            </th>
            {columns.map((column) => {
              const isSortedBy = column === sortedBy;
              return (
                <th key={column.heading} scope="col" aria-sort={isSortedBy ? "descending" : undefined} className={cn("py-1 text-right font-normal last:pr-3", isGraphicsWorkShown ? "w-30" : "w-16 last:w-19")}>
                  <button type="button" title={column.explanation} onClick={() => setHeadingSortedBy(column.heading)} className={cn("inline-flex items-center gap-0.5 rounded-sm outline-none hover:text-fg focus-visible:ring-1 focus-visible:ring-ring", isSortedBy && "text-fg")}>
                    {isSortedBy && <ArrowDown className="size-3" strokeWidth={1.75} aria-hidden />}
                    {column.heading}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map(({ total, place }) => {
            const name = total.kind === "node" ? "run" : total.name;
            const node = total.kind === "node" ? total.name : (total.node ?? "");
            const around = total.inside_of === null ? undefined : totals[total.inside_of];
            const insideOf = around === undefined || around.kind === "node" ? "" : `in ${around.name}`;
            return (
              <tr key={place} className="group/total border-t border-line text-fg-2 hover:bg-hover" data-recording-total={total.name}>
                <td className="sticky left-0 truncate bg-studio-area bg-linear-0 py-1 pr-2 pl-3 text-fg group-hover/total:from-hover group-hover/total:to-hover" title={[name, insideOf, node].filter((words) => words !== "").join(", ")}>
                  {name} {insideOf !== "" && <span className="text-fg-3">{insideOf} </span>}
                  <span className="text-fg-3 @lg/recording-timeline:hidden">{node}</span>
                </td>
                <td className="hidden truncate py-1 pr-2 @lg/recording-timeline:table-cell" title={node}>
                  {node}
                </td>
                <td className="hidden truncate py-1 pr-2 @2xl/recording-timeline:table-cell">{labelOfTheKind(total.kind)}</td>
                {columns.map((column) => (
                  <td key={column.heading} className={cn("py-1 text-right tabular-nums last:pr-3", column === sortedBy && "text-fg")}>
                    {column.words(total)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {more && <OnlyTheLongestAreShown count={totals.length} />}
    </>
  );
});
