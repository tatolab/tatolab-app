import { cn } from "cn";
import type { LatePictureOfARecording, PerformanceRecordingLatePictures, PerformanceRecordingPart, RanBeforeALatePicture } from "@tatolab/tato-app-view-sdk/studio_readings";
import { Fragment, memo, useLayoutEffect, useMemo } from "react";
import { countWords, durationWords, momentWords, TICK_LABELS } from "./recorded_words";
import { useRowsSteppedThrough } from "./rows_stepped_through";
import { stretchBetween, type StretchInView } from "./stretch_in_view";
import { labelOfTheKind } from "./timeline_rows";

/** When a picture was finished is said to a tenth of a millisecond. */
const AS_FINE_AS_NS = 10_000_000;

/** What the gap before each picture held. */
const COLUMNS: readonly { heading: string; explanation: string; figure: (picture: LatePictureOfARecording) => number | null }[] = [
  { heading: "Gap", explanation: "How long after the picture before it was finished", figure: (picture) => picture.gap_ns },
  { heading: "Nodes ran", explanation: "How much of the gap at least one node was running for", figure: (picture) => picture.nodes_ran_for_ns },
  { heading: "Processor time", explanation: "The processor time of the runs that ended in the gap, each run whole, so it can be more than the gap", figure: (picture) => picture.processor_time_of_the_runs_that_ended_ns },
  { heading: "Graphics card", explanation: "How much of the gap the graphics card was running passes of the project for", figure: (picture) => picture.graphics_card_ran_passes_for_ns },
  { heading: "Waited for card", explanation: "How much of the gap a thread was waiting for the graphics card", figure: (picture) => picture.waited_on_the_graphics_card_for_ns },
  { heading: "Shaders", explanation: "How much of the gap a shader was being compiled for", figure: (picture) => picture.shaders_compiled_for_ns },
];

/** What counts as late in the recording, and how many were. */
function WhatIsLate({ late }: { late: PerformanceRecordingLatePictures }) {
  const howMany = late.late_picture_count === 0 ? "None" : countWords(late.late_picture_count);
  return (
    <p className="sticky left-0 w-fit px-3 py-1.5 text-2xs text-fg-3 tabular-nums" data-recording-what-is-late="">
      {howMany} of the {countWords(late.picture_count)} pictures of {late.node} in the whole recording finished more than {durationWords(late.late_after_ns)} after the one before. The median is {durationWords(late.median_gap_ns)}.
      {late.late_picture_count > 0 && " Processor time is that of the runs that ended in the gap, each run whole."}
    </p>
  );
}

