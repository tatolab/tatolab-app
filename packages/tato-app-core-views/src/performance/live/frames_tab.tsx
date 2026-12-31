// The Frames tab: how evenly one node of the open project finishes its pictures, and what ran in the tick of one that came late.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { FieldMenu, MenuSingleChoiceGroup } from "@tatolab/tato-app-view-sdk/design_system/menus";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { untimedPicturesOf, type FinishedPicturesHeld } from "@tatolab/tato-app-view-sdk/finished_pictures_held";
import type { MeasuredNode, StudioSelection } from "@tatolab/tato-app-view-sdk/studio_readings";
import { SkipBack, SkipForward } from "lucide-react";
import { useMemo } from "react";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { ShowTheLast, type HowLongIsShown } from "../hour/how_long_is_shown";
import { HOUR_PICKS_AT_FIRST, type HourPicks } from "../hour/hour_picks";
import { PastHourPage } from "../hour/past_hour_page";
import { usePastHour } from "../hour/past_hour_shown";
import { countWords } from "../timeline/recorded_words";
import type { CompGraphsWatched } from "./comp_graphs_watched";
import type { FinishedPicturesShown } from "./finished_pictures_shown";
import { endOfTheMinuteShown, figuresOfTheGaps, gapsBetweenPictures, lateGapFrom, partOfTheMinuteInView, type FiguresOfTheGaps } from "./gaps_between_pictures";
import { GapsChart } from "./gaps_chart";
import type { LivePerformanceShown } from "./live_performance_shown";
import { millisecondsWords, NOTHING_MEASURED } from "./live_words";
import { nodesOfTheMinute } from "./nodes_of_the_minute";
import { pictureNodesOf, pictureNodeToBeginWith, type PictureNode } from "./picture_nodes";
import { TICK_PICKS_AT_FIRST, TickPanel, type TickPicks } from "./tick_panel";

/** How much of the minute the chart has in view. */
const IN_VIEW_MS = { five_seconds: 5_000, minute: 60_000 } as const;

/** The picture a person chose, and how far the machine's clock was as they did, both in milliseconds of it. */
export interface PictureChosen {
  readonly finishedAtMs: number;
  readonly chosenAtMs: number;
}

/** What a person picked in the tab, which outlives a look at another tab. */
export interface FramesPicks {
  /** The node whose pictures show, by its id; `null` until one is picked, or a picture of one is chosen. */
  readonly nodeId: string | null;
  readonly lasts: HowLongIsShown;
  readonly chosen: PictureChosen | null;
  readonly tick: TickPicks;
  /** How many times the pictures were asked for again. */
  readonly timesAsked: number;
  /** What was picked of the past hour, of whichever node shows. */
  readonly hour: HourPicks;
}

export const FRAMES_PICKS_AT_FIRST: FramesPicks = { nodeId: null, lasts: "five_seconds", chosen: null, tick: TICK_PICKS_AT_FIRST, timesAsked: 0, hour: HOUR_PICKS_AT_FIRST };

/** A node that puts out a picture, with the comp it runs in as the runtime names it, `null` until it is measured. */
type PictureNodeNamed = PictureNode & { readonly compName: string | null };

/** The nodes of `graphs` whose pictures the runtime can time: those with runs of their own, not one that paces itself as a camera does or runs inside others. */
export function pictureNodesTimed(graphs: CompGraphsWatched, live: LivePerformanceShown | null): readonly PictureNodeNamed[] {
  const newest = live?.kind === "measured" ? live.held.seconds.at(-1) : undefined;
  const listed = newest === undefined || live?.kind !== "measured" ? undefined : live.held.nodeLists.get(Number(newest.nodes.node_list));
  const measured = new Map(listed?.nodes.map((node) => [node.node_id, node]));
  return pictureNodesOf(graphs).flatMap((node) => {
    const { runs, comp } = measured.get(node.nodeId) ?? {};
    return runs === "on_its_own" || runs === "inside_the_runs_of_others" ? [] : [{ ...node, compName: comp ?? null }];
  });
}

/** The node whose pictures show: the one picked, else the one to begin with. */
export const pictureNodeShown = <Node extends PictureNode>(nodes: readonly Node[], pickedId: string | null, selection: StudioSelection | null): Node | null => nodes.find(({ nodeId }) => nodeId === pickedId) ?? pictureNodeToBeginWith(nodes, selection);

