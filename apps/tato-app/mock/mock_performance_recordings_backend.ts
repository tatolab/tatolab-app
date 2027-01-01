// The mock runtime's performance recordings: six saved ones at the sizes a real comp's come to, and
// those the window starts, which grow while they are under way and end as the runtime's do.

import type { PackageOfARecording, PackageThatDiffers, SavedRecordingOnTheWire, WhatARecordingCounts } from "@tatolab/tato-app-view-sdk/studio_readings";
import type { ListRecordingsToolResult, PerformanceRecordingChange } from "../src/shared/tatolab_backend_contract";
import type { TatolabBackend } from "../src/renderer/backend/tatolab_backend";
import type { MockPerformanceRecordingsScenario } from "./mock_performance_recordings_scenarios";
import { mockRecordingsCompared } from "./mock_performance_recordings_compared";
import { mockPerformanceRecordingContentsOf, type MockMarker, type MockPerformanceRecordingContents } from "./mock_performance_recording_contents";
import { MOCK_COMMAND_LATENCY_MILLISECONDS } from "./mock_tatolab_simulation_constants";
import { MOCK_MESHES_COUNTED, MOCK_SHADER_NUMBERS_TOLD } from "./mock_what_was_counted";
import { sleep, type MockTatolabSimulation } from "./mock_tatolab_simulation";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MOCK_BYTES_A_SECOND = 1_880_000;
const MOCK_EVENTS_A_SECOND = 3_000;
const MOCK_LIMITS = { most_bytes_in_all: 10_000_000_000, longest_seconds: 300, least_free_bytes: 1_000_000_000 };
/** How long the recording that reaches its limit has left when the window opens. */
const LEFT_BEFORE_THE_LIMIT_MS = 15_000;

/** The recording whose scene was drawn in full, where the others drew it at two thirds of the size. */
const DRAWN_IN_FULL = "r3";

type MockRecording = SavedRecordingOnTheWire & { ended?: NonNullable<SavedRecordingOnTheWire["ended"]> };

const MOCK_CARD = { clock_mhz: { lowest: 1_695, highest: 1_905 }, temperature_celsius: { lowest: 64, highest: 71 } };

const MOCK_PACKAGES: PackageOfARecording[] = [
  { name: "core-nodes", version: "0.68.2" },
  { name: "tatolab-scene", version: "0.68.2", commit: "9c41e07b2f6d5a83e1c04b7d92f8a6e35b10c7d4", changed_since_its_commit: true, folder: "/home/sam/streamlib/packages/tatolab-scene" },
];
const MOCK_PACKAGES_BEFORE: PackageOfARecording[] = [
  { name: "core-nodes", version: "0.68.2" },
  { name: "tatolab-scene", version: "0.67.9" },
];

/** The packages that differ between `a` and `b`, or whose changes since their commit nothing tells; `null` when one of them does not say its packages. */
function packagesTold(a: SavedRecordingOnTheWire | undefined, b: SavedRecordingOnTheWire | undefined): PackageThatDiffers[] | null {
  if (a?.packages == null || b?.packages == null) return null;
  const [ofA, ofB] = [a.packages, b.packages];
  return [...new Set([...ofA, ...ofB].map(({ name }) => name))]
    .map((name) => ({ name, a: ofA.find((made) => made.name === name) ?? null, b: ofB.find((made) => made.name === name) ?? null }))
    .filter((both) => JSON.stringify(both.a) !== JSON.stringify(both.b) || both.a?.changed_since_its_commit === true);
}

type WhyItEnded = NonNullable<SavedRecordingOnTheWire["ended"]>["because"];

function mockRecordingOf(id: string, name: string, projectName: string, beganAtMs: number): MockRecording {
  return {
    recording_id: id,
    name,
    is_kept: false,
    project_id: projectName.toLowerCase().replaceAll(" ", "-"),
    project_name: projectName,
    comp_name: projectName,
    runtime_version: "0.45.0",
    graphics_device: { name: "NVIDIA GeForce RTX 3090", driver: "580.95.05" },
    began_at_unix_ms: beganAtMs,
    path: `/home/sam/.tatolab/recordings/${id}.pftrace`,
    bytes: 0,
  };
}

function ended(recording: MockRecording, seconds: number, because: WhyItEnded = "stopped", lost = 0): MockRecording {
  return { ...recording, bytes: Math.round(seconds * MOCK_BYTES_A_SECOND), ended: { recorded_for_ms: seconds * 1000, events: { recorded: seconds * MOCK_EVENTS_A_SECOND, lost }, because, ...(because === "interrupted" ? {} : { graphics_card: MOCK_CARD }) } };
}

