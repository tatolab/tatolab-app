// A notification each time a project fails while the app runs, while the person keeps the switch on.
// A project fails when its listing says `failed` and the last listing before it did not; the first
// listing after launch only sets where the app starts from. A notification is read at a glance, so it
// says what happened in plain sentences; the runtime's own reason is on the project's page, which
// clicking it opens.

import type { ListedComp, ProjectFailureNotificationsState, TatolabStatus } from "../shared/tatolab_backend_contract.js";
import type { Result } from "./result.js";
import { HeldRememberedSetting, type RememberedSettingFile } from "./remembered_setting_file.js";
import type { SystemNotifications } from "./system_notifications.js";
import type { TatolabAppLog } from "./tatolab_app_log.js";
import { isInTheFolderOfProjectsBeforeAChange } from "./projects_before_a_change_shown.js";

/** The state the runtime lists a project in once it has failed. */
const FAILED_PROJECT_STATE = "failed";

/** A failed project's notification title. */
export const PROJECT_FAILURE_NOTIFICATION_TITLE = "A project couldn't start";

/** What tells `listedComp` from every other listed: its project with it, as two copies of a project hold the same comps. */
function keyOfTheListedComp(listedComp: ListedComp): string {
  return JSON.stringify([listedComp.project_id, listedComp.comp]);
}

/** What a failed project's notification says under its title, naming the project by its display name. */
export function projectFailureNotificationBody(compDisplayName: string): string {
  return `The project named “${compDisplayName}” couldn't be started. An error occurred while launching it. Click to see why.`;
}

/** The switch, the desktop's notifications, and the failed projects the last listing held. */
export class ProjectFailureNotifications {
  /** The failed projects' ids; `null` until the first listing after launch. */
  private failedProjectsInTheLastListing: ReadonlySet<string> | null = null;

  private constructor(
    private readonly notifyWhenACompFails: HeldRememberedSetting<boolean>,
    private readonly systemNotifications: SystemNotifications,
    private readonly showTheCompsPage: (failedProject: ListedComp) => void,
    private readonly tatolabAppLog: TatolabAppLog,
  ) {}

  /** The notifications as remembered in `rememberedSwitch`, shown through `systemNotifications`; clicking one calls `showTheCompsPage` with its project as listed. */
  static async load(
    rememberedSwitch: RememberedSettingFile<boolean>,
    systemNotifications: SystemNotifications,
    showTheCompsPage: (failedProject: ListedComp) => void,
    tatolabAppLog: TatolabAppLog,
  ): Promise<ProjectFailureNotifications> {
    return new ProjectFailureNotifications(await HeldRememberedSetting.load(rememberedSwitch), systemNotifications, showTheCompsPage, tatolabAppLog);
  }

  /** The switch and whether this desktop shows notifications, as the status carries them. */
  stateNow(): ProjectFailureNotificationsState {
    return { enabled: this.notifyWhenACompFails.valueNow(), shown_by_this_desktop: this.systemNotifications.shownByThisDesktop() };
  }

  /** Turn the notifications on or off and remember it; refused when it could not be remembered, though it holds until the app quits. */
  setNotifyWhenACompFails(notifyWhenACompFails: boolean): Promise<Result<void, string>> {
    return this.notifyWhenACompFails.setAndRemember(notifyWhenACompFails);
  }

  /** Notify each project of the person's that `status` lists as newly failed, when the switch is on; a status listing no projects changes nothing. */
  noticeStatus(status: TatolabStatus): void {
    if (status.projects === null) return;
    const failedProjects = status.projects.filter((listedComp) => listedComp.state === FAILED_PROJECT_STATE && !isInTheFolderOfProjectsBeforeAChange(listedComp.location?.project_directory ?? ""));
    const failedProjectsBefore = this.failedProjectsInTheLastListing;
    this.failedProjectsInTheLastListing = new Set(failedProjects.map(keyOfTheListedComp));
    if (failedProjectsBefore === null || !this.notifyWhenACompFails.valueNow()) return;
    for (const newlyFailedProject of failedProjects.filter((failedProject) => !failedProjectsBefore.has(keyOfTheListedComp(failedProject)))) {
      this.tatolabAppLog.info("a project failed; notifying", { comp: newlyFailedProject.comp });
      this.systemNotifications.showNotification(PROJECT_FAILURE_NOTIFICATION_TITLE, projectFailureNotificationBody(newlyFailedProject.display_name), () =>
        this.showTheCompsPage(newlyFailedProject),
      );
    }
  }
}
