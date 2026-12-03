// Whether the open project's time is held, as its one control in the status bar and its Stream menu
// entry say it. Held time is a fact about the project's clock: every node keeps running and every edit
// applies, so nothing here reads as the project being stopped.

import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { shiftedShortcutHint } from "./platform_presentation";

/** The key held with ⌘ and Shift on macOS, Ctrl and Shift on Linux, that holds the open project's time and releases it. */
export const PROJECT_TIME_HOLD_KEY = "h";

/** Why the open project's time can be neither held nor released while none of its streams is loaded. */
export const NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON = "No stream of the project is loaded yet";

/** The open project's time as the window can hold it: held or not, or why it can be neither now. */
export type ProjectTimeHold = { kind: "can_hold"; held: boolean } | { kind: "cannot_hold"; because: string };

/** The time of a project whose `time_held` the runtime lists as `ProjectAsListed` says: held or not once a stream of it is loaded, else why it cannot be held. */
export function projectTimeHoldOf(timeHeld: boolean | null): ProjectTimeHold {
  return timeHeld === null ? { kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON } : { kind: "can_hold", held: timeHeld };
}

/** What the window says of the open project's time and what holding or releasing it is called. */
export interface ProjectTimeHoldWords {
  /** The status bar control's words: what is true of the time now, "Time held" while it is held. */
  control: "Hold time" | "Time held";
  /** The command that changes it, as the Stream menu and the control's tooltip name it. */
  command: "Hold time" | "Release time";
  /** The key cap of the shortcut that runs `command`, as "⇧⌘H" or "Ctrl Shift H". */
  shortcut_hint: string;
  /** The control's tooltip: `command` and its shortcut, as "Release time · ⇧⌘H". */
  tooltip: string;
}

/** The words for a project's time `held` or not on `platform`. */
export function presentProjectTimeHold(held: boolean, platform: TatolabPlatform): ProjectTimeHoldWords {
  const command = held ? "Release time" : "Hold time";
  const shortcutHint = shiftedShortcutHint(platform, PROJECT_TIME_HOLD_KEY.toUpperCase());
  return { control: held ? "Time held" : "Hold time", command, shortcut_hint: shortcutHint, tooltip: `${command} · ${shortcutHint}` };
}
