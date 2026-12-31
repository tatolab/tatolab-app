// The past hour of the nodes or wires a person picked: one track large, every other in a list under it, and the
// edits made in the hour.

import { EmptyState } from "@tatolab/tato-app-view-sdk/design_system/empty_state";
import { RecordTable, type RecordTableColumn } from "@tatolab/tato-app-view-sdk/design_system/record_table";
import { WaitingState } from "@tatolab/tato-app-view-sdk/design_system/waiting_state";
import { cn } from "cn";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { NodeNamesById } from "../../history/what_an_edit_changed";
import { useCanvasMeasured, useCanvasPainting, type CanvasToPaint } from "../canvas_painting";
import { paintTheLines } from "../live/node_minute_painting";
import { editsOfTheHour, wordsOfTheEdit, type EditOfTheHour } from "./edits_of_the_hour";
import { colorOfTheTrack, HourChart } from "./hour_chart";
import type { HourPicks } from "./hour_picks";
import type { PastHourShown } from "./past_hour_shown";
import { clockWords, HOUR_MS, isBrokenAfter, placesOfTheHour, type PlacesOfTheHour } from "./places_of_the_hour";
import { firstAndLastWords, scaleOfTheTrack, titleOfTheTrack, tracksOfTheHour, type TrackOfTheHour } from "./tracks_of_the_hour";

const TRACKS_COLUMNS: readonly RecordTableColumn[] = [
  { column_id: "track", heading: "Track", takesTheRoomLeft: true },
  { column_id: "hour", heading: "Past hour", showsFrom: "medium_width" },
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

/** A track's hour in its row, on a scale of its own, in the color of the row's words where it `isChosen`. */
function HourOfATrack({ track, places, isChosen }: { track: TrackOfTheHour; places: PlacesOfTheHour; isChosen: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCanvasPainting(
    canvasRef,
    useCanvasMeasured(canvasRef),
    useCallback(
      (canvas: CanvasToPaint) => {
        const { top, bottom } = scaleOfTheTrack({ ...track, longest: null });
        paintTheLines(canvas, [{ figures: track.line, color: isChosen ? canvas.colors.words : colorOfTheTrack(track, canvas.colors) }], top, null, { bottom, isBrokenAfter: (place) => isBrokenAfter(places, place) });
      },
      [track, places, isChosen],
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
              <span className={cn("shrink-0 tabular-nums", chosen.has(edit.id) ? "text-fg-2" : "text-fg-3")}>{clockWords(edit.atMs)}</span>
              <span className="min-w-0 flex-1 truncate" title={words}>
                {words}
              </span>
              <span className={cn("max-w-36 shrink-0 truncate", chosen.has(edit.id) ? "text-fg-2" : "text-fg-3")}>{edit.who}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Why the hour shown is not the latest, and when it was read. */
const NotReadSince = ({ because, readAtMs }: { because: string; readAtMs: number }) => (
  <p className="shrink-0 border-b border-studio-area-header-line px-3 py-1.5 text-2xs text-fg-2" data-hour-not-read-since="">
    As it was at {clockWords(readAtMs, true)}. {because}
  </p>
);

/** The past hour `shown` of what `picks` has drawn, only its pictures where `onlyPictures`. */
export function PastHourPage({
  shown,
  onlyPictures,
  nodeNames,
  picks,
  onPicked,
}: {
  shown: PastHourShown | null;
  onlyPictures: boolean;
  /** The names the nodes have now, which the words of an edit use. */
  nodeNames: NodeNamesById;
  picks: HourPicks;
  onPicked: (picks: HourPicks) => void;
}) {
  const { drawn, trackId, chosenEdits } = picks;
  const lastRead = shown?.lastRead ?? null;
  const places = useMemo(() => (lastRead === null ? null : placesOfTheHour(lastRead.read.measured.points, lastRead.atMs)), [lastRead]);
  const tracks = useMemo(() => (lastRead === null || places === null ? [] : tracksOfTheHour(lastRead.read.measured, places, drawn.map(({ askedAs }) => askedAs), onlyPictures)), [lastRead, places, drawn, onlyPictures]);
  const edits = useMemo(() => (lastRead === null || places === null ? [] : editsOfTheHour(lastRead.read.edits, places.endsAtMs - HOUR_MS, nodeNames)), [lastRead, places, nodeNames]);
  const chosen = useMemo(() => new Set(chosenEdits), [chosenEdits]);
  const track = tracks.find(({ id }) => id === trackId) ?? tracks[0];
  const chooseEdits = (editsChosen: readonly string[]) => onPicked({ ...picks, chosenEdits: editsChosen });
  if (lastRead === null || places === null) {
    if (shown?.notReadBecause != null) return <WaitingState title="The past hour can't be read" explanation={shown.notReadBecause} data-performance-state="hour_not_read" />;
    return <WaitingState title="Reading the past hour" data-performance-state="reading_the_hour" />;
  }
  if (track === undefined) return <EmptyState title={onlyPictures ? "No pictures in the past hour" : "Nothing measured in the past hour"} explanation={`A point is kept every ten seconds the project plays. There is none yet of ${drawn.map(({ name }) => name).join(", ")}.`} data-performance-state="empty_hour" />;
  return (
    <div className="scrollbar-thin @container/past-hour relative flex min-h-0 flex-1 flex-col overflow-auto" data-past-hour="">
      {shown !== null && shown.notReadBecause !== null && <NotReadSince because={shown.notReadBecause} readAtMs={lastRead.atMs} />}
          <HourChart track={track} places={places} tickMs={lastRead.read.measured.tick_ms ?? null} edits={edits} chosenEdits={chosen} onEditsChosen={chooseEdits} />
          <div className="flex min-h-80 flex-1 flex-col @2xl/past-hour:min-h-40 @2xl/past-hour:flex-row">
            <section aria-label="Tracks" className="scrollbar-thin min-h-0 min-w-0 flex-1 overflow-auto border-studio-area-header-line max-@2xl/past-hour:border-b @2xl/past-hour:flex-[4_1_0] @2xl/past-hour:border-r">
              <RecordTable
                label="Tracks"
                columns={TRACKS_COLUMNS}
                selectedRowId={track.id}
                onRowSelected={(id) => onPicked({ ...picks, trackId: id })}
                rows={tracks.map((one) => {
                  const { first, last } = firstAndLastWords(one);
                  return { row_id: one.id, cells: [<TrackName key="track" track={one} />, <HourOfATrack key="hour" track={one} places={places} isChosen={one === track} />, first, last] };
                })}
                data-hour-tracks=""
              />
            </section>
            <section aria-label="Edits" className="flex min-h-0 min-w-0 flex-1 flex-col @2xl/past-hour:flex-[3_1_0]">
              <h3 className="shrink-0 px-3 pt-2.5 pb-1.5 text-xs font-medium text-fg">Edits</h3>
              <EditsList edits={edits} chosen={chosen} onChosen={(edit) => chooseEdits(chosen.has(edit) ? [] : [edit])} />
            </section>
          </div>
    </div>
  );
}
