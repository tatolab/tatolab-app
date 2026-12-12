import type { ConfirmationQuestion } from "@tatolab/tato-app-view-sdk/design_system/confirmation_dialog";
import type { TatolabAppUpdateAnnouncement, TatolabAppUpdateState } from "../../shared/tatolab_backend_contract";

/** Which backend command an updates control runs: check for a newer version, or take the one found or staged. */
export type TatolabAppUpdateCommand = "check_for_updates" | "take_the_newer_version";

/** An updates control's label, the command it runs, and whether it can be chosen now. */
export interface TatolabAppUpdateAction {
  label: string;
  command: TatolabAppUpdateCommand;
  isEnabled: boolean;
}

/**
 * How Settings' Updates row reads: its description, its button (`null` for none), the label of the check offered beside it while a
 * version is found or staged (`null` otherwise), and a failure line (`null` for none).
 */
export interface TatolabAppUpdatePresentation {
  description: string;
  action: TatolabAppUpdateAction | null;
  checkAgainLabel: string | null;
  failure: string | null;
}

/** What the Updates row says while nothing is under way. */
export const APP_UPDATE_SCHEDULE_EXPLANATION = "Tato Studio checks for a newer version at launch and once a day, and downloads it in the background.";

const CHECK_FOR_UPDATES_LABEL = "Check for Updates…";

/** The updates control for `appUpdate`, as the menus and Settings both offer it; `null` in an app that cannot update itself. */
export function presentTatolabAppUpdateAction(appUpdate: TatolabAppUpdateState): TatolabAppUpdateAction | null {
  switch (appUpdate.kind) {
    case "not_offered":
      return null;
    case "not_checked":
    case "up_to_date":
    case "failed":
      return { label: CHECK_FOR_UPDATES_LABEL, command: "check_for_updates", isEnabled: true };
    case "checking":
      return { label: "Checking for Updates…", command: "check_for_updates", isEnabled: false };
    case "available":
      return { label: "Download Update", command: "take_the_newer_version", isEnabled: true };
    case "downloading":
      return { label: `Downloading Update… ${appUpdate.percent}%`, command: "take_the_newer_version", isEnabled: false };
    case "ready_to_restart":
      return { label: "Restart to Update", command: "take_the_newer_version", isEnabled: true };
    case "installing":
      return { label: "Restart to Update", command: "take_the_newer_version", isEnabled: false };
  }
}

/** The Updates row for `appUpdate`; a failure is shown in the updater's own words. */
export function presentTatolabAppUpdate(appUpdate: TatolabAppUpdateState): TatolabAppUpdatePresentation {
  const checkAgainLabel = appUpdate.kind === "available" || appUpdate.kind === "ready_to_restart" ? "Check Again" : null;
  return { ...describeTatolabAppUpdate(appUpdate), checkAgainLabel };
}

function describeTatolabAppUpdate(appUpdate: TatolabAppUpdateState): Omit<TatolabAppUpdatePresentation, "checkAgainLabel"> {
  const action = presentTatolabAppUpdateAction(appUpdate);
  switch (appUpdate.kind) {
    case "not_offered":
      return { description: appUpdate.reason, action, failure: null };
    case "not_checked":
      return { description: APP_UPDATE_SCHEDULE_EXPLANATION, action, failure: null };
    case "checking":
      return { description: "Checking for a newer Tato Studio…", action, failure: null };
    case "up_to_date":
      return { description: "Tato Studio is up to date.", action, failure: null };
    case "available":
      return {
        description:
          appUpdate.delivery === "install_and_relaunch"
            ? `Tato Studio ${appUpdate.version} is available.`
            : `Tato Studio ${appUpdate.version} is available. Download Update downloads its .deb in your browser, for your package manager to install.`,
        action,
        failure: lastCheckFailure(appUpdate.last_check_refusal),
      };
    case "downloading":
      return { description: `Downloading Tato Studio ${appUpdate.version}… ${appUpdate.percent}%`, action, failure: null };
    case "ready_to_restart":
      return { description: `Tato Studio ${appUpdate.version} is ready. Restart to Update installs it.`, action, failure: lastCheckFailure(appUpdate.last_check_refusal) };
    case "installing":
      return { description: `Installing Tato Studio ${appUpdate.version}. Tato Studio reopens when it's done.`, action, failure: null };
    case "failed":
      return { description: APP_UPDATE_SCHEDULE_EXPLANATION, action, failure: `Couldn't update Tato Studio: ${appUpdate.refusal}` };
  }
}

/** The failure line of a check that failed while a version was found or staged, which stays offered. */
function lastCheckFailure(lastCheckRefusal: string | undefined): string | null {
  return lastCheckRefusal === undefined ? null : `Couldn't check for a newer Tato Studio: ${lastCheckRefusal}`;
}

/**
 * The menus' updates entry, right after About Tato Studio: Settings' control, its restart naming the version it installs, and its
 * download without a percent, since macOS's menu bar is rebuilt whenever an entry changes; `null` in an app that cannot update itself.
 */
export function presentTatolabAppUpdateMenuEntry(appUpdate: TatolabAppUpdateState): TatolabAppUpdateAction | null {
  const action = presentTatolabAppUpdateAction(appUpdate);
  if (action === null) return null;
  if (appUpdate.kind === "ready_to_restart") return { ...action, label: `Restart to Update to ${appUpdate.version}` };
  if (appUpdate.kind === "downloading") return { ...action, label: "Downloading Update…" };
  return action;
}

/** The update dialog's words for `announcement`: Install Update or Cancel for a staged version, Release Notes or OK for the version the app is now. */
export function presentTatolabAppUpdateAnnouncement(announcement: TatolabAppUpdateAnnouncement): ConfirmationQuestion {
  switch (announcement.kind) {
    case "update_ready":
      return {
        title: `Tato Studio ${announcement.version} is ready to install`,
        explanation: "Installing it restarts Tato Studio, which stops every project it runs until you run it again.",
        confirmWords: "Install Update",
      };
    case "update_landed":
      return {
        title: `Tato Studio is now version ${announcement.version}`,
        explanation: "Each project's dependencies are brought up to date automatically the next time it runs.",
        confirmWords: "Release Notes",
        dismissWords: "OK",
      };
  }
}
