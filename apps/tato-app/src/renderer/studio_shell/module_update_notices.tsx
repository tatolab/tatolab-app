// The open project's Marketplace imports with a newer release, read as the project opens, and what the
// Activity panel shows of each: its release, with Update, which updates the import in place, and What's
// new, which opens its Marketplace page. An import edited since its copy waits on the person's overwrite.

import { useCallback, useEffect, useRef, useState } from "react";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import {
  FormDialog,
  FormDialogFooter,
} from "@tatolab/tato-app-view-sdk/design_system/form_dialog";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { describeBackendRejection } from "../backend/tatolab_backend";
import {
  moduleUpdateNoticesOf,
  moduleUpdateNoticeWordsOf,
  type ModuleUpdateNotice,
} from "../presentation/module_update_notices_presentation";
import { useTatolabWindowEnvironment } from "../setup_and_settings/tatolab_window_context";

/** Where one notice's Update stands: under way, refused in the backend's words, or waiting on the person to overwrite the files edited since its copy. */
type ModuleUpdateWork =
  | { kind: "updating" }
  | { kind: "refused"; because: string }
  | { kind: "waiting_on_the_overwrite"; edited_files: string[] };

/** The open project's Marketplace imports with a newer release, and what Update and What's new do to each. */
export interface ModuleUpdateNotices {
  notices: ModuleUpdateNotice[];
  workByProject: ReadonlyMap<string, ModuleUpdateWork>;
  update: (notice: ModuleUpdateNotice, overwriteEditedFiles: boolean) => void;
  keepTheEdits: (notice: ModuleUpdateNotice) => void;
  showWhatsNew: (notice: ModuleUpdateNotice) => void;
}

/** The Marketplace imports of the project in `projectFolder` with a newer release, read each time a project opens; none while none is open or the check is refused. */
export function useModuleUpdateNotices(
  projectFolder: string | null,
): ModuleUpdateNotices {
  const { backend } = useTatolabWindowEnvironment();
  const [notices, setNotices] = useState<ModuleUpdateNotice[]>([]);
  const [workByProject, setWorkByProject] = useState<
    ReadonlyMap<string, ModuleUpdateWork>
  >(new Map());
  const projectFolderRead = useRef(projectFolder);
  projectFolderRead.current = projectFolder;
  const readTheNotices = useCallback(() => {
    const folderAsked = projectFolderRead.current;
    if (folderAsked === null) return;
    Promise.all([
      backend.listWorkspaceDependencies(true),
      backend.readPackageCatalog(),
    ]).then(
      ([dependencies, catalog]) => {
        if (projectFolderRead.current === folderAsked)
          setNotices(moduleUpdateNoticesOf(dependencies, catalog));
      },
      () => undefined,
    );
  }, [backend]);
  useEffect(() => {
    setNotices([]);
    setWorkByProject(new Map());
    readTheNotices();
  }, [projectFolder, readTheNotices]);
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
      backend
        .updateWorkspaceDependency(notice.project, overwriteEditedFiles)
        .then(
          (answer) => {
            setTheWorkOf(
              notice.project,
              answer.kind === "edited_since_its_copy"
                ? {
                    kind: "waiting_on_the_overwrite",
                    edited_files: answer.edited_files,
                  }
                : null,
            );
            if (answer.kind === "updated") readTheNotices();
          },
          (rejection: unknown) =>
            setTheWorkOf(notice.project, {
              kind: "refused",
              because: describeBackendRejection(rejection),
            }),
        );
    },
    keepTheEdits: (notice) => setTheWorkOf(notice.project, null),
    showWhatsNew: (notice) => {
      backend
        .openModuleManagerWindow({
          shows: "marketplace",
          page: notice.catalog_entry_name,
        })
        .catch((rejection: unknown) =>
          setTheWorkOf(notice.project, {
            kind: "refused",
            because: describeBackendRejection(rejection),
          }),
        );
    },
  };
}

