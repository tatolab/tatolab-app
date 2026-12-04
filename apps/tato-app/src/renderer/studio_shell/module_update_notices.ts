// The open project's Marketplace imports with a newer release, read as the project opens, again each time its
// history records a change to its imports, as an Update from any window does, and each time the runtime comes back to running; and
// what Update and What's new do to each: Update updates the import in place, and What's new opens its Marketplace
// page. An import edited since its copy waits on the person's overwrite.

import { useCallback, useEffect, useRef, useState } from "react";
import type { JsonValue, ProjectTransactionsReading } from "@tatolab/tato-app-view-sdk/studio_readings";
import { describeBackendRejection } from "../backend/tatolab_backend";
import { moduleUpdateNoticesOf, type ModuleUpdateNotice } from "../presentation/module_update_notices_presentation";
import { useTatolabStatus, useTatolabWindowEnvironment } from "../setup_and_settings/tatolab_window_context";

/** Where one notice stands: its Update under way, its Update or its What's new refused in the backend's words, or its Update waiting on the person to overwrite the files edited since its copy. */
export type ModuleUpdateWork =
  | { kind: "updating" }
  | { kind: "update_refused"; because: string }
  | { kind: "whats_new_refused"; because: string }
  | { kind: "waiting_on_the_overwrite"; edited_files: readonly string[] };

/** The open project's Marketplace imports with a newer release, why the last listing of its imports for the check was refused, and what Update and What's new do to each. */
export interface ModuleUpdateNotices {
  notices: readonly ModuleUpdateNotice[];
  /** The backend's words where the last listing of the project's imports was refused; `null` once one reads. */
  checkRefusal: string | null;
  workByProject: ReadonlyMap<string, ModuleUpdateWork>;
  update: (notice: ModuleUpdateNotice, overwriteEditedFiles: boolean) => void;
  keepTheEdits: (notice: ModuleUpdateNotice) => void;
  showWhatsNew: (notice: ModuleUpdateNotice) => void;
}

/**
 * The operations a transaction changing the project's imports records, as the runtime's `ProjectImportOperation` tags them: an import's folder placed, by
 * `add_dependency` or `update_dependency`, or taken out, by `remove_dependency`. An undo or a redo of one records them too, as what it applies.
 */
const PROJECT_IMPORT_OPERATIONS: ReadonlySet<string> = new Set(["place_import", "remove_import"]);

/** Whether `operation`, one of a transaction's operations as the runtime sent it, changes the project's imports. */
function changesTheImports(operation: JsonValue): boolean {
  return typeof operation === "object" && operation !== null && !Array.isArray(operation) && typeof operation["operation"] === "string" && PROJECT_IMPORT_OPERATIONS.has(operation["operation"]);
}

/**
 * What tells one reading of a project's history from the next as far as its imports go: how many of its transactions change them, and the first and last
 * that do; `null` while it is not read or none does, so a graph edit leaves it as it was.
 */
function projectImportsHistoryMarkOf(projectTransactions: ProjectTransactionsReading | null): string | null {
  if (projectTransactions?.kind !== "read") return null;
  const importTransactions = projectTransactions.project_transactions.transactions.filter((transaction) => transaction.operations.some(changesTheImports));
  if (importTransactions.length === 0) return null;
  return `${importTransactions.length}:${importTransactions[0]?.transaction ?? ""}:${importTransactions.at(-1)?.transaction ?? ""}`;
}

/**
 * The Marketplace imports of the project in `projectFolder` with a newer release, read each time a project opens, each time `projectTransactions`, the
 * project's history, records a change to its imports, after an Update, and each time the runtime comes back to running, so a listing refused or a catalog not read is tried again;
 * none while no project is open. Only the latest listing asked is shown.
 */
export function useModuleUpdateNotices(projectFolder: string | null, projectTransactions: ProjectTransactionsReading | null): ModuleUpdateNotices {
  const { backend } = useTatolabWindowEnvironment();
  const isTheRuntimeRunning = useTatolabStatus().runtime_state === "running";
  const projectImportsHistoryMark = projectImportsHistoryMarkOf(projectTransactions);
  const [notices, setNotices] = useState<readonly ModuleUpdateNotice[]>([]);
  const [checkRefusal, setCheckRefusal] = useState<string | null>(null);
  const [workByProject, setWorkByProject] = useState<ReadonlyMap<string, ModuleUpdateWork>>(new Map());
  const projectFolderRead = useRef(projectFolder);
  projectFolderRead.current = projectFolder;
  const listingsAsked = useRef(0);
  const readTheNotices = useCallback(() => {
    const folderAsked = projectFolderRead.current;
    if (folderAsked === null) return;
    listingsAsked.current += 1;
    const listingAsked = listingsAsked.current;
    const isTheLatestListing = () => listingsAsked.current === listingAsked && projectFolderRead.current === folderAsked;
    backend.listWorkspaceDependencies(true).then(
      (dependencies) => {
        if (!isTheLatestListing()) return;
        setNotices(moduleUpdateNoticesOf(dependencies));
        setCheckRefusal(null);
      },
      (rejection: unknown) => {
        if (isTheLatestListing()) setCheckRefusal(describeBackendRejection(rejection));
      },
    );
  }, [backend]);
  useEffect(() => {
    setNotices([]);
    setCheckRefusal(null);
    setWorkByProject(new Map());
  }, [projectFolder]);
  useEffect(() => {
    if (isTheRuntimeRunning) readTheNotices();
  }, [projectFolder, isTheRuntimeRunning, projectImportsHistoryMark, readTheNotices]);
  const setTheWorkOf = (project: string, work: ModuleUpdateWork | null) =>
    setWorkByProject((held) => {
      const next = new Map(held);
      if (work === null) next.delete(project);
      else next.set(project, work);
      return next;
    });
  return {
    notices,
    checkRefusal,
    workByProject,
    update: (notice, overwriteEditedFiles) => {
      setTheWorkOf(notice.project, { kind: "updating" });
      backend.updateWorkspaceDependency(notice.project, overwriteEditedFiles).then(
        (answer) => {
          setTheWorkOf(notice.project, answer.kind === "edited_since_its_copy" ? { kind: "waiting_on_the_overwrite", edited_files: answer.edited_files } : null);
          if (answer.kind === "updated") readTheNotices();
        },
        (rejection: unknown) => setTheWorkOf(notice.project, { kind: "update_refused", because: describeBackendRejection(rejection) }),
      );
    },
    keepTheEdits: (notice) => setTheWorkOf(notice.project, null),
    showWhatsNew: (notice) => {
      setTheWorkOf(notice.project, null);
      backend
        .openModuleManagerWindow({ shows: "marketplace", page: notice.release.catalog_entry_name })
        .catch((rejection: unknown) => setTheWorkOf(notice.project, { kind: "whats_new_refused", because: describeBackendRejection(rejection) }));
    },
  };
}