function savedRecordings(nowMs: number): MockRecording[] {
  return [
    { ...ended(mockRecordingOf("r6", "Virtual set, after the bloom change", "Virtual set", nowMs - 4 * MINUTE_MS), 10), is_kept: true, counts_graphics_work: true, counts_each_mesh: true, counts_shader_numbers: true, packages: MOCK_PACKAGES },
    ended(mockRecordingOf("r5", "Virtual set, 15:22", "Virtual set", nowMs - 13 * MINUTE_MS), 10),
    ended(mockRecordingOf("r4", "Lobby camera, 11:40", "Lobby camera", nowMs - DAY_MS), 34, "stopped", 1_204),
    { ...ended(mockRecordingOf("r3", "Virtual set, before the bloom change", "Virtual set", nowMs - DAY_MS - 9 * MINUTE_MS), 10), is_kept: true, counts_graphics_work: true, packages: MOCK_PACKAGES_BEFORE },
    ended(mockRecordingOf("r2", "Kaleidoscope, 18:05", "Kaleidoscope", nowMs - 3 * DAY_MS), 6, "interrupted"),
    ended(mockRecordingOf("r1", "Virtual set, 16:10", "Virtual set", nowMs - 5 * DAY_MS), 300, "reached_its_limit"),
  ];
}

type PerformanceRecordingCommands = Pick<
  TatolabBackend,
  | "listPerformanceRecordings"
  | "startAPerformanceRecordingOfTheOpenProject"
  | "changeAPerformanceRecording"
  | "exportAPerformanceRecording"
  | "readAStretchOfAPerformanceRecording"
  | "readThePicturesOfAPerformanceRecording"
  | "readABlockOfAPerformanceRecording"
  | "readTheTotalsOfAPerformanceRecording"
  | "readTheLogLinesOfAPerformanceRecording"
  | "readTheLatePicturesOfAPerformanceRecording"
  | "readTheMeshesOfAPerformanceRecording"
  | "readTheShaderNumbersOfAPerformanceRecording"
  | "findABlockOfAPerformanceRecording"
  | "compareTwoPerformanceRecordings"
  | "exportATableComparingPerformanceRecordings"
  | "followPerformanceRecordings"
  | "stopFollowingPerformanceRecordings"
  | "onPerformanceRecordingsChanged"
>;

