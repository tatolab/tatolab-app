import { cn } from "cn";
import { ExplanationDialog } from "@tatolab/tato-app-view-sdk/design_system/explanation_dialog";
import { Clock } from "lucide-react";
import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { GLOBAL_CLOCK_EXPLANATION, presentGlobalClock, type ProjectTimeHold } from "../presentation/project_time_hold_presentation";

const CLOCK_FACE_HOUR_MARKS = Array.from({ length: 12 }, (_, hour) => hour * 30);

/**
 * The global clock as a big clock face in the window's text colour: its second hand sweeps while the clock runs, and while it is paused the
 * face dims, its rim breaks into dashes and its hands stand still. The second hand stands still too where the person asks for less motion.
 */
function GlobalClockFace({ showsStill }: { showsStill: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className={cn("size-32 text-fg", showsStill && "opacity-60")} fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden data-global-clock-face={showsStill ? "still" : "running"}>
      <path d="M6 60a54 54 0 1 1 108 0a54 54 0 1 1 -108 0" strokeWidth="3" strokeDasharray={showsStill ? "6 7" : undefined} />
      {CLOCK_FACE_HOUR_MARKS.map((degrees) => (
        <line key={degrees} x1="60" y1="12" x2="60" y2={degrees % 90 === 0 ? "20" : "16"} strokeWidth={degrees % 90 === 0 ? 3 : 2} transform={`rotate(${degrees} 60 60)`} />
      ))}
      <line x1="60" y1="60" x2="60" y2="34" strokeWidth="4" transform="rotate(300 60 60)" />
      <line x1="60" y1="60" x2="60" y2="22" strokeWidth="3" transform="rotate(60 60 60)" />
      <g className={cn("origin-[60px_60px] animate-[spin_60s_steps(60)_infinite] motion-reduce:animate-none", showsStill && "[animation-play-state:paused]")}>
        <line x1="60" y1="68" x2="60" y2="18" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

/**
 * The global clock dialog, which Project › Global clock (experimental)… and the status bar's Global clock open: the clock face with whether
 * the clock runs or is paused under it, what the clock is and what pausing it does, and Pause clock, or Resume clock while it is paused.
 */
export function GlobalClockDialogView({
  isOpen,
  onOpenChange,
  platform,
  timeHold,
  refusal,
  onPauseOrResumeChosen,
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  platform: TatolabPlatform;
  timeHold: ProjectTimeHold;
  /** Why the last pause or resume was refused; `null` while neither was. */
  refusal: { asked_to_hold: boolean; because: string } | null;
  onPauseOrResumeChosen: () => void;
}) {
  const words = presentGlobalClock(timeHold, platform);
  return (
    <ExplanationDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Global clock"
      icon={<Clock className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden />}
      tag="Experimental"
      picture={
        <>
          <GlobalClockFace showsStill={words.shows_still} />
          <span role="status" className="text-sm font-medium text-fg" data-global-clock-state={timeHold.kind === "can_hold" ? timeHold.held : "cannot_hold"}>
            {words.state}
          </span>
        </>
      }
      paragraphs={GLOBAL_CLOCK_EXPLANATION}
      refusal={refusal === null ? null : { lead: refusal.asked_to_hold ? "The clock wasn't paused:" : "The clock wasn't resumed:", words: refusal.because }}
      action={{
        words: words.action ?? "Pause clock",
        disabledReason: timeHold.kind === "cannot_hold" ? timeHold.because : null,
        tooltip: words.shortcut_hint,
        onPressed: onPauseOrResumeChosen,
        dataAttributes: { "data-global-clock-action": "" },
      }}
      data-global-clock-dialog=""
    />
  );
}
