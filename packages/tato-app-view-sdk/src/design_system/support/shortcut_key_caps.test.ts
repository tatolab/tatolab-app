import { expect, it } from "vitest";
import { graphShortcutKeyCapsOn } from "./shortcut_key_caps";

it("shows a Mac's key symbols only on a Mac", () => {
  expect(graphShortcutKeyCapsOn("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36")).toEqual({ collapseIntoASubgraph: "⇧⌘G", findNodes: "⌘F", previousMatch: "⇧↵", tidyUp: "⇧T", deleteTheSelection: "⌫" });
  for (const userAgent of ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36"]) {
    expect(graphShortcutKeyCapsOn(userAgent)).toEqual({ collapseIntoASubgraph: "Ctrl Shift G", findNodes: "Ctrl F", previousMatch: "Shift ↵", tidyUp: "Shift T", deleteTheSelection: "Del" });
  }
});
