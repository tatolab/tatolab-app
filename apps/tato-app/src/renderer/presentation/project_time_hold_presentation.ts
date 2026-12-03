// The open project's global clock as the window says it: the clock the project's nodes read their time from, paused while the runtime holds
// that time and running while it carries on. Pausing the clock is a fact about time alone: cameras and other live sources keep streaming,
// every node keeps running and every edit applies.

import type { ProjectTimeHeld } from "../../shared/project_as_listed";
import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { shiftedShortcutHint } from "./platform_presentation";

/** The key held with ⌘ and Shift on macOS, Ctrl and Shift on Linux, that pauses the open project's global clock and resumes it. */
export const PROJECT_TIME_HOLD_KEY = "f";

/** Why the open project's global clock can be neither paused nor resumed while none of its streams is loaded. */
export const NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON = "No stream of the project is loaded yet";

/** The open project's time as the window can hold it: held, partly held or not, or why it can be neither held nor released now. */
export type ProjectTimeHold = { kind: "can_hold"; held: ProjectTimeHeld } | { kind: "cannot_hold"; because: string };

/** The time of a project whose `time_held` the runtime lists as `ProjectAsListed` says: as listed once a stream of it is loaded, else why it cannot be held. */
export function projectTimeHoldOf(timeHeld: ProjectTimeHeld | null): ProjectTimeHold {
  return timeHeld === null ? { kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON } : { kind: "can_hold", held: timeHeld };
}

/** Whether pausing is what the clock's button does, as it is unless every loaded stream's time is held already, when it resumes instead. */
export function pressingTheControlHoldsTheTime(held: ProjectTimeHeld): boolean {
  return held !== "held";
}

/** What the window says of the open project's global clock, in its dialog and the status bar's button. */
export interface GlobalClockWords {
  /** The status bar button's words: "Global clock", with whether it is paused. */
  status_bar: "Global clock" | "Global clock · paused" | "Global clock · paused on some streams";
  /** What the dialog says under its clock face, or why the clock can't be paused while no stream of the project is loaded. */
  state: "Running" | "Paused" | "Paused on some streams" | "No stream is running yet";
  /** Whether the dialog draws its clock face still: while the time of every loaded stream is held. */
  shows_still: boolean;
  /** The dialog's button: "Pause clock", or "Resume clock" while the clock is paused; "Pause clock", dim, while it can be neither. */
  action: "Pause clock" | "Resume clock";
  /** The key cap of the shortcut that runs `action`, as "⇧⌘F" or "Ctrl Shift F". */
  shortcut_hint: string;
}

const GLOBAL_CLOCK_STATUS_BAR_WORDS: Readonly<Record<ProjectTimeHeld, GlobalClockWords["status_bar"]>> = {
  held: "Global clock · paused",
  partly_held: "Global clock · paused on some streams",
  not_held: "Global clock",
};
const GLOBAL_CLOCK_STATE_WORDS: Readonly<Record<ProjectTimeHeld, GlobalClockWords["state"]>> = { held: "Paused", partly_held: "Paused on some streams", not_held: "Running" };

/** The words for the open project's global clock as `timeHold` says on `platform`; a clock paused on some streams is offered to be paused on every one. */
export function presentGlobalClock(timeHold: ProjectTimeHold, platform: TatolabPlatform): GlobalClockWords {
  const shortcutHint = shiftedShortcutHint(platform, PROJECT_TIME_HOLD_KEY.toUpperCase());
  if (timeHold.kind === "cannot_hold") return { status_bar: "Global clock", state: "No stream is running yet", shows_still: false, action: "Pause clock", shortcut_hint: shortcutHint };
  const { held } = timeHold;
  return {
    status_bar: GLOBAL_CLOCK_STATUS_BAR_WORDS[held],
    state: GLOBAL_CLOCK_STATE_WORDS[held],
    shows_still: held === "held",
    action: pressingTheControlHoldsTheTime(held) ? "Pause clock" : "Resume clock",
    shortcut_hint: shortcutHint,
  };
}

/** What the window says when pausing the global clock, or resuming it, was refused, before the refusal's own words. */
export function globalClockRefusalTitle(askedToHold: boolean): "The clock wasn't paused" | "The clock wasn't resumed" {
  return askedToHold ? "The clock wasn't paused" : "The clock wasn't resumed";
}

/** What the global clock dialog says of the clock: what it is, what pausing it does and doesn't do, and that it is still experimental. */
export const GLOBAL_CLOCK_EXPLANATION: readonly string[] = [
  "The global clock is the time your nodes run on. Pausing it holds that time still, so animations, timers and anything else that moves with time stop where they are.",
  "Cameras and other live sources keep streaming, and your edits still show straight away.",
  "Still experimental, so it may not always work.",
];
