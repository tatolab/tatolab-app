// What the studio's Activity panel says of the open project's Marketplace imports: each one the Marketplace
// has a newer release of for this runtime, by name with the version imported and the version listed.

import { marketplaceDownloadVersionOf } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import type { PackageCatalogReading, WorkspaceDependency } from "../../shared/tatolab_backend_contract";

/** One Marketplace import of the open project with a newer release: what Activity names it by, and what its Update and What's new act on. */
export interface ModuleUpdateNotice {
  /** The import's UUID, which Update names. */
  project: string;
  /** The catalog entry's name, whose Marketplace page What's new opens. */
  catalog_entry_name: string;
  title: string;
  version_imported: string;
  version_listed: string;
}

/**
 * Each of `dependencies`, read with the check for newer versions, that is a Marketplace download the check found the Marketplace has
 * moved on from, named and versioned from `catalog`; none while the catalog did not read. Where two entries' names could have made the
 * download's file name, the longer name is the one downloaded, as the check judges it.
 */
export function moduleUpdateNoticesOf(dependencies: readonly WorkspaceDependency[], catalog: PackageCatalogReading): ModuleUpdateNotice[] {
  if (catalog.kind !== "read") return [];
  return dependencies.flatMap((dependency): ModuleUpdateNotice[] => {
    if (dependency.newer_version_exists !== true) return [];
    const downloaded = catalog.entries
      .filter((entry) => entry.kind === "package")
      .flatMap((entry) => {
        const versionImported = marketplaceDownloadVersionOf(entry.name, dependency.source);
        return versionImported === null ? [] : [{ entry, versionImported }];
      })
      .sort((a, b) => b.entry.name.length - a.entry.name.length)
      .at(0);
    if (downloaded === undefined || downloaded.versionImported === downloaded.entry.version) return [];
    return [{ project: dependency.project, catalog_entry_name: downloaded.entry.name, title: downloaded.entry.title, version_imported: downloaded.versionImported, version_listed: downloaded.entry.version }];
  });
}

/** What Activity says of `notice`: its release, and the version the project imports. */
export function moduleUpdateNoticeWordsOf(notice: ModuleUpdateNotice): { title: string; detail: string } {
  return { title: `${notice.title} ${notice.version_listed} is out`, detail: `This project imports ${notice.version_imported}.` };
}

/** The Activity button's words while nothing downloads or installs and `notices` hold. */
export function moduleUpdateNoticesButtonWordsOf(notices: readonly ModuleUpdateNotice[]): string {
  return notices.length === 1 ? "Module update available" : `${notices.length} module updates available`;
}
