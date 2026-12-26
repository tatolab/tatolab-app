// The open project's change feed for every view that watches it: read once from the backend when
// the first view watches, then each reading the main process sends as the runtime applies a
// transaction. A window follows, undoes and redoes only in its own open project.

import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import type {
  CheckLinkCandidatesRequest,
  GraphEditMode,
  LinkCandidatesChecking,
  PendingChangeSettling,
  ProjectGraphTransactionApplying,
  ProjectTransaction,
  ProjectTransactionApplying,
  ProjectTransactionAuthor,
  ProjectBeforeAChangeReading,
  ProjectTransactionsReading,
  StopWatching,
  CompGraphAction,
  ThePersonEditingReading,
} from "./studio_view_contract";

/** Why a view naming a folder other than the window's open project reads, edits, undoes and redoes nothing there. */
export function onlyTheOpenProjectsFeedRefusal(projectFolder: string): string {
  return `Tato Studio follows the history of this window's project only, not ${projectFolder}.`;
}

/** The open project's change feed, the graph transactions that add to it, and undo and redo on it. */
export class ProjectTransactionsReadings {
  private latestReading: ProjectTransactionsReading | null = null;
  private readonly listeners = new Set<(reading: ProjectTransactionsReading) => void>();
  private stopListeningToTheBackend: (() => void) | null = null;
  /** The transactions sent and not yet answered, which an undo or redo asked for after them waits on. */
  private readonly transactionsUnanswered = new Set<Promise<ProjectGraphTransactionApplying>>();
  /** The last undo or redo asked for and not yet answered, which a transaction or another undo or redo asked for after it waits on. */
  private undoOrRedoUnanswered: Promise<ProjectTransactionApplying> | null = null;

  constructor(
    private readonly backend: Pick<TatolabBackend, "readOpenProjectTransactions" | "onProjectTransactionsChanged" | "undoInTheOpenProject" | "redoInTheOpenProject" | "settleThePendingChangeOfTheOpenProject" | "showTheOpenProjectBeforeAChange" | "stopShowingTheOpenProjectBeforeAChange" | "transactInTheOpenProject" | "checkLinkCandidatesInTheOpenProject" | "readThePersonEditingInStudio">,
    private readonly readTheOpenProjectFolder: () => string | null,
  ) {}

  /** `projectFolder`'s feed: the latest reading at once when there is one, then each new one; refused for a folder that is not the window's open project. */
  readonly watchProjectTransactions = (projectFolder: string, listener: (reading: ProjectTransactionsReading) => void): StopWatching => {
    const listenerOfTheFolder = (reading: ProjectTransactionsReading) =>
      listener(this.readTheOpenProjectFolder() === projectFolder ? reading : { kind: "not_read", because: onlyTheOpenProjectsFeedRefusal(projectFolder) });
    this.listeners.add(listenerOfTheFolder);
    this.listenToTheBackend();
    if (this.latestReading !== null) listenerOfTheFolder(this.latestReading);
    return () => {
      this.listeners.delete(listenerOfTheFolder);
      if (this.listeners.size > 0) return;
      this.stopListeningToTheBackend?.();
      this.stopListeningToTheBackend = null;
      this.latestReading = null;
    };
  };

