// Whether the open project's time is held, as its one control in the status bar and its Stream menu
// entry say it. Held time is a fact about the project's clock: every node keeps running and every edit
// applies, so nothing here reads as the project being stopped.

import type { ProjectTimeHeld } from "../../shared/project_as_listed";
import type { TatolabPlatform } from "../../shared/tatolab_backend_contract";
import { shiftedShortcutHint } from "./platform_presentation";

/** The key held with ⌘ and Shift on macOS, Ctrl and Shift on Linux, that holds the open project's time and releases it. */
export const PROJECT_TIME_HOLD_KEY = "h";

/** Why the open project's time can be neither held nor released while none of its streams is loaded. */
export const NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON = "No stream of the project is loaded yet";

/** The open project's time as the window can hold it: held, partly held or not, or why it can be neither held nor released now. */
export type ProjectTimeHold = { kind: "can_hold"; held: ProjectTimeHeld } | { kind: "cannot_hold"; because: string };

/** The time of a project whose `time_held` the runtime lists as `ProjectAsListed` says: as listed once a stream of it is loaded, else why it cannot be held. */
export function projectTimeHoldOf(timeHeld: ProjectTimeHeld | null): ProjectTimeHold {
  return timeHeld === null ? { kind: "cannot_hold", because: NO_STREAM_LOADED_TO_HOLD_THE_TIME_OF_REASON } : { kind: "can_hold", held: timeHeld };
}

/** Whether pressing the control holds the time, as it does unless every loaded stream's time is held already, or releases it. */
export function pressingTheControlHoldsTheTime(held: ProjectTimeHeld): boolean {
  return held !== "held";
}

/** What the window says of the open project's time and what holding or releasing it is called. */
export interface ProjectTimeHoldWords {
  /** The status bar control's words: what is true of the time now, "Time held" while it is held, and while some streams' time is held, which of them. */
  control: "Hold time" | "Time held" | "Time held on some streams";
  /** Whether the control shows pressed: only while the time of every loaded stream is held. */
  is_pressed: boolean;
  /** The command that changes it, as the Stream menu and the control's tooltip name it. */
  command: "Hold time" | "Release time";
  /** The key cap of the shortcut that runs `command`, as "⇧⌘H" or "Ctrl Shift H". */
  shortcut_hint: string;
  /** The control's tooltip: `command` and its shortcut, as "Release time · ⇧⌘H". */
  tooltip: string;
}

const PROJECT_TIME_HOLD_CONTROL_WORDS: Readonly<Record<ProjectTimeHeld, ProjectTimeHoldWords["control"]>> = { held: "Time held", partly_held: "Time held on some streams", not_held: "Hold time" };

/** The words for a project's time held as `held` says on `platform`; a partly held time is offered to be held on every stream. */
export function presentProjectTimeHold(held: ProjectTimeHeld, platform: TatolabPlatform): ProjectTimeHoldWords {
  const command = pressingTheControlHoldsTheTime(held) ? "Hold time" : "Release time";
  const shortcutHint = shiftedShortcutHint(platform, PROJECT_TIME_HOLD_KEY.toUpperCase());
  return { control: PROJECT_TIME_HOLD_CONTROL_WORDS[held], is_pressed: held === "held", command, shortcut_hint: shortcutHint, tooltip: `${command} · ${shortcutHint}` };
}
