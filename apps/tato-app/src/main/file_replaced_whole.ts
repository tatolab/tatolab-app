import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as waitFor } from "node:timers/promises";
import { describeCaughtFailure, errorCodeOf, failedWith, succeeded, type Result } from "./result.js";

/** How long a rename refused by a file another program holds open is tried again. */
const RENAME_RETRY_LIMIT_MS = 1_000;

/** The codes Windows refuses a rename with while another program, a virus scanner included, holds either file open. macOS and Linux answer them only for a permission the app lacks, which then takes the whole limit to be refused. */
const CODES_OF_A_FILE_HELD_OPEN: readonly (string | null)[] = ["EPERM", "EACCES", "EBUSY"];

/** Rename `fromPath` over `toPath`, tried again for a moment while another program holds either open: its last failure, or `null` once it is renamed. */
async function failureOfRenamingOver(fromPath: string, toPath: string): Promise<unknown> {
  const retryUntil = performance.now() + RENAME_RETRY_LIMIT_MS;
  for (let retryDelayMs = 5; ; retryDelayMs = Math.min(retryDelayMs * 2, 100)) {
    const renameFailure = await rename(fromPath, toPath).then(
      () => null,
      (failure: unknown) => failure,
    );
    if (renameFailure === null || !CODES_OF_A_FILE_HELD_OPEN.includes(errorCodeOf(renameFailure)) || performance.now() >= retryUntil) return renameFailure;
    await waitFor(retryDelayMs);
  }
}

/** Put the file at `fromPath` in place of the one at `toPath`, or say why it could not be. */
export async function putTheFileInPlaceOf(fromPath: string, toPath: string): Promise<Result<void, string>> {
  const renameFailure = await failureOfRenamingOver(fromPath, toPath);
  return renameFailure === null ? succeeded(undefined) : failedWith(describeCaughtFailure(renameFailure));
}

/** Write `contents` to `filePath` whole, creating its folder: written beside it under a name of this write's own, then renamed over it, so a crash never leaves half a file and two writes at once never share a partial file. */
export async function replaceFileWhole(filePath: string, contents: string | Uint8Array): Promise<Result<void, string>> {
  const partiallyWrittenPath = `${filePath}.${randomUUID()}.partial`;
  const writeFailure = await mkdir(path.dirname(filePath), { recursive: true })
    .then(() => writeFile(partiallyWrittenPath, contents))
    .then(
      () => failureOfRenamingOver(partiallyWrittenPath, filePath),
      (failure: unknown) => failure,
    );
  if (writeFailure === null) return succeeded(undefined);
  // The write's own failure is the one answered, never its cleanup's.
  await rm(partiallyWrittenPath, { force: true }).catch(() => undefined);
  return failedWith(describeCaughtFailure(writeFailure));
}
