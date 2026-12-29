import type { CodeEditsNotSaved, CodeEditsNotSavedStore } from "./open_code_documents";

const EDITS_NOT_SAVED_KEY_PREFIX = "tatolab.code.edits_not_saved:";

function isCodeEditsNotSaved(value: unknown): value is CodeEditsNotSaved {
  return typeof value === "object" && value !== null && "text" in value && typeof value.text === "string" && "based_on_version" in value && typeof value.based_on_version === "string";
}

// Local storage is shared by every window's frames that come from the core views' origin, and outlives the app; a private window or
// blocked site data can refuse it, and then edits are kept only while the frame stays.
/** Where the code areas keep edits not saved, so they are there when the app opens again. */
export const EDITS_NOT_SAVED_IN_LOCAL_STORAGE: CodeEditsNotSavedStore = {
  editsOf: (file) => {
    try {
      const kept = localStorage.getItem(EDITS_NOT_SAVED_KEY_PREFIX + file);
      const parsed: unknown = kept === null ? null : JSON.parse(kept);
      return isCodeEditsNotSaved(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
  keep: (file, edits) => {
    try {
      localStorage.setItem(EDITS_NOT_SAVED_KEY_PREFIX + file, JSON.stringify(edits));
    } catch {
      return;
    }
  },
  forget: (file) => {
    try {
      localStorage.removeItem(EDITS_NOT_SAVED_KEY_PREFIX + file);
    } catch {
      return;
    }
  },
};
