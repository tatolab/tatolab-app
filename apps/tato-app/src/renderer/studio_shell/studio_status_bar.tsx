import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { ProgressMeter } from "@tatolab/tato-app-view-sdk/design_system/progress_meter";
import { StatusBarPanelButton } from "@tatolab/tato-app-view-sdk/design_system/status_bar_panel_button";
import { ToggleChip } from "@tatolab/tato-app-view-sdk/design_system/toggle_chip";
import { WithControlTooltip } from "@tatolab/tato-app-view-sdk/design_system/control_tooltip";
import { Clock, TriangleAlert } from "lucide-react";
import type { ProjectTransactionsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { RuntimeOfAnotherAge, TatolabPlatform, TatolabStatus } from "../../shared/tatolab_backend_contract";
import { presentProjectTimeHold, type ProjectTimeHold } from "../presentation/project_time_hold_presentation";
import {
  EMPTY_STUDIO_ACTIVITY_LOG,
  nextStudioActivityLog,
  opensTheActivityPanelAsItStarts,
  studioActivityButtonWordsOf,
  studioActivityLogWithTheEndedCleared,
  type StudioActivity,
  type StudioActivityLog,
} from "../presentation/studio_activity_presentation";
import { studioStatusBarWordsOf } from "../presentation/studio_status_bar_presentation";
import { presentStudioWarning, studioWarningsButtonWordsOf } from "../presentation/studio_warnings_presentation";
import { RuntimeOfAnotherAgeNotice } from "../setup_and_settings/runtime_of_another_age_notice";
import { useRuntimeDescriptionReading, useTatolabStatus } from "../setup_and_settings/tatolab_window_context";
import type { StudioViewHostServices } from "../view_host/studio_view_contract";
import { useStudioWarningRemedy } from "./studio_warning_remedy";

/** How often the last edit's "2 minutes ago" is said again. */
const LAST_EDIT_WORDS_REFRESH_MS = 30_000;

/** The open project's change feed while `projectFolder` names one, re-rendering the caller on each reading. */
function useProjectTransactionsOf(viewHostServices: StudioViewHostServices, projectFolder: string | null): ProjectTransactionsReading | null {
  const [reading, setReading] = useState<ProjectTransactionsReading | null>(null);
  useEffect(() => {
    setReading(null);
    if (projectFolder === null) return undefined;
    return viewHostServices.watchProjectTransactions(projectFolder, setReading);
  }, [viewHostServices, projectFolder]);
  return reading;
}

/** The wall clock for display, read again every `everyMs`. */
function useWallClockForDisplay(everyMs: number): number {
  const [wallClockNowMs, setWallClockNowMs] = useState(() => Date.now());
  useEffect(() => {
    const repeatingTimer = setInterval(() => setWallClockNowMs(Date.now()), everyMs);
    return () => clearInterval(repeatingTimer);
  }, [everyMs]);
  return wallClockNowMs;
}

/** The window's activity log, moved on by each status the main process sends, with a way to clear its ended activities. */
function useStudioActivityLog(status: TatolabStatus): [StudioActivityLog, () => void] {
  const [activityLog, setActivityLog] = useState<StudioActivityLog>(EMPTY_STUDIO_ACTIVITY_LOG);
  useEffect(() => {
    setActivityLog((previousLog) =>
      nextStudioActivityLog(previousLog, {
        listedStreams: status.streams,
        projectVenvSyncsUnderWay: status.project_venv_syncs_under_way,
        projectVenvSyncsJustEnded: status.project_venv_syncs_just_ended,
        projectStreamActionFailures: status.project_stream_action_failures,
        appUpdate: status.app_update,
      }),
    );
  }, [status.streams, status.project_venv_syncs_under_way, status.project_venv_syncs_just_ended, status.project_stream_action_failures, status.app_update]);
  return [activityLog, () => setActivityLog(studioActivityLogWithTheEndedCleared)];
}

function StudioActivityProgressMeter({ activity }: { activity: StudioActivity }) {
  if (activity.kind === "in_progress") {
    return (
      <ProgressMeter
        label={activity.title}
        detail={activity.detail}
        percent={activity.progress.kind === "share_known" ? activity.progress.percent : null}
        outcome="in_progress"
        parts={activity.package_lines}
        data-studio-activity={activity.activity_id}
      />
    );
  }
  return (
    <ProgressMeter
      label={activity.title}
      detail={activity.kind === "failed" ? activity.refusal : activity.detail}
      percent={null}
      outcome={activity.kind}
      parts={activity.kind === "done" ? activity.package_lines : []}
      data-studio-activity={activity.activity_id}
    />
  );
}

/** Who last opened the Activity panel: the person pressing it, or work starting while nothing was under way, which opens it without moving the person's focus. */
type StudioActivityPanelOpening = { isOpen: false } | { isOpen: true; openedBy: "the_person" | "work_starting" };

/** The panel's opening, opened by itself each time a download or install starts while none was under way. */
function useStudioActivityPanelOpening(downloadsAndInstallsInProgressCount: number): [StudioActivityPanelOpening, (isOpen: boolean) => void] {
  const [panelOpening, setPanelOpening] = useState<StudioActivityPanelOpening>({ isOpen: false });
  const downloadsAndInstallsInProgressCountBefore = useRef(0);
  useEffect(() => {
    if (downloadsAndInstallsInProgressCountBefore.current === 0 && downloadsAndInstallsInProgressCount > 0) setPanelOpening({ isOpen: true, openedBy: "work_starting" });
    downloadsAndInstallsInProgressCountBefore.current = downloadsAndInstallsInProgressCount;
  }, [downloadsAndInstallsInProgressCount]);
  return [panelOpening, (isOpen) => setPanelOpening(isOpen ? { isOpen: true, openedBy: "the_person" } : { isOpen: false })];
}

/** The studio's Activity: a status bar phrase naming the project being prepared or what downloads or installs now, opening a panel of each under way with its progress and each install ended since the window opened; it opens by itself when a download or install starts. */
function StudioActivityPanelButton({ status }: { status: TatolabStatus }) {
  const [activityLog, clearTheEndedActivities] = useStudioActivityLog(status);
  const [panelOpening, setThePanelOpen] = useStudioActivityPanelOpening(activityLog.in_progress.filter(opensTheActivityPanelAsItStarts).length);
  const words = studioActivityButtonWordsOf(activityLog);
  if (words === null) return null;
  return (
    <StatusBarPanelButton
      words={words}
      isBusy={activityLog.in_progress.length > 0}
      isFailing={activityLog.in_progress.length === 0 && activityLog.ended.some((activity) => activity.kind === "failed")}
      panelTitle="Activity"
      isOpen={panelOpening.isOpen}
      onOpenChange={setThePanelOpen}
      takesFocusOnOpen={!panelOpening.isOpen || panelOpening.openedBy === "the_person"}
      panelActions={
        activityLog.ended.length > 0 && (
          <ActionButton appearance="quiet" size="small" onPressed={clearTheEndedActivities} data-studio-activity-clear="">
            Clear finished
          </ActionButton>
        )
      }
      data-studio-status-bar-activity=""
    >
      <div className="flex flex-col divide-y divide-line" data-studio-activity-panel="">
        {activityLog.in_progress.map((activity) => (
          <StudioActivityProgressMeter key={activity.activity_id} activity={activity} />
        ))}
        {activityLog.ended.map((activity, endedIndex) => (
          <StudioActivityProgressMeter key={`ended-${activityLog.ended.length - endedIndex}`} activity={activity} />
        ))}
      </div>
    </StatusBarPanelButton>
  );
}

/** The studio's warnings: an amber triangle at the foot's left while any holds, opening a panel that says each one. */
function StudioWarningsPanelButton({ status }: { status: TatolabStatus }) {
  const [isOpen, setIsOpen] = useState(false);
  const [remedyRefusal, setRemedyRefusal] = useState<string | null>(null);
  const carryOutTheRemedy = useStudioWarningRemedy(setRemedyRefusal);
  if (status.studio_warnings.length === 0) return null;
  return (
    <StatusBarPanelButton
      words={studioWarningsButtonWordsOf(status.studio_warnings)}
      icon={<TriangleAlert className="size-3.5 text-warn-text" strokeWidth={1.75} aria-hidden />}
      isBusy={false}
      isFailing={false}
      panelTitle="Warnings"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      takesFocusOnOpen
      data-studio-status-bar-warnings=""
    >
      <ul className="flex flex-col divide-y divide-line" data-studio-warnings-panel="">
        {status.studio_warnings.map((studioWarning) => {
          const words = presentStudioWarning(studioWarning);
          const remedy = words.remedy;
          return (
            <li key={studioWarning.kind} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0" data-studio-warning={studioWarning.kind}>
              <span className="text-xs font-medium text-fg">{words.title}</span>
              <span className="text-xs text-fg-2">{words.explanation}</span>
              {remedy !== null && (
                <ActionButton
                  size="small"
                  className="self-start"
                  onPressed={() => {
                    setRemedyRefusal(null);
                    carryOutTheRemedy(remedy.kind);
                  }}
                  data-studio-warning-remedy={remedy.kind}
                >
                  {remedy.words}
                </ActionButton>
              )}
              {remedy !== null && remedyRefusal !== null && (
                <span className="text-xs text-danger-text" role="alert">
                  {remedyRefusal}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </StatusBarPanelButton>
  );
}

/**
 * The runtime's phrase while it refuses this Studio's contract, words only as the foot's other phrases are, opening a panel with the
 * one notice and its remedy. It is its own panel, not a Warnings entry, because it carries the runtime's record and the update action.
 */
function RuntimeOfAnotherAgePanelButton({ words, runtimeOfAnotherAge }: { words: string; runtimeOfAnotherAge: RuntimeOfAnotherAge }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <StatusBarPanelButton
      words={words}
      isBusy={false}
      isFailing={false}
      panelTitle="Runtime"
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      takesFocusOnOpen
      data-studio-status-bar-runtime="of_another_age"
    >
      <RuntimeOfAnotherAgeNotice runtimeOfAnotherAge={runtimeOfAnotherAge} />
    </StatusBarPanelButton>
  );
}

/**
 * The open project's one control for its time: "Hold time" while it carries on, pressed and reading "Time held" while it is held, its
 * tooltip naming what pressing it does and the shortcut; absent while no stream of the project is loaded. Every node keeps running either way.
 */
function ProjectTimeHoldToggle({ platform, timeHold, onPressed }: { platform: TatolabPlatform; timeHold: ProjectTimeHold; onPressed: () => void }) {
  if (timeHold.kind !== "can_hold") return null;
  const words = presentProjectTimeHold(timeHold.held, platform);
  return (
    <WithControlTooltip
      tooltip={`${words.command} · ${words.shortcut_hint}`}
      control={
        <ToggleChip
          words={words.control}
          mark={<Clock className="size-3" strokeWidth={1.75} aria-hidden />}
          isOn={timeHold.held}
          onToggled={onPressed}
          data-studio-status-bar-time-hold={timeHold.held ? "held" : "carries_on"}
        />
      }
    />
  );
}

/** The studio's foot: the warnings that hold, the runtime and where it runs, what downloads or installs, the open project's time and its one control, and the project's last edit and who made it. */
export function StudioStatusBar({
  viewHostServices,
  projectFolder,
  platform,
  timeHold,
  onTimeHoldPressed,
}: {
  viewHostServices: StudioViewHostServices;
  projectFolder: string | null;
  platform: TatolabPlatform;
  timeHold: ProjectTimeHold;
  onTimeHoldPressed: () => void;
}) {
  const status = useTatolabStatus();
  const runtimeDescription = useRuntimeDescriptionReading();
  const projectTransactions = useProjectTransactionsOf(viewHostServices, projectFolder);
  const wallClockNowMs = useWallClockForDisplay(LAST_EDIT_WORDS_REFRESH_MS);
  const words = studioStatusBarWordsOf({
    runtimeState: status.runtime_state,
    runtimeOfAnotherAge: status.runtime_of_another_age,
    runtimeDescription,
    projectTransactions,
    wallClockNowMs,
  });
  return (
    <footer className="flex h-6 shrink-0 items-center gap-4 bg-studio-menu-bar px-3 text-2xs text-fg-3" aria-label="Status" data-studio-status-bar="">
      <StudioWarningsPanelButton status={status} />
      {words.runtime.tone === "of_another_age" ? (
        <RuntimeOfAnotherAgePanelButton words={words.runtime.words} runtimeOfAnotherAge={words.runtime.runtime_of_another_age} />
      ) : (
        <span className={cn(words.runtime.tone === "not_running" && "text-danger-text")} data-studio-status-bar-runtime={words.runtime.tone}>
          {words.runtime.words}
        </span>
      )}
      <StudioActivityPanelButton status={status} />
      <span className="flex-1" />
      <ProjectTimeHoldToggle platform={platform} timeHold={timeHold} onPressed={onTimeHoldPressed} />
      {words.last_edit !== null && <span data-studio-status-bar-last-edit="">{words.last_edit}</span>}
    </footer>
  );
}
