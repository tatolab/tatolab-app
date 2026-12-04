// The open project's Marketplace imports with a newer release, read as the project opens and again each time
// the runtime comes back to running, and what Update and What's new do to each: Update updates the import in
// place, and What's new opens its Marketplace page. An import edited since its copy waits on the person's overwrite.

import { useCallback, useEffect, useRef, useState } from "react";
import { describeBackendRejection } from "../backend/tatolab_backend";
import { moduleUpdateNoticesOf, type ModuleUpdateNotice } from "../presentation/module_update_notices_presentation";
import { useTatolabStatus, useTatolabWindowEnvironment } from "../setup_and_settings/tatolab_window_context";

/** Where one notice stands: its Update under way, its Update or its What's new refused in the backend's words, or its Update waiting on the person to overwrite the files edited since its copy. */
export type ModuleUpdateWork =
  | { kind: "updating" }
  | { kind: "update_refused"; because: string }
  | { kind: "whats_new_refused"; because: string }
  | { kind: "waiting_on_the_overwrite"; edited_files: readonly string[] };

/** The open project's Marketplace imports with a newer release, and what Update and What's new do to each. */
export interface ModuleUpdateNotices {
  notices: readonly ModuleUpdateNotice[];
  workByProject: ReadonlyMap<string, ModuleUpdateWork>;
  update: (notice: ModuleUpdateNotice, overwriteEditedFiles: boolean) => void;
  keepTheEdits: (notice: ModuleUpdateNotice) => void;
  showWhatsNew: (notice: ModuleUpdateNotice) => void;
}

/**
 * The Marketplace imports of the project in `projectFolder` with a newer release, read each time a project opens, after an Update, and each time the runtime
 * comes back to running, so a listing refused or a catalog not read is tried again; none while no project is open.
 */
export function useModuleUpdateNotices(projectFolder: string | null): ModuleUpdateNotices {
  const { backend } = useTatolabWindowEnvironment();
  const isTheRuntimeRunning = useTatolabStatus().runtime_state === "running";
  const [notices, setNotices] = useState<readonly ModuleUpdateNotice[]>([]);
  const [workByProject, setWorkByProject] = useState<ReadonlyMap<string, ModuleUpdateWork>>(new Map());
  const projectFolderRead = useRef(projectFolder);
  projectFolderRead.current = projectFolder;
  const readTheNotices = useCallback(() => {
    const folderAsked = projectFolderRead.current;
    if (folderAsked === null) return;
    backend.listWorkspaceDependencies(true).then(
      (dependencies) => {
        if (projectFolderRead.current === folderAsked) setNotices(moduleUpdateNoticesOf(dependencies));
      },
      () => undefined,
    );
  }, [backend]);
  useEffect(() => {
    setNotices([]);
    setWorkByProject(new Map());
  }, [projectFolder]);
  useEffect(() => {
    if (isTheRuntimeRunning) readTheNotices();
  }, [projectFolder, isTheRuntimeRunning, readTheNotices]);
  const setTheWorkOf = (project: string, work: ModuleUpdateWork | null) =>
    setWorkByProject((held) => {
      const next = new Map(held);
      if (work === null) next.delete(project);
      else next.set(project, work);
      return next;
    });
  return {
    notices,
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
