// A performance recording as the Performance view words it: how long, how large, when, and how it ended.

import type { ListRecordingsToolResult, PackageOfARecording, SavedRecordingOnTheWire, WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import { byteLengthInWords } from "../shared/byte_length_words";
import { calendarDaysBefore } from "../shared/calendar_days";

type WhyARecordingEnded = NonNullable<SavedRecordingOnTheWire["ended"]>["because"];

/** Whether `recording` is under way: it has not ended. */
export function isUnderWay(recording: SavedRecordingOnTheWire): boolean {
  return (recording.ended ?? null) === null;
}

/** How long `recording` recorded for, so far for one under way, or `null` where the runtime does not say. */
export function recordedForMsOf(recording: SavedRecordingOnTheWire): number | null {
  const recordedForMs = (recording.ended ?? recording.so_far)?.recorded_for_ms;
  return recordedForMs === undefined ? null : Number(recordedForMs);
}

/** How many events `recording` lost, so far for one under way, or `null` where the runtime does not say. */
export function eventsLostOf(recording: SavedRecordingOnTheWire): number | null {
  const eventsLost = (recording.ended ?? recording.so_far)?.events?.lost;
  return eventsLost === undefined ? null : Number(eventsLost);
}

/** `count` events lost, as "0 events lost" or "1,204 events lost". */
export function eventsLostWords(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "event" : "events"} lost`;
}

type RangeOfTheCard = NonNullable<NonNullable<SavedRecordingOnTheWire["ended"]>["graphics_card"]>["clock_mhz"];

/** A figure of the graphics card during a recording in its `unit`, as "1,695 to 1,905 MHz"; `null` where the runtime does not say. */
export function rangeOfTheCardWords(range: RangeOfTheCard, unit: string): string | null {
  if (range === undefined || range === null) return null;
  const [lowest, highest] = [range.lowest, range.highest].map((reading) => Number(reading).toLocaleString("en-US"));
  return `${lowest === highest ? lowest : `${lowest} to ${highest}`} ${unit}`;
}

/** The clock and temperature the graphics card was at during `recording`, as "card at 1,695 to 1,905 MHz, 64 to 71 °C"; `null` where the runtime does not say. */
export function graphicsCardWords(recording: SavedRecordingOnTheWire): string | null {
  const { clock_mhz: clock, temperature_celsius: temperature } = recording.ended?.graphics_card ?? {};
  const figures = [rangeOfTheCardWords(clock, "MHz"), rangeOfTheCardWords(temperature, "°C")].filter((words) => words !== null);
  return figures.length === 0 ? null : `card at ${figures.join(", ")}`;
}

/** What `recording` does not tell of the cores its threads were on; `null` where it tells all, or an earlier version made it. */
export function coresNotSeenWords(recording: SavedRecordingOnTheWire): string | null {
  const seen = recording.ended?.threads_on_cores;
  if (seen === "at_each_switch_of_some") return "processor cores not shown for some threads: this system refused them";
  return seen === "as_each_run_began_and_ended" ? "no processor core rows: this system tells only the core each run began and ended on" : null;
}

/** Says what `recording` counts of what the graphics card does; `null` for one that counts none of it. */
export function countsGraphicsWorkWords(recording: SavedRecordingOnTheWire): string | null {
  if (recording.counts_graphics_work !== true) return null;
  return ["card's work counted", recording.counts_each_mesh === true ? "mesh by mesh" : null, recording.counts_shader_numbers === true ? "with its shaders' numbers" : null].filter((words) => words !== null).join(" ");
}

/** Whether `counts` asks for anything to be counted. */
export function countsAnything({ counts_graphics_work, counts_each_mesh, counts_shader_numbers }: WhatARecordingCounts): boolean {
  return counts_graphics_work === true || counts_each_mesh === true || counts_shader_numbers === true;
}

/** The notice when `recording` does not count all that `asked` has it count; `null` for one that does. */
export function countsLessThanAskedWords(asked: WhatARecordingCounts, recording: SavedRecordingOnTheWire): { lead: string; words: string } | null {
  if (!countsAnything(asked)) return null;
  if (recording.counts_graphics_work !== true) return { lead: "It records without counting the card's work:", words: "the card can't count it, or no project has started on the card yet." };
  if (asked.counts_shader_numbers === true && recording.counts_shader_numbers !== true) return { lead: "It records without its shaders' numbers:", words: "the card's pixel shaders can't write them down." };
  return null;
}

/** An installed package as a recording was made with it, as "0.9.2, commit 1a2b3c4 with changes, from /home/sam/nodes". */
export function packageWords({ version, commit, changed_since_its_commit: isChanged, folder }: PackageOfARecording): string {
  return [version, commit == null ? null : `commit ${commit.slice(0, 7)}${isChanged === true ? " with changes" : ""}`, folder == null ? null : `from ${folder}`].filter((words) => words !== null).join(", ");
}

/** The time a recording under way has run, as "0:07" or "12:40". */
export function elapsedWords(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A length of time in the table's words, as "0.4 s", "10 s", "1 min 20 s" or "5 min". */
export function lengthWords(milliseconds: number): string {
  if (milliseconds < 950) return `${(Math.max(0, milliseconds) / 1000).toFixed(1)} s`;
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = `${Math.floor(seconds / 60)} min`;
  return seconds % 60 === 0 ? minutes : `${minutes} ${seconds % 60} s`;
}

/** When a recording began, as "Today, 15:31", "Yesterday, 9:02" or "Dec 28, 15:31", the time as this computer writes it, `to_the_second` where two of one minute are to be told apart. */
export function whenItBeganWords(beganAtMs: number, nowMs: number, precision: "to_the_minute" | "to_the_second" = "to_the_minute"): string {
  const began = new Date(beganAtMs);
  const time = began.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", ...(precision === "to_the_second" ? { second: "2-digit" } : {}) });
  const daysAgo = calendarDaysBefore(beganAtMs, nowMs);
  if (daysAgo <= 0) return `Today, ${time}`;
  if (daysAgo === 1) return `Yesterday, ${time}`;
  const isThisYear = began.getFullYear() === new Date(nowMs).getFullYear();
  return `${began.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(isThisYear ? {} : { year: "numeric" }) })}, ${time}`;
}

const HOW_A_RECORDING_THAT_WAS_NOT_STOPPED_ENDED: Record<Exclude<WhyARecordingEnded, "stopped">, string> = {
  reached_its_limit: "stopped at its limit",
  disk_nearly_full: "stopped, disk nearly full",
  runtime_shut_down: "stopped as the runtime shut down",
  interrupted: "cut short",
  other: "ended by itself",
};

/** What a recording's row says after its name: that it is under way, how it ended when nobody stopped it, the events it lost, and that it counts the graphics card's work; nothing for one that was stopped, lost none and does not. */
export function whatElseTheRowSays(recording: SavedRecordingOnTheWire): string {
  const because = recording.ended?.because;
  const howItEnded = because === undefined ? "recording" : because === "stopped" ? null : HOW_A_RECORDING_THAT_WAS_NOT_STOPPED_ENDED[because];
  const eventsLost = eventsLostOf(recording);
  return [howItEnded, eventsLost === null || eventsLost === 0 ? null : eventsLostWords(eventsLost), countsGraphicsWorkWords(recording)].filter((words) => words !== null).join(", ");
}

const WHY_A_RECORDING_ENDED_BY_ITSELF: Record<Exclude<WhyARecordingEnded, "stopped">, string> = {
  reached_its_limit: ", the longest a recording lasts",
  disk_nearly_full: ", because the disk is nearly full",
  runtime_shut_down: ", because the runtime shut down",
  interrupted: ", because the runtime ended unexpectedly",
  other: " by itself",
};

/** The notice over the list when a recording ended while it was watched and nobody stopped it: what ended it, and what it is saved as; `null` for one that was stopped. */
export function howARecordingEndedByItselfWords(recording: SavedRecordingOnTheWire): { lead: string; words: string } | null {
  const because = recording.ended?.because;
  if (because === undefined || because === "stopped") return null;
  const recordedForMs = recordedForMsOf(recording);
  const at = recordedForMs === null ? "" : ` at ${lengthWords(recordedForMs)}`;
  return { lead: `Recording stopped${at}${WHY_A_RECORDING_ENDED_BY_ITSELF[because]}.`, words: `It is saved as “${recording.name}”, ${byteLengthInWords(Number(recording.bytes))}.` };
}

/** What the list ends with: how many recordings there are, and the room they take of what they may. */
export function roomTheRecordingsTakeWords({ recordings, limits }: ListRecordingsToolResult): string {
  const bytesInAll = recordings.reduce((bytes, recording) => bytes + Number(recording.bytes), 0);
  const count = `${recordings.length} ${recordings.length === 1 ? "recording" : "recordings"}`;
  return `${count}, ${byteLengthInWords(bytesInAll)} of ${byteLengthInWords(Number(limits.most_bytes_in_all))}.`;
}

/** What happens to the recordings past the room they may take, and where they are. */
export function whatBecomesOfTheRecordingsWords({ limits }: ListRecordingsToolResult): string {
  return `Past ${byteLengthInWords(Number(limits.most_bytes_in_all))} the oldest ones not kept are deleted. Stored on this computer, outside your projects.`;
}

const upToTwoDecimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** What `recording` is of and was made on, by what each is; `null` for one the runtime does not say. */
export function whatItWasMadeOf({ project_name, comp_name, beat, runtime_version, graphics_device, ended }: SavedRecordingOnTheWire): Record<string, string | null> {
  return {
    Project: project_name,
    Comp: comp_name,
    Beat: beat == null ? null : `${upToTwoDecimals.format(beat.frames / beat.per_seconds)} ticks a second`,
    Runtime: runtime_version,
    "Graphics card": graphics_device?.name ?? null,
    Driver: graphics_device?.driver ?? null,
    "Card clock": rangeOfTheCardWords(ended?.graphics_card?.clock_mhz, "MHz"),
    Temperature: rangeOfTheCardWords(ended?.graphics_card?.temperature_celsius, "°C"),
  };
}
