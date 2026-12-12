import { expect, test } from "vitest";
import { newStreamDocumentPathNoFileHolds } from "./new_stream_document_path.js";

test("a new stream's graph document is named for its display name in streams/, numbered past a name a file already holds", () => {
  expect(newStreamDocumentPathNoFileHolds("Preview", [{ path: "comps/main.comp.json", byte_len: 287 }])).toBe("comps/preview.comp.json");
  expect(newStreamDocumentPathNoFileHolds("Lobby Preview!", [])).toBe("comps/lobby_preview.comp.json");
  expect(
    newStreamDocumentPathNoFileHolds("Main", [
      { path: "comps/main.comp.json", byte_len: 287 },
      { path: "comps/main-2.comp.json", byte_len: 113 },
    ]),
  ).toBe("comps/main-3.comp.json");
  expect(newStreamDocumentPathNoFileHolds("Préview ✨", [])).toBe("comps/pr_view.comp.json");
  expect(newStreamDocumentPathNoFileHolds("✨", [])).toBe("comps/comp.comp.json");
  expect(newStreamDocumentPathNoFileHolds("Preview", [{ path: "comps/Preview.comp.json", byte_len: 287 }])).toBe("comps/preview-2.comp.json");
});
