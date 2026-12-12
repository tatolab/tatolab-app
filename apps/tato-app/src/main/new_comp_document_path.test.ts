import { expect, test } from "vitest";
import { newCompDocumentPathNoFileHolds } from "./new_comp_document_path.js";

test("a new comp's graph document is named for its display name in comps/, numbered past a name a file already holds", () => {
  expect(newCompDocumentPathNoFileHolds("Preview", [{ path: "comps/main.comp.json", byte_len: 287 }])).toBe("comps/preview.comp.json");
  expect(newCompDocumentPathNoFileHolds("Lobby Preview!", [])).toBe("comps/lobby_preview.comp.json");
  expect(
    newCompDocumentPathNoFileHolds("Main", [
      { path: "comps/main.comp.json", byte_len: 287 },
      { path: "comps/main-2.comp.json", byte_len: 113 },
    ]),
  ).toBe("comps/main-3.comp.json");
  expect(newCompDocumentPathNoFileHolds("Préview ✨", [])).toBe("comps/pr_view.comp.json");
  expect(newCompDocumentPathNoFileHolds("✨", [])).toBe("comps/comp.comp.json");
  expect(newCompDocumentPathNoFileHolds("Preview", [{ path: "comps/Preview.comp.json", byte_len: 287 }])).toBe("comps/preview-2.comp.json");
});
