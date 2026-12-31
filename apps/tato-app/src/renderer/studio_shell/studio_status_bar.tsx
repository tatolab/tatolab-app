import { cn } from "cn";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { ProgressMeter } from "@tatolab/tato-app-view-sdk/design_system/progress_meter";
import { StatusBarButton, StatusBarPanelButton } from "@tatolab/tato-app-view-sdk/design_system/status_bar_panel_button";
import { Clock, TriangleAlert } from "lucide-react";
import { useOutputPicturesASecond } from "@tatolab/tato-app-core-views/shared/output_pictures_a_second";
import type { ProjectTransactionsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { RuntimeOfAnotherAge, TatolabStatus } from "../../shared/tatolab_backend_contract";
import {
  EMPTY_STUDIO_ACTIVITY_LOG,
  nextStudioActivityLog,
  opensTheActivityPanelAsItStarts,
  studioActivityButtonWordsOf,
  studioActivityLogWithTheEndedCleared,
  studioActivityPanelEmptyWordsOf,
  type BackgroundWorkOfANode,
  type StudioActivity,
  type StudioActivityLog,
} from "../presentation/studio_activity_presentation";
import { picturesASecondWordsOf, studioStatusBarWordsOf } from "../presentation/studio_status_bar_presentation";
import { presentStudioWarning, studioWarningsButtonWordsOf } from "../presentation/studio_warnings_presentation";
import { RuntimeOfAnotherAgeNotice } from "../setup_and_settings/runtime_of_another_age_notice";
import { useRuntimeDescriptionReading, useTatolabStatus } from "../setup_and_settings/tatolab_window_context";
import type { StudioViewHostServices } from "../view_host/studio_view_contract";
import { useStudioWarningRemedy } from "./studio_warning_remedy";
import { useModuleUpdateNotices, type ModuleUpdateNotices } from "./module_update_notices";
import { useBackgroundWorkOfTheLoadedComps } from "./background_work_of_the_loaded_comps";
import { ModuleUpdateNoticeOverwriteDialog, ModuleUpdateNoticesInTheActivityPanel } from "./module_update_notices_view";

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

/** The window's activity log, moved on by each status the main process sends and each change of the background work nodes report, with a way to clear its ended activities. */
function useStudioActivityLog(status: TatolabStatus, backgroundWork: readonly BackgroundWorkOfANode[]): [StudioActivityLog, () => void] {
  const [activityLog, setActivityLog] = useState<StudioActivityLog>(EMPTY_STUDIO_ACTIVITY_LOG);
  useEffect(() => {
    setActivityLog((previousLog) =>
      nextStudioActivityLog(previousLog, {
        listedComps: status.projects,
        projectVenvSyncsUnderWay: status.project_venv_syncs_under_way,
        projectVenvSyncsJustEnded: status.project_venv_syncs_just_ended,
        projectActionFailures: status.project_action_failures,
        backgroundWork,
        appUpdate: status.app_update,
      }),
    );
  }, [status.projects, status.project_venv_syncs_under_way, status.project_venv_syncs_just_ended, status.project_action_failures, backgroundWork, status.app_update]);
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

/**
 * The studio's Activity: a status bar phrase naming the project being prepared, what downloads or installs or what a node does in the background now, else that a Marketplace import of the open
 * project has a newer release, opening a panel of each under way with its progress, each install and piece of background work that has ended, and each such import; it opens
 * by itself when a download or install starts.
 */
function StudioActivityPanelButton({ status, viewHostServices, moduleUpdateNotices }: { status: TatolabStatus; viewHostServices: StudioViewHostServices; moduleUpdateNotices: ModuleUpdateNotices }) {
  const backgroundWork = useBackgroundWorkOfTheLoadedComps(viewHostServices, status.projects);
  const [activityLog, clearTheEndedActivities] = useStudioActivityLog(status, backgroundWork);
  const [panelOpening, setThePanelOpen] = useStudioActivityPanelOpening(activityLog.in_progress.filter(opensTheActivityPanelAsItStarts).length);
  const words = studioActivityButtonWordsOf(activityLog, moduleUpdateNotices.notices);
  const emptyWords = studioActivityPanelEmptyWordsOf(activityLog, moduleUpdateNotices.notices, moduleUpdateNotices.checkRefusal);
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
        {emptyWords !== null && (
          <p className="py-1.5 text-xs text-fg-3" data-studio-activity-empty="">
            {emptyWords}
          </p>
        )}
        <ModuleUpdateNoticesInTheActivityPanel moduleUpdateNotices={moduleUpdateNotices} />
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

/** How many pictures a second the project in `projectFolder` puts out, of the output it names where there are several; nothing while none are measured. */
function PicturesASecond({ viewHostServices, listedComps, projectFolder }: { viewHostServices: StudioViewHostServices; listedComps: TatolabStatus["projects"]; projectFolder: string | null }) {
  const listed = useMemo(() => (listedComps === null ? null : ({ kind: "listed", comps: listedComps } as const)), [listedComps]);
  const shown = useOutputPicturesASecond(viewHostServices, listed, projectFolder);
  if (shown === null) return null;
  return (
    <span className="tabular-nums" title="Pictures finished in the last second" data-studio-status-bar-pictures-a-second="">
      {picturesASecondWordsOf(shown)}
    </span>
  );
}

/** The studio's foot: the warnings that hold, the runtime and where it runs, what downloads or installs, the pictures a second the open project puts out, its global clock, and the project's last edit and who made it. */
export function StudioStatusBar({
  viewHostServices,
  projectFolder,
  globalClock,
}: {
  viewHostServices: StudioViewHostServices;
  projectFolder: string | null;
  /** The status bar's Global clock: its words and what pressing it does; `null` while no project is open. */
  globalClock: { words: string; onPressed: () => void } | null;
}) {
  const status = useTatolabStatus();
  const runtimeDescription = useRuntimeDescriptionReading();
  const projectTransactions = useProjectTransactionsOf(viewHostServices, projectFolder);
  const wallClockNowMs = useWallClockForDisplay(LAST_EDIT_WORDS_REFRESH_MS);
  const moduleUpdateNotices = useModuleUpdateNotices(projectFolder, projectTransactions);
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
      <StudioActivityPanelButton status={status} viewHostServices={viewHostServices} moduleUpdateNotices={moduleUpdateNotices} />
      <ModuleUpdateNoticeOverwriteDialog moduleUpdateNotices={moduleUpdateNotices} />
      <PicturesASecond viewHostServices={viewHostServices} listedComps={status.projects} projectFolder={projectFolder} />
      {globalClock !== null && (
        <StatusBarButton words={globalClock.words} icon={<Clock className="size-3" strokeWidth={1.75} aria-hidden />} onPressed={globalClock.onPressed} data-studio-status-bar-global-clock="" />
      )}
      <span className="flex-1" />
      {words.last_edit !== null && <span data-studio-status-bar-last-edit="">{words.last_edit}</span>}
    </footer>
  );
}
