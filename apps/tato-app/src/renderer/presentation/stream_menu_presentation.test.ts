import type { JsonValue } from "@tatolab/tato-app-view-sdk/studio_readings";
import { expect, test } from "vitest";
import { nameTheRenamedNodeTook, nodeDeletionQuestion, nodeNoLongerInTheGraphWords, streamDisplayNameRefusal } from "./stream_menu_presentation";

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

test("a renamed node goes by the name the runtime applied, which may be cast from the name asked for", () => {
  const applied: JsonValue[] = [{ operation: "add_node", node: { id: "n2", name: "blur" } }, { operation: "rename_node", node: "n1", from: "glow", to: "mirror-ball" }];
  expect(nameTheRenamedNodeTook(applied, "n1", "Mirror Ball")).toBe("mirror-ball");
  expect(nameTheRenamedNodeTook(applied, "n9", "Mirror Ball")).toBe("Mirror Ball");
  expect(nameTheRenamedNodeTook([], "n1", "shine")).toBe("shine");
});
