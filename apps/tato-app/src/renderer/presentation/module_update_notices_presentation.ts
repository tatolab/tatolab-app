// What the studio's Activity panel says of the open project's Marketplace imports: each one the Marketplace
// has a newer release of for this runtime, by name with the version imported and the version listed, as
// the listing checked against the catalog carries them.

import type { MarketplaceReleaseOfAnImport, WorkspaceDependency } from "../../shared/tatolab_backend_contract";

/** One Marketplace import of the open project with a newer release: the import's UUID, which Update names, and the release, whose entry's Marketplace page What's new opens. */
export interface ModuleUpdateNotice {
  project: string;
  release: MarketplaceReleaseOfAnImport;
}

/** Each of `dependencies`, listed with the check for newer versions, that carries the Marketplace release an Update takes; one whose release needs a newer runtime carries none. */
export function moduleUpdateNoticesOf(dependencies: readonly WorkspaceDependency[]): ModuleUpdateNotice[] {
  return dependencies.flatMap((dependency): ModuleUpdateNotice[] => (dependency.marketplace_release_to_update_to === null ? [] : [{ project: dependency.project, release: dependency.marketplace_release_to_update_to }]));
}

/** What Activity says of `notice`: its release, and the version the project imports. */
export function moduleUpdateNoticeWordsOf(notice: ModuleUpdateNotice): { title: string; detail: string } {
  return { title: `${notice.release.title} ${notice.release.version_listed} is out`, detail: `This project imports ${notice.release.version_downloaded}.` };
}

/** The lead of the line under a notice whose Update, or whose What's new, was refused. */
export function moduleUpdateNoticeRefusalLeadOf(notice: ModuleUpdateNotice, refused: "update" | "whats_new"): string {
  return refused === "update" ? `${notice.release.title} was not updated:` : "The Marketplace page did not open:";
}

/** The lead of the line Activity shows while the open project's imports could not be listed for the check, before the runtime's words. */
export const MODULE_UPDATE_CHECK_REFUSAL_LEAD = "Module updates were not checked:";

/** The Activity button's words while nothing downloads or installs, nothing has failed, and `notices` hold. */
export function moduleUpdateNoticesButtonWordsOf(notices: readonly ModuleUpdateNotice[]): string {
  return notices.length === 1 ? "Module update available" : `${notices.length} module updates available`;
}
