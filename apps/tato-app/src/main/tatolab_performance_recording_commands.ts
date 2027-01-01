// The window's commands on the runtime's performance recordings: listing them, starting one of the
// window's project, changing and exporting one, and following their changes.

import { performanceRecordingBlockAskedSchema, performanceRecordingChangeSchema, performanceRecordingPartSchema, performanceRecordingRowSchema, performanceRecordingSearchSchema, performanceRecordingStretchAskedSchema } from "@tatolab/tato-app-view-sdk/studio_host/studio_reading_schemas";
import { Effect, Schema, type ManagedRuntime } from "effect";
import { exportATableComparingRecordingsWhereThePersonChooses, exportThePerformanceRecordingWhereThePersonChooses } from "./performance_recording_exporting.js";
import { blockOfARecordingFrom, foundInARecordingFrom, latePicturesOfARecordingFrom, logLinesOfARecordingFrom, meshesOfARecordingFrom, picturesOfARecordingFrom, recordingsComparedFrom, shaderNumbersOfARecordingFrom, stretchOfARecordingFrom, totalsOfARecordingFrom } from "./performance_recording_numbers.js";
import { EVERY_PERFORMANCE_RECORDING } from "./performance_recordings_followed_for_the_windows.js";
import type { RuntimeControlFailure } from "./runtime_control_failures.js";
import { changeAPerformanceRecording, compareTwoPerformanceRecordings, findABlockOfAPerformanceRecording, listPerformanceRecordings, readABlockOfAPerformanceRecording, readAStretchOfAPerformanceRecording, readTheLatePicturesOfAPerformanceRecording, readTheLogLinesOfAPerformanceRecording, readTheMeshesOfAPerformanceRecording, readThePicturesOfAPerformanceRecording, readTheShaderNumbersOfAPerformanceRecording, readTheTotalsOfAPerformanceRecording, startAPerformanceRecording } from "./runtime_operations.js";
import { ListedComps, PerformanceRecordingsFollowed, StudioWindows, type StudioServices } from "./studio_runtime.js";
import type { TatolabWindowCommandHandlers } from "./tatolab_command_answers.js";
import { whenAWindowFollowsTheRuntime, windowFollowingTheRuntime } from "./window_following_the_runtime.js";
import { CommandRefused, windowCommand } from "./window_command.js";

/** What a person is told when the runtime answering is from before it recorded performance. */
export const THE_RUNTIME_IS_TOO_OLD_TO_RECORD = "The Tatolab runtime that is running is too old to record performance. Update it, then record again.";

/** The arguments of `start_a_performance_recording_of_the_open_project`: what it counts of what the graphics card does. */
const StartAPerformanceRecordingArguments = Schema.Struct({ counts_graphics_work: Schema.optional(Schema.Boolean), counts_each_mesh: Schema.optional(Schema.Boolean), counts_shader_numbers: Schema.optional(Schema.Boolean) });

/** The arguments of `change_a_performance_recording`: the recording by its id, and what becomes of it. */
const ChangeAPerformanceRecordingArguments = Schema.Struct({ recording: Schema.String, change: performanceRecordingChangeSchema });

/** The arguments of `export_a_performance_recording`: the recording by its id, and the name its file is suggested under. */
const ExportAPerformanceRecordingArguments = Schema.Struct({ recording: Schema.String, suggested_name: Schema.String });

/** The arguments of `read_a_stretch_of_a_performance_recording`: the recording by its id, and the stretch, as wide as it is drawn. */
const ReadAStretchArguments = Schema.Struct({ recording: Schema.String, stretch: performanceRecordingStretchAskedSchema });

/** The arguments of `read_the_pictures_of_a_performance_recording` and `read_the_late_pictures_of_a_performance_recording`: the recording by its id, and the row of the node whose pictures they are. */
const ReadThePicturesArguments = Schema.Struct({ recording: Schema.String, row: performanceRecordingRowSchema });

/** The arguments of `read_a_block_of_a_performance_recording`: the recording by its id, and which of its blocks. */
const ReadABlockArguments = Schema.Struct({ recording: Schema.String, block: performanceRecordingBlockAskedSchema });

/** The arguments of `read_the_totals_of_a_performance_recording` and `read_the_log_lines_of_a_performance_recording`: the recording by its id, and the part of it. */
const ReadAPartArguments = Schema.Struct({ recording: Schema.String, part: performanceRecordingPartSchema });

