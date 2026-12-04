// The package catalog as the Marketplace serves it, each entry judged against the release of the runtime
// answering, which Module manager lists and an Update of a Marketplace import, or of a whole project, reads;
// and the catalog's current download such an Update copies instead of the import's own old one.

import { Data, Effect } from "effect";
import { isAMarketplaceDownload } from "@tatolab/tato-app-view-sdk/marketplace_modules";
import type { PackageCatalogEntry, PackageCatalogReading } from "../shared/tatolab_backend_contract.js";
import { whyTheModuleNeedsANewerRuntime, type AskNeedingANewerRuntime } from "../shared/package_catalog_runtime_words.js";
import { marketplacePackageToUpdateTo } from "./marketplace_module_updates.js";
import { packageCatalogForTheRuntime } from "./package_catalog.js";
import type { ListedProjectDependency } from "./project_dependencies_on_the_wire.js";
import { describeRuntime } from "./runtime_operations.js";
import { PackageCatalog } from "./studio_runtime.js";
import { CommandRefused } from "./window_command.js";

/** A catalog entry needs a newer runtime than the one its catalog was judged against, so it is not added, or no Update takes it. */
export class ModuleNeedsANewerRuntime extends Data.TaggedError("ModuleNeedsANewerRuntime")<{ readonly words: string }> {}

/** The catalog read afresh, each entry judged against the release of the runtime answering, or the one a runtime of another contract names as it refuses, or none when no runtime names its release. */
export const catalogForTheRuntime = Effect.fn("catalogForTheRuntime")(function* () {
  const [catalog, runtimeVersion] = yield* Effect.all(
    [
      PackageCatalog.use((packageCatalog) => packageCatalog.readTheCatalog),
      describeRuntime().pipe(
        Effect.map((runtimeDescription): string | null => runtimeDescription.version),
        Effect.catch((failure) =>
          Effect.logDebug("judged the package catalog against the release the runtime's refusal names, or none").pipe(
            Effect.annotateLogs({ because: failure.words }),
            Effect.as(failure._tag === "RuntimeOfAnotherContract" ? failure.mismatch.runtime_version : null),
          ),
        ),
      ),
    ],
    { concurrency: "unbounded" },
  );
  return packageCatalogForTheRuntime(catalog, runtimeVersion);
});

/** Refused where `entry` needs a newer runtime than the one its catalog was judged against, in words naming the `ask` it stops. */
export const refusedWhereItNeedsANewerRuntime = Effect.fn("refusedWhereItNeedsANewerRuntime")(function* (entry: PackageCatalogEntry, ask: AskNeedingANewerRuntime) {
  if (entry.newer_runtime_it_needs !== null) return yield* new ModuleNeedsANewerRuntime({ words: whyTheModuleNeedsANewerRuntime(entry.title, entry.newer_runtime_it_needs, ask) });
});

/**
 * The catalog's current archive an Update of the import `listed` copies, by the URL the runtime fetches it from, with the catalog entry it is of, where `listed`
 * is a Marketplace import `catalog` lists at another version; `null` where the import updates from its own source. Refused where that version needs a newer
 * runtime than the one `catalog` was judged against, or the catalog names no download for it.
 */
export const catalogsDownloadToUpdateTo = Effect.fn("catalogsDownloadToUpdateTo")(function* (catalog: PackageCatalogReading, listed: ListedProjectDependency) {
  if (!isAMarketplaceDownload(listed.dependency.source)) return null;
  const entry = marketplacePackageToUpdateTo(catalog, listed.dependency.source);
  if (entry === null) return null;
  yield* refusedWhereItNeedsANewerRuntime(entry, "update");
  if (entry.download === null) return yield* new CommandRefused({ words: `The catalog names no download for ${entry.title}.` });
  return { source: entry.download.url, entry };
});
