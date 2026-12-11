import { expect, test } from "vitest";
import { conditionWordsTheCardShows } from "./node_card";

test("a card shows why its node failed, the window's words of why it is not ready where it has them, and nothing otherwise", () => {
  expect(conditionWordsTheCardShows({ condition: { look: "failed", failed_because: "process() raised" } })).toBe("process() raised");
  expect(conditionWordsTheCardShows({ condition: { look: "not_ready", not_ready_because: "Model passes the scene on unchanged", card_words: "Lens not found in glasses.usdz" } })).toBe("Lens not found in glasses.usdz");
  expect(conditionWordsTheCardShows({ condition: { look: "not_ready", not_ready_because: "waiting for its first scene" } })).toBeNull();
  expect(conditionWordsTheCardShows({ condition: { look: "healthy" } })).toBeNull();
  expect(conditionWordsTheCardShows({ condition: { look: "restarting" } })).toBeNull();
});
