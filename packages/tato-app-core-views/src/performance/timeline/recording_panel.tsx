import { cn } from "cn";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { PerformanceRecordingPart, RecordedLogLine } from "@tatolab/tato-app-view-sdk/studio_readings";
import { X } from "lucide-react";
import { useCallback, useId, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { FlameGraph } from "./flame_graph";
import { LogLinesTable } from "./log_lines_table";
import { usePartRead, type PartReadSoFar } from "./part_reading";
import { durationWords, momentWords } from "./recorded_words";
import { lengthOfTheStretch } from "./stretch_in_view";
import { TotalsTable } from "./totals_table";

/** What the panel under a timeline shows: the block chosen, or what a stretch of the recording holds. */
export type RecordingPanelTab = "block" | "totals" | "flame_graph" | "log_lines";

const TABS: readonly { tab: RecordingPanelTab; label: string }[] = [
  { tab: "block", label: "Selection" },
  { tab: "totals", label: "Totals" },
  { tab: "flame_graph", label: "Flame graph" },
  { tab: "log_lines", label: "Logs" },
];

function TabStrip({ shown, panelId, onChosen }: { shown: RecordingPanelTab; panelId: string; onChosen: (tab: RecordingPanelTab) => void }) {
  const stripRef = useRef<HTMLDivElement>(null);
  const answerTheKey = (keyboardEvent: KeyboardEvent) => {
    const by = keyboardEvent.key === "ArrowRight" ? 1 : keyboardEvent.key === "ArrowLeft" ? -1 : 0;
    const place = TABS.findIndex(({ tab }) => tab === shown);
    const next = TABS[(place + by + TABS.length) % TABS.length];
    if (by === 0 || next === undefined) return;
    keyboardEvent.preventDefault();
    onChosen(next.tab);
    stripRef.current?.querySelector<HTMLElement>(`[data-recording-panel-tab="${next.tab}"]`)?.focus();
  };
  return (
    <div ref={stripRef} role="tablist" aria-label="Of the recording" className="flex h-full min-w-0 overflow-x-auto [scrollbar-width:none]" onKeyDown={answerTheKey}>
      {TABS.map(({ tab, label }) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === shown}
          aria-controls={panelId}
          tabIndex={tab === shown ? 0 : -1}
          onClick={() => onChosen(tab)}
          className={cn(
            "shrink-0 border-b-2 px-2.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset",
            tab === shown ? "border-brand text-fg" : "border-transparent text-fg-3 hover:text-fg-2",
          )}
          data-recording-panel-tab={tab}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** What was read of a part, or why it was not. */
function PartHeld<What>({ read: { reading, isOfThePart }, whatItIs, children }: { read: PartReadSoFar<What>; whatItIs: string; children: (read: What) => ReactNode }) {
  return (
    <div aria-busy={!isOfThePart} className="h-52 min-h-24 scrollbar-thin overflow-y-auto border-t border-studio-area-header-line">
      {reading?.kind === "not_read" && <RefusalLine layout="bar" tone="failure" lead={`${whatItIs} weren't read:`} words={reading.because} data-recording-part-refusal="" />}
      {reading?.kind === "read" && children(reading.read)}
    </div>
  );
}

/** The tabs under a recording's timeline: the block chosen, then what the stretch chosen holds, or the whole recording while none is. */
export function RecordingPanel({
  connection,
  recording,
  lastedNs,
  stretch,
  tab,
  blockPanel,
  isTheChosenLogLine,
  onTabChosen,
  onWholeRecordingChosen,
  onLogLineChosen,
}: {
  connection: TatoAppViewConnection;
  recording: string;
  lastedNs: number;
  /** The stretch chosen; `null` for the whole recording. */
  stretch: PerformanceRecordingPart | null;
  tab: RecordingPanelTab;
  /** The block chosen; `null` while none is, or one there is nothing more to say of. */
  blockPanel: ReactNode;
  isTheChosenLogLine: (line: RecordedLogLine) => boolean;
  onTabChosen: (tab: RecordingPanelTab) => void;
  onWholeRecordingChosen: () => void;
  onLogLineChosen: (line: RecordedLogLine) => void;
}) {
  const panelId = useId();
  const whole = useMemo((): PerformanceRecordingPart => ({ from_ns: 0, to_ns: Math.ceil(lastedNs) }), [lastedNs]);
  const part = stretch ?? whole;
  const totals = usePartRead(
    useCallback((asked: PerformanceRecordingPart) => connection.readTheTotalsOfAPerformanceRecording(recording, asked), [connection, recording]),
    part,
    tab === "totals" || tab === "flame_graph",
  );
  const logLines = usePartRead(
    useCallback((asked: PerformanceRecordingPart) => connection.readTheLogLinesOfAPerformanceRecording(recording, asked), [connection, recording]),
    part,
    tab === "log_lines",
  );
  return (
    <>
      <div className="flex h-7.5 shrink-0 items-center justify-between gap-2 border-t border-studio-area-header-line bg-studio-area-header pr-2">
        <TabStrip shown={tab} panelId={panelId} onChosen={onTabChosen} />
        <div className="flex min-w-0 items-center gap-1 text-2xs text-fg-3 tabular-nums" data-recording-stretch-chosen={stretch === null ? "whole" : "stretch"}>
          <span className="truncate">{stretch === null ? `Whole recording, ${durationWords(lastedNs)}` : `${durationWords(lengthOfTheStretch(stretch))} from ${momentWords(stretch.from_ns, lengthOfTheStretch(stretch))}`}</span>
          {stretch !== null && <IconButton icon={X} label="Whole recording" size="compact" onPressed={onWholeRecordingChosen} data-recording-stretch-cleared="" />}
        </div>
      </div>
      <div id={panelId} role="tabpanel" aria-label={TABS.find((each) => each.tab === tab)?.label} className="flex min-h-min flex-col">
        {tab === "block" && blockPanel}
        {tab === "totals" && (
          <PartHeld read={totals} whatItIs="These totals">
            {(read) => <TotalsTable totals={read} />}
          </PartHeld>
        )}
        {tab === "flame_graph" && (
          <PartHeld read={totals} whatItIs="These totals">
            {/* A bar pressed is one of these totals, not of the next ones. */}
            {(read) => <FlameGraph key={`${part.from_ns} ${part.to_ns}`} totals={read} />}
          </PartHeld>
        )}
        {tab === "log_lines" && (
          <PartHeld read={logLines} whatItIs="These log lines">
            {(read) => <LogLinesTable lines={read} isChosen={isTheChosenLogLine} onChosen={onLogLineChosen} />}
          </PartHeld>
        )}
      </div>
    </>
  );
}
