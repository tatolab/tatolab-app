// An import added from the Marketplace has its own download as its source, so the runtime's
// `list_dependencies` reads that same `.zip` again and never finds it newer. Whether the Marketplace
// holds another version is told from the catalog instead, against the version the download's file
// name carries, and an Update of such an import copies the catalog's current download.

import { isAMarketplaceDownload, marketplaceDownloadVersionOf } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import type { PackageCatalogEntry, PackageCatalogReading } from "../shared/tatolab_backend_contract.js";
import { whyTheModuleNeedsANewerRuntime } from "../shared/package_catalog_runtime_words.js";
import { isAnOlderRelease } from "./package_catalog.js";
import type { ListedProjectDependency } from "./project_dependencies_on_the_wire.js";

/**
 * The catalog package `source` is a Marketplace download of, and whether the catalog lists it at another version than the one downloaded, never an older release;
 * `null` where `catalog` lists no package it downloads. Where two names could have made the file name, as `tatolab-camera` at `2-0.1` and
 * `tatolab-camera-2` at `0.1` both make `tatolab-camera-2-0.1.zip`, the longer name is the one downloaded.
 */
function marketplacePackageDownloadedAs(catalog: PackageCatalogReading, source: string): { entry: PackageCatalogEntry; versionDownloaded: string; isListedAtAVersionToUpdateTo: boolean } | null {
  if (catalog.kind !== "read") return null;
  let downloaded: { entry: PackageCatalogEntry; versionDownloaded: string; isListedAtAVersionToUpdateTo: boolean } | null = null;
  for (const entry of catalog.entries) {
    const versionDownloaded = entry.kind === "package" ? marketplaceDownloadVersionOf(entry.name, source) : null;
    if (versionDownloaded !== null && (downloaded === null || entry.name.length > downloaded.entry.name.length)) downloaded = { entry, versionDownloaded, isListedAtAVersionToUpdateTo: versionDownloaded !== entry.version && !isAnOlderRelease(entry.version, versionDownloaded) };
  }
  return downloaded;
}

/**
 * `listed` as checked for a newer version: an import downloaded from the Marketplace against the version `catalog` lists for it, or why
 * that could not be told; any other import as the runtime checked it. The catalog lists one version of a package, the one
 * released with the runtime, so a download of a later release, as a project from a newer Tato Studio holds, has no update. Where that version needs a newer
 * runtime than the one `catalog` was judged against, no Update is offered, and the words say why. One the Update takes carries the release
 * it takes, so whoever lists it reads the catalog no second time.
 */
export function checkedAgainstTheMarketplace(listed: ListedProjectDependency, catalog: PackageCatalogReading): ListedProjectDependency {
  if (!isAMarketplaceDownload(listed.dependency.source)) return listed;
  if (catalog.kind === "not_read") return { ...listed, newer_version_exists: null, check_refused_because: `The Marketplace could not be read: ${catalog.because}`, marketplace_release_to_update_to: null };
  const downloaded = marketplacePackageDownloadedAs(catalog, listed.dependency.source);
  if (downloaded === null) return { ...listed, newer_version_exists: null, check_refused_because: "The Marketplace no longer lists it.", marketplace_release_to_update_to: null };
  const { entry, versionDownloaded, isListedAtAVersionToUpdateTo } = downloaded;
  if (!isListedAtAVersionToUpdateTo) return { ...listed, newer_version_exists: false, check_refused_because: null, marketplace_release_to_update_to: null };
  if (entry.newer_runtime_it_needs !== null) return { ...listed, newer_version_exists: null, check_refused_because: whyTheModuleNeedsANewerRuntime(entry.title, entry.newer_runtime_it_needs, "update"), marketplace_release_to_update_to: null };
  return { ...listed, newer_version_exists: true, check_refused_because: null, marketplace_release_to_update_to: { catalog_entry_name: entry.name, title: entry.title, version_downloaded: versionDownloaded, version_listed: entry.version } };
}

/** The catalog package an Update of the import downloaded from `source` takes instead, where `catalog` lists another version of it; `null` where the import updates from its own source. */
export function marketplacePackageToUpdateTo(catalog: PackageCatalogReading, source: string): PackageCatalogEntry | null {
  const downloaded = marketplacePackageDownloadedAs(catalog, source);
  return downloaded !== null && downloaded.isListedAtAVersionToUpdateTo ? downloaded.entry : null;
}