/** The commands on the performance recordings, answering from the recordings `scenario` starts the mock's runtime with. */
export function mockPerformanceRecordingsBackendOf(simulation: MockTatolabSimulation, scenario: MockPerformanceRecordingsScenario): PerformanceRecordingCommands {
  const listeners = new Set<() => void>();
  let recordings = scenario === "none" ? [] : savedRecordings(Date.now());
  const listedAs = (id: string): SavedRecordingOnTheWire | undefined => recordings.find((recording) => recording.recording_id === id);
  let recordingsStarted = 0;

  const start = (beganAtMs: number, counts: WhatARecordingCounts = {}): void => {
    const openProject = simulation.openProjectReading;
    if (openProject.kind !== "read") throw "No project is open in this window.";
    const { folder, name: projectName } = openProject.open_project.project;
    const projectId = simulation.mockStatus.projects?.find((listed) => listed.location?.project_directory === folder)?.project_id;
    recordingsStarted += 1;
    const time = new Date(beganAtMs).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const recording = mockRecordingOf(`started-${recordingsStarted}`, `${projectName}, ${time}`, projectName, beganAtMs);
    recordings = [{ ...recording, project_id: projectId ?? recording.project_id, ...counts }, ...recordings];
  };
  if (scenario === "under_way") start(Date.now() - 7_000);
  if (scenario === "reaches_its_limit") start(Date.now() + LEFT_BEFORE_THE_LIMIT_MS - MOCK_LIMITS.longest_seconds * 1000);

  const recordedForSeconds = (recording: MockRecording): number => Math.min(MOCK_LIMITS.longest_seconds, (Date.now() - Number(recording.began_at_unix_ms)) / 1000);
  const asListedNow = (recording: MockRecording): SavedRecordingOnTheWire => {
    if (recording.ended !== undefined) return recording;
    const seconds = recordedForSeconds(recording);
    return { ...recording, bytes: Math.round(seconds * MOCK_BYTES_A_SECOND), so_far: { recorded_for_ms: Math.round(seconds * 1000), events: { recorded: Math.round(seconds * MOCK_EVENTS_A_SECOND), lost: 0 } } };
  };
  const endThoseAtTheirLimit = (): void => {
    recordings = recordings.map((recording) =>
      recording.ended === undefined && recordedForSeconds(recording) >= MOCK_LIMITS.longest_seconds ? ended(recording, MOCK_LIMITS.longest_seconds, "reached_its_limit") : recording,
    );
  };
  const markersAddedById = new Map<string, MockMarker[]>();
  const contentsById = new Map<string, MockPerformanceRecordingContents>();
  const contentsOf = (id: string): MockPerformanceRecordingContents => {
    const ended = listedAs(id)?.ended ?? null;
    if (ended === null) throw `no saved recording is named \`${id}\``;
    const contents = contentsById.get(id) ?? mockPerformanceRecordingContentsOf(Number(ended.recorded_for_ms), Number(ended.events?.lost ?? 0), markersAddedById.get(id) ?? [], id === DRAWN_IN_FULL, recordings.some((recording) => recording.recording_id === id && recording.counts_graphics_work === true));
    contentsById.set(id, contents);
    return contents;
  };
  const change = (id: string, changed: (recording: MockRecording) => MockRecording | null): void => {
    if (!recordings.some((recording) => recording.recording_id === id)) throw `no recording is named \`${id}\``;
    recordings = recordings.flatMap((recording) => (recording.recording_id === id ? (changed(recording) ?? []) : recording));
    for (const listener of listeners) listener();
  };
  const refuseUnlessTheRuntimeRecords = (): void => {
    if (simulation.mockStatus.runtime_state !== "running") throw simulation.noRuntimeAnswersRefusal();
    if (scenario === "too_old") throw "The Tatolab runtime that is running is too old to record performance. Update it, then record again.";
  };

  return {
    listPerformanceRecordings: async (): Promise<ListRecordingsToolResult> => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      endThoseAtTheirLimit();
      return { recordings: recordings.map(asListedNow), limits: MOCK_LIMITS };
    },
    startAPerformanceRecordingOfTheOpenProject: async (counts) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      if (scenario === "disk_nearly_full") throw "nothing is recorded: the disk holding /home/sam/.tatolab/recordings has 640 MB free, and recordings leave 1 GB free; delete some recordings or change the limit";
      start(Date.now(), counts);
      for (const listener of listeners) listener();
    },
    changeAPerformanceRecording: async (recording: string, changing: PerformanceRecordingChange) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      change(recording, (held) => {
        if (changing.kind === "add_marker") {
          if (held.ended !== undefined) throw `\`${recording}\` is not under way`;
          markersAddedById.set(recording, [...(markersAddedById.get(recording) ?? []), { name: changing.name, afterMs: recordedForSeconds(held) * 1000 }]);
          return held;
        }
        if (changing.kind === "stop") return held.ended === undefined ? ended(held, recordedForSeconds(held)) : held;
        if (changing.kind === "rename") return { ...held, name: changing.name };
        return changing.kind === "keep" ? { ...held, is_kept: changing.is_kept } : null;
      });
    },
    exportAPerformanceRecording: async (_recording, suggestedName) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return { path: `/home/sam/Documents/${suggestedName}.pftrace`, notice: "The copy holds the names of the project's comps, nodes and files, and its log lines." };
    },
    readAStretchOfAPerformanceRecording: async (recording, stretch) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).stretchOf(stretch);
    },
    readThePicturesOfAPerformanceRecording: async (recording, row) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).picturesOf(row);
    },
    readABlockOfAPerformanceRecording: async (recording, block) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).blockOf(block);
    },
    readTheTotalsOfAPerformanceRecording: async (recording, part) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).totalsOf(part);
    },
    readTheLogLinesOfAPerformanceRecording: async (recording, part) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).logLinesOf(part);
    },
    readTheLatePicturesOfAPerformanceRecording: async (recording, row) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).latePicturesOf(row);
    },
    readTheMeshesOfAPerformanceRecording: async (id) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      contentsOf(id);
      if (listedAs(id)?.counts_each_mesh !== true) throw `the recording \`${id}\` counted no mesh by itself`;
      return MOCK_MESHES_COUNTED;
    },
    readTheShaderNumbersOfAPerformanceRecording: async (id) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      contentsOf(id);
      if (listedAs(id)?.counts_shader_numbers !== true) throw `the recording \`${id}\` counted no number a shader tells`;
      return MOCK_SHADER_NUMBERS_TOLD;
    },
    findABlockOfAPerformanceRecording: async (recording, search) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      return contentsOf(recording).foundBy(search);
    },
    compareTwoPerformanceRecordings: async (a, b) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      refuseUnlessTheRuntimeRecords();
      const side = (id: string) => ({ contents: contentsOf(id), lastedNs: Number(listedAs(id)?.ended?.recorded_for_ms ?? 0) * 1e6, drawScale: id === DRAWN_IN_FULL ? 1 : 0.67 });
      return { ...mockRecordingsCompared(side(a), side(b)), packages_that_differ: packagesTold(listedAs(a), listedAs(b)) };
    },
    exportATableComparingPerformanceRecordings: async (_table, suggestedName) => {
      await sleep(MOCK_COMMAND_LATENCY_MILLISECONDS);
      return { path: `/home/sam/Documents/${suggestedName}.csv`, notice: "The table holds the names of the projects' nodes and steps, and the input values that differ." };
    },
    followPerformanceRecordings: async () => undefined,
    stopFollowingPerformanceRecordings: async () => undefined,
    onPerformanceRecordingsChanged: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