/** What ran the longest in a gap, the longest first. */
function RanTheLongest({ ran }: { ran: readonly RanBeforeALatePicture[] }) {
  if (ran.length === 0) return <p>Nothing recorded ran in this gap.</p>;
  return (
    <ul aria-label="Ran the longest in this gap" className="w-full max-w-xl">
      {ran.map(({ name, kind, node, block_count, lasted_ns_in_all }, place) => (
        <li key={place} className="flex gap-2 py-0.5">
          <span className="w-16 shrink-0 text-right text-fg tabular-nums">{durationWords(lasted_ns_in_all)}</span>
          <span className="min-w-0 truncate">
            <span className="text-fg">{name}</span> {[kind === "node" || node === null ? null : node, labelOfTheKind(kind).toLowerCase(), block_count > 1 ? `${countWords(block_count)} times` : null].filter((fact) => fact !== null && fact !== "").join(", ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The pictures that came late after the one before, the longest gap first, and for how much of it each thing ran; choosing one tells its gap to `onGapChosen`, and the one whose gap is the stretch chosen has what ran the longest in it under it. */
export const LatePicturesTable = memo(function LatePicturesTable({ late, lastedNs, stretch, onGapChosen }: { late: PerformanceRecordingLatePictures; lastedNs: number; stretch: PerformanceRecordingPart | null; onGapChosen: (gap: StretchInView) => void }) {
  const { late_pictures: pictures } = late;
  const { bodyRef, tabIndexOf, stopAt, answerTheKey } = useRowsSteppedThrough(pictures.length);
  const gaps = useMemo(() => pictures.map((picture) => stretchBetween(picture.finished_after_ns - picture.gap_ns, picture.finished_after_ns, lastedNs)), [pictures, lastedNs]);
  const placeOfTheChosen = stretch === null ? -1 : gaps.findIndex((gap) => gap.from_ns === stretch.from_ns && gap.to_ns === stretch.to_ns);
  // What was under the one chosen before is gone, which moves the rows after it up.
  useLayoutEffect(() => {
    const row = bodyRef.current?.querySelector(`[data-recording-late-picture="${placeOfTheChosen}"]`);
    row?.nextElementSibling?.scrollIntoView({ block: "nearest" });
    row?.scrollIntoView({ block: "nearest" });
  }, [bodyRef, placeOfTheChosen]);
  if (late.picture_count < 2) return <p className="px-3 py-2.5 text-2xs text-fg-3">Fewer than two pictures were finished, so there is no gap between them.</p>;
  return (
    <>
      <WhatIsLate late={late} />
      {pictures.length > 0 && (
        <table className="w-full min-w-160 table-fixed border-collapse text-2xs" data-recording-late-pictures="">
          <thead className="sticky top-0 z-1 bg-studio-area-header text-fg-3">
            <tr>
              <th scope="col" className="py-1 pl-3 text-left font-normal">
                Picture
              </th>
              <th scope="col" className="w-20 py-1 text-left font-normal">
                Finished
              </th>
              {COLUMNS.map(({ heading, explanation }) => (
                <th key={heading} scope="col" title={explanation} className="w-22 py-1 text-right font-normal last:pr-3">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody ref={bodyRef}>
            {pictures.map((picture, place) => {
              const isTheChosen = place === placeOfTheChosen;
              return (
                <Fragment key={place}>
                  <tr
                    className={cn("scroll-mt-7 cursor-default border-t border-line text-fg-2", isTheChosen ? "bg-selected" : "hover:bg-hover")}
                    onClick={() => {
                      stopAt(place);
                      const gap = gaps[place];
                      if (gap !== undefined) onGapChosen(gap);
                    }}
                    data-recording-late-picture={place}
                  >
                    <td className="truncate py-1 pr-2 pl-3">
                      <button type="button" aria-current={isTheChosen || undefined} aria-expanded={isTheChosen} tabIndex={tabIndexOf(place)} onKeyDown={(keyboardEvent) => answerTheKey(keyboardEvent, place)} className="text-left text-fg tabular-nums outline-none focus-visible:ring-1 focus-visible:ring-ring">
                        {picture.tick === null ? "On no tick" : `${TICK_LABELS[picture.tick.counts]} ${countWords(picture.tick.index)}`}
                      </button>
                    </td>
                    <td className="py-1 tabular-nums">{momentWords(picture.finished_after_ns, AS_FINE_AS_NS)}</td>
                    {COLUMNS.map(({ heading, figure }) => {
                      const ns = figure(picture);
                      return (
                        <td key={heading} className="py-1 text-right tabular-nums last:pr-3">
                          {ns === null ? "" : durationWords(ns)}
                        </td>
                      );
                    })}
                  </tr>
                  {isTheChosen && (
                    <tr className="text-fg-3" data-recording-ran-the-longest="">
                      <td colSpan={2 + COLUMNS.length} className="px-3 pt-0.5 pb-2">
                        <RanTheLongest ran={picture.ran_the_longest} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      {late.late_picture_count > pictures.length && <p className="px-3 py-1.5 text-2xs text-fg-3">The {countWords(pictures.length)} with the longest gaps are shown.</p>}
    </>
  );
});
