// A performance recording copied to a file the person chooses. The runtime writes only a new file,
// so it writes one beside the chosen file, which takes that file's place once it is whole.

import { randomUUID } from "node:crypto";
import { access, rm } from "node:fs/promises";
import path from "node:path";
import { Effect } from "effect";
import { putTheFileInPlaceOf } from "./file_replaced_whole.js";
import type { Result as PlainResult } from "./result.js";
import { fromResult } from "./result_as_effect.js";
import { exportAPerformanceRecording } from "./runtime_operations.js";
import { ProjectDialogs, ThisMachinesFolders } from "./studio_runtime.js";
import { CommandRefused } from "./window_command.js";

/** The desktop's save dialog for a performance recording's copy, opened on `suggestedFile`: the file chosen, or `null` when the person cancels. */
export type PerformanceRecordingExportDialog = (suggestedFile: string) => Promise<PlainResult<string | null, string>>;

/** The extension of the file a recording is exported to, by which Perfetto and the desktop know it. */
export const PERFORMANCE_RECORDING_FILE_EXTENSION = ".pftrace";

/** What a file's name cannot hold on one of the platforms Tato Studio runs on. */
const NOT_IN_A_FILE_NAME = /[\\/:*?"<>|\u0000-\u001f]+/g;

/** The most characters of a recording's name its file's name takes, under every file system's limit in any script. */
const MOST_CHARACTERS_OF_THE_NAME = 60;

/** The name of the file a recording called `recordingName` is exported to unless the person gives another. */
export function exportedFileNameOf(recordingName: string): string {
  const nameAFileMayHave = [...recordingName.replace(NOT_IN_A_FILE_NAME, "-")].slice(0, MOST_CHARACTERS_OF_THE_NAME).join("").replace(/^[.\s]+|[.\s]+$/g, "");
  return `${nameAFileMayHave === "" ? "Recording" : nameAFileMayHave}${PERFORMANCE_RECORDING_FILE_EXTENSION}`;
}

const isThere = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

/** The recording `recording` copied to the file the person chooses, the dialog opened on `suggestedName` in their Documents folder; `null` when they cancel. */
export const exportThePerformanceRecordingWhereThePersonChooses = Effect.fn("exportThePerformanceRecordingWhereThePersonChooses")(function* (recording: string, suggestedName: string) {
  const { documentsDirectory } = yield* ThisMachinesFolders;
  const chosenFile = yield* (yield* ProjectDialogs).chooseAPerformanceRecordingExportFile(path.join(documentsDirectory, exportedFileNameOf(suggestedName)));
  if (chosenFile === null) return null;
  const isNamedAsARecording = chosenFile.endsWith(PERFORMANCE_RECORDING_FILE_EXTENSION);
  const exportedFile = isNamedAsARecording ? chosenFile : `${chosenFile}${PERFORMANCE_RECORDING_FILE_EXTENSION}`;
  // The dialog asked about replacing the file it was given, never the one the extension makes of it.
  if (!isNamedAsARecording && (yield* Effect.promise(() => isThere(exportedFile)))) return yield* new CommandRefused({ words: `${exportedFile} is there already. Choose another name, or choose that file to replace it.` });
  const copyBesideIt = path.join(path.dirname(exportedFile), `.${randomUUID()}${PERFORMANCE_RECORDING_FILE_EXTENSION}`);
  return yield* Effect.gen(function* () {
    const { notice } = yield* exportAPerformanceRecording(recording, copyBesideIt);
    yield* fromResult(yield* Effect.promise(() => putTheFileInPlaceOf(copyBesideIt, exportedFile)), (because) => new CommandRefused({ words: `${exportedFile} was not written: ${because}` }));
    return { path: exportedFile, notice };
  }).pipe(Effect.ensuring(Effect.promise(() => rm(copyBesideIt, { force: true }).catch(() => undefined))));
});
