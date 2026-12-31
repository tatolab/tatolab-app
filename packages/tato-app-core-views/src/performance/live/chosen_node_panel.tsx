import { KeyValueRows, type KeyValueRow } from "@tatolab/tato-app-view-sdk/design_system/key_value_rows";
import { useCallback } from "react";
import { ShowOnTheGraphButton } from "./show_on_the_graph_button";
import type { CanvasToPaint } from "../canvas_painting";
import { millisecondsWords, shareWords, valueWords, whenTheSecondWasWords } from "./live_words";
import { MinuteChart } from "./minute_chart";
import { paintTheLines, topOfTheScale } from "./node_minute_painting";
import type { FiguresOfANode, NodeOfTheMinute } from "./nodes_of_the_minute";
import type { StepOfTheMinute, ValueReportedLast } from "./steps_of_the_minute";

const LINES_OF_THE_RUNS = [
  { name: "Longest", swatch: "bg-fg-2" },
  { name: "Median", swatch: "bg-(--studio-recording-steps)" },
] as const;

const LINE_OF_THE_GRAPHICS_CARD = [{ name: "Graphics", swatch: "bg-(--studio-recording-graphics)" }] as const;

/** What `second` came to, or `whenNone` for one with none of `figures`. */
function secondWords(second: number, whenNone: string, figures: readonly { name: string; minute: Float64Array }[]): string {
  const measured = figures.flatMap(({ name, minute }) => {
    const ms = minute[second] ?? Number.NaN;
    return Number.isNaN(ms) ? [] : [`${name.toLowerCase()} ${millisecondsWords(ms)} ms`];
  });
  return `${whenTheSecondWasWords(second)}: ${measured.length === 0 ? whenNone : measured.join(", ")}`;
}

/** The time of a node, or of a step of one, and, where the card worked for it, its graphics time, both on one scale. */
function MinutesOfTheRuns({ name, figures }: { name: string; figures: FiguresOfANode }) {
  const { median, longest, graphics } = figures.minute;
  const hasGraphics = figures.graphicsMs !== null;
  const topMs = topOfTheScale(graphics.reduce((highest, ms) => (ms > highest ? ms : highest), figures.longestMs ?? 0));
  const paintTheRuns = useCallback(
    (canvas: CanvasToPaint, secondPointedAt: number | null) =>
      paintTheLines(
        canvas,
        [
          { figures: longest, color: canvas.colors.quietWords },
          { figures: median, color: canvas.colors.steps },
        ],
        topMs,
        secondPointedAt,
      ),
    [longest, median, topMs],
  );
  const paintTheGraphics = useCallback((canvas: CanvasToPaint, secondPointedAt: number | null) => paintTheLines(canvas, [{ figures: graphics, color: canvas.colors.graphics }], topMs, secondPointedAt), [graphics, topMs]);
  const mostWords = `${topMs} ms`;
  return (
    <>
      <MinuteChart
        title={`${name}, time a run`}
        label={`${name}, time a run in each second of the last minute`}
        mostWords={mostWords}
        drawn={LINES_OF_THE_RUNS}
        secondWords={(second) =>
          secondWords(second, "no runs", [
            { name: "Longest", minute: longest },
            { name: "Median", minute: median },
          ])
        }
        paint={paintTheRuns}
      />
      {hasGraphics && (
        <MinuteChart
          title={`${name}, graphics a run`}
          label={`${name}, graphics card time a run in each second of the last minute`}
          mostWords={mostWords}
          drawn={LINE_OF_THE_GRAPHICS_CARD}
          secondWords={(second) => secondWords(second, "no graphics work", [{ name: "Graphics", minute: graphics }])}
          paint={paintTheGraphics}
        />
      )}
    </>
  );
}

/** Why nothing times the node's runs, in words. */
function whyItsRunsAreNotTimedWords({ node, runsIn }: NodeOfTheMinute): string {
  if (node.runs === "not_started") return "It has not started.";
  if (node.runs === "on_its_own") return "It works on its own, not in runs, so there is nothing to time.";
  if (runsIn.length === 0) return "It runs inside the runs of other nodes, whose time holds its own.";
  return `It runs inside the runs of ${runsIn.join(", ")}, whose time holds its own.`;
}

const PANEL = "flex shrink-0 flex-wrap items-end gap-x-6 gap-y-3 border-t border-studio-area-header-line px-3 py-2.5";

/** The last of each value the node reports. */
function ValuesReported({ values }: { values: readonly ValueReportedLast[] }) {
  return (
    <div className="flex max-h-32 w-56 max-w-full flex-col gap-1.5 self-start text-2xs">
      <h3 className="shrink-0 text-xs font-medium text-fg">Values it reports</h3>
      <dl className="scrollbar-thin min-h-0 overflow-auto" data-live-node-values="">
        {values.map(({ name, value }) => (
          <div key={name} className="flex items-baseline gap-3 py-0.5">
            <dt className="min-w-0 truncate text-fg-2" title={name}>
              {name}
            </dt>
            <dd className="ml-auto shrink-0 text-fg tabular-nums">{valueWords(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** The step chosen in the list: its minute, larger, beside the node it is a step of. */
export function ChosenStepPanel({ node, step, onShownOnTheGraph }: { node: NodeOfTheMinute; step: StepOfTheMinute; onShownOnTheGraph: () => void }) {
  const facts: readonly KeyValueRow[] = [["Step of", node.node.node], ...(step.ownShare === null ? [] : ([["Its own time", shareWords(step.ownShare)]] satisfies KeyValueRow[]))];
  return (
    <section aria-label={step.name} className={PANEL} data-live-step-chosen={step.name}>
      {step.figures.longestMs === null ? (
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xs font-medium text-fg">{step.name}</h3>
          <p className="mt-1 text-2xs text-fg-2">It didn&apos;t finish in the last minute.</p>
        </div>
      ) : (
        <MinutesOfTheRuns name={step.name} figures={step.figures} />
      )}
      <div className="w-48 max-w-full self-start text-2xs">
        <KeyValueRows rows={facts} />
        <ShowOnTheGraphButton onShown={onShownOnTheGraph} />
      </div>
    </section>
  );
}

/** The node chosen in the list: its minute, larger, beside the values it reports and what else is known of it. */
export function ChosenNodePanel({ node, values, onShownOnTheGraph }: { node: NodeOfTheMinute; values: readonly ValueReportedLast[]; onShownOnTheGraph: () => void }) {
  const { figures, runsIn, comp } = node;
  const name = node.node.node;
  const facts: readonly KeyValueRow[] = [...(comp === "" ? [] : ([["Comp", comp]] satisfies KeyValueRow[])), ...(runsIn.length === 0 ? [] : ([["Runs in", runsIn.join(", ")]] satisfies KeyValueRow[]))];
  return (
    <section aria-label={name} className={PANEL} data-live-node-chosen={node.id}>
      {figures.longestMs === null ? (
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xs font-medium text-fg">{name}</h3>
          <p className="mt-1 text-2xs text-fg-2">{node.node.runs === "on_each_tick_or_message" ? "It finished no run in the last minute." : whyItsRunsAreNotTimedWords(node)}</p>
        </div>
      ) : (
        <MinutesOfTheRuns name={name} figures={figures} />
      )}
      {values.length > 0 && <ValuesReported values={values} />}
      <div className="w-48 max-w-full self-start text-2xs">
        {facts.length > 0 && <KeyValueRows rows={facts} />}
        <ShowOnTheGraphButton onShown={onShownOnTheGraph} />
      </div>
    </section>
  );
}
