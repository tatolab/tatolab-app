// The past hour of the nodes or wires a person picked: one track large, every other in a list under it, and the
// edits made in the hour.

import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { RecordTable, type RecordTableColumn } from "@tatolab/tato-app-view-sdk/design_system/record_table";
import { SearchPopover } from "@tatolab/tato-app-view-sdk/design_system/search_popover";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { cn } from "cn";
import { Plus, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { paintTheLines } from "../live/node_minute_painting";
import { editsOfTheHour, wordsOfTheEdit, type EditOfTheHour } from "./edits_of_the_hour";
import { colorOfTheTrack, HourChart } from "./hour_chart";
import { usePastHour } from "./past_hour_shown";
import { clockWords, HOUR_MS, isBrokenAfter, placesOfTheHour, type PlacesOfTheHour } from "./places_of_the_hour";
import { firstAndLastWords, scaleOfTheTrack, titleOfTheTrack, tracksOfTheHour, type TrackOfTheHour } from "./tracks_of_the_hour";

/** A node, by its graph id, or a wire, by its link's, whose hour can be drawn. */
export interface SubjectOfTheHour {
  readonly id: string;
  readonly name: string;
  /** The comp it is in, `""` for none. */
  readonly comp: string;
}

/** What a person picked of the hour, which outlives a look at another tab. */
export interface HourPicks {
  /** The nodes or wires drawn, in the order they were added. */
  readonly drawn: readonly SubjectOfTheHour[];
  readonly trackId: string | null;
  readonly chosenEdits: readonly string[];
}

export const HOUR_PICKS_AT_FIRST: HourPicks = { drawn: [], trackId: null, chosenEdits: [] };

/** How many nodes or wires show at once, each with some ten figures every ten seconds. */
const MOST_DRAWN = 12;

const TRACKS_COLUMNS: readonly RecordTableColumn[] = [
  { column_id: "track", heading: "Track", takesTheRoomLeft: true },
  { column_id: "hour", heading: "Past hour", showsFrom: "small_width" },
  { column_id: "first", heading: "First", isFigures: true },
  { column_id: "last", heading: "Last", isFigures: true },
];

/** A track's name in its row, which keeps what is drawn where the node's or wire's name has no room. */
const TrackName = ({ track }: { track: TrackOfTheHour }) => (
  <span className="flex min-w-0" title={titleOfTheTrack(track)}>
    <span className="truncate">{track.of}</span>
    <span className="shrink-0 whitespace-pre">, {track.figure}</span>
  </span>
);

/** A track's hour in its row, on a scale of its own. */
function HourOfATrack({ track, places }: { track: TrackOfTheHour; places: PlacesOfTheHour }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback(
      (canvas: CanvasToPaint) => {
        const { top, bottom } = scaleOfTheTrack({ ...track, longest: null });
        paintTheLines(canvas, [{ figures: track.line, color: colorOfTheTrack(track, canvas.colors) }], top, null, { bottom, isBrokenAfter: (place) => isBrokenAfter(places, place) });
      },
      [track, places],
    ),
  );
  return <canvas ref={canvasRef} aria-hidden className="block h-5 w-36" />;
}