/** The figures of the last minute, each under its name. */
function FiguresOfTheMinute({ figures, gapCount, hasTicks, ticksSkipped }: { figures: FiguresOfTheGaps; gapCount: number; hasTicks: boolean; ticksSkipped: number | null }) {
  const shown: readonly { name: string; words: string; isWrong?: boolean }[] = [
    { name: "Pictures a second", words: countWords(figures.picturesASecond) },
    { name: "Median gap", words: `${millisecondsWords(figures.medianMs)} ms` },
    { name: "99th percentile", words: `${millisecondsWords(figures.ninetyNinthPercentileMs)} ms` },
    { name: "Longer than 1.5 ticks", words: hasTicks ? `${countWords(figures.lateCount)} of ${countWords(gapCount)}` : NOTHING_MEASURED, isWrong: figures.lateCount > 0 },
    { name: "Ticks skipped", words: ticksSkipped === null ? NOTHING_MEASURED : countWords(ticksSkipped) },
  ];
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-1.5" aria-label="The last minute" data-frames-figures="">
      {shown.map(({ name, words, isWrong }) => (
        <div key={name} className="flex flex-col-reverse">
          <dt className="text-2xs text-fg-3">{name}</dt>
          <dd className={isWrong === true ? "text-sm text-danger tabular-nums" : "text-sm text-fg tabular-nums"}>{words}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What the tab shows in place of a chart while `held` has no gap to draw. */
function NoPictures({ name, held, isPaused }: { name: string; held: FinishedPicturesHeld | null; isPaused: boolean }) {
  if (held === null) {
    if (isPaused) return <EmptyState title="Paused" explanation="Carry on to follow the pictures." data-performance-state="paused" />;
    return <WaitingState title={`Following the pictures of ${name}`} data-performance-state="following" />;
  }
  if (untimedPicturesOf(held) > 0) return <EmptyState title="This graphics card gives no times" explanation={`${name} finishes pictures, but the card doesn't say when, so the time between them can't be shown.`} data-performance-state="untimed" />;
  return <EmptyState title="No pictures in the last minute" explanation={`They show here once the project plays and ${name} finishes some.`} data-performance-state="no_pictures" />;
}

interface WhatTheFramesTabShows {
  connection: TatoAppViewConnection;
  projectFolder: string;
  live: LivePerformanceShown | null;
  picks: FramesPicks;
  onPicked: (picks: FramesPicks) => void;
  onNodeChosen: (node: MeasuredNode) => void;
}

/** The gaps between the pictures `held` of `node`, and what ran in the tick of the one chosen. */
function PicturesOfANode({ node, held, lasts, connection, projectFolder, live, picks, onPicked, onNodeChosen, isPaused }: { node: PictureNode; lasts: keyof typeof IN_VIEW_MS; held: FinishedPicturesHeld; isPaused: boolean } & WhatTheFramesTabShows) {
  const { chosen } = picks;
  const liveHeld = live?.kind === "measured" ? live.held : null;
  // Pictures that stop coming leave the end of the chart empty, as the machine's clock goes on.
  const nowMs = chosen?.chosenAtMs ?? endOfTheMinuteShown(held, Number(liveHeld?.seconds.at(-1)?.measured_at_us ?? 0) / 1000);
  const gaps = useMemo(() => gapsBetweenPictures(held, nowMs), [held, nowMs]);
  const figures = useMemo(() => figuresOfTheGaps(gaps, nowMs), [gaps, nowMs]);
  const minute = useMemo(() => (liveHeld === null ? [] : nodesOfTheMinute(liveHeld)), [liveHeld]);
  const ticksSkipped = minute.find((measured) => measured.node.node_id === node.nodeId)?.figures.ticksSkipped ?? null;
  const untimed = untimedPicturesOf(held);
  if (gaps.length === 0) return <NoPictures name={node.name} held={held} isPaused={isPaused} />;
  const chosenAt = chosen === null ? -1 : gaps.findIndex(({ endedAtMs }) => endedAtMs === chosen.finishedAtMs);
  const place = chosenAt === -1 ? null : chosenAt;
  const chosenGap = gaps[chosenAt] ?? null;
  const choose = (at: number) => {
    const gap = gaps[at];
    if (gap !== undefined) onPicked({ ...picks, nodeId: node.nodeId, chosen: { finishedAtMs: gap.endedAtMs, chosenAtMs: nowMs } });
  };
  const [earlier, later] = [lateGapFrom(gaps, place, -1), lateGapFrom(gaps, place, 1)];
  const whyThereIsNone = figures.lateCount === 0 ? "No gap was long in the last minute" : null;
  return (
    <>
      <section className="flex shrink-0 flex-col gap-2 border-b border-studio-area-header-line px-3 py-2.5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <FiguresOfTheMinute figures={figures} gapCount={gaps.length} hasTicks={held.tickMs !== null} ticksSkipped={ticksSkipped} />
          <span className="ml-auto flex gap-1.5">
            <ActionButton size="small" icon={SkipBack} label="Previous long gap" disabledReason={earlier === null ? (whyThereIsNone ?? "No earlier gap was long") : null} onPressed={() => earlier !== null && choose(earlier)} data-frames-earlier-long-gap="">
              Previous long gap
            </ActionButton>
            <ActionButton size="small" icon={SkipForward} label="Next long gap" disabledReason={later === null ? (whyThereIsNone ?? "No later gap was long") : null} onPressed={() => later !== null && choose(later)} data-frames-later-long-gap="">
              Next long gap
            </ActionButton>
          </span>
        </div>
        <GapsChart nodeName={node.name} gaps={gaps} tickMs={held.tickMs} medianMs={figures.medianMs} inView={partOfTheMinuteInView(IN_VIEW_MS[lasts], nowMs, chosenGap)} nowMs={nowMs} chosen={place} onChosen={choose} />
        {untimed > 0 && <p className="text-2xs text-fg-3">The graphics card gave no times for {countWords(untimed)} more pictures, which are left out.</p>}
      </section>
      {chosenGap !== null &&
        (chosenGap.tick === null ? (
          <EmptyState title="This picture is of no tick" explanation={`${node.name} runs at an interval of its own, not on the project's clock.`} data-performance-state="no_tick" />
        ) : (
          <TickPanel connection={connection} projectFolder={projectFolder} tick={chosenGap.tick} atMs={chosenGap.endedAtMs} held={liveHeld} minute={minute} picks={picks.tick} onPicked={(tick) => onPicked({ ...picks, tick })} onNodeChosen={onNodeChosen} />
        ))}
    </>
  );
}

const NO_WIRES: readonly string[] = [];

/** The past hour of the pictures of `node`. */
function HourOfItsPictures({ node: { nodeId, name, compName }, connection, projectFolder, isPaused, nodeNames, picks, onPicked }: { node: PictureNodeNamed; isPaused: boolean; nodeNames: NodeNamesById } & Pick<WhatTheFramesTabShows, "connection" | "projectFolder" | "picks" | "onPicked">) {
  const drawn = useMemo(() => [{ id: nodeId, askedAs: nodeId, name, comp: compName ?? "" }], [nodeId, name, compName]);
  const shown = usePastHour(connection, projectFolder, [nodeId], NO_WIRES, isPaused);
  return <PastHourPage shown={shown} onlyPictures nodeNames={nodeNames} picks={{ ...picks.hour, drawn }} onPicked={(hour) => onPicked({ ...picks, hour })} />;
}

/** The Frames tab: the time between the pictures of `node`, one of `nodes`, over the last seconds, the last minute or the past hour. */
export function FramesTab({
  nodes,
  node,
  areTheGraphsRead,
  pictures,
  nodeNames,
  onNodePicked,
  ...shown
}: {
  nodes: readonly PictureNodeNamed[];
  node: PictureNodeNamed | null;
  areTheGraphsRead: boolean;
  pictures: FinishedPicturesShown | null;
  nodeNames: NodeNamesById;
  isPaused: boolean;
  /** The pictures of a node are to show, by its id, the same one's from the start again. */
  onNodePicked: (nodeId: string) => void;
} & WhatTheFramesTabShows) {
  if (node === null) {
    if (!areTheGraphsRead) return <WaitingState title="Reading the project's comps" data-performance-state="reading_comps" />;
    return <EmptyState title="No node puts out a picture" explanation="Frames shows how evenly a node of the project finishes its pictures." data-performance-state="no_picture_node" />;
  }
  const isInOneComp = nodes.every(({ comp }) => comp === node.comp);
  const wordsOf = ({ name, compName }: PictureNodeNamed) => (isInOneComp || compName === null ? name : `${name}, ${compName}`);
  const { picks, onPicked, live } = shown;
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col overflow-auto" data-frames-tab="">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-studio-area-header-line px-2 py-1.5">
        <FieldMenu label={`Pictures of: ${wordsOf(node)}`} leading={<span className="text-fg-3">Pictures of</span>} words={wordsOf(node)} size="compact" data-frames-node="">
          <MenuSingleChoiceGroup choices={nodes.map((choice) => ({ choice: choice.nodeId, label: wordsOf(choice) }))} chosen={node.nodeId} onChosen={onNodePicked} closesTheMenuOnChoice dataAttributeOfEachChoice="data-frames-node-choice" />
        </FieldMenu>
        <ShowTheLast hasSeconds lasts={picks.lasts} onChosen={(lasts) => onPicked({ ...picks, lasts })} />
      </div>
      {picks.lasts === "hour" ? (
        <HourOfItsPictures key={node.nodeId} node={node} connection={shown.connection} projectFolder={shown.projectFolder} isPaused={shown.isPaused} nodeNames={nodeNames} picks={picks} onPicked={onPicked} />
      ) : pictures?.kind === "not_told" ? (
        <WaitingState title="Pictures can't be followed" explanation={pictures.because} data-performance-state="not_told">
          <ActionButton size="small" onPressed={() => onNodePicked(node.nodeId)} data-frames-follow-again="">
            Follow them again
          </ActionButton>
        </WaitingState>
      ) : live?.kind === "not_measured" && !shown.isPaused ? (
        <EmptyState title="No pictures are coming" explanation={live.because} data-performance-state="not_measured" />
      ) : pictures === null ? (
        <NoPictures name={node.name} held={null} isPaused={shown.isPaused} />
      ) : (
        <PicturesOfANode lasts={picks.lasts} node={node} held={pictures.held} {...shown} />
      )}
    </div>
  );
}
