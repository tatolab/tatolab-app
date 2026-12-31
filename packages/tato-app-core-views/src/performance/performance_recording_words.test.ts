import type { SavedRecordingOnTheWire } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { coresNotSeenWords, elapsedWords, graphicsCardWords, howARecordingEndedByItselfWords, isUnderWay, lengthWords, roomTheRecordingsTakeWords, whatBecomesOfTheRecordingsWords, whatElseTheRowSays, whenItBeganWords } from "./performance_recording_words";

const RECORDING: SavedRecordingOnTheWire = {
  recording_id: "r1",
  name: "Virtual set, 16:10",
  is_kept: false,
  project_id: "virtual-set",
  project_name: "Virtual set",
  comp_name: "Virtual set",
  runtime_version: "0.45.0",
  began_at_unix_ms: 1_000,
  path: "/recordings/r1.pftrace",
  bytes: 565_000_000n,
};

test("a length reads in seconds, then in minutes, and a running one as a clock", () => {
  expect([400, 960, 10_000, 59_700, 80_000, 300_000].map(lengthWords)).toEqual(["0.4 s", "1 s", "10 s", "1 min", "1 min 20 s", "5 min"]);
  expect([0, 7_900, 60_000, 760_000].map(elapsedWords)).toEqual(["0:00", "0:07", "1:00", "12:40"]);
});

test("a recording's day is today, yesterday or its date, with the year once it is another", () => {
  const now = new Date(2026, 11, 30, 16, 0).getTime();
  const time = (at: Date) => at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const wordsOf = (at: Date) => whenItBeganWords(at.getTime(), now).replace(time(at), "TIME");
  expect([new Date(2026, 11, 30, 15, 31), new Date(2026, 11, 29, 23, 59)].map(wordsOf)).toEqual(["Today, TIME", "Yesterday, TIME"]);
  expect(wordsOf(new Date(2026, 11, 20, 9, 5))).not.toContain("2026");
  expect(wordsOf(new Date(2025, 11, 20, 9, 5))).toContain("2025");
});

test("a row says what is not as expected: under way, ended by itself, or events lost", () => {
  expect(isUnderWay(RECORDING)).toBe(true);
  expect(whatElseTheRowSays({ ...RECORDING, so_far: { recorded_for_ms: 10, events: { recorded: 5n, lost: 0n } } })).toBe("recording");
  expect(whatElseTheRowSays({ ...RECORDING, ended: { recorded_for_ms: 10, events: { recorded: 5, lost: 0 }, because: "stopped" } })).toBe("");
  expect(whatElseTheRowSays({ ...RECORDING, ended: { recorded_for_ms: 10, events: { recorded: 5, lost: 1_204 }, because: "interrupted" } })).toBe("cut short, 1,204 events lost");
});

test("a recording says the clock and temperature its card was at, and only those the card gave", () => {
  const wordsOf = (graphics_card: NonNullable<SavedRecordingOnTheWire["ended"]>["graphics_card"]) => graphicsCardWords({ ...RECORDING, ended: { recorded_for_ms: 10, because: "stopped", graphics_card } });
  expect(wordsOf({ clock_mhz: { lowest: 1_695, highest: 1_905 }, temperature_celsius: { lowest: 64, highest: 71 } })).toBe("card at 1,695 to 1,905 MHz, 64 to 71 °C");
  expect(wordsOf({ temperature_celsius: { lowest: 64, highest: 64 } })).toBe("card at 64 °C");
  expect(wordsOf(undefined)).toBeNull();
  expect(graphicsCardWords(RECORDING)).toBeNull();
});

test("a recording that ended by itself says at what length, why and what it is saved as", () => {
  expect(howARecordingEndedByItselfWords({ ...RECORDING, ended: { recorded_for_ms: 300_000, because: "reached_its_limit" } })).toEqual({
    lead: "Recording stopped at 5 min, the longest a recording lasts.",
    words: "It is saved as “Virtual set, 16:10”, 565 MB.",
  });
  expect(howARecordingEndedByItselfWords({ ...RECORDING, ended: { recorded_for_ms: 9_000, because: "disk_nearly_full" } })?.lead).toBe("Recording stopped at 9 s, because the disk is nearly full.");
  expect(howARecordingEndedByItselfWords({ ...RECORDING, ended: { recorded_for_ms: 9_000, because: "interrupted" } })?.lead).toBe("Recording stopped at 9 s, because the runtime ended unexpectedly.");
  expect(howARecordingEndedByItselfWords({ ...RECORDING, ended: { recorded_for_ms: 9_000, because: "stopped" } })).toBeNull();
});

test("the list ends with the room the recordings take of what they may", () => {
  const listing = { recordings: [RECORDING], limits: { most_bytes_in_all: 10_000_000_000, longest_seconds: 300, least_free_bytes: 1 } };
  expect(roomTheRecordingsTakeWords(listing)).toBe("1 recording, 565 MB of 10 GB.");
  expect(whatBecomesOfTheRecordingsWords(listing)).toBe("Past 10 GB the oldest ones not kept are deleted. Stored on this computer, outside your projects.");
});

test("a recording says what it does not tell of the cores", () => {
  const wordsOf = (threads_on_cores: NonNullable<SavedRecordingOnTheWire["ended"]>["threads_on_cores"]) => coresNotSeenWords({ ...RECORDING, ended: { recorded_for_ms: 1, because: "stopped", threads_on_cores } });
  expect(wordsOf("as_each_run_began_and_ended")).toBe("no processor core rows: this system tells only the core each run began and ended on");
  expect(wordsOf("at_each_switch_of_some")).toBe("processor cores not shown for some threads: this system refused them");
  expect(wordsOf("at_each_switch")).toBeNull();
  expect(coresNotSeenWords(RECORDING)).toBeNull();
});
