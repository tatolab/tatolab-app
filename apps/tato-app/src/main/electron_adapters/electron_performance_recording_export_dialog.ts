import { BrowserWindow, dialog, type SaveDialogOptions } from "electron";
import { EXTENSION_OF_THE_FILE_EXPORTED, type ExportOfPerformanceRecordings } from "../performance_recording_exporting.js";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "../result.js";

const WORDS_FOR_WHAT_IS_EXPORTED: Record<ExportOfPerformanceRecordings, { title: string; fileKind: string }> = {
  recording: { title: "Export the recording for Perfetto", fileKind: "Perfetto trace" },
  table_comparing_two: { title: "Export the comparison as a table", fileKind: "Comma-separated values" },
};

/** The desktop's save dialog, sheeted over the focused window and opened on `suggestedFile`, for the file `exported` goes to; `null` when the person cancels. */
export async function askThePersonForAPerformanceRecordingExportFileThroughElectron(suggestedFile: string, exported: ExportOfPerformanceRecordings): Promise<Result<string | null, string>> {
  const { title, fileKind } = WORDS_FOR_WHAT_IS_EXPORTED[exported];
  const saveDialogOptions: SaveDialogOptions = {
    title,
    buttonLabel: "Export",
    defaultPath: suggestedFile,
    filters: [{ name: fileKind, extensions: [EXTENSION_OF_THE_FILE_EXPORTED[exported].slice(1)] }],
    properties: ["createDirectory", "showOverwriteConfirmation"],
  };
  const parentWindow = BrowserWindow.getFocusedWindow();
  try {
    const saveDialogAnswer = parentWindow === null ? await dialog.showSaveDialog(saveDialogOptions) : await dialog.showSaveDialog(parentWindow, saveDialogOptions);
    return succeeded(saveDialogAnswer.canceled || saveDialogAnswer.filePath === "" ? null : saveDialogAnswer.filePath);
  } catch (caughtFailure) {
    return failedWith(`The export dialog did not open: ${describeCaughtFailure(caughtFailure)}`);
  }
}
