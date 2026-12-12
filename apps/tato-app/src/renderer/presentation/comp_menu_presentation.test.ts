import { expect, test } from "vitest";
import { nodeDeletionQuestion, nodeNoLongerInTheGraphWords, compDisplayNameRefusal } from "./comp_menu_presentation";

test("a project's name is refused before the runtime is asked only when it shows nothing", () => {
  expect(compDisplayNameRefusal("")).toBe("Give the comp a name.");
  expect(compDisplayNameRefusal(" \t ")).toBe("Give the comp a name.");
  expect(compDisplayNameRefusal("Lobby preview")).toBeNull();
  expect(compDisplayNameRefusal("  main ")).toBeNull();
});

test("Delete node… asks before deleting, naming the node as its card shows it", () => {
  expect(nodeDeletionQuestion("Kaleidoscope")).toEqual({
    title: "Delete “Kaleidoscope”?",
    explanation: "This removes the node and its links from the comp. You can undo it with Edit › Undo.",
    confirmWords: "Delete",
  });
});

test("Project › Node says why it renamed or deleted nothing, naming the project and the node", () => {
  expect(nodeNoLongerInTheGraphWords("glow", "main", null)).toBe("glow is no longer in main's graph.");
  expect(nodeNoLongerInTheGraphWords("glow", "main", "the runtime is not running.")).toBe("main's graph did not read, so glow was left as it is: the runtime is not running.");
});
