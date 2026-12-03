// The package catalog as the Marketplace serves it, each entry judged against the release of the runtime
// answering, which Module manager lists and an Update of a Marketplace import, or of a whole project, reads.

import { Effect } from "effect";
import { packageCatalogForTheRuntime } from "./package_catalog.js";
import { describeRuntime } from "./runtime_operations.js";
import { PackageCatalog } from "./studio_runtime.js";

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

