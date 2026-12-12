// Where a comp made from Studio keeps its graph document: in the project's `comps/`, the folder the runtime's
// scaffold writes comp assets to.

import { streamDocumentNameNumberedPast, streamDocumentNameOfTheDisplayName } from "../shared/stream_document_name.js";
import type { ProjectFileTheRuntimeListed } from "./project_files_on_the_wire.js";

/** The project folder comp assets are kept in. */
export const PROJECT_STREAMS_FOLDER = "comps";

/** The `comps/<name>.comp.json` path for a new comp shown under `displayName` that none of `filesUnderTheStreamsFolder` holds. */
export function newStreamDocumentPathNoFileHolds(displayName: string, filesUnderTheStreamsFolder: readonly ProjectFileTheRuntimeListed[]): string {
  // A project can sit on APFS, which folds case, so `comps/Preview.comp.json` holds `comps/preview.comp.json`.
  const pathsHeld = new Set(filesUnderTheStreamsFolder.map((file) => file.path.toLowerCase()));
  const documentPathOf = (name: string) => `${PROJECT_STREAMS_FOLDER}/${name}.comp.json`;
  return documentPathOf(streamDocumentNameNumberedPast(streamDocumentNameOfTheDisplayName(displayName), (candidateName) => pathsHeld.has(documentPathOf(candidateName))));
}
