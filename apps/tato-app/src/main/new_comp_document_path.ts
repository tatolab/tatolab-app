// Where a comp made from Studio keeps its graph document: in the project's `comps/`, the folder the runtime's
// scaffold writes comp assets to.

import { compDocumentNameNumberedPast, compDocumentNameOfTheDisplayName } from "../shared/comp_document_name.js";
import type { ProjectFileTheRuntimeListed } from "./project_files_on_the_wire.js";

/** The project folder comp assets are kept in. */
export const PROJECT_COMPS_FOLDER = "comps";

/** The `comps/<name>.comp.json` path for a new comp shown under `displayName` that none of `filesUnderTheCompsFolder` holds. */
export function newCompDocumentPathNoFileHolds(displayName: string, filesUnderTheCompsFolder: readonly ProjectFileTheRuntimeListed[]): string {
  // A project can sit on APFS, which folds case, so `comps/Preview.comp.json` holds `comps/preview.comp.json`.
  const pathsHeld = new Set(filesUnderTheCompsFolder.map((file) => file.path.toLowerCase()));
  const documentPathOf = (name: string) => `${PROJECT_COMPS_FOLDER}/${name}.comp.json`;
  return documentPathOf(compDocumentNameNumberedPast(compDocumentNameOfTheDisplayName(displayName), (candidateName) => pathsHeld.has(documentPathOf(candidateName))));
}
