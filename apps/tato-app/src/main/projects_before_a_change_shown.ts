// The duplicates of a project from before a pending change that the windows show, which no list of
// the person's projects names.

import path from "node:path";
import { Context, Deferred } from "effect";
import type { ProjectBeforeAChange } from "../shared/tatolab_backend_contract.js";
import type { CommandRefused } from "./window_command.js";


/** The name of the folder each duplicate's own folder is in, inside the app's own. */
export const PROJECTS_BEFORE_A_CHANGE_FOLDER = "tato-studio-projects-before-a-change";

/** Whether `projectFolder` is one of those duplicates rather than a project of the person's. */
export function isInTheFolderOfProjectsBeforeAChange(projectFolder: string): boolean {
  return path.basename(path.dirname(projectFolder)) === PROJECTS_BEFORE_A_CHANGE_FOLDER;
}

/** One duplicate, made once for every view that shows it. */
export interface ShownBeforeAChange {
  readonly folder: string;
  readonly made: Deferred.Deferred<ProjectBeforeAChange, CommandRefused>;
  /** How many views of each window show it, by the window's page id. */
  readonly viewsShowingItByWindow: Map<number, number>;
}

function keyOf(projectFolder: string, change: string): string {
  return JSON.stringify([projectFolder, change]);
}

/** The duplicates shown now, by the project and the change each is before, each in a folder of its own in `folderOfThemAll`. */
export class ProjectsBeforeAChangeShown {
  private readonly shown = new Map<string, ShownBeforeAChange>();

  constructor(readonly folderOfThemAll: string) {}

  /** The duplicate before `change` of the project in `projectFolder`, one more view of `windowContentsId` showing it, and whether it is still to be made. */
  shownToAView(projectFolder: string, change: string, windowContentsId: number, folderOfANewOne: string): { readonly before: ShownBeforeAChange; readonly isNew: boolean } {
    const key = keyOf(projectFolder, change);
    const alreadyShown = this.shown.get(key);
    const before = alreadyShown ?? { folder: folderOfANewOne, made: Deferred.makeUnsafe<ProjectBeforeAChange, CommandRefused>(), viewsShowingItByWindow: new Map<number, number>() };
    before.viewsShowingItByWindow.set(windowContentsId, (before.viewsShowingItByWindow.get(windowContentsId) ?? 0) + 1);
    this.shown.set(key, before);
    return { before, isNew: alreadyShown === undefined };
  }

  /** One view of `windowContentsId` fewer showing the duplicate before `change`: the duplicate once none shows it, `null` while one does or none did. */
  noLongerShownToAView(projectFolder: string, change: string, windowContentsId: number): ShownBeforeAChange | null {
    const key = keyOf(projectFolder, change);
    const before = this.shown.get(key);
    const viewsShowingIt = before?.viewsShowingItByWindow.get(windowContentsId);
    if (before === undefined || viewsShowingIt === undefined) return null;
    if (viewsShowingIt > 1) before.viewsShowingItByWindow.set(windowContentsId, viewsShowingIt - 1);
    else before.viewsShowingItByWindow.delete(windowContentsId);
    if (before.viewsShowingItByWindow.size > 0) return null;
    this.shown.delete(key);
    return before;
  }

  /** `windowContentsId` closed: each duplicate only its views showed. */
  noLongerShownToTheWindow(windowContentsId: number): ShownBeforeAChange[] {
    return [...this.shown].flatMap(([key, before]) => {
      if (!before.viewsShowingItByWindow.delete(windowContentsId) || before.viewsShowingItByWindow.size > 0) return [];
      this.shown.delete(key);
      return [before];
    });
  }

  /** Forget `before`, which could not be made, so the next ask makes it again. */
  forget(before: ShownBeforeAChange): void {
    for (const [key, each] of this.shown) if (each === before) this.shown.delete(key);
  }

  /** The folder of each duplicate shown. */
  foldersShown(): ReadonlySet<string> {
    return new Set([...this.shown.values()].map((before) => before.folder));
  }

  /** The folder of each duplicate `windowContentsId` shows. */
  foldersShownTo(windowContentsId: number): readonly string[] {
    return [...this.shown.values()].filter((before) => before.viewsShowingItByWindow.has(windowContentsId)).map((before) => before.folder);
  }
}

/** The duplicates from before a pending change the windows show. */
export class ProjectsBeforeAChange extends Context.Service<ProjectsBeforeAChange, ProjectsBeforeAChangeShown>()("tatolab-app/ProjectsBeforeAChange") {}
