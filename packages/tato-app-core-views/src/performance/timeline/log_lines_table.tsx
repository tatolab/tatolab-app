import { cn } from "cn";
import type { LogLevel, PerformanceRecordingLogLines, RecordedLogLine } from "@tatolab/tato-app-view-sdk/studio_readings";
import { countWords, momentWords } from "./recorded_words";

const LEVEL_CLASS_NAMES: Partial<Record<LogLevel, string>> = { error: "text-danger-text", warn: "text-warn-text" };

/** When a line was written is said to a tenth of a millisecond. */
const AS_FINE_AS_NS = 10_000_000;

/** The lines of the project's log, in the order they were written; choosing one is told to `onChosen`. */
export function LogLinesTable({ lines: { log_lines: lines, more }, isChosen, onChosen }: { lines: PerformanceRecordingLogLines; isChosen: (line: RecordedLogLine) => boolean; onChosen: (line: RecordedLogLine) => void }) {
  if (lines.length === 0) return <p className="px-3 py-2.5 text-2xs text-fg-3">Nothing was logged.</p>;
  return (
    <>
      <table className="w-full table-fixed border-collapse text-2xs" data-recording-log-lines="">
        <thead className="sticky top-0 bg-studio-area-header text-fg-3">
          <tr>
            <th scope="col" className="w-20 py-1 pl-3 text-left font-normal">
              Time
            </th>
            <th scope="col" className="w-12 py-1 text-left font-normal">
              Level
            </th>
            <th scope="col" className="hidden w-40 py-1 text-left font-normal @lg/recording-timeline:table-cell">
              Node
            </th>
            <th scope="col" className="py-1 text-left font-normal">
              Line
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, place) => {
            const isTheChosen = isChosen(line);
            return (
              <tr key={place} aria-selected={isTheChosen} className={cn("cursor-default border-t border-line align-top text-fg-2", isTheChosen ? "bg-selected" : "hover:bg-hover")} onClick={() => onChosen(line)} data-recording-log-line={place}>
                <td className="py-1 pl-3 tabular-nums">{momentWords(line.written_after_ns, AS_FINE_AS_NS)}</td>
                <td className={cn("py-1", line.level === null ? undefined : LEVEL_CLASS_NAMES[line.level])}>{line.level ?? ""}</td>
                <td className="hidden truncate py-1 pr-2 @lg/recording-timeline:table-cell" title={line.node ?? undefined}>
                  {line.node ?? ""}
                </td>
                <td className="py-1 pr-3">
                  <button type="button" className="block w-full text-left break-words whitespace-pre-wrap text-fg outline-none focus-visible:ring-1 focus-visible:ring-ring">
                    {line.words}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {more && <p className="px-3 py-1.5 text-2xs text-fg-3">The first {countWords(lines.length)} are shown. Drag across a shorter stretch for later ones.</p>}
    </>
  );
}
