import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { MODULE_UPDATE_CHECK_REFUSAL_LEAD, moduleUpdateNoticeRefusalLeadOf, moduleUpdateNoticeWordsOf, type ModuleUpdateNotice } from "../presentation/module_update_notices_presentation";
import type { ModuleUpdateNotices, ModuleUpdateWork } from "./module_update_notices";
import { ModuleOverwriteDialog } from "./module_overwrite_dialog_view";

/** One notice in the Activity panel: the release and the version imported, Update and What's new, and why an Update or a What's new was refused. */
function ModuleUpdateNoticeRow({ notice, work, moduleUpdateNotices }: { notice: ModuleUpdateNotice; work: ModuleUpdateWork | undefined; moduleUpdateNotices: ModuleUpdateNotices }) {
  const words = moduleUpdateNoticeWordsOf(notice);
  const isUpdating = work?.kind === "updating";
  return (
    <div className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0" data-module-update-notice={notice.release.catalog_entry_name}>
      <span className="text-xs font-medium text-fg">{words.title}</span>
      <span className="text-xs text-fg-2">{words.detail}</span>
      <span className="flex gap-2">
        <ActionButton size="small" disabledReason={isUpdating ? `Updating ${notice.release.title}…` : null} onPressed={() => moduleUpdateNotices.update(notice, false)} data-module-update-notice-update="">
          {isUpdating ? "Updating…" : "Update"}
        </ActionButton>
        <ActionButton size="small" appearance="quiet" onPressed={() => moduleUpdateNotices.showWhatsNew(notice)} data-module-update-notice-whats-new="">
          What's new
        </ActionButton>
      </span>
      {work?.kind === "update_refused" && <RefusalLine lead={moduleUpdateNoticeRefusalLeadOf(notice, "update")} words={work.because} data-module-update-notice-refusal="update" />}
      {work?.kind === "whats_new_refused" && <RefusalLine lead={moduleUpdateNoticeRefusalLeadOf(notice, "whats_new")} words={work.because} data-module-update-notice-refusal="whats_new" />}
    </div>
  );
}

/** The notices in the Activity panel, and why the project's imports could not be listed for the check while the last listing was refused. */
export function ModuleUpdateNoticesInTheActivityPanel({ moduleUpdateNotices }: { moduleUpdateNotices: ModuleUpdateNotices }) {
  return (
    <>
      {moduleUpdateNotices.checkRefusal !== null && (
        <div className="py-2 first:pt-0 last:pb-0">
          <RefusalLine lead={MODULE_UPDATE_CHECK_REFUSAL_LEAD} words={moduleUpdateNotices.checkRefusal} data-module-update-check-refusal="" />
        </div>
      )}
      {moduleUpdateNotices.notices.map((notice) => (
        <ModuleUpdateNoticeRow key={notice.project} notice={notice} work={moduleUpdateNotices.workByProject.get(notice.project)} moduleUpdateNotices={moduleUpdateNotices} />
      ))}
    </>
  );
}

/** The dialog an Update of an import edited since its copy waits on, kept outside the Activity panel so it stays while the panel closes. */
export function ModuleUpdateNoticeOverwriteDialog({ moduleUpdateNotices }: { moduleUpdateNotices: ModuleUpdateNotices }) {
  const waiting = moduleUpdateNotices.notices.flatMap((notice) => {
    const work = moduleUpdateNotices.workByProject.get(notice.project);
    return work?.kind === "waiting_on_the_overwrite" ? [{ notice, edited_files: work.edited_files }] : [];
  })[0];
  return (
    <ModuleOverwriteDialog
      dialogKind="module_update_notice"
      waiting={waiting === undefined ? null : { title: waiting.notice.release.title, edited_files: waiting.edited_files }}
      description="These files of its folder were edited since it was copied. Updating overwrites them with the new release's; keeping your edits leaves the module as it is."
      onKeepTheEdits={() => waiting !== undefined && moduleUpdateNotices.keepTheEdits(waiting.notice)}
      onOverwrite={() => waiting !== undefined && moduleUpdateNotices.update(waiting.notice, true)}
    />
  );
}
