import { expect, test } from "vitest";
import { nodeDeletionQuestion, nodeNoLongerInTheGraphWords, streamDisplayNameRefusal } from "./stream_menu_presentation";

test("a stream's name is refused before the runtime is asked only when it shows nothing", () => {
  expect(streamDisplayNameRefusal("")).toBe("Give the stream a name.");
  expect(streamDisplayNameRefusal(" \t ")).toBe("Give the stream a name.");
  expect(streamDisplayNameRefusal("Lobby preview")).toBeNull();
  expect(streamDisplayNameRefusal("  main ")).toBeNull();
});

test("Delete node… asks before deleting, naming the node as its card shows it", () => {
  expect(nodeDeletionQuestion("Kaleidoscope")).toEqual({
    title: "Delete “Kaleidoscope”?",
    explanation: "This removes the node and its links from the stream. You can undo it with Edit › Undo.",
    confirmWords: "Delete",
  });
});

test("Project › Node says why it renamed or deleted nothing, naming the stream and the node", () => {
  expect(nodeNoLongerInTheGraphWords("glow", "main", null)).toBe("glow is no longer in main's graph.");
  expect(nodeNoLongerInTheGraphWords("glow", "main", "the runtime is not running.")).toBe("main's graph did not read, so glow was left as it is: the runtime is not running.");
});