/** One notice in the Activity panel: the release and the version imported, Update and What's new, and why an Update was refused. */
function ModuleUpdateNoticeRow({
  notice,
  work,
  moduleUpdateNotices,
}: {
  notice: ModuleUpdateNotice;
  work: ModuleUpdateWork | undefined;
  moduleUpdateNotices: ModuleUpdateNotices;
}) {
  const words = moduleUpdateNoticeWordsOf(notice);
  const isUpdating = work?.kind === "updating";
  return (
    <div
      className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0"
      data-module-update-notice={notice.catalog_entry_name}
    >
      <span className="text-xs font-medium text-fg">{words.title}</span>
      <span className="text-xs text-fg-2">{words.detail}</span>
      <span className="flex gap-2">
        <ActionButton
          size="small"
          disabledReason={isUpdating ? `Updating ${notice.title}…` : null}
          onPressed={() => moduleUpdateNotices.update(notice, false)}
          data-module-update-notice-update=""
        >
          {isUpdating ? "Updating…" : "Update"}
        </ActionButton>
        <ActionButton
          size="small"
          appearance="quiet"
          onPressed={() => moduleUpdateNotices.showWhatsNew(notice)}
          data-module-update-notice-whats-new=""
        >
          What's new
        </ActionButton>
      </span>
      {work?.kind === "refused" && (
        <RefusalLine
          lead={`${notice.title} was not updated:`}
          words={work.because}
        />
      )}
    </div>
  );
}

/** The notices in the Activity panel. */
export function ModuleUpdateNoticesInTheActivityPanel({
  moduleUpdateNotices,
}: {
  moduleUpdateNotices: ModuleUpdateNotices;
}) {
  return moduleUpdateNotices.notices.map((notice) => (
    <ModuleUpdateNoticeRow
      key={notice.project}
      notice={notice}
      work={moduleUpdateNotices.workByProject.get(notice.project)}
      moduleUpdateNotices={moduleUpdateNotices}
    />
  ));
}

/** The dialog an Update of an import edited since its copy waits on, kept outside the Activity panel so it stays while the panel closes. */
export function ModuleUpdateOverwriteDialog({
  moduleUpdateNotices,
}: {
  moduleUpdateNotices: ModuleUpdateNotices;
}) {
  const waiting = moduleUpdateNotices.notices.flatMap((notice) => {
    const work = moduleUpdateNotices.workByProject.get(notice.project);
    return work?.kind === "waiting_on_the_overwrite"
      ? [{ notice, edited_files: work.edited_files }]
      : [];
  })[0];
  return (
    <FormDialog
      isOpen={waiting !== undefined}
      onOpenChange={(isOpen) => {
        if (!isOpen && waiting !== undefined)
          moduleUpdateNotices.keepTheEdits(waiting.notice);
      }}
      title={waiting === undefined ? "" : `Update ${waiting.notice.title}`}
      description="These files of its folder were edited since it was copied. Updating overwrites them with the new release's; keeping your edits leaves the module as it is."
      footer={
        waiting !== undefined && (
          <FormDialogFooter>
            <ActionButton
              className="ml-auto"
              hasFocusOnOpen
              onPressed={() => moduleUpdateNotices.keepTheEdits(waiting.notice)}
              data-module-update-notice-keep-my-edits=""
            >
              Keep my edits
            </ActionButton>
            <ActionButton
              appearance="destructive"
              onPressed={() => moduleUpdateNotices.update(waiting.notice, true)}
              data-module-update-notice-overwrite=""
            >
              Overwrite
            </ActionButton>
          </FormDialogFooter>
        )
      }
      data-module-update-notice-overwrite-dialog=""
    >
      {waiting !== undefined && (
        <ul className="flex flex-col gap-0.5 px-6 py-4 font-mono text-xs text-fg-2">
          {waiting.edited_files.map((editedFile) => (
            <li key={editedFile}>{editedFile}</li>
          ))}
        </ul>
      )}
    </FormDialog>
  );
}
