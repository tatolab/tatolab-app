import { cn } from "cn";
import type { PerformanceRecordingTotals, TotalOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { ArrowDown } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { countWords, durationWords } from "./recorded_words";
import { labelOfTheKind } from "./timeline_rows";

interface FiguresColumn {
  heading: string;
  /** What the heading leaves unsaid. */
  explanation: string;
  figure: (total: TotalOfRecordedBlocks) => number;
  words: (figure: number) => string;
}

const TOTAL_COLUMN: FiguresColumn = { heading: "Total", explanation: "The time they took in all", figure: (total) => total.lasted_ns_in_all, words: durationWords };
const FIGURES_COLUMNS: readonly FiguresColumn[] = [
  { heading: "Count", explanation: "How many there were", figure: (total) => total.block_count, words: countWords },
  TOTAL_COLUMN,
  { heading: "Own", explanation: "The part of the total when no step inside of them was running", figure: (total) => total.lasted_ns_outside_of_those_inside, words: durationWords },
  { heading: "Median", explanation: "The time half of them took no longer than", figure: (total) => total.median_lasted_ns, words: durationWords },
  { heading: "Longest", explanation: "The time the longest took", figure: (total) => total.longest_lasted_ns, words: durationWords },
];

/** Says that more ran than the `count` totals the runtime answered. */
export function OnlyTheLongestAreShown({ count }: { count: number }) {
  return <p className="px-3 py-1.5 text-2xs text-fg-3">The {countWords(count)} that took the longest are shown.</p>;
}

/** Each step, run and pass: how many there were and how long they took, the most of one figure first, the total's until another heading is pressed. */
export const TotalsTable = memo(function TotalsTable({ totals: { totals, more } }: { totals: PerformanceRecordingTotals }) {
  const [sortedBy, setSortedBy] = useState(TOTAL_COLUMN);
  const sorted = useMemo(() => totals.map((total, place) => ({ total, place })).sort((one, other) => sortedBy.figure(other.total) - sortedBy.figure(one.total)), [totals, sortedBy]);
  if (totals.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">Nothing ran.</p>;
  return (
    <>
      <table className="w-full table-fixed border-collapse text-2xs" data-recording-totals="">
        <thead className="sticky top-0 bg-studio-area-header text-fg-3">
          <tr>
            <th scope="col" className="py-1 pl-3 text-left font-normal">
              Name
            </th>
            <th scope="col" className="hidden py-1 text-left font-normal @lg/recording-timeline:table-cell">
              Node
            </th>
            <th scope="col" className="hidden w-28 py-1 text-left font-normal @2xl/recording-timeline:table-cell">
              Kind
            </th>
            {FIGURES_COLUMNS.map((column) => {
              const isSortedBy = column === sortedBy;
              return (
                <th key={column.heading} scope="col" aria-sort={isSortedBy ? "descending" : undefined} className="w-16 py-1 text-right font-normal last:w-19 last:pr-3">
                  <button type="button" title={column.explanation} onClick={() => setSortedBy(column)} className={cn("inline-flex items-center gap-0.5 rounded-sm outline-none hover:text-fg focus-visible:ring-1 focus-visible:ring-ring", isSortedBy && "text-fg")}>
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
              <tr key={place} className="border-t border-line text-fg-2 hover:bg-hover" data-recording-total={total.name}>
                <td className="truncate py-1 pr-2 pl-3 text-fg" title={[name, insideOf, node].filter((words) => words !== "").join(", ")}>
                  {name} {insideOf !== "" && <span className="text-fg-3">{insideOf} </span>}
                  <span className="text-fg-3 @lg/recording-timeline:hidden">{node}</span>
                </td>
                <td className="hidden truncate py-1 pr-2 @lg/recording-timeline:table-cell" title={node}>
                  {node}
                </td>
                <td className="hidden truncate py-1 pr-2 @2xl/recording-timeline:table-cell">{labelOfTheKind(total.kind)}</td>
                {FIGURES_COLUMNS.map((column) => (
                  <td key={column.heading} className={cn("py-1 text-right tabular-nums last:pr-3", column === sortedBy && "text-fg")}>
                    {column.words(column.figure(total))}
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
