// A performance recording copied to a file the person chooses, and a table comparing two written to
// one. The runtime writes only a new file, so it writes one beside the chosen file, which takes that
// file's place once it is whole.

import { randomUUID } from "node:crypto";
import { access, rm } from "node:fs/promises";
import path from "node:path";
import { Effect } from "effect";
import { putTheFileInPlaceOf, replaceFileWhole } from "./file_replaced_whole.js";
import type { Result as PlainResult } from "./result.js";
import { fromResult } from "./result_as_effect.js";
import { exportAPerformanceRecording } from "./runtime_operations.js";
import { ProjectDialogs, ThisMachinesFolders } from "./studio_runtime.js";
import { CommandRefused } from "./window_command.js";

/** What is exported: a recording, for Perfetto, or a table comparing two, for a spreadsheet. */
export type ExportOfPerformanceRecordings = "recording" | "table_comparing_two";

/** The desktop's save dialog for `exported`, opened on `suggestedFile`: the file chosen, or `null` when the person cancels. */
export type PerformanceRecordingExportDialog = (suggestedFile: string, exported: ExportOfPerformanceRecordings) => Promise<PlainResult<string | null, string>>;

/** The extension of the file each is exported to, by which Perfetto, a spreadsheet and the desktop know it. */
export const EXTENSION_OF_THE_FILE_EXPORTED: Record<ExportOfPerformanceRecordings, string> = { recording: ".pftrace", table_comparing_two: ".csv" };

/** What a file's name cannot hold on one of the platforms Tato Studio runs on. */
const NOT_IN_A_FILE_NAME = /[\\/:*?"<>|\u0000-\u001f]+/g;

/** The most characters of a recording's name its file's name takes, under every file system's limit in any script. */
const MOST_CHARACTERS_OF_THE_NAME = 60;

/** The name of the file `exported`, called `name`, goes to unless the person gives another. */
export function exportedFileNameOf(name: string, exported: ExportOfPerformanceRecordings): string {
  const nameAFileMayHave = [...name.replace(NOT_IN_A_FILE_NAME, "-")].slice(0, MOST_CHARACTERS_OF_THE_NAME).join("").replace(/^[.\s]+|[.\s]+$/g, "");
  return `${nameAFileMayHave === "" ? "Recording" : nameAFileMayHave}${EXTENSION_OF_THE_FILE_EXPORTED[exported]}`;
}

const isThere = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

/** The file the person chooses for `exported`, the dialog opened on `suggestedName` in their Documents folder, with the extension of its kind; `null` when they cancel. */
const fileThePersonChoosesFor = Effect.fn("fileThePersonChoosesFor")(function* (exported: ExportOfPerformanceRecordings, suggestedName: string) {
  const { documentsDirectory } = yield* ThisMachinesFolders;
  const chosenFile = yield* (yield* ProjectDialogs).chooseAPerformanceRecordingExportFile(path.join(documentsDirectory, exportedFileNameOf(suggestedName, exported)), exported);
  const extension = EXTENSION_OF_THE_FILE_EXPORTED[exported];
  if (chosenFile === null || chosenFile.endsWith(extension)) return chosenFile;
  const exportedFile = `${chosenFile}${extension}`;
  // The dialog asked about replacing the file it was given, never the one the extension makes of it.
  if (yield* Effect.promise(() => isThere(exportedFile))) return yield* new CommandRefused({ words: `${exportedFile} is there already. Choose another name, or choose that file to replace it.` });
  return exportedFile;
});

const notWritten = (file: string) => (because: string) => new CommandRefused({ words: `${file} was not written: ${because}` });

/** The recording `recording` copied to the file the person chooses, the dialog opened on `suggestedName`; `null` when they cancel. */
export const exportThePerformanceRecordingWhereThePersonChooses = Effect.fn("exportThePerformanceRecordingWhereThePersonChooses")(function* (recording: string, suggestedName: string) {
  const exportedFile = yield* fileThePersonChoosesFor("recording", suggestedName);
  if (exportedFile === null) return null;
  const copyBesideIt = path.join(path.dirname(exportedFile), `.${randomUUID()}${EXTENSION_OF_THE_FILE_EXPORTED.recording}`);
  return yield* Effect.gen(function* () {
    const { notice } = yield* exportAPerformanceRecording(recording, copyBesideIt);
    yield* fromResult(yield* Effect.promise(() => putTheFileInPlaceOf(copyBesideIt, exportedFile)), notWritten(exportedFile));
    return { path: exportedFile, notice };
  }).pipe(Effect.ensuring(Effect.promise(() => rm(copyBesideIt, { force: true }).catch(() => undefined))));
});

/** `table`, comma-separated text comparing two recordings, written to the file the person chooses, the dialog opened on `suggestedName`; `null` when they cancel. */
export const exportATableComparingRecordingsWhereThePersonChooses = Effect.fn("exportATableComparingRecordingsWhereThePersonChooses")(function* (table: string, suggestedName: string) {
  const exportedFile = yield* fileThePersonChoosesFor("table_comparing_two", suggestedName);
  if (exportedFile === null) return null;
  yield* fromResult(yield* Effect.promise(() => replaceFileWhole(exportedFile, table)), notWritten(exportedFile));
  return { path: exportedFile, notice: "The table holds the names of the projects' nodes and steps, and the input values that differ." };
});
