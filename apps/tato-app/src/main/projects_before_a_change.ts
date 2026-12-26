// The project as it was before one pending change, shown beside the project as it is: a duplicate the
// runtime makes with the change undone, in a folder of the app's own, open while a window shows it,
// then let go of and its folder removed.

import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { Deferred, Effect, Exit } from "effect";
import { compsOfTheProjectIn } from "../shared/project_as_listed.js";
import type { ProjectBeforeAChange } from "../shared/tatolab_backend_contract.js";
import { realPathOrAsGiven } from "./file_system_entries_on_this_machine.js";
import { followTheProjectActionToItsEnd } from "./open_project.js";
import { describeCaughtFailure } from "./result.js";
import { compAssetsByDocumentPath, duplicateProjectBeforeAChange, listComps, openProject, removeProject } from "./runtime_operations.js";
import { ProjectsBeforeAChange, type ShownBeforeAChange } from "./projects_before_a_change_shown.js";
import { PersonEditingInStudio, StatusRounds, thenAStatusRound } from "./studio_runtime.js";
import type { RuntimeControl } from "./tatolab_runtime_control_operation_call.js";
import { CommandRefused } from "./window_command.js";

/** `folderOfThemAll` made where it is missing, its symlinks resolved as the runtime names what it lists. */
async function theFolderOfThemAll(folderOfThemAll: string): Promise<string> {
  await mkdir(folderOfThemAll, { recursive: true });
  return realPathOrAsGiven(folderOfThemAll);
}

/** The duplicate in `folder` let go of by the runtime, where it holds it, then removed from the disk; what fails is logged, as nobody waits on it. */
const letGoOfTheDuplicateIn = Effect.fn("letGoOfTheDuplicateIn")(
  function* (folder: string) {
    if (compsOfTheProjectIn(yield* listComps(), folder).length > 0) {
      const action = yield* thenAStatusRound(removeProject(folder));
      yield* thenAStatusRound(
        followTheProjectActionToItsEnd(action, {
          failed: `The runtime could not let go of ${folder}.`,
          canceled: `Letting go of ${folder} was canceled.`,
          stillRunning: `The runtime is still letting go of ${folder}.`,
        }),
      );
    }
    yield* Effect.tryPromise({
      try: () => rm(folder, { recursive: true, force: true }),
      catch: (failure) => new CommandRefused({ words: describeCaughtFailure(failure) }),
    });
  },
  (lettingGo, folder) => lettingGo.pipe(Effect.catch((failure) => Effect.logWarning("a project from before a change was not removed").pipe(Effect.annotateLogs({ folder, refusal: failure.words })))),
);

/** Every duplicate no window shows let go of: those the app left behind when it last quit or crashed, which the runtime opens again as it does each project it held. */
export const letGoOfTheDuplicatesLeftBehind = Effect.gen(function* () {
  const shown = yield* ProjectsBeforeAChange;
  const folderOfThemAll = yield* Effect.promise(() => theFolderOfThemAll(shown.folderOfThemAll));
  const leftOnTheDisk = yield* Effect.promise(() => readdir(folderOfThemAll).catch((): string[] => []));
  const foldersShown = shown.foldersShown();
  yield* Effect.forEach(
    leftOnTheDisk.map((name) => path.join(folderOfThemAll, name)).filter((folder) => !foldersShown.has(folder)),
    letGoOfTheDuplicateIn,
  );
});

/** The duplicate made in `folder` from the project in `projectFolder` with `change` undone, and opened: each comp it shares with the project, by the document each is kept in. */
const makeTheDuplicate = Effect.fn("makeTheDuplicate")(function* (projectFolder: string, change: string, folder: string) {
  const { author } = yield* PersonEditingInStudio;
  yield* duplicateProjectBeforeAChange(projectFolder, change, folder, author);
  const compsOfTheProject = yield* compAssetsByDocumentPath(projectFolder);
  const compsBefore = yield* compAssetsByDocumentPath(folder);
  yield* thenAStatusRound(openProject(folder));
  return {
    comps: [...compsOfTheProject].flatMap(([documentPath, comp]) => {
      const before = compsBefore.get(documentPath);
      return before === undefined ? [] : [{ comp, before }];
    }),
  } satisfies ProjectBeforeAChange;
});

/**
 * The project in `projectFolder` as it was before its pending change `change`, open on the runtime, for one more view of `windowContentsId` to show: made
 * once for every view asking for it, and again for the first that asks after it was let go of. Refused in the runtime's own words, with nothing left behind.
 */
export const showTheProjectBeforeAChange = Effect.fn("showTheProjectBeforeAChange")(function* (projectFolder: string, change: string, windowContentsId: number) {
  const shown = yield* ProjectsBeforeAChange;
  const folderOfThemAll = yield* Effect.promise(() => theFolderOfThemAll(shown.folderOfThemAll));
  const { before, isNew } = shown.shownToAView(projectFolder, change, windowContentsId, path.join(folderOfThemAll, randomUUID()));
  if (isNew) {
    const making = yield* Effect.exit(makeTheDuplicate(projectFolder, change, before.folder).pipe(Effect.mapError(({ words }) => new CommandRefused({ words }))));
    if (Exit.isFailure(making)) {
      shown.forget(before);
      yield* letGoOfTheDuplicateIn(before.folder);
    }
    yield* Deferred.done(before.made, making);
  }
  return yield* Deferred.await(before.made);
});

/** Each of `noLongerShown` let go of once it has been made; one that could not be made left nothing. */
const letGoOfEach = (noLongerShown: readonly ShownBeforeAChange[]): Effect.Effect<void, never, RuntimeControl | StatusRounds> =>
  Effect.forEach(noLongerShown, (before) => Effect.exit(Deferred.await(before.made)).pipe(Effect.flatMap((made) => (Exit.isSuccess(made) ? letGoOfTheDuplicateIn(before.folder) : Effect.void))), {
    discard: true,
  });

/** One view of `windowContentsId` fewer showing the project in `projectFolder` before `change`; let go of once none does. */
export const stopShowingTheProjectBeforeAChange = Effect.fn("stopShowingTheProjectBeforeAChange")(function* (projectFolder: string, change: string, windowContentsId: number) {
  const noLongerShown = (yield* ProjectsBeforeAChange).noLongerShownToAView(projectFolder, change, windowContentsId);
  if (noLongerShown !== null) yield* letGoOfEach([noLongerShown]);
});

/** `windowContentsId` closed: every project from before a change only it showed is let go of. */
export const stopShowingTheWindowProjectsBeforeAChange = Effect.fn("stopShowingTheWindowProjectsBeforeAChange")(function* (windowContentsId: number) {
  yield* letGoOfEach((yield* ProjectsBeforeAChange).noLongerShownToTheWindow(windowContentsId));
});