  /** The runtime's `undo` by `author` on the open project. */
  readonly undoInTheProject = (projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying> =>
    this.undoOrRedo(projectFolder, () => this.backend.undoInTheOpenProject(author));

  /** The runtime's `redo` by `author` on the open project. */
  readonly redoInTheProject = (projectFolder: string, author: ProjectTransactionAuthor): Promise<ProjectTransactionApplying> =>
    this.undoOrRedo(projectFolder, () => this.backend.redoInTheOpenProject(author));

  /** The pending change `change` of the open project settled as the person editing in Studio, in order with their undos and edits. */
  readonly settleThePendingChange = (projectFolder: string, change: string, settling: PendingChangeSettling): Promise<ProjectTransactionApplying> =>
    this.undoOrRedo(projectFolder, () => this.backend.settleThePendingChangeOfTheOpenProject(change, settling));

  /** The open project as it was before its pending change `change`, asked for once by each watch and let go of as the watch stops. */
  readonly watchTheProjectBeforeAChange = (projectFolder: string, change: string, listener: (reading: ProjectBeforeAChangeReading) => void): StopWatching => {
    if (this.readTheOpenProjectFolder() !== projectFolder) {
      listener({ kind: "not_shown", because: onlyTheOpenProjectsFeedRefusal(projectFolder) });
      return () => undefined;
    }
    let isWatched = true;
    const asked = this.backend.showTheOpenProjectBeforeAChange(change).then(
      (before): ProjectBeforeAChangeReading => ({ kind: "shown", before }),
      (rejection: unknown): ProjectBeforeAChangeReading => ({ kind: "not_shown", because: describeBackendRejection(rejection) }),
    );
    void asked.then((reading) => {
      if (isWatched) listener(reading);
    });
    return () => {
      if (!isWatched) return;
      isWatched = false;
      // One that was refused was never made, so there is nothing to let go of; one still being made is let go of once it is.
      void asked.then((reading) => (reading.kind === "shown" ? this.backend.stopShowingTheOpenProjectBeforeAChange(change).catch(() => undefined) : undefined));
    };
  };

  /** The runtime's `transact` of `operations` on the open project's comps. */
  readonly transactInTheProject = async (
    projectFolder: string,
    operations: readonly CompGraphAction[],
    mode: GraphEditMode,
    idempotencyKey: string | null,
  ): Promise<ProjectGraphTransactionApplying> => {
    if (this.readTheOpenProjectFolder() !== projectFolder) return { kind: "not_sent", because: onlyTheOpenProjectsFeedRefusal(projectFolder) };
    const undoOrRedoBefore = this.undoOrRedoUnanswered;
    const send = (): Promise<ProjectGraphTransactionApplying> =>
      this.backend.transactInTheOpenProject(operations, mode, idempotencyKey).then(
        (applying): ProjectGraphTransactionApplying => applying,
        (rejection: unknown): ProjectGraphTransactionApplying => ({ kind: "not_sent", because: describeBackendRejection(rejection) }),
      );
    // Kept as unanswered from the moment it is asked, so an undo asked while it waits on an earlier one waits on it too.
    const answering =
      undoOrRedoBefore === null
        ? send()
        : undoOrRedoBefore.then((): Promise<ProjectGraphTransactionApplying> | ProjectGraphTransactionApplying => (this.readTheOpenProjectFolder() === projectFolder ? send() : { kind: "not_sent", because: onlyTheOpenProjectsFeedRefusal(projectFolder) }));
    this.transactionsUnanswered.add(answering);
    void answering.then(() => this.transactionsUnanswered.delete(answering));
    return answering;
  };

  /** The runtime's `check_link_candidates` of `request` on a project of the open project, which changes nothing. */
  readonly checkLinkCandidates = async (projectFolder: string, request: CheckLinkCandidatesRequest): Promise<LinkCandidatesChecking> => {
    if (this.readTheOpenProjectFolder() !== projectFolder) return { kind: "not_checked", because: onlyTheOpenProjectsFeedRefusal(projectFolder) };
    return this.backend.checkLinkCandidatesInTheOpenProject(request).then(
      (result): LinkCandidatesChecking => ({ kind: "checked", result }),
      (rejection: unknown): LinkCandidatesChecking => ({ kind: "not_checked", because: describeBackendRejection(rejection) }),
    );
  };

  /** The person editing in Studio, as the main process names them, or why it did not. */
  readonly readThePersonEditing = (): Promise<ThePersonEditingReading> =>
    this.backend.readThePersonEditingInStudio().then(
      (author): ThePersonEditingReading => ({ kind: "read", author }),
      (rejection: unknown): ThePersonEditingReading => ({ kind: "not_read", because: describeBackendRejection(rejection) }),
    );

  private async undoOrRedo(projectFolder: string, apply: () => Promise<ProjectTransaction>): Promise<ProjectTransactionApplying> {
    if (this.readTheOpenProjectFolder() !== projectFolder) return { kind: "not_applied", because: onlyTheOpenProjectsFeedRefusal(projectFolder) };
    // What was sent before the undo or redo was asked for is applied first, so an undo takes back the edit the person just made.
    const sentBefore = [...this.transactionsUnanswered, ...(this.undoOrRedoUnanswered === null ? [] : [this.undoOrRedoUnanswered])];
    const applying = Promise.all(sentBefore).then(async (): Promise<ProjectTransactionApplying> => {
      if (this.readTheOpenProjectFolder() !== projectFolder) return { kind: "not_applied", because: onlyTheOpenProjectsFeedRefusal(projectFolder) };
      return apply().then(
        (transaction): ProjectTransactionApplying => ({ kind: "applied", transaction }),
        (rejection: unknown): ProjectTransactionApplying => ({ kind: "not_applied", because: describeBackendRejection(rejection) }),
      );
    });
    this.undoOrRedoUnanswered = applying;
    void applying.then(() => {
      if (this.undoOrRedoUnanswered === applying) this.undoOrRedoUnanswered = null;
    });
    return applying;
  }

  private listenToTheBackend(): void {
    if (this.stopListeningToTheBackend !== null) return;
    this.stopListeningToTheBackend = this.backend.onProjectTransactionsChanged((reading) => this.publish(reading));
    this.backend.readOpenProjectTransactions().then(
      (reading) => {
        if (this.latestReading === null) this.publish(reading);
      },
      (rejection: unknown) => {
        if (this.latestReading === null) this.publish({ kind: "not_read", because: describeBackendRejection(rejection) });
      },
    );
  }

  private publish(reading: ProjectTransactionsReading): void {
    if (this.stopListeningToTheBackend === null) return;
    this.latestReading = reading;
    for (const listener of [...this.listeners]) listener(reading);
  }
}
