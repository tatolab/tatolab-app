import type { ListedStreamsReading } from "@tatolab/tato-app-view-sdk/studio_readings";

/** The folder of the project the runtime lists `stream` under, or `null` while it lists no such stream, or none at all. */
export function projectFolderOfTheStream(listedStreams: ListedStreamsReading | null, stream: string): string | null {
  if (listedStreams?.kind !== "listed") return null;
  return listedStreams.streams.find((listedStream) => listedStream.stream === stream)?.location?.project_directory ?? null;
}
