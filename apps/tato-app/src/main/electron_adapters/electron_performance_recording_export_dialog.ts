import { BrowserWindow, dialog, type SaveDialogOptions } from "electron";
import { PERFORMANCE_RECORDING_FILE_EXTENSION } from "../performance_recording_exporting.js";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "../result.js";

/** The desktop's save dialog, sheeted over the focused window and opened on `suggestedFile`, for the file a performance recording is exported to; `null` when the person cancels. */
export async function askThePersonForAPerformanceRecordingExportFileThroughElectron(suggestedFile: string): Promise<Result<string | null, string>> {
  const saveDialogOptions: SaveDialogOptions = {
    title: "Export the recording for Perfetto",
    buttonLabel: "Export",
    defaultPath: suggestedFile,
    filters: [{ name: "Perfetto trace", extensions: [PERFORMANCE_RECORDING_FILE_EXTENSION.slice(1)] }],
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
