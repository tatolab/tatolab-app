import { cn } from "cn";
import type { TatoAppViewConnection } from "@tatolab/tato-app-view-sdk";
import { IconButton } from "@tatolab/tato-app-view-sdk/design_system/icon_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import type { PerformanceRecordingPart, PerformanceRecordingReading, RecordedLogLine, SavedRecordingOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { X } from "lucide-react";
import { useCallback, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { MeshesTable, ShaderNumbersTable } from "./counted_tables";
import { FlameGraph } from "./flame_graph";
import { LatePicturesTable } from "./late_pictures_table";
import { LogLinesTable } from "./log_lines_table";
import { MadeOn } from "./made_on";
import { usePartRead } from "./part_reading";
import { durationWords, momentWords } from "./recorded_words";
import { lengthOfTheStretch, type StretchInView } from "./stretch_in_view";
import type { ChosenBlock } from "./timeline_painting";
import { TotalsTable, type WhatTotalsShow } from "./totals_table";

/** What the panel under a timeline shows: the block chosen, what a stretch of the recording holds, or, of all of it, its late pictures, its meshes, the numbers its shaders told or what it was made on. */
export type RecordingPanelTab = "block" | "totals" | "flame_graph" | "meshes" | "shader_numbers" | "late_pictures" | "log_lines" | "made_on";

const TABS: readonly { tab: RecordingPanelTab; label: string }[] = [
  { tab: "block", label: "Selection" },
  { tab: "totals", label: "Totals" },
  { tab: "flame_graph", label: "Flame graph" },
  { tab: "meshes", label: "Meshes" },
  { tab: "shader_numbers", label: "Shader numbers" },
  { tab: "late_pictures", label: "Late pictures" },
  { tab: "log_lines", label: "Logs" },
  { tab: "made_on", label: "Made on" },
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

/** What was read of the part shown, or why it was not; nothing until it is. */
function PartHeld<What>({ reading, whatItIs, children }: { reading: PerformanceRecordingReading<What> | null; whatItIs: string; children: (read: What) => ReactNode }) {
  return (
    <div aria-busy={reading === null} className="h-52 min-h-0 scrollbar-thin overflow-y-auto border-t border-studio-area-header-line">
      {reading?.kind === "not_read" && <RefusalLine layout="bar" tone="failure" lead={`${whatItIs} weren't read:`} words={reading.because} data-recording-part-refusal="" />}
      {reading?.kind === "read" && children(reading.read)}
    </div>
  );
}

/** What a tab says of a recording that did not count what it shows, and how the next is made to. */
function NotCounted({ what, choice }: { what: string; choice: string }) {
  return (
    <p className="border-t border-studio-area-header-line px-3 py-2.5 text-2xs text-fg-3" data-recording-not-counted="">
      This recording did not count {what}. The next one does with “{choice}” ticked beside Record.
    </p>
  );
}

/** The tabs under a recording's timeline: the block chosen, then what the stretch chosen holds, or the whole recording while none is, and, always of the whole recording, its meshes, the numbers its shaders told, its late pictures and what it was made on. */
export function RecordingPanel({
  connection,
  recording,
  listed,
  lastedNs,
  picturesOfRow,
  stretch,
  tab,
  blockPanel,
  chosen,
  onTabChosen,
  onWholeRecordingChosen,
  onLogLineChosen,
  onGapChosen,
}: {
  connection: TatoAppViewConnection;
  recording: string;
  /** It as the runtime lists it. */
  listed: SavedRecordingOnTheWire;
  lastedNs: number;
  /** The row of the node whose late pictures are listed; `null` for the one that finishes last. */
  picturesOfRow: number | null;
  /** The stretch chosen; `null` for the whole recording. */
  stretch: PerformanceRecordingPart | null;
  tab: RecordingPanelTab;
  /** The block chosen; `null` while none is, or one there is nothing more to say of. */
  blockPanel: ReactNode;
  chosen: ChosenBlock | null;
  onTabChosen: (tab: RecordingPanelTab) => void;
  onWholeRecordingChosen: () => void;
  onLogLineChosen: (line: RecordedLogLine) => void;
  /** Told the gap before the late picture chosen. */
  onGapChosen: (gap: StretchInView) => void;
}) {
  const panelId = useId();
  // Held here, as the table is drawn anew for each stretch chosen.
  const [whatTotalsShow, setWhatTotalsShow] = useState<WhatTotalsShow>("time");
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
  const latePictures = usePartRead(
    useCallback((asked: { row: number | null }) => connection.readTheLatePicturesOfAPerformanceRecording(recording, asked.row), [connection, recording]),
    useMemo(() => ({ row: picturesOfRow }), [picturesOfRow]),
    tab === "late_pictures",
  );
  const meshes = usePartRead(
    useCallback((asked: string) => connection.readTheMeshesOfAPerformanceRecording(asked), [connection]),
    recording,
    tab === "meshes" && listed.counts_each_mesh === true,
  );
  const shaderNumbers = usePartRead(
    useCallback((asked: string) => connection.readTheShaderNumbersOfAPerformanceRecording(asked), [connection]),
    recording,
    tab === "shader_numbers" && listed.counts_shader_numbers === true,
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
      <div id={panelId} role="tabpanel" aria-label={TABS.find((each) => each.tab === tab)?.label} className={cn("flex flex-col", tab === "block" && blockPanel === null ? "min-h-0" : "min-h-24")}>
        {tab === "block" && blockPanel}
        {tab === "totals" && (
          <PartHeld reading={totals} whatItIs="These totals">
            {(read) => <TotalsTable totals={read} shown={whatTotalsShow} onShown={setWhatTotalsShow} />}
          </PartHeld>
        )}
        {tab === "flame_graph" && (
          <PartHeld reading={totals} whatItIs="These totals">
            {(read) => <FlameGraph totals={read} />}
          </PartHeld>
        )}
        {tab === "meshes" &&
          (listed.counts_each_mesh === true ? (
            <PartHeld reading={meshes} whatItIs="Its meshes">
              {(read) => <MeshesTable meshes={read} />}
            </PartHeld>
          ) : (
            <NotCounted what="mesh by mesh" choice="Mesh by mesh too" />
          ))}
        {tab === "shader_numbers" &&
          (listed.counts_shader_numbers === true ? (
            <PartHeld reading={shaderNumbers} whatItIs="The numbers its shaders told">
              {(read) => <ShaderNumbersTable numbers={read} />}
            </PartHeld>
          ) : (
            <NotCounted what="the numbers its shaders tell" choice="Numbers its shaders tell too" />
          ))}
        {tab === "late_pictures" && (
          <PartHeld reading={latePictures} whatItIs="The late pictures">
            {(read) => <LatePicturesTable late={read} lastedNs={lastedNs} stretch={stretch} onGapChosen={onGapChosen} />}
          </PartHeld>
        )}
        {tab === "log_lines" && (
          <PartHeld reading={logLines} whatItIs="These log lines">
            {(read) => <LogLinesTable lines={read} chosen={chosen} onChosen={onLogLineChosen} />}
          </PartHeld>
        )}
        {tab === "made_on" && <MadeOn recording={listed} />}
      </div>
    </>
  );
}