/** The hour's edits, the oldest first as they are numbered; the first of those chosen is brought into sight. */
function EditsList({ edits, chosen, onChosen }: { edits: readonly EditOfTheHour[]; chosen: ReadonlySet<string>; onChosen: (edit: string) => void }) {
  const listRef = useRef<HTMLOListElement>(null);
  const firstChosen = edits.find(({ id }) => chosen.has(id))?.id;
  useEffect(() => {
    if (firstChosen !== undefined) listRef.current?.querySelector(`[data-hour-edit="${CSS.escape(firstChosen)}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [firstChosen]);
  if (edits.length === 0) return <p className="px-3 py-2 text-2xs text-fg-3">None in the past hour.</p>;
  return (
    <ol ref={listRef} className="scrollbar-thin min-h-0 overflow-auto pb-1" data-hour-edits="">
      {edits.map((edit) => {
        const words = wordsOfTheEdit(edit);
        return (
          <li key={edit.id}>
            <button
              type="button"
              aria-pressed={chosen.has(edit.id)}
              onClick={() => onChosen(edit.id)}
              className={cn("flex w-full items-baseline gap-2.5 px-3 py-1 text-left text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset", chosen.has(edit.id) ? "bg-studio-tree-selected text-fg" : "text-fg-2 hover:bg-hover")}
              data-hour-edit={edit.id}
            >
              <span className="w-6 shrink-0 text-right font-medium text-fg tabular-nums">{edit.number}</span>
              <span className="shrink-0 text-fg-3 tabular-nums">{clockWords(edit.atMs)}</span>
              <span className="min-w-0 flex-1 truncate" title={words}>
                {words}
              </span>
              <span className="max-w-36 shrink-0 truncate text-fg-3">{edit.who}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** The nodes or wires drawn, each with a way to take it off, and a search that adds another of `offered`. */
function WhatIsDrawn({ kind, offered, drawn, onDrawn }: { kind: "node" | "wire"; offered: readonly SubjectOfTheHour[] | null; drawn: readonly SubjectOfTheHour[]; onDrawn: (drawn: readonly SubjectOfTheHour[]) => void }) {
  const [isAdding, setIsAdding] = useState(false);
  const isDrawn = new Set(drawn.map(({ id }) => id));
  const items = (offered ?? []).filter(({ id }) => !isDrawn.has(id)).map(({ id, name, comp }) => ({ item_id: id, title: name, summary: comp, origin_words: comp === "" ? null : comp, category_path: null, listed_above_the_categories: null }));
  return (
    <>
      <div role="group" aria-label={`The ${kind}s drawn`} className="flex min-w-0 flex-wrap items-center gap-1.5">
        {drawn.map((subject) => (
          <ActionButton key={subject.id} size="small" label={`Stop drawing ${subject.name}`} onPressed={() => onDrawn(drawn.filter(({ id }) => id !== subject.id))} data-hour-drawn={subject.id}>
            <span className="max-w-56 truncate">{subject.name}</span>
            <X strokeWidth={1.75} aria-hidden />
          </ActionButton>
        ))}
        <ActionButton
          appearance="quiet"
          size="small"
          icon={Plus}
          disabledReason={offered === null ? `A ${kind} can be added while the project plays` : drawn.length >= MOST_DRAWN ? `${MOST_DRAWN} ${kind}s show at once. Take one off to add another.` : items.length === 0 ? `There is no other ${kind} to add.` : null}
          onPressed={() => setIsAdding(true)}
          data-hour-add=""
        >
          Add a {kind}
        </ActionButton>
      </div>
      {isAdding && (
        <SearchPopover
          label={`Add a ${kind}`}
          placeholder={`Find a ${kind}`}
          items={items}
          narrowedTo={{ heading: kind === "node" ? "Nodes" : "Wires", footnote: "Shift and Enter adds one and keeps this open." }}
          emptyWords={`No ${kind} matches.`}
          uncategorizedWords=""
          at={{ x: 8, y: 44 }}
          onItemChosen={(id, staysOpen) => {
            const added = offered?.find((subject) => subject.id === id);
            if (added !== undefined && drawn.length < MOST_DRAWN) onDrawn([...drawn, added]);
            if (!staysOpen) setIsAdding(false);
          }}
          onClosed={() => setIsAdding(false)}
          data-hour-adding=""
        />
      )}
    </>
  );
}

/** The nodes or wires that can be drawn, `null` while the project does not play, and the choice of how long is shown, which stands beside them. */
interface WhatCanBeDrawn {
  readonly kind: "node" | "wire";
  readonly offered: readonly SubjectOfTheHour[] | null;
  readonly howLongIsShown: ReactNode;
}

/** The past hour of what `picks` has drawn, picked here where `draws` is given: nodes, or wires where it says so; only its pictures of a node picked elsewhere. */
export function PastHourPage({
  connection,
  projectFolder,
  isPaused,
  draws,
  nodeNames,
  picks,
  onPicked,
}: {
  connection: TatoAppViewConnection;
  projectFolder: string;
  isPaused: boolean;
  draws: WhatCanBeDrawn | null;
  /** The names the nodes have now, which the words of an edit use. */
  nodeNames: NodeNamesById;
  picks: HourPicks;
  onPicked: (picks: HourPicks) => void;
}) {
  const { drawn, trackId, chosenEdits } = picks;
  const onlyPictures = draws === null;
  const ids = drawn.map(({ id }) => id);
  const shown = usePastHour(connection, projectFolder, draws?.kind === "wire" ? [] : ids, draws?.kind === "wire" ? ids : [], isPaused);
  const read = shown?.reading.kind === "read" ? shown.reading.read : null;
  const places = useMemo(() => (read === null || shown === null ? null : placesOfTheHour(read.measured.points, shown.readAtMs)), [read, shown]);
  const tracks = useMemo(() => (read === null || places === null ? [] : tracksOfTheHour(read.measured, places, drawn.map(({ id }) => id), onlyPictures)), [read, places, drawn, onlyPictures]);
  const offered = draws?.kind === "node" ? draws.offered : null;
  const edits = useMemo(() => {
    if (read === null || places === null) return [];
    // A node a graph is not read of yet goes by the name it was measured under.
    const measuredNames = [...(offered ?? []), ...read.measured.nodes.map(({ node_id, node }) => ({ id: node_id, name: node }))].map(({ id, name }) => [id, name] as const);
    return editsOfTheHour(read.edits, places.endsAtMs - HOUR_MS, new Map([...measuredNames, ...nodeNames]));
  }, [read, places, offered, nodeNames]);
  const chosen = useMemo(() => new Set(chosenEdits), [chosenEdits]);
  const track = tracks.find(({ id }) => id === trackId) ?? tracks[0];
  const names = drawn.map(({ name }) => name).join(", ");
  const chooseEdits = (editsChosen: readonly string[]) => onPicked({ ...picks, chosenEdits: editsChosen });
  return (
    <div className="scrollbar-thin @container/past-hour relative flex min-h-0 flex-1 flex-col overflow-auto" data-past-hour="">
      {draws !== null && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-studio-area-header-line px-2 py-1.5">
          <WhatIsDrawn kind={draws.kind} offered={draws.offered} drawn={drawn} onDrawn={(nowDrawn) => onPicked({ ...picks, drawn: nowDrawn })} />
          {draws.howLongIsShown}
        </div>
      )}
      {draws !== null && drawn.length === 0 ? (
        <EmptyState title={`Add a ${draws.kind} to draw`} explanation="Its past hour shows here." data-performance-state="nothing_drawn" />
      ) : shown?.reading.kind === "not_read" ? (
        <WaitingState title="The past hour can't be read" explanation={shown.reading.because} data-performance-state="hour_not_read" />
      ) : places === null || read === null ? (
        <WaitingState title="Reading the past hour" data-performance-state="reading_the_hour" />
      ) : track === undefined ? (
        <EmptyState title={onlyPictures ? "No pictures in the past hour" : "Nothing measured in the past hour"} explanation={`A point is kept every ten seconds the project plays. There is none yet of ${names}.`} data-performance-state="empty_hour" />
      ) : (
        <>
          <HourChart track={track} places={places} tickMs={read.measured.tick_ms ?? null} edits={edits} chosenEdits={chosen} onEditsChosen={chooseEdits} />
          <div className="flex min-h-80 flex-1 flex-col @2xl/past-hour:min-h-40 @2xl/past-hour:flex-row">
            <section aria-label="Tracks" className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-auto border-studio-area-header-line max-@2xl/past-hour:border-b @2xl/past-hour:flex-[4_1_0] @2xl/past-hour:border-r">
              <RecordTable
                label="Tracks"
                columns={TRACKS_COLUMNS}
                selectedRowId={track.id}
                onRowSelected={(id) => onPicked({ ...picks, trackId: id })}
                rows={tracks.map((one) => {
                  const { first, last } = firstAndLastWords(one);
                  return { row_id: one.id, cells: [<TrackName key="track" track={one} />, <HourOfATrack key="hour" track={one} places={places} />, first, last] };
                })}
                data-hour-tracks=""
              />
            </section>
            <section aria-label="Edits" className="flex min-h-0 min-w-0 flex-1 flex-col @2xl/past-hour:flex-[3_1_0]">
              <h3 className="shrink-0 px-3 pt-2.5 pb-1.5 text-xs font-medium text-fg">Edits</h3>
              <EditsList edits={edits} chosen={chosen} onChosen={(edit) => chooseEdits([edit])} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