/** The arguments of `read_the_meshes_of_a_performance_recording` and `read_the_shader_numbers_of_a_performance_recording`: the recording by its id. */
const ReadAWholeRecordingArguments = Schema.Struct({ recording: Schema.String });

/** The arguments of `find_a_block_of_a_performance_recording`: the recording by its id, and which of its blocks by name. */
const FindABlockArguments = Schema.Struct({ recording: Schema.String, search: performanceRecordingSearchSchema });

/** The arguments of `compare_two_performance_recordings`: the two recordings by their ids. */
const CompareTwoArguments = Schema.Struct({ a: Schema.String, b: Schema.String });

/** The arguments of `export_a_table_comparing_performance_recordings`: the table as comma-separated text, and the name its file is suggested under. */
const ExportATableArguments = Schema.Struct({ table: Schema.String, suggested_name: Schema.String });

/** `failure` in words for the person: an operation the runtime does not serve is a runtime from before it recorded; any other keeps its own. */
function inWordsForThePerson(failure: RuntimeControlFailure): RuntimeControlFailure | CommandRefused {
  return failure._tag === "RuntimeRefused" && failure.refusal?.refusal_code === "operation_not_found" ? new CommandRefused({ words: THE_RUNTIME_IS_TOO_OLD_TO_RECORD }) : failure;
}

type PerformanceRecordingCommandName =
  | "list_performance_recordings"
  | "start_a_performance_recording_of_the_open_project"
  | "change_a_performance_recording"
  | "export_a_performance_recording"
  | "read_a_stretch_of_a_performance_recording"
  | "read_the_pictures_of_a_performance_recording"
  | "read_a_block_of_a_performance_recording"
  | "read_the_totals_of_a_performance_recording"
  | "read_the_log_lines_of_a_performance_recording"
  | "read_the_late_pictures_of_a_performance_recording"
  | "read_the_meshes_of_a_performance_recording"
  | "read_the_shader_numbers_of_a_performance_recording"
  | "find_a_block_of_a_performance_recording"
  | "compare_two_performance_recordings"
  | "export_a_table_comparing_performance_recordings"
  | "follow_performance_recordings"
  | "stop_following_performance_recordings";

