import type { ListedCompsReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The folder of the project the runtime lists `stream` under, or `null` while it lists no such stream, or none at all. */
export function projectFolderOfTheComp(listedComps: ListedCompsReading | null, stream: string): string | null {
  if (listedComps?.kind !== "listed") return null;
  return listedComps.streams.find((listedComp) => listedComp.stream === stream)?.location?.project_directory ?? null;
}
