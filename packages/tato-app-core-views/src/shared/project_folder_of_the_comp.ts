import type { ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The folder of the project the runtime lists `project` under, or `null` while it lists no such project, or none at all. */
export function projectFolderOfTheComp(listedComps: ListedCompsReading | null, compId: string): string | null {
  if (listedComps?.kind !== "listed") return null;
  return listedComps.comps.find((listedComp) => listedComp.comp === compId)?.location?.project_directory ?? null;
}
