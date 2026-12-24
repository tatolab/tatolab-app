import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as waitFor } from "node:timers/promises";
import { describeCaughtFailure, failedWith, succeeded, type Result } from "./result.js";

/** How long a rename refused by a file another program holds open is tried again. */
const RENAME_RETRY_LIMIT_MS = 1_000;

/** The failures Windows answers a rename with while another program, a virus scanner included, holds either file open. */
const FAILURES_OF_A_FILE_HELD_OPEN = new Set(["EPERM", "EACCES", "EBUSY"]);

function isTheFailureOfAFileHeldOpen(renameFailure: unknown): boolean {
  return renameFailure instanceof Error && "code" in renameFailure && typeof renameFailure.code === "string" && FAILURES_OF_A_FILE_HELD_OPEN.has(renameFailure.code);
}

/** Rename `fromPath` over `toPath`, tried again for a moment while another program holds either open. */
async function renameOver(fromPath: string, toPath: string): Promise<void> {
  const retryUntil = performance.now() + RENAME_RETRY_LIMIT_MS;
  for (let retryDelayMs = 5; performance.now() < retryUntil; retryDelayMs = Math.min(retryDelayMs * 2, 100)) {
    const renameFailure = await rename(fromPath, toPath).then(
      () => null,
      (failure: unknown) => failure,
    );
    if (renameFailure === null) return;
    if (!isTheFailureOfAFileHeldOpen(renameFailure)) break;
    await waitFor(retryDelayMs);
  }
  await rename(fromPath, toPath);
}

/** Write `contents` to `filePath` whole, creating its folder: written beside it under a name of this write's own, then renamed over it, so a crash never leaves half a file and two writes at once never share a partial file. */
export async function replaceFileWhole(filePath: string, contents: string): Promise<Result<void, string>> {
  const partiallyWrittenPath = `${filePath}.${randomUUID()}.partial`;
  try {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(partiallyWrittenPath, contents);
    await renameOver(partiallyWrittenPath, filePath);
  } catch (writeFailure) {
    // The write's own failure is the one answered, never its cleanup's.
    await rm(partiallyWrittenPath, { force: true }).catch(() => undefined);
    return failedWith(describeCaughtFailure(writeFailure));
  }
  return succeeded(undefined);
}
