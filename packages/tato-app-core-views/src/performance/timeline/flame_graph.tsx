import type { PerformanceRecordingTotals, TotalOfRecordedBlocks } from "@tatolab/tato-app-view-sdk/studio_readings";
import { memo, useMemo, useRef, useState } from "react";
import { barTheKeyMovesTo, flameGraphBarsOf, keyBetweenBars, type FlameGraphBar } from "./flame_graph_layout";
import { countWords, durationWords } from "./recorded_words";
import { OnlyTheLongestAreShown } from "./totals_table";

const BAR_HEIGHT = 20;

/** The facts of `total`, and its share of what it is inside of. */
function wordsOfTheBar(total: TotalOfRecordedBlocks, around: TotalOfRecordedBlocks | undefined): string {
  const share = around === undefined || around.lasted_ns_in_all === 0 ? "" : `, ${Math.round((100 * total.lasted_ns_in_all) / around.lasted_ns_in_all)}% of ${around.name}`;
  return `${total.name}: ${durationWords(total.lasted_ns_in_all)}${share}, ${durationWords(total.lasted_ns_outside_of_those_inside)} its own, ${countWords(total.block_count)} times`;
}

/** What the time inside each node went to; pressing a bar makes it as wide as the graph, and pressing it again shows every node. */
export const FlameGraph = memo(function FlameGraph({ totals: { totals, more } }: { totals: PerformanceRecordingTotals }) {
  const [filledBy, setFilledBy] = useState<number | null>(null);
  const [reachedByTab, setReachedByTab] = useState<number | null>(null);
  const graphRef = useRef<HTMLDivElement>(null);
  const bars = useMemo(() => flameGraphBarsOf(totals, filledBy), [totals, filledBy]);
  if (bars.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">No node ran.</p>;
  const tabStop = bars.some(({ place }) => place === reachedByTab) ? reachedByTab : bars[0]?.place;
  const depths = 1 + Math.max(...bars.map(({ depth }) => depth));
  const moveTo = (bar: FlameGraphBar | null) => {
    if (bar === null) return;
    setReachedByTab(bar.place);
    graphRef.current?.querySelector<HTMLElement>(`[data-recording-flame-graph-bar="${bar.place}"]`)?.focus();
  };
  return (
    <>
      <div ref={graphRef} role="group" aria-label="Flame graph" className="relative m-2" style={{ height: depths * BAR_HEIGHT }} data-recording-flame-graph="">
        {bars.map((bar) => {
          const total = totals[bar.place];
          if (total === undefined) return null;
          const words = wordsOfTheBar(total, total.inside_of === null ? undefined : totals[total.inside_of]);
          return (
            <button
              key={bar.place}
              type="button"
              tabIndex={bar.place === tabStop ? 0 : -1}
              aria-label={words}
              aria-pressed={bar.place === filledBy}
              title={words}
              style={{ left: `${bar.from * 100}%`, width: `calc(${bar.width * 100}% - 1px)`, top: bar.depth * BAR_HEIGHT, height: BAR_HEIGHT - 1, background: total.kind === "node" ? "var(--studio-recording-runs)" : "var(--studio-recording-steps)" }}
              className="absolute min-w-px cursor-pointer overflow-hidden text-left text-2xs whitespace-nowrap text-fg outline-none hover:z-10 hover:ring-1 hover:ring-fg hover:ring-inset focus-visible:z-10 focus-visible:ring-1 focus-visible:ring-ring"
              onClick={() => {
                setReachedByTab(bar.place);
                setFilledBy(bar.place === filledBy ? null : bar.place);
              }}
              onKeyDown={(keyboardEvent) => {
                const key = keyBetweenBars(keyboardEvent.key);
                if (key === null) return;
                keyboardEvent.preventDefault();
                moveTo(barTheKeyMovesTo(bars, bar, key));
              }}
              data-recording-flame-graph-bar={bar.place}
            >
              <span className="px-1">
                {total.name} <span className="tabular-nums">{durationWords(total.lasted_ns_in_all)}</span>
              </span>
            </button>
          );
        })}
      </div>
      {more && <OnlyTheLongestAreShown count={totals.length} />}
    </>
  );
});