/** The handlers of the window's commands on the performance recordings, run on `studioRuntime`. */
export function performanceRecordingCommandHandlersOf(studioRuntime: ManagedRuntime.ManagedRuntime<StudioServices, never>): Pick<TatolabWindowCommandHandlers, PerformanceRecordingCommandName> {
  return {
    list_performance_recordings: windowCommand(studioRuntime, "list_performance_recordings", Schema.Undefined, () => listPerformanceRecordings().pipe(Effect.mapError(inWordsForThePerson))),
    start_a_performance_recording_of_the_open_project: windowCommand(studioRuntime, "start_a_performance_recording_of_the_open_project", StartAPerformanceRecordingArguments, (counts, commandFromWindow) =>
      Effect.gen(function* () {
        const projectFolder = yield* (yield* StudioWindows).projectFolderOfTheWindow(commandFromWindow);
        const projectId = (yield* ListedComps).compsOfTheProject(projectFolder)[0]?.project_id;
        if (projectId === undefined) return yield* new CommandRefused({ words: "The runtime does not have this project open, so there is nothing to record." });
        yield* startAPerformanceRecording(projectId, counts).pipe(Effect.mapError(inWordsForThePerson));
        return null;
      }),
    ),
    change_a_performance_recording: windowCommand(studioRuntime, "change_a_performance_recording", ChangeAPerformanceRecordingArguments, ({ recording, change }) =>
      changeAPerformanceRecording(recording, change).pipe(Effect.as(null)),
    ),
    export_a_performance_recording: windowCommand(studioRuntime, "export_a_performance_recording", ExportAPerformanceRecordingArguments, ({ recording, suggested_name }) =>
      exportThePerformanceRecordingWhereThePersonChooses(recording, suggested_name),
    ),
    read_a_stretch_of_a_performance_recording: windowCommand(studioRuntime, "read_a_stretch_of_a_performance_recording", ReadAStretchArguments, ({ recording, stretch }) =>
      readAStretchOfAPerformanceRecording(recording, stretch).pipe(Effect.mapError(inWordsForThePerson), Effect.flatMap(stretchOfARecordingFrom)),
    ),
    read_the_pictures_of_a_performance_recording: windowCommand(studioRuntime, "read_the_pictures_of_a_performance_recording", ReadThePicturesArguments, ({ recording, row }) =>
      readThePicturesOfAPerformanceRecording(recording, row).pipe(Effect.mapError(inWordsForThePerson), Effect.flatMap(picturesOfARecordingFrom)),
    ),
    read_a_block_of_a_performance_recording: windowCommand(studioRuntime, "read_a_block_of_a_performance_recording", ReadABlockArguments, ({ recording, block }) =>
      readABlockOfAPerformanceRecording(recording, block).pipe(Effect.mapError(inWordsForThePerson), Effect.flatMap(blockOfARecordingFrom)),
    ),
    read_the_totals_of_a_performance_recording: windowCommand(studioRuntime, "read_the_totals_of_a_performance_recording", ReadAPartArguments, ({ recording, part }) =>
      readTheTotalsOfAPerformanceRecording(recording, part).pipe(Effect.mapError(inWordsForThePerson), Effect.map(totalsOfARecordingFrom)),
    ),
    read_the_log_lines_of_a_performance_recording: windowCommand(studioRuntime, "read_the_log_lines_of_a_performance_recording", ReadAPartArguments, ({ recording, part }) =>
      readTheLogLinesOfAPerformanceRecording(recording, part).pipe(Effect.mapError(inWordsForThePerson), Effect.map(logLinesOfARecordingFrom)),
    ),
    read_the_late_pictures_of_a_performance_recording: windowCommand(studioRuntime, "read_the_late_pictures_of_a_performance_recording", ReadThePicturesArguments, ({ recording, row }) =>
      readTheLatePicturesOfAPerformanceRecording(recording, row).pipe(Effect.mapError(inWordsForThePerson), Effect.map(latePicturesOfARecordingFrom)),
    ),
    read_the_meshes_of_a_performance_recording: windowCommand(studioRuntime, "read_the_meshes_of_a_performance_recording", ReadAWholeRecordingArguments, ({ recording }) =>
      readTheMeshesOfAPerformanceRecording(recording).pipe(Effect.mapError(inWordsForThePerson), Effect.map(meshesOfARecordingFrom)),
    ),
    read_the_shader_numbers_of_a_performance_recording: windowCommand(studioRuntime, "read_the_shader_numbers_of_a_performance_recording", ReadAWholeRecordingArguments, ({ recording }) =>
      readTheShaderNumbersOfAPerformanceRecording(recording).pipe(Effect.mapError(inWordsForThePerson), Effect.map(shaderNumbersOfARecordingFrom)),
    ),
    find_a_block_of_a_performance_recording: windowCommand(studioRuntime, "find_a_block_of_a_performance_recording", FindABlockArguments, ({ recording, search }) =>
      findABlockOfAPerformanceRecording(recording, search).pipe(Effect.mapError(inWordsForThePerson), Effect.map(foundInARecordingFrom)),
    ),
    compare_two_performance_recordings: windowCommand(studioRuntime, "compare_two_performance_recordings", CompareTwoArguments, ({ a, b }) =>
      compareTwoPerformanceRecordings(a, b).pipe(Effect.mapError(inWordsForThePerson), Effect.map(recordingsComparedFrom)),
    ),
    export_a_table_comparing_performance_recordings: windowCommand(studioRuntime, "export_a_table_comparing_performance_recordings", ExportATableArguments, ({ table, suggested_name }) =>
      exportATableComparingRecordingsWhereThePersonChooses(table, suggested_name),
    ),
    follow_performance_recordings: windowCommand(studioRuntime, "follow_performance_recordings", Schema.Undefined, (_nothing, commandFromWindow) =>
      windowFollowingTheRuntime(commandFromWindow, "Only a studio window or a popped-out view follows the performance recordings.").pipe(
        Effect.flatMap((windowFollowing) => PerformanceRecordingsFollowed.use((followed) => followed.follow(EVERY_PERFORMANCE_RECORDING, windowFollowing))),
        Effect.as(null),
      ),
    ),
    stop_following_performance_recordings: windowCommand(studioRuntime, "stop_following_performance_recordings", Schema.Undefined, (_nothing, commandFromWindow) =>
      whenAWindowFollowsTheRuntime(commandFromWindow, (windowFollowing) => PerformanceRecordingsFollowed.use((followed) => followed.stopFollowing(EVERY_PERFORMANCE_RECORDING, windowFollowing))),
    ),
  };
}
